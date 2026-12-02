//! KaTrain's WebSocket protocol (`katrain/core/remote_engine.py`) sends each JSON query in one text frame.
//! A reply frame can contain several newline-separated KataGo responses, each routed by its wire id.
//! The first connection attempt may delay analysis. After a failure, queries fall back to local KataGo
//! while the connection retries in the background.

use futures_util::{SinkExt, StreamExt};
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError, Weak};
use std::time::{Duration, Instant};
use tokio::net::TcpStream;
use tokio::sync::{mpsc, oneshot, watch};
use tokio::task::JoinSet;
use reqwest::Url;
use tokio_tungstenite::tungstenite::{protocol::WebSocketConfig, Message};

use crate::failure::{Failure, Res};

/// The bundled analysis.cfg's maxVisits: a query without one gets the same budget remotely.
const DEFAULT_VISITS: u64 = 500;

#[derive(Clone, Debug, PartialEq)]
pub struct Config { pub enabled: bool, pub url: String }

impl Config {
    /// From settings.json's "remoteEngine" ({ enabled, url }); only a valid saved address can enable the remote.
    pub fn from_settings(settings: &Value) -> Self {
        let r = &settings["remoteEngine"];
        let url = r["url"].as_str().map(str::trim).unwrap_or_default();
        Self { enabled: r["enabled"] == true && parse_url(url).is_ok(), url: url.into() }
    }
    pub fn to_value(&self) -> Value { json!({ "enabled": self.enabled, "url": self.url }) }
}

/// A URL the client can open: ws:// or wss:// with a host.
pub fn parse_url(address: &str) -> Res<Url> {
    let invalid = || Failure::new("remote_url_invalid");
    let address = address.trim();
    let (scheme, _) = address.split_once("://").ok_or_else(invalid)?;
    if !scheme.eq_ignore_ascii_case("ws") && !scheme.eq_ignore_ascii_case("wss") { return Err(invalid()) }
    let url = Url::parse(address).map_err(|_| invalid())?;
    if !url.has_host() || !url.username().is_empty() || url.password().is_some() || url.fragment().is_some() { return Err(invalid()) }
    Ok(url)
}

/// Which engine answers, for the UI ("engine-remote" events): off (local only), connecting, connected (remote; `server`
/// once it has said what it runs), or fallback (the local engine answers; `error` says why).
#[derive(Serialize, Clone, PartialEq, Debug)]
#[serde(tag = "state", rename_all = "camelCase")]
pub enum Link {
    Off,
    Connecting { url: String },
    Connected { url: String, #[serde(skip_serializing_if = "Option::is_none")] server: Option<Server> },
    Fallback { url: String, error: Failure },
}

/// What the server runs, as far as it says: its /health page (some KaTrain-compatible servers serve one beside the
/// WebSocket, which tells without waking an idle KataGo), else KataGo's own query_models and query_version. The networks are the server's choice:
/// a client cannot pick them.
#[derive(Serialize, Clone, PartialEq, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct Server {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub backend: Option<String>,
    /// A human SL model is loaded (the AI opponent and the rank estimate need it); None: not said, found out by the
    /// first query that needs it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub human: Option<bool>,
}

/// For logs: "KataGo 1.18.2 · <model> · <backend> · human SL: yes", what is known of it.
impl std::fmt::Display for Server {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let parts: Vec<String> = [
            self.version.as_ref().map(|v| format!("KataGo {v}")), self.model.clone(), self.backend.clone(),
            self.human.map(|h| format!("human SL: {}", if h { "yes" } else { "no" })),
        ].into_iter().flatten().collect();
        if parts.is_empty() { f.write_str("nothing reported") } else { f.write_str(&parts.join(" · ")) }
    }
}

/// For logs: "10 s", "0.3 s".
fn secs(d: Duration) -> String { if d.subsec_millis() == 0 { format!("{} s", d.as_secs()) } else { format!("{:.1} s", d.as_secs_f32()) } }

#[derive(Clone, Copy, Debug)]
pub struct Timings {
    pub connect: Duration, // name lookup + TCP + WebSocket handshake
    pub query: Duration,
    pub backoff: Duration, // first wait before a retry; doubles up to backoff_max while the server stays unreachable
    pub backoff_max: Duration,
    pub ping: Duration,
    pub silence: Duration, // maximum time without any frame, including pong
}

/// Allow three missed pings before sending queries to the local engine.
pub const TIMINGS: Timings = Timings {
    connect: Duration::from_secs(8), query: Duration::from_secs(120), backoff: Duration::from_secs(10),
    backoff_max: Duration::from_secs(120), ping: Duration::from_secs(5), silence: Duration::from_secs(15),
};

type Emit = Box<dyn Fn(&str, Value) + Send + Sync>;
type Log = Box<dyn Fn(String) + Send + Sync>;

struct Pending { id: Option<String>, tx: oneshot::Sender<Res<Value>> }

struct State {
    config: Config,
    gen: u64, // one per connection attempt (and per reconfiguration): tasks of an older one stay silent
    conn: Option<mpsc::UnboundedSender<Message>>,
    close: Option<oneshot::Sender<()>>,
    pending: HashMap<String, Pending>,
    tasks: JoinSet<()>,
    backoff: Duration,
    error: Option<Failure>,
    server: Option<Server>, // the connected server's description, once probed
}

impl State {
    fn snapshot(&self, link: &Link) -> Value { json!({"enabled": self.config.enabled, "url": self.config.url, "link": link}) }

    fn retire(&mut self, error: &Failure) {
        self.tasks = JoinSet::new(); // abort pending handshakes, retries and metadata probes
        self.close = None; // wake the socket task to send Close, even if a write is blocked
        self.conn = None;
        self.server = None;
        for (_, query) in self.pending.drain() { let _ = query.tx.send(Err(error.clone())); }
    }
}

pub struct Remote {
    state: Mutex<State>,
    link: watch::Sender<Link>,
    ids: AtomicU64,
    tag: String, // wire ids are unique to this app run: a server shared with other clients cannot cross answers
    emit: Emit,
    log: Log,
    t: Timings,
    trust: Trust,
}

/// Desktop TLS tests can supply their fixture CA to both the WebSocket and HTTP clients.
#[derive(Default)]
struct Trust {
    #[cfg(all(test, desktop))]
    root: Option<rustls::pki_types::CertificateDer<'static>>,
}

// A message may batch several KataGo replies with ownership and policy arrays.
const MAX_MESSAGE: usize = 4 * 1024 * 1024;
const MAX_TEXT: usize = 300;

/// Bound diagnostic and display text without splitting a UTF-8 character.
fn short(s: &str) -> &str { let mut n = s.len().min(MAX_TEXT); while !s.is_char_boundary(n) { n -= 1 } &s[..n] }

/// What lib.rs runs locally after a remote failure; everything else is an error that the local engine would give too.
fn falls_back(e: &Failure) -> bool { !matches!(e.code, "bad_query" | "query_pending" | "katago_error") }

impl Remote {
    /// `emit(event, payload)` forwards "engine-remote" (Link) and "engine-partial" (like the local engine).
    pub fn new(config: Config, t: Timings, emit: impl Fn(&str, Value) + Send + Sync + 'static, log: impl Fn(String) + Send + Sync + 'static) -> Arc<Self> {
        let link = if config.enabled { Link::Connecting { url: config.url.clone() } } else { Link::Off };
        let tag = getrandom::u64().unwrap_or_else(|_| {
            std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_nanos() as u64
        });
        Arc::new(Self {
            state: Mutex::new(State {
                config, gen: 0, conn: None, close: None, pending: HashMap::new(), tasks: JoinSet::new(),
                backoff: t.backoff, error: None, server: None,
            }),
            link: watch::channel(link).0, ids: AtomicU64::new(0),
            tag: format!("masame-{tag:x}"), emit: Box::new(emit), log: Box::new(log), t, trust: Trust::default(),
        })
    }

    fn state(&self) -> MutexGuard<'_, State> { self.state.lock().unwrap_or_else(PoisonError::into_inner) }
    fn log(&self, msg: impl std::fmt::Display) {
        let line = msg.to_string();
        (self.log)(format!("remote: {}", short(&line).replace(char::is_control, " ")));
    }

    pub fn snapshot(&self) -> Value {
        let s = self.state();
        s.snapshot(&self.link.borrow())
    }
    pub fn enabled(&self) -> bool { self.state().config.enabled }
    #[cfg(all(test, desktop))]
    fn link(&self) -> Link { self.link.borrow().clone() }

    /// Under the state lock, so links are published in the order of the state changes.
    fn set_link(&self, s: &State, l: Link) {
        (self.emit)("engine-remote", s.snapshot(&l));
        self.link.send_replace(l);
    }

    /// A saved setting: the old connection (if any) closes and its queries go local; when enabled, a new attempt starts
    /// at once with a fresh backoff, and queries wait for it.
    pub fn configure(self: &Arc<Self>, config: Config) {
        let mut s = self.state();
        s.gen += 1;
        s.retire(&Failure::new("remote_off"));
        s.backoff = self.t.backoff;
        s.error = None;
        s.config = config;
        self.log(if s.config.enabled { "configured: on" } else { "configured: off" });
        if s.config.enabled { self.spawn_connect(&mut s) } else { self.set_link(&s, Link::Off) }
    }

    fn spawn_connect(self: &Arc<Self>, s: &mut State) {
        s.gen += 1;
        let (gen, url) = (s.gen, s.config.url.clone());
        self.set_link(s, Link::Connecting { url: url.clone() });
        self.log("connecting");
        let me = self.clone();
        s.tasks = JoinSet::new();
        s.tasks.spawn(async move {
            let r = match tokio::time::timeout(me.t.connect, open(&url, &me.trust)).await {
                Ok(r) => r,
                Err(_) => Err(Failure::with("remote_unreachable", "timed out")),
            };
            me.opened(gen, r);
        });
    }

    fn opened(self: &Arc<Self>, gen: u64, r: Res<(Socket, SocketAddr)>) {
        let mut s = self.state();
        if s.gen != gen { return } // reconfigured meanwhile: the socket (if any) is dropped, closing it
        let url = s.config.url.clone();
        match r {
            Ok((mut ws, peer)) => {
                let (tx, rx) = mpsc::unbounded_channel();
                s.conn = Some(tx);
                s.error = None;
                s.server = None;
                let weak = Arc::downgrade(self);
                let timings = self.t;
                let (close, closing) = oneshot::channel();
                s.close = Some(close);
                tokio::spawn(async move {
                    let error = tokio::select! {
                        biased;
                        _ = closing => Failure::new("remote_off"),
                        e = Self::run(&weak, gen, &mut ws, rx, timings) => e,
                    };
                    if error.code == "remote_off" {
                        let _ = tokio::time::timeout(timings.ping, ws.close(None)).await;
                        return
                    }
                    if let Some(me) = weak.upgrade() { me.lost(gen, error) }
                });
                // Queries may use the socket immediately. Announce recovery once the peer responds.
                self.link.send_modify(|_| {});
                let me = self.clone();
                s.tasks.spawn(async move { me.probe(gen, url, peer).await });
            }
            Err(e) => self.retry(&mut s, e),
        }
    }

    // Retry even while the local engine is answering or no queries are being sent.
    fn retry(self: &Arc<Self>, s: &mut State, error: Failure) {
        let delay = s.backoff;
        s.backoff = (delay * 2).min(self.t.backoff_max);
        s.error = Some(error.clone());
        self.log(format_args!("{error}; next try in {}", secs(delay)));
        self.set_link(s, Link::Fallback { url: s.config.url.clone(), error });
        let gen = s.gen;
        let weak = Arc::downgrade(self);
        s.tasks.spawn(async move {
            tokio::time::sleep(delay).await;
            if let Some(me) = weak.upgrade() {
                let mut s = me.state();
                if s.gen == gen { me.spawn_connect(&mut s) }
            }
        });
    }

    fn lost(self: &Arc<Self>, gen: u64, error: Failure) {
        let mut s = self.state();
        if s.gen != gen || s.conn.is_none() { return }
        s.retire(&error);
        self.retry(&mut s, error);
    }

    async fn run(weak: &Weak<Self>, gen: u64, ws: &mut Socket, mut rx: mpsc::UnboundedReceiver<Message>, timings: Timings) -> Failure {
        let opened = Instant::now();
        let mut last_rx = opened;
        let mut tick = tokio::time::interval(timings.ping);
        tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            let outgoing = tokio::select! {
                frame = ws.next() => {
                    let message = match frame {
                        Some(Ok(m)) => m,
                        Some(Err(e)) => return Failure::with("remote_lost", e),
                        None => return Failure::with("remote_lost", "closed"),
                    };
                    if let Message::Close(frame) = message {
                        let reason = frame.map_or_else(|| "closed by the server".into(), |f| f.to_string());
                        let _ = tokio::time::timeout(timings.ping, ws.flush()).await; // acknowledge the peer's Close
                        return Failure::with("remote_lost", reason)
                    }
                    let Some(me) = weak.upgrade() else { return Failure::new("remote_off") };
                    let mut s = me.state();
                    if s.gen != gen { return Failure::new("remote_off") }
                    last_rx = Instant::now();
                    match message {
                        Message::Text(t) => t.lines().for_each(|line| me.route(&mut s, line)),
                        Message::Binary(b) => String::from_utf8_lossy(&b).lines().for_each(|line| me.route(&mut s, line)),
                        Message::Pong(_) => me.confirm(&mut s),
                        _ => {} // tungstenite handles control frames
                    }
                    continue
                }
                msg = rx.recv() => match msg {
                    Some(m) => m,
                    None => return Failure::new("remote_off"),
                },
                _ = tick.tick() => {
                    let Some(me) = weak.upgrade() else { return Failure::new("remote_off") };
                    let mut s = me.state();
                    if s.gen != gen { return Failure::new("remote_off") }
                    if last_rx.elapsed() >= timings.silence { return Failure::with("remote_timeout", "silent") }
                    if last_rx > opened && opened.elapsed() >= s.backoff {
                        s.backoff = timings.backoff;
                        me.confirm(&mut s);
                    }
                    Message::Ping(Default::default())
                }
            };
            match tokio::time::timeout(timings.silence, ws.send(outgoing)).await {
                Ok(Ok(())) => {}
                Ok(Err(e)) => return Failure::with("remote_lost", e),
                Err(_) => return Failure::with("remote_timeout", "write"),
            }
        }
    }

    fn confirm(&self, s: &mut State) {
        if matches!(*self.link.borrow(), Link::Connecting { .. }) {
            self.log("connected");
            self.set_link(s, Link::Connected { url: s.config.url.clone(), server: s.server.clone() });
        }
    }

    async fn probe(&self, gen: u64, url: String, peer: SocketAddr) {
        let mut server = tokio::time::timeout(self.t.connect, health(&url, peer, &self.trust)).await.ok().flatten()
            .as_ref().map(server_from_health).unwrap_or_default();
        if server == Server::default() {
            let (models, version) = tokio::join!(self.action(gen, "query_models"), self.action(gen, "query_version"));
            server = server_from_katago(models.ok().as_ref(), version.ok().as_ref());
        }
        self.log(format_args!("server: {server}"));
        // An analysis may already have discovered that the human model is unavailable.
        self.set_server(gen, |known| Server { human: known.human.or(server.human), ..server });
    }

    /// Updates the description of generation `gen`'s server (while it is the connected one) and publishes it.
    fn set_server(&self, gen: u64, f: impl FnOnce(Server) -> Server) {
        let mut s = self.state();
        if s.gen != gen || s.conn.is_none() { return }
        let next = f(s.server.clone().unwrap_or_default());
        if s.server.as_ref() == Some(&next) { return }
        s.server = Some(next);
        if matches!(*self.link.borrow(), Link::Connected { .. }) {
            self.set_link(&s, Link::Connected { url: s.config.url.clone(), server: s.server.clone() });
        }
    }

    fn human(&self, gen: u64) -> Option<bool> { let s = self.state(); s.server.as_ref().filter(|_| s.gen == gen).and_then(|sv| sv.human) }

    /// Engine output is untrusted text: only JSON objects answering one of our pending ids are used.
    fn route(&self, s: &mut State, line: &str) {
        let line = line.trim();
        if line.is_empty() { return }
        let Ok(mut v) = serde_json::from_str::<Value>(line) else { return self.log("unreadable response") };
        let Some(wire) = v["id"].as_str().filter(|id| s.pending.contains_key(*id)).map(String::from) else { return };
        self.confirm(s);
        if v.get("isDuringSearch") == Some(&Value::Bool(true)) {
            if let Some(id) = &s.pending[&wire].id { v["id"] = json!(id) }
            return (self.emit)("engine-partial", v);
        }
        if let Some(warning) = v["warning"].as_str() {
            self.log(format_args!("{wire}: {}", short(warning)));
            if !["moveInfos", "rootInfo", "error", "isDuringSearch", "action", "noResults"].iter().any(|k| v.get(k).is_some()) { return }
        }
        let q = s.pending.remove(&wire).unwrap();
        if let Some(id) = q.id { v["id"] = json!(id) }
        let r = match v.get("error").and_then(Value::as_str).map(short) {
            Some(e) if e.contains("no human model was specified") => Err(Failure::with("remote_incomplete", "no human SL model")),
            // KataGo identifies rejected input by field. Some bridges send just the illegal-move message.
            Some(e) if v["field"].is_string() || e.to_ascii_lowercase().contains("illegal move") => Err(Failure::with("katago_error", e)),
            Some(e) => Err(Failure::with("remote_refused", e)),
            None => Ok(v),
        };
        let _ = q.tx.send(r);
    }

    /// Wait for the initial handshake, but let queries fall back immediately during retries.
    async fn connection(self: &Arc<Self>) -> Res<u64> {
        let mut link = self.link.subscribe();
        loop {
            {
                let mut s = self.state();
                if !s.config.enabled { return Err(Failure::new("remote_off")) }
                if s.conn.is_some() { return Ok(s.gen) }
                if let Some(error) = &s.error { return Err(error.clone()) }
                if s.tasks.is_empty() { self.spawn_connect(&mut s) }
                link.borrow_and_update();
            }
            if link.changed().await.is_err() { return Err(Failure::new("remote_off")) }
        }
    }

    /// Connects (or waits for the first attempt) without a query: true when the remote is up. For the early start.
    pub async fn connect(self: &Arc<Self>) -> bool { self.connection().await.is_ok() }

    fn wire_id(&self) -> String { format!("{}-{}", self.tag, self.ids.fetch_add(1, Ordering::Relaxed)) }

    /// Preserve the original query for local KataGo if the remote cannot answer it.
    pub async fn analyze_or_local(self: &Arc<Self>, query: Value, local: impl AsyncFnOnce(Value) -> Res<Value>) -> Res<Value> {
        let remote = self.enabled();
        if remote {
            match self.analyze(&query).await {
                Ok(v) => return Ok(v),
                Err(e) if !falls_back(&e) => return Err(e),
                Err(_) => {}
            }
        }
        local(query).await.map_err(|e| {
            if remote && e.code == "no_analysis_net" { Failure::new("remote_no_local") } else { e }
        })
    }

    /// Send one analysis query, preserving the caller’s valid id in replies and partial reports.
    /// A query that needs the human SL model goes local at once when the server is known to have none.
    async fn analyze(self: &Arc<Self>, query: &Value) -> Res<Value> {
        let id = query.get("id").and_then(Value::as_str).filter(|id| crate::engine::valid_id(id)).map(String::from);
        let wire = self.wire_id();
        let msg = to_wire(query, &wire)?;
        let gen = self.connection().await?;
        let human = needs_human(query);
        if human && self.human(gen) == Some(false) { return Err(Failure::with("remote_incomplete", "no human SL model")) }
        let r = self.exchange(gen, &wire, id, msg).await.and_then(|v| complete(query, v));
        if let Err(e) = &r {
            self.log(format_args!("{wire}: {e}"));
            if human && e.code == "remote_incomplete" && matches!(e.detail.as_deref(), Some("no human SL model" | "missing humanPolicy")) {
                self.set_server(gen, |sv| Server { human: Some(false), ..sv });
            }
        }
        r
    }

    /// An action (query_models, query_version) on generation `gen`'s connection.
    async fn action(&self, gen: u64, name: &str) -> Res<Value> {
        let wire = self.wire_id();
        self.exchange(gen, &wire, None, json!({"id": wire, "action": name})).await
    }

    /// Sends `msg` (whose id is `wire`) and waits for its answer, which gets the caller's `id` back.
    async fn exchange(&self, gen: u64, wire: &str, id: Option<String>, msg: Value) -> Res<Value> {
        let (tx, rx) = oneshot::channel();
        {
            let mut s = self.state();
            let socket = s.conn.as_ref().filter(|_| s.gen == gen).ok_or_else(|| Failure::with("remote_lost", "closed"))?;
            if id.is_some() && s.pending.values().any(|q| q.id == id) { return Err(Failure::new("query_pending")) }
            socket.send(Message::text(msg.to_string())).map_err(|_| Failure::with("remote_lost", "closed"))?;
            s.pending.insert(wire.into(), Pending { id, tx });
        }
        let _request = Request { remote: self, wire, analysis: msg.get("action").is_none() };
        tokio::time::timeout(self.t.query, rx).await.map_err(|_| Failure::with("remote_timeout", "query"))?
            .map_err(|_| Failure::with("remote_lost", "closed"))?
    }
}

/// A cancelled or timed-out analysis must stop on the server and release its pending reply slot.
struct Request<'a> { remote: &'a Remote, wire: &'a str, analysis: bool }

impl Drop for Request<'_> {
    fn drop(&mut self) {
        let mut state = self.remote.state();
        if state.pending.remove(self.wire).is_some() && self.analysis {
            if let Some(tx) = &state.conn {
                let stop = json!({"id": format!("{}-stop", self.wire), "action": "terminate", "terminateId": self.wire});
                let _ = tx.send(Message::text(stop.to_string()));
            }
        }
    }
}

/// The query as sent to the remote: our wire id, winrates from Black's side as the bundled config has them (KaTrain
/// forces the same), and the bundled default visits when the query gives none. Actions are not analysis queries.
fn to_wire(query: &Value, wire: &str) -> Res<Value> {
    let bad = || Failure::new("bad_query");
    let mut q = query.clone();
    let obj = q.as_object_mut().ok_or_else(bad)?;
    if obj.contains_key("action") { return Err(bad()) }
    obj.insert("id".into(), json!(wire));
    obj.entry("maxVisits").or_insert(json!(DEFAULT_VISITS));
    let o = obj.entry("overrideSettings").or_insert(json!({}));
    let o = o.as_object_mut().ok_or_else(bad)?;
    o.insert("reportAnalysisWinratesAs".into(), json!("BLACK"));
    Ok(q)
}

/// A query that runs with a human SL profile: it needs the human SL model on the server.
fn needs_human(query: &Value) -> bool { query.pointer("/overrideSettings/humanSLProfile").is_some_and(Value::is_string) }

/// A server without what the query relies on (e.g. no human SL model) still answers; such an answer is not used.
fn complete(query: &Value, v: Value) -> Res<Value> {
    let incomplete = |field| Failure::with("remote_incomplete", field);
    let root = &v["rootInfo"];
    if !root["winrate"].is_number() || !root["scoreLead"].is_number() || !v["moveInfos"].is_array() {
        return Err(incomplete("analysis"));
    }
    let size = |k: &str| query[k].as_u64().unwrap_or(19);
    let area = size("boardXSize").checked_mul(size("boardYSize"));
    for (field, requested, extra) in [
        ("ownership", query["includeOwnership"] == true, 0),
        ("humanPolicy", query["includePolicy"] == true && needs_human(query), 1),
    ] {
        if !requested { continue }
        if field == "humanPolicy" && v.get(field).is_none() { return Err(incomplete("missing humanPolicy")) }
        let len = area.and_then(|n| n.checked_add(extra));
        if !v[field].as_array().is_some_and(|a| Some(a.len() as u64) == len && a.iter().all(Value::is_number)) {
            return Err(incomplete(field));
        }
    }
    Ok(v)
}

/// The byte stream under the WebSocket and /health: TCP for ws://, TLS over TCP for wss://.
trait Io: tokio::io::AsyncRead + tokio::io::AsyncWrite + Unpin + Send {}
impl<T: tokio::io::AsyncRead + tokio::io::AsyncWrite + Unpin + Send> Io for T {}
type Socket = tokio_tungstenite::WebSocketStream<Box<dyn Io>>;

/// Open the WebSocket with the platform's usual certificate checks.
async fn open(address: &str, trust: &Trust) -> Res<(Socket, SocketAddr)> {
    let url = parse_url(address)?;
    let host = url.host_str().unwrap().trim_matches(['[', ']']);
    let tcp = connect_tcp(host, url.port_or_known_default().unwrap()).await.map_err(|e| Failure::with("remote_unreachable", e))?;
    let peer = tcp.peer_addr().map_err(|e| Failure::with("remote_unreachable", e))?;
    let _ = tcp.set_nodelay(true);
    let io: Box<dyn Io> = if url.scheme() == "wss" { tls::connect(tcp, host, trust).await? } else { Box::new(tcp) };
    let config = WebSocketConfig::default().max_message_size(Some(MAX_MESSAGE)).max_frame_size(Some(MAX_MESSAGE));
    tokio_tungstenite::client_async_with_config(url.as_str(), io, Some(config)).await.map(|(ws, _)| (ws, peer)).map_err(|e| Failure::with("remote_unreachable", e))
}

/// Query the same peer as the WebSocket, even when the hostname resolves to several backends.
async fn health(address: &str, peer: SocketAddr, _trust: &Trust) -> Option<Value> {
    let mut url = parse_url(address).ok()?;
    url.set_scheme(if url.scheme() == "wss" { "https" } else { "http" }).ok()?;
    url.set_path("/health");
    url.set_query(None);
    let host = url.host_str()?.trim_matches(['[', ']']);
    let builder = crate::networks::builder().no_proxy().resolve(host, peer);
    #[cfg(all(test, desktop))]
    let builder = builder.tls_certs_merge(_trust.root.iter().map(|der| reqwest::Certificate::from_der(der).unwrap()));
    let response = builder.build().ok()?.get(url).send().await.ok()?;
    if response.status() != reqwest::StatusCode::OK { return None }
    let body = crate::networks::capped(response, 64 * 1024).await.ok()??;
    serde_json::from_slice::<Value>(&body).ok().filter(Value::is_object)
}

/// wss:// with the stack reqwest uses on these platforms: rustls, the operating system's certificate checks
/// (rustls-platform-verifier) and aws-lc-rs. No pinning: a server needs a certificate the system trusts.
#[cfg(not(target_os = "ios"))]
mod tls {
    use super::{Failure, Io, Res, Trust};
    use std::sync::Arc;
    use tokio::net::TcpStream;

    pub async fn connect(tcp: TcpStream, host: &str, trust: &Trust) -> Res<Box<dyn Io>> {
        let name = rustls::pki_types::ServerName::try_from(host.to_string()).map_err(|e| Failure::with("remote_url_invalid", e))?;
        let tls = tokio_rustls::TlsConnector::from(config(trust)?).connect(name, tcp).await.map_err(failure)?;
        Ok(Box::new(tls))
    }

    fn config(_trust: &Trust) -> Res<Arc<rustls::ClientConfig>> {
        let provider = Arc::new(rustls::crypto::aws_lc_rs::default_provider());
        let builder = rustls::ClientConfig::builder_with_provider(provider.clone())
            .with_safe_default_protocol_versions().map_err(|e| Failure::with("remote_tls", e))?;
        #[cfg(all(test, desktop))]
        if let Some(root) = &_trust.root {
            // The platform verifier, also trusting the test CA (what an enterprise root added to the system does).
            let v = rustls_platform_verifier::Verifier::new_with_extra_roots([root.clone()], provider).map_err(|e| Failure::with("remote_tls", e))?;
            return Ok(Arc::new(builder.dangerous().with_custom_certificate_verifier(Arc::new(v)).with_no_client_auth()));
        }
        use rustls_platform_verifier::BuilderVerifierExt;
        Ok(Arc::new(builder.with_platform_verifier().map_err(|e| Failure::with("remote_tls", e))?.with_no_client_auth()))
    }

    /// A certificate the system does not accept (unknown or self-signed issuer, expired, for another name) has its own
    /// code, so the UI can say what to do about it.
    pub fn failure(e: std::io::Error) -> Failure {
        let cert = e.get_ref().and_then(|i| i.downcast_ref::<rustls::Error>()).is_some_and(|r| matches!(r, rustls::Error::InvalidCertificate(_)));
        Failure::with(if cert { "remote_tls_cert" } else { "remote_tls" }, e)
    }
}

/// wss:// on iOS: Apple's TLS (Security framework) through native-tls, as reqwest there, with the system's trust.
#[cfg(target_os = "ios")]
mod tls {
    use super::{Failure, Io, Res, Trust};
    use tokio::net::TcpStream;

    pub async fn connect(tcp: TcpStream, host: &str, _trust: &Trust) -> Res<Box<dyn Io>> {
        let c = native_tls::TlsConnector::new().map_err(|e| Failure::with("remote_tls", e))?;
        let tls = tokio_native_tls::TlsConnector::from(c).connect(host, tcp).await.map_err(|e| {
            let m = e.to_string();
            Failure::with(if m.to_ascii_lowercase().contains("certificate") { "remote_tls_cert" } else { "remote_tls" }, m)
        })?;
        Ok(Box::new(tls))
    }
}

/// From /health: { model, backend, fingerprint: { katago_version: "KataGo v1.18.2\n…", models: { model, human-model } } }.
fn server_from_health(h: &Value) -> Server {
    let text = |p: &str| h.pointer(p).and_then(Value::as_str).map(str::trim).filter(|x| !x.is_empty());
    let version = text("/fingerprint/katago_version")
        .and_then(|v| v.lines().next()).map(|l| l.trim().trim_start_matches("KataGo").trim().trim_start_matches('v'))
        .filter(|v| !v.is_empty()).map(|v| short(v).to_owned());
    let human = h.pointer("/fingerprint/models").and_then(Value::as_object).map(|m| m.contains_key("human-model"))
        .or_else(|| text("/model").filter(|m| m.to_ascii_lowercase().contains("human")).map(|_| true));
    Server { version, model: text("/model").map(|s| short(s).to_owned()), backend: text("/backend").map(|s| short(s).to_owned()), human }
}

/// From KataGo's query_models ({ models: [{ name, usesHumanSLProfile }] }) and query_version ({ version }).
fn server_from_katago(models: Option<&Value>, version: Option<&Value>) -> Server {
    let list = models.and_then(|m| m.get("models")).and_then(Value::as_array);
    let human = list.and_then(|l| {
        if l.iter().any(|m| m["usesHumanSLProfile"] == true) { Some(true) }
        else if !l.is_empty() && l.iter().all(|m| m["usesHumanSLProfile"] == false) { Some(false) }
        else { None }
    });
    let mut names = String::new();
    for m in list.into_iter().flatten().filter(|m| m["usesHumanSLProfile"] != true) {
        let Some(path) = m["name"].as_str() else { continue };
        let name = path.rsplit(['/', '\\']).next().unwrap_or("").trim_end_matches(".gz").trim_end_matches(".bin").trim_end_matches(".txt");
        if name.is_empty() { continue }
        if !names.is_empty() { names.push_str(", ") }
        names.push_str(short(name));
        if names.len() >= MAX_TEXT { break }
    }
    let model = (!names.is_empty()).then(|| {
        if human == Some(true) { names.push_str(" + Human SL") }
        short(&names).to_owned()
    });
    Server { version: version.and_then(|v| v["version"].as_str()).map(|v| short(v).to_owned()), model, backend: None, human }
}

/// On macOS, waiting for an unanswered mDNS AAAA lookup can cost seconds. Try IPv4 first,
/// then use the system's normal address list if the IPv4 lookup or connection fails.
async fn connect_tcp(host: &str, port: u16) -> std::io::Result<TcpStream> {
    #[cfg(unix)]
    if host.to_ascii_lowercase().trim_end_matches('.').ends_with(".local") {
        return connect_mdns(host, port).await;
    }
    TcpStream::connect((host, port)).await
}

#[cfg(unix)]
async fn connect_mdns(host: &str, port: u16) -> std::io::Result<TcpStream> {
    let h = host.to_string();
    let first = async {
        let addrs = tokio::task::spawn_blocking(move || lookup_v4(&h, port)).await.ok()?;
        TcpStream::connect(addrs.as_slice()).await.ok()
    };
    if let Ok(Some(tcp)) = tokio::time::timeout(Duration::from_secs(1), first).await { return Ok(tcp) }
    TcpStream::connect((host, port)).await
}

#[cfg(unix)]
fn lookup_v4(host: &str, port: u16) -> Vec<SocketAddr> {
    let Ok(name) = std::ffi::CString::new(host) else { return vec![] };
    let mut hints: libc::addrinfo = unsafe { std::mem::zeroed() };
    hints.ai_family = libc::AF_INET;
    hints.ai_socktype = libc::SOCK_STREAM;
    let mut res: *mut libc::addrinfo = std::ptr::null_mut();
    if unsafe { libc::getaddrinfo(name.as_ptr(), std::ptr::null(), &hints, &mut res) } != 0 { return vec![] }
    let mut out = vec![];
    let mut p = res;
    while !p.is_null() {
        let ai = unsafe { &*p };
        if ai.ai_family == libc::AF_INET && !ai.ai_addr.is_null() {
            let sin = unsafe { &*(ai.ai_addr as *const libc::sockaddr_in) };
            out.push(SocketAddr::from((std::net::Ipv4Addr::from(u32::from_be(sin.sin_addr.s_addr)), port)));
        }
        p = ai.ai_next;
    }
    unsafe { libc::freeaddrinfo(res) };
    out
}

#[cfg(all(test, desktop))]
mod tests {
    use super::*;
    use tokio::net::TcpListener;

    const TEST_TIMEOUT: Duration = Duration::from_secs(5);

    async fn wait_until(condition: impl Fn() -> bool) {
        tokio::time::timeout(TEST_TIMEOUT, async {
            while !condition() { tokio::time::sleep(Duration::from_millis(20)).await }
        }).await.expect("timed out waiting for the remote test condition");
    }

    fn fast() -> Timings {
        Timings { connect: Duration::from_secs(2), query: Duration::from_secs(3), backoff: Duration::from_millis(300), backoff_max: Duration::from_secs(1), ping: Duration::from_millis(100), silence: Duration::from_millis(600) }
    }

    type Events = Arc<Mutex<Vec<(String, Value)>>>;
    fn remote(url: &str, t: Timings) -> (Arc<Remote>, Events) {
        let ev: Events = Default::default();
        let e = ev.clone();
        let r = Remote::new(Config { enabled: true, url: url.into() }, t, move |k, v| e.lock().unwrap().push((k.into(), v)), |m| eprintln!("{m}"));
        (r, ev)
    }
    /// The link states published, a repeated one (connected, then connected with the server's description) once.
    fn links(ev: &Events) -> Vec<String> {
        let mut v: Vec<String> = ev.lock().unwrap().iter().filter(|(k, _)| k == "engine-remote").map(|(_, v)| v["link"]["state"].as_str().unwrap().to_string()).collect();
        v.dedup();
        v
    }

    /// How the fake server behaves for each query frame it receives.
    #[derive(Clone, Copy, PartialEq)]
    enum Mode { Answer, Silent, DropFirstQuery, NoHuman, Slow, OldKataGo, HangingHealth, BadFinal, OnlyPartial, Reorder, Refused, MissingModel, Oversize }

    /// A KataGo-like WebSocket server: answers each query with a partial and a final result (both in one frame, as
    /// newline-separated lines, to cover that case), and records the queries it received.
    async fn server(mode: Mode) -> (String, Arc<Mutex<Vec<Value>>>, tokio::task::JoinHandle<()>) { serve(mode, None).await }

    /// The same over TLS when given an acceptor (then at wss://localhost:<port>).
    async fn serve(mode: Mode, tls: Option<tokio_rustls::TlsAcceptor>) -> (String, Arc<Mutex<Vec<Value>>>, tokio::task::JoinHandle<()>) {
        // Listen on the same address family the client resolves for the certificate's hostname.
        let l = TcpListener::bind(if tls.is_some() { "localhost:0" } else { "127.0.0.1:0" }).await.unwrap();
        let url = match tls { Some(_) => format!("wss://localhost:{}", l.local_addr().unwrap().port()), None => format!("ws://{}", l.local_addr().unwrap()) };
        let seen: Arc<Mutex<Vec<Value>>> = Default::default();
        let s = seen.clone();
        let h = tokio::spawn(async move {
            loop {
                let Ok((tcp, _)) = l.accept().await else { return };
                let (s, tls) = (s.clone(), tls.clone());
                tokio::spawn(async move {
                    if matches!(mode, Mode::HangingHealth | Mode::OldKataGo) && tls.is_none() {
                        let mut head = [0u8; 11];
                        if tcp.peek(&mut head).await.is_ok() && &head == b"GET /health" {
                            if mode == Mode::HangingHealth { return std::future::pending::<()>().await }
                            use tokio::io::AsyncWriteExt;
                            let mut tcp = tcp;
                            let _ = tcp.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 15\r\n\r\n{\"status\":\"ok\"}").await;
                            return;
                        }
                    }
                    let io: Box<dyn Io> = match tls {
                        Some(a) => match a.accept(tcp).await { Ok(t) => Box::new(t), Err(_) => return }, // e.g. an untrusting client
                        None => Box::new(tcp),
                    };
                    let Ok(ws) = tokio_tungstenite::accept_async(io).await else { return }; // e.g. GET /health
                    let (sink, mut ws) = ws.split();
                    let sink = Arc::new(tokio::sync::Mutex::new(sink));
                    let mut held = None;
                    while let Some(Ok(m)) = ws.next().await { // reading also answers pings
                        let Message::Text(t) = m else { continue };
                        let q: Value = serde_json::from_str(t.as_str()).unwrap();
                        let id = q["id"].clone();
                        let reply = |v: Value| { let sink = sink.clone(); async move { sink.lock().await.send(Message::text(v.to_string())).await } };
                        match q["action"].as_str() {
                            Some("terminate") => { let _ = reply(json!({"id": id, "action": "terminate"})).await; continue }
                            Some("query_models") if mode == Mode::OldKataGo => { let _ = reply(json!({"id": id, "error": "Unknown action"})).await; continue }
                            Some("query_models") => {
                                let human = mode != Mode::NoHuman;
                                let mut models = vec![json!({"name": "/srv/kata1-b18c384nbt-s9996.bin.gz", "usesHumanSLProfile": false})];
                                if human { models.push(json!({"name": "/srv/b18c384nbt-humanv0.bin.gz", "usesHumanSLProfile": true})) }
                                let _ = reply(json!({"id": id, "action": "query_models", "models": models})).await;
                                continue;
                            }
                            Some("query_version") => { let _ = reply(json!({"id": id, "version": "1.18.2"})).await; continue }
                            _ => {}
                        }
                        let first = {
                            let mut seen = s.lock().unwrap();
                            seen.push(q.clone());
                            seen.len() == 1
                        };
                        if q.pointer("/overrideSettings/humanSLProfile") == Some(&json!("invalid")) {
                            let _ = reply(json!({"id": id, "field": "overrideSettings", "error": "unknown humanSLProfile"})).await;
                            continue;
                        }
                        if q["moves"] == json!([["B", "D4"], ["W", "D4"]]) {
                            let _ = reply(json!({"id": id, "field": "moves", "error": "Illegal move on turn 2"})).await;
                            continue;
                        }
                        match mode {
                            Mode::Oversize => { let _ = sink.lock().await.send(Message::text("x".repeat(MAX_MESSAGE + 1))).await; continue }
                            Mode::Refused => { let _ = reply(json!({"id": id, "error": "engine unavailable"})).await; continue }
                            Mode::MissingModel => { let _ = reply(json!({"id": id, "field": "overrideSettings", "error": "no human model was specified"})).await; continue }
                            Mode::Silent => return std::future::pending::<()>().await, // holds the socket, reads nothing: no pongs either
                            Mode::DropFirstQuery if first => return, // the socket closes without an answer
                            Mode::BadFinal if first => { let _ = reply(json!({"id": id, "noResults": true})).await; continue }
                            Mode::OnlyPartial if first => { let _ = reply(json!({"id": id, "isDuringSearch": true})).await; continue }
                            _ => {}
                        }
                        let mut fin = json!({"id": id, "isDuringSearch": false, "turnNumber": 0, "rootInfo": {"winrate": 0.4, "scoreLead": -1.5, "visits": 10}, "moveInfos": [{"move": "D4", "order": 0, "visits": 10, "scoreLead": -1.5, "pv": ["D4"]}]});
                        let area = q["boardXSize"].as_u64().unwrap_or(19) * q["boardYSize"].as_u64().unwrap_or(19);
                        if q["includeOwnership"] == true { fin["ownership"] = json!(vec![0.0; area as usize]) }
                        if q["includePolicy"] == true && !matches!(mode, Mode::NoHuman | Mode::OldKataGo | Mode::HangingHealth) { fin["humanPolicy"] = json!(vec![0.1; area as usize + 1]) }
                        let partial = json!({"id": id, "isDuringSearch": true, "rootInfo": {"winrate": 0.5, "scoreLead": 0.0, "visits": 1}, "moveInfos": []});
                        let warning = json!({"id": id, "warning": "unused field", "field": "x"});
                        let frame = Message::text(format!("{warning}\n{partial}\n{fin}\n"));
                        if mode == Mode::Reorder {
                            // Hold the first reply until after the second, and include an unrelated partial.
                            if let Some(earlier) = held.take() {
                                let _ = reply(json!({"id": "another-client", "isDuringSearch": true})).await;
                                let mut sink = sink.lock().await;
                                let _ = sink.send(frame).await;
                                let _ = sink.send(earlier).await;
                            } else { held = Some(frame) }
                            continue;
                        }
                        let sink = sink.clone();
                        // Slow: a KataGo that is still loading its model (cold start), the socket alive meanwhile
                        let wait = if mode == Mode::Slow { Duration::from_millis(1200) } else { Duration::ZERO };
                        tokio::spawn(async move { tokio::time::sleep(wait).await; let _ = sink.lock().await.send(frame).await; });
                    }
                });
            }
        });
        (url, seen, h)
    }

    #[test]
    fn settings_round_trip_and_defaults() {
        let none = Config { enabled: false, url: String::new() };
        assert_eq!(Config::from_settings(&json!({})), none, "off by default, no server");
        for bad in [json!({"remoteEngine": {"enabled": true}}), json!({"remoteEngine": 3}), json!({"remoteEngine": {"enabled": "yes", "url": 4}}), json!({"remoteEngine": {"url": "  "}})] {
            assert_eq!(Config::from_settings(&bad), none);
        }
        let c = Config { enabled: true, url: "ws://katago-server.local:9000".into() };
        let mut settings = json!({"engineVariant": "opencl"});
        settings["remoteEngine"] = c.to_value();
        let bytes = serde_json::to_vec(&settings).unwrap();
        assert_eq!(Config::from_settings(&serde_json::from_slice(&bytes).unwrap()), c);
    }

    #[test]
    fn urls() {
        for ok in ["ws://katago-server.local:8050", "ws://192.0.2.10:8050", "WS://host", " ws://[::1]:8050/ ", "wss://katago.example.org", "WSS://host:8443/ws"] {
            assert!(parse_url(ok).is_ok(), "{ok}")
        }
        for bad in ["", "http://host", "https://host", "host:8050", "ws://", "wss://", "ws:// :8050", "ééé", "ws://host:65536", "ws://host/#section", "ws://user:pass@host"] {
            assert_eq!(parse_url(bad).unwrap_err().code, "remote_url_invalid", "{bad}")
        }
    }

    #[test]
    fn queries_go_out_like_katrain_sends_them() {
        let q = json!({"id": "a1", "moves": [["B", "D4"]], "rules": "japanese", "komi": 6.5, "boardXSize": 19, "boardYSize": 19,
            "includePolicy": true, "overrideSettings": {"humanSLProfile": "rank_10k", "maxTime": 0.3}});
        let w = to_wire(&q, "masame-1-0").unwrap();
        assert_eq!(w["id"], "masame-1-0");
        assert_eq!(w["maxVisits"], 500, "the bundled config's default");
        assert_eq!(w["overrideSettings"], json!({"humanSLProfile": "rank_10k", "maxTime": 0.3, "reportAnalysisWinratesAs": "BLACK"}));
        assert_eq!(w["moves"], q["moves"]);
        let w = to_wire(&json!({"maxVisits": 80, "overrideSettings": {"reportAnalysisWinratesAs": "SIDETOMOVE"}}), "x").unwrap();
        assert_eq!((w["maxVisits"].clone(), w["overrideSettings"]["reportAnalysisWinratesAs"].clone()), (json!(80), json!("BLACK")));
        for bad in [json!([]), json!({"action": "terminate_all"}), json!({"overrideSettings": 3})] { assert_eq!(to_wire(&bad, "x").unwrap_err().code, "bad_query") }
    }

    #[test]
    fn incomplete_answers_are_refused() {
        let bot = json!({"boardXSize": 1, "boardYSize": 2, "includePolicy": true, "includeOwnership": true, "overrideSettings": {"humanSLProfile": "rank_5k"}});
        let good = json!({"rootInfo": {"winrate": 0.5, "scoreLead": 1}, "moveInfos": [], "ownership": [0,1], "humanPolicy": [0,1,0]});
        for (key, bad) in [("rootInfo", json!({})), ("moveInfos", Value::Null), ("ownership", json!([0])), ("humanPolicy", json!([0,"x",0]))] {
            let mut reply = good.clone();
            reply[key] = bad;
            assert!(falls_back(&complete(&bot, reply).unwrap_err()), "{key}");
        }
        assert!(complete(&bot, json!({"noResults": true})).is_err());
        assert_eq!(complete(&bot, good.clone()), Ok(good));
    }

    #[tokio::test]
    async fn answers_are_routed_back_by_id_with_partials_forwarded() {
        let (url, seen, _h) = server(Mode::Reorder).await;
        let (r, ev) = remote(&url, fast());
        assert!(r.connect().await);
        let mine = json!({"id": "mine", "moves": []});
        let other = json!({"id": "invalid id", "moves": [], "includeOwnership": true});
        let (a, b) = tokio::join!(r.analyze(&mine), r.analyze(&other));
        let (a, b) = (a.unwrap(), b.unwrap());
        assert_eq!(a["id"], "mine", "the caller's id comes back");
        assert_eq!(a["rootInfo"]["winrate"], 0.4);
        assert!(b["ownership"].is_array());
        assert!(crate::engine::valid_id(b["id"].as_str().unwrap()));
        let sent = seen.lock().unwrap().clone();
        assert_eq!(sent.len(), 2);
        assert!(sent.iter().all(|q| q["id"].as_str().unwrap().starts_with("masame-") && q["overrideSettings"]["reportAnalysisWinratesAs"] == "BLACK"));
        let partials: Vec<Value> = ev.lock().unwrap().iter().filter(|(k, _)| k == "engine-partial").map(|(_, v)| v.clone()).collect();
        assert_eq!(partials.len(), 2);
        assert!(partials.iter().any(|p| p["id"] == "mine"));
        assert_eq!(links(&ev), ["connecting", "connected"]);
    }

    #[tokio::test]
    async fn failed_remote_queries_run_locally_with_the_original_position_and_id() {
        let position = json!({"id": "review", "moves": [["B", "D4"]], "boardXSize": 9, "boardYSize": 9});
        for mode in [Mode::BadFinal, Mode::OnlyPartial, Mode::DropFirstQuery] {
            let (url, seen, _) = server(mode).await;
            let (r, events) = remote(&url, Timings { query: Duration::from_millis(200), ..fast() });
            let answer = r.analyze_or_local(position.clone(), async |received| {
                assert_eq!(received, position);
                Ok(json!({"local": true}))
            }).await.unwrap();
            assert_eq!(answer, json!({"local": true}));
            assert_eq!(seen.lock().unwrap().len(), 1);
            if mode == Mode::OnlyPartial {
                assert!(events.lock().unwrap().iter().any(|(ev, p)| ev == "engine-partial" && p["id"] == "review"));
            }
            if mode != Mode::DropFirstQuery {
                let next = r.analyze_or_local(position.clone(), async |_| panic!("healthy query should stay remote")).await.unwrap();
                assert_eq!(next["id"], "review");
            }
        }
    }

    #[tokio::test]
    async fn unreachable_server_falls_back_then_retries_after_the_backoff() {
        use futures_util::FutureExt;
        // A port that was just free: connection refused.
        let port = { let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap(); l.local_addr().unwrap().port() };
        let url = format!("ws://127.0.0.1:{port}");
        let (r, ev) = remote(&url, fast());
        let e = r.analyze(&json!({"moves": []})).await.unwrap_err();
        assert_eq!(e.code, "remote_unreachable");
        assert!(falls_back(&e));
        assert!(matches!(r.link(), Link::Fallback { .. }));
        // During the backoff the query goes local at once, without a new attempt.
        let cached = r.analyze(&json!({"moves": []})).now_or_never().expect("fall back without waiting for a retry");
        assert_eq!(cached.unwrap_err().code, "remote_unreachable");
        assert_eq!(links(&ev), ["connecting", "fallback"]);
        // The server comes up. The backoff expires without any query from the UI.
        let l = TcpListener::bind(("127.0.0.1", port)).await.unwrap();
        tokio::spawn(async move {
            let (tcp, _) = l.accept().await.unwrap();
            let mut ws = tokio_tungstenite::accept_async(tcp).await.unwrap();
            while let Some(Ok(m)) = ws.next().await {
                let Message::Text(t) = m else { continue };
                let id = serde_json::from_str::<Value>(t.as_str()).unwrap()["id"].clone();
                ws.send(Message::text(json!({"id": id, "rootInfo": {"winrate": 0.5, "scoreLead": 0}, "moveInfos": []}).to_string())).await.unwrap();
            }
        });
        let mut link = r.link.subscribe();
        tokio::time::timeout(fast().connect, link.wait_for(|l| matches!(l, Link::Connected { .. }))).await.unwrap().unwrap();
        assert!(r.analyze(&json!({"moves": []})).await.is_ok());
    }

    #[tokio::test]
    async fn short_lived_connections_back_off_even_if_the_peer_answers_a_ping() {
        let listener = TcpListener::bind((std::net::Ipv4Addr::LOCALHOST, 0)).await.unwrap();
        let url = format!("ws://{}", listener.local_addr().unwrap());
        let base = Duration::from_millis(50);
        let (r, events) = remote(&url, Timings { backoff: base, backoff_max: base * 4, ..fast() });
        let (times, mut attempts) = mpsc::unbounded_channel();
        tokio::spawn(async move {
            let mut count = 0;
            while let Ok((tcp, _)) = listener.accept().await {
                let Ok(mut ws) = tokio_tungstenite::accept_async(tcp).await else { continue }; // /health
                count += 1;
                times.send(Instant::now()).unwrap();
                if count < 5 {
                    if count % 2 == 0 {
                        // Every other short-lived peer answers exactly one ping before closing.
                        loop {
                            if matches!(ws.next().await.unwrap().unwrap(), Message::Ping(_)) { break }
                        }
                        ws.flush().await.unwrap(); // tungstenite queued the pong
                    }
                    ws.close(None).await.unwrap();
                    continue
                }
                while let Some(Ok(_)) = ws.next().await {} // answer pings
            }
        });
        let mut link = r.link.subscribe();
        r.configure(Config { enabled: true, url });
        tokio::time::timeout(TEST_TIMEOUT, async {
            let mut previous = attempts.recv().await.unwrap();
            for factor in [1, 2, 4, 4] {
                let next = attempts.recv().await.unwrap();
                assert!(next - previous >= base * factor, "retry after {:?}, expected at least {:?}", next - previous, base * factor);
                previous = next;
            }
            link.wait_for(|l| matches!(l, Link::Connected { .. })).await.unwrap();
        }).await.unwrap();
        wait_until(|| r.state().backoff == base).await;
        assert_eq!(links(&events), ["connecting", "fallback", "connecting", "connected", "fallback",
            "connecting", "fallback", "connecting", "connected", "fallback", "connecting", "connected"]);
    }

    #[tokio::test]
    async fn backoff_doubles_while_the_server_stays_down_and_resets_on_save() {
        let port = { let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap(); l.local_addr().unwrap().port() };
        let (r, _) = remote(&format!("ws://127.0.0.1:{port}"), fast());
        assert!(!r.connect().await);
        assert_eq!(r.state().backoff, Duration::from_millis(600));
        // A refused TCP connection can take seconds on Windows.
        wait_until(|| r.state().backoff == r.t.backoff_max).await;
        // Saving the setting again retries at once and waits for it.
        let (url, _seen, _h) = server(Mode::Answer).await;
        r.configure(Config { enabled: true, url });
        assert!(r.connect().await);
        assert_eq!(r.state().backoff, Duration::from_millis(300));
    }

    #[tokio::test]
    async fn a_drop_during_a_remote_only_bot_turn_can_retry_the_same_position() {
        let (url, seen, _) = server(Mode::DropFirstQuery).await;
        let (r, _) = remote(&url, fast());
        let position = json!({"moves": [["B", "D4"]], "includePolicy": true, "overrideSettings": {"humanSLProfile": "rank_5k"}});
        let error = r.analyze_or_local(position.clone(), async |_| Err(Failure::new("no_analysis_net"))).await.unwrap_err();
        assert_eq!(error.code, "remote_no_local");
        let mut link = r.link.subscribe();
        tokio::time::timeout(fast().connect, link.wait_for(|l| matches!(l, Link::Connected { .. }))).await.unwrap().unwrap();
        let answer = r.analyze_or_local(position, async |_| panic!("the remote has recovered")).await.unwrap();
        assert_eq!(answer["humanPolicy"].as_array().unwrap().len(), 362);
        let queries = seen.lock().unwrap();
        assert_eq!(queries.len(), 2);
        for key in ["moves", "includePolicy", "overrideSettings"] { assert_eq!(queries[0][key], queries[1][key]) }
    }

    #[tokio::test]
    async fn a_drop_mid_query_fails_it_for_the_local_engine() {
        let (url, _seen, _h) = server(Mode::DropFirstQuery).await;
        let (r, ev) = remote(&url, fast());
        assert!(r.connect().await);
        described(&r).await;
        let e = r.analyze(&json!({"moves": []})).await.unwrap_err();
        assert_eq!(e.code, "remote_lost");
        assert!(falls_back(&e));
        assert_eq!(links(&ev), ["connecting", "connected", "fallback"]);
        assert!(r.state().pending.is_empty());
        // Within the backoff the next query goes local at once.
        assert_eq!(r.analyze(&json!({"moves": []})).await.unwrap_err().code, "remote_lost");
    }

    #[tokio::test]
    async fn a_silent_server_is_dropped_by_the_keepalive() {
        let (url, _seen, _h) = server(Mode::Silent).await;
        let (r, ev) = remote(&url, Timings { query: Duration::from_secs(30), ..fast() });
        assert!(r.connect().await);
        described(&r).await;
        let mut link = r.link.subscribe();
        let disconnected = link.wait_for(|l| !matches!(l, Link::Connected { .. }));
        assert!(tokio::time::timeout(r.t.silence + r.t.ping, disconnected).await.is_err(),
            "an idle link answered by pongs stays up past the silence limit");
        let answer = tokio::time::timeout(TEST_TIMEOUT, r.analyze(&json!({"moves": []}))).await.expect("keepalive detects silence");
        assert_eq!(answer.unwrap_err(), Failure::with("remote_timeout", "silent"));
        assert_eq!(links(&ev), ["connecting", "connected", "fallback"]);
    }

    async fn described(r: &Arc<Remote>) -> Server {
        let mut link = r.link.subscribe();
        let ready = link.wait_for(|l| matches!(l, Link::Connected { server: Some(_), .. }));
        let state = tokio::time::timeout(r.t.connect + r.t.query + Duration::from_secs(1), ready).await.unwrap().unwrap();
        match &*state { Link::Connected { server: Some(s), .. } => s.clone(), _ => unreachable!() }
    }

    #[tokio::test]
    async fn the_server_says_what_it_runs_on_connect() {
        let (url, seen, _h) = server(Mode::Answer).await;
        let (r, ev) = remote(&url, fast());
        assert!(r.connect().await);
        // No /health here (the GET is refused): KataGo's own query_models and query_version answer.
        assert_eq!(described(&r).await, Server { version: Some("1.18.2".into()), model: Some("kata1-b18c384nbt-s9996 + Human SL".into()), backend: None, human: Some(true) });
        let last = ev.lock().unwrap().iter().rev().find(|(k, _)| k == "engine-remote").unwrap().1.clone();
        assert_eq!(last, r.snapshot());
        assert_eq!(last["link"], json!({"state": "connected", "url": url, "server": {"version": "1.18.2", "model": "kata1-b18c384nbt-s9996 + Human SL", "human": true}}));
        assert!(seen.lock().unwrap().is_empty(), "no analysis query was needed");
    }

    #[tokio::test]
    async fn a_hanging_health_page_never_holds_the_connection_up() {
        let (url, _seen, _h) = server(Mode::HangingHealth).await;
        let (r, ev) = remote(&url, fast()); // the /health read gives up after `connect` (2 s)
        assert!(r.connect().await);
        assert!(r.analyze(&json!({"moves": []})).await.is_ok());
        assert_eq!(r.link(), Link::Connected { url: url.clone(), server: None }, "nothing extra while /health hangs");
        let bot = json!({"includePolicy": true, "overrideSettings": {"humanSLProfile": "rank_5k"}});
        assert_eq!(r.analyze(&bot).await.unwrap_err().detail.as_deref(), Some("missing humanPolicy"));
        // Then KataGo's own query_models and query_version describe it; the link never left connected.
        wait_until(|| r.state().server.as_ref().is_some_and(|s| s.version.is_some())).await;
        let report = described(&r).await;
        assert_eq!(report.version.as_deref(), Some("1.18.2"));
        assert_eq!(report.human, Some(false), "a late probe must preserve what analysis already learned");
        assert_eq!(links(&ev), ["connecting", "connected"]);
    }

    #[tokio::test]
    async fn without_a_human_model_only_human_queries_go_local() {
        let (url, seen, _h) = server(Mode::NoHuman).await;
        let (r, _) = remote(&url, fast());
        assert!(r.connect().await);
        assert_eq!(described(&r).await.human, Some(false));
        let bot = json!({"moves": [], "includePolicy": true, "overrideSettings": {"humanSLProfile": "rank_10k"}});
        let e = r.analyze(&bot).await.unwrap_err();
        assert_eq!(e.code, "remote_incomplete");
        assert!(falls_back(&e));
        assert!(seen.lock().unwrap().is_empty(), "not even sent");
        assert!(r.analyze(&json!({"moves": [], "includeOwnership": true})).await.is_ok(), "normal analysis stays remote");
        assert!(matches!(r.link(), Link::Connected { .. }));
    }

    #[tokio::test]
    async fn rejected_positions_return_the_engine_error_and_server_failures_still_go_local() {
        let (url, _, _) = server(Mode::Answer).await;
        let (r, _) = remote(&url, fast());
        let illegal = json!({"moves": [["B", "D4"], ["W", "D4"]]});
        let error = r.analyze_or_local(illegal, async |_| panic!("local KataGo would reject the same move")).await.unwrap_err();
        assert_eq!(error, Failure::with("katago_error", "Illegal move on turn 2"));
        for mode in [Mode::Refused, Mode::MissingModel] {
            let (url, seen, _) = server(mode).await;
            let (r, _) = remote(&url, fast());
            let q = json!({"overrideSettings": {"humanSLProfile": "rank_5k"}});
            let answer = r.analyze_or_local(q.clone(), async |received| Ok(received)).await.unwrap();
            assert_eq!(answer, q);
            assert_eq!(seen.lock().unwrap().len(), 1);
            if mode == Mode::MissingModel { assert_eq!(r.human(r.connection().await.unwrap()), Some(false)) }
        }
    }

    #[tokio::test]
    async fn a_refused_profile_does_not_disable_other_human_queries() {
        let (url, _, _) = server(Mode::Answer).await;
        let (r, _) = remote(&url, fast());
        assert!(r.connect().await);
        assert_eq!(described(&r).await.human, Some(true));
        let mut q = json!({"includePolicy": true, "overrideSettings": {"humanSLProfile": "invalid"}});
        assert_eq!(r.analyze(&q).await.unwrap_err().code, "katago_error");
        q["overrideSettings"]["humanSLProfile"] = json!("rank_5k");
        assert!(r.analyze(&q).await.is_ok());
    }

    #[tokio::test]
    async fn an_unannounced_missing_human_model_is_learnt_from_the_first_answer() {
        let (url, seen, _h) = server(Mode::OldKataGo).await;
        let (r, _) = remote(&url, fast());
        assert!(r.connect().await);
        assert_eq!(described(&r).await, Server { version: Some("1.18.2".into()), ..Server::default() }, "status-only health, then query_models refused");
        // The bot's query is sent; its answer lacks humanPolicy.
        let bot = json!({"moves": [], "includePolicy": true, "overrideSettings": {"humanSLProfile": "rank_10k"}});
        assert_eq!(r.analyze(&bot).await.unwrap_err().code, "remote_incomplete");
        let gen = r.state().gen;
        assert_eq!(r.human(gen), Some(false));
        let n = seen.lock().unwrap().len();
        assert!(r.analyze(&bot).await.is_err());
        assert_eq!(seen.lock().unwrap().len(), n, "the next one goes local at once");
    }

    #[tokio::test]
    async fn a_cold_start_is_slow_but_not_a_failure() {
        let (url, _seen, _h) = server(Mode::Slow).await;
        let (r, _) = remote(&url, fast()); // silence limit 600 ms < the 1.2 s answer: the server's pongs keep the link
        assert!(r.connect().await);
        let t = Instant::now();
        assert!(r.analyze(&json!({"moves": []})).await.is_ok());
        assert!(t.elapsed() >= Duration::from_millis(1100));
        assert!(matches!(r.link(), Link::Connected { .. }));
    }

    /// A throwaway CA and, from it, a server certificate for `name` (valid from yesterday, for 300 days: within what
    /// Apple's verifier accepts), as a TLS acceptor, and the CA as extra trust for the client.
    fn pki(name: &str) -> (Trust, tokio_rustls::TlsAcceptor) {
        use rcgen::{BasicConstraints, CertificateParams, CertifiedIssuer, DnType, ExtendedKeyUsagePurpose, IsCa, KeyPair, KeyUsagePurpose};
        let now = rcgen::date_time_ymd(1970, 1, 1) + std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap();
        let day = Duration::from_secs(86_400);
        let mut ca = CertificateParams::new(Vec::<String>::new()).unwrap();
        ca.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
        ca.key_usages = vec![KeyUsagePurpose::KeyCertSign, KeyUsagePurpose::CrlSign, KeyUsagePurpose::DigitalSignature];
        ca.distinguished_name.push(DnType::CommonName, "Masame test CA");
        (ca.not_before, ca.not_after) = (now - day, now + 300 * day);
        let ca = CertifiedIssuer::self_signed(ca, KeyPair::generate().unwrap()).unwrap();
        let key = KeyPair::generate().unwrap();
        let mut leaf = CertificateParams::new(vec![name.to_string()]).unwrap();
        leaf.extended_key_usages = vec![ExtendedKeyUsagePurpose::ServerAuth];
        leaf.key_usages = vec![KeyUsagePurpose::DigitalSignature];
        leaf.distinguished_name.push(DnType::CommonName, name);
        (leaf.not_before, leaf.not_after) = (now - day, now + 300 * day);
        let cert = leaf.signed_by(&key, &ca).unwrap();
        let provider = Arc::new(rustls::crypto::aws_lc_rs::default_provider());
        let server = rustls::ServerConfig::builder_with_provider(provider).with_safe_default_protocol_versions().unwrap().with_no_client_auth()
            .with_single_cert(vec![cert.der().clone(), ca.der().clone()], rustls::pki_types::PrivateKeyDer::Pkcs8(key.serialize_der().into()))
            .unwrap();
        (Trust { root: Some(ca.der().clone()) }, tokio_rustls::TlsAcceptor::from(Arc::new(server)))
    }

    fn trusting(url: &str, trust: Trust) -> (Arc<Remote>, Events) {
        let (mut r, ev) = remote(url, fast());
        Arc::get_mut(&mut r).unwrap().trust = trust;
        (r, ev)
    }

    #[tokio::test]
    async fn wss_works_with_a_certificate_the_system_trusts() {
        let (trust, acceptor) = pki("localhost");
        let (url, seen, _h) = serve(Mode::Answer, Some(acceptor)).await;
        let (r, _) = trusting(&url, trust); // the platform's verifier, with the test CA as if installed on the system
        assert!(r.connect().await, "{:?}", r.link());
        assert_eq!(r.analyze(&json!({"id": "a", "moves": []})).await.unwrap()["id"], "a");
        assert_eq!(seen.lock().unwrap().len(), 1);
        assert_eq!(described(&r).await.version.as_deref(), Some("1.18.2"), "query_models over wss (this server has no /health)");
    }

    #[tokio::test]
    async fn an_untrusted_certificate_has_its_own_error() {
        let (_, acceptor) = pki("localhost");
        let (url, seen, _h) = serve(Mode::Answer, Some(acceptor)).await;
        let (r, _) = remote(&url, fast()); // the system's trust alone: a self-made CA is unknown
        let e = r.analyze(&json!({"moves": []})).await.unwrap_err();
        assert_eq!(e.code, "remote_tls_cert", "{e:?}");
        assert!(falls_back(&e), "the local engine answers");
        assert!(matches!(r.link(), Link::Fallback { error, .. } if error.code == "remote_tls_cert"));
        assert!(seen.lock().unwrap().is_empty());
    }

    #[tokio::test]
    async fn a_certificate_for_another_name_is_refused() {
        let (trust, acceptor) = pki("katago.example.org");
        let (url, _seen, _h) = serve(Mode::Answer, Some(acceptor)).await; // reached as localhost
        let (r, _) = trusting(&url, trust);
        assert_eq!(r.analyze(&json!({"moves": []})).await.unwrap_err().code, "remote_tls_cert");
    }

    #[tokio::test]
    async fn wss_to_a_server_without_tls_is_a_tls_error() {
        let (url, _seen, _h) = server(Mode::Answer).await;
        let (r, _) = remote(&url.replacen("ws://", "wss://", 1), fast());
        assert_eq!(r.analyze(&json!({"moves": []})).await.unwrap_err().code, "remote_tls");
    }

    #[tokio::test]
    async fn health_is_read_over_https_for_wss() {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let (trust, acceptor) = pki("localhost");
        let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = l.local_addr().unwrap().port();
        tokio::spawn(async move {
            let (tcp, _) = l.accept().await.unwrap();
            let mut tls = acceptor.accept(tcp).await.unwrap();
            let mut buf = vec![0; 1024];
            let n = tls.read(&mut buf).await.unwrap();
            assert!(String::from_utf8_lossy(&buf[..n]).starts_with("GET /health HTTP/1.1\r\n"));
            let body = r#"{"model":"m","fingerprint":{"katago_version":"KataGo v1.18.2","models":{"model":"a"}}}"#;
            tls.write_all(format!("HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).as_bytes()).await.unwrap();
            let _ = tls.shutdown().await;
        });
        let h = health(&format!("wss://localhost:{port}"), (std::net::Ipv4Addr::LOCALHOST, port).into(), &trust).await.expect("https /health");
        assert_eq!(server_from_health(&h), Server { version: Some("1.18.2".into()), model: Some("m".into()), backend: None, human: Some(false) });
    }

    #[test]
    fn health_and_models_describe_the_server() {
        // As a KaTrain-compatible server with a /health page serves it (trimmed).
        let h = json!({"status": "ok", "engine_running": true, "backend": "CUDA FP16", "model": "kata1-tf3-b10c512-s3203M-d5937M + Human SL",
            "fingerprint": {"katago_version": "KataGo v1.18.2\nGit revision: fd0723f\nUsing CUDA backend", "models": {"human-model": "6377", "model": "c04d"}}});
        assert_eq!(server_from_health(&h), Server { version: Some("1.18.2".into()), model: Some("kata1-tf3-b10c512-s3203M-d5937M + Human SL".into()), backend: Some("CUDA FP16".into()), human: Some(true) });
        let no_human = json!({"model": "kata1-b28", "fingerprint": {"models": {"model": "c04d"}}});
        assert_eq!(server_from_health(&no_human).human, Some(false));
        assert_eq!(server_from_health(&json!({"status": "ok"})), Server::default(), "nothing said, nothing assumed");
        // KataGo's query_models, as the same server answers it.
        let m = json!({"action": "query_models", "models": [
            {"internalName": "b10c512h8nbt3tflrs-fson-silu-rsnh-swa", "name": "C:/katago/models/kata1-b10c512.bin.gz", "usesHumanSLProfile": false},
            {"internalName": "b18c384nbt-humanv0", "name": "C:\\models\\human.bin.gz", "usesHumanSLProfile": true}]});
        assert_eq!(server_from_katago(Some(&m), Some(&json!({"version": "1.18.2"}))),
            Server { version: Some("1.18.2".into()), model: Some("kata1-b10c512 + Human SL".into()), backend: None, human: Some(true) });
        assert_eq!(server_from_katago(Some(&json!({"models": [{"name":"main"}]})), None).human, None, "capability not reported");
        assert_eq!(server_from_katago(None, None), Server::default(), "an old KataGo without query_models");
    }

    #[test]
    fn server_metadata_is_bounded_at_character_boundaries() {
        let name = "界".repeat(MAX_TEXT);
        let health = server_from_health(&json!({"model": name, "backend": name, "fingerprint": {"katago_version": name}}));
        let models = json!({"models": [{"name": "a"}, {"name": name}, {"name": name}]});
        let actions = server_from_katago(Some(&models), Some(&json!({"version": name})));
        for text in [health.model, health.backend, health.version, actions.model, actions.version] {
            assert!((MAX_TEXT - 3..=MAX_TEXT).contains(&text.unwrap().len()));
        }
    }

    #[tokio::test]
    async fn oversized_messages_close_the_link_and_fall_back() {
        let (url, _, _) = server(Mode::Oversize).await;
        let (r, _) = remote(&url, fast());
        let q = json!({"moves": []});
        let answer = r.analyze_or_local(q.clone(), async |received| Ok(received)).await.unwrap();
        assert_eq!(answer, q);
        assert!(matches!(r.link(), Link::Fallback { error, .. } if error.code == "remote_lost"));
    }

    #[test]
    fn logs_read_as_text() {
        let full = Server { version: Some("1.18.2".into()), model: Some("kata1-b18c384nbt + Human SL".into()), backend: Some("CUDA FP16".into()), human: Some(true) };
        assert_eq!(full.to_string(), "KataGo 1.18.2 · kata1-b18c384nbt + Human SL · CUDA FP16 · human SL: yes");
        assert_eq!(Server { model: Some("m".into()), human: Some(false), ..Server::default() }.to_string(), "m · human SL: no", "unknown fields left out");
        assert_eq!(Server::default().to_string(), "nothing reported");
        assert_eq!(Failure::with("remote_lost", "closed").to_string(), "remote_lost: closed");
        assert_eq!(Failure::new("remote_off").to_string(), "remote_off");
        assert_eq!((secs(Duration::from_secs(10)), secs(Duration::from_millis(300))), ("10 s".into(), "0.3 s".into()));
    }

    #[tokio::test]
    async fn logs_omit_url_tokens_and_keep_each_message_on_one_line() {
        let logs = Arc::new(Mutex::new(Vec::new()));
        let sink = logs.clone();
        let config = Config { enabled: true, url: "ws://host/secret-path?token=secret".into() };
        let r = Remote::new(config.clone(), fast(), |_, _| {}, move |m| sink.lock().unwrap().push(m));
        r.configure(config);
        r.log("message\r\ncontinued");
        r.configure(Config { enabled: false, url: String::new() });
        let lines = logs.lock().unwrap();
        assert!(lines.iter().any(|l| l == "remote: connecting"));
        assert!(lines.iter().all(|l| !l.contains("secret") && !l.contains(['\n', '\r'])));
    }

    #[tokio::test]
    async fn health_is_read_over_plain_http_on_the_same_port() {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = l.local_addr().unwrap();
        tokio::spawn(async move {
            let (mut tcp, _) = l.accept().await.unwrap();
            let mut buf = vec![0; 1024];
            let n = tcp.read(&mut buf).await.unwrap();
            let req = String::from_utf8_lossy(&buf[..n]).to_string();
            assert!(req.starts_with("GET /health HTTP/1.1\r\n") && req.to_ascii_lowercase().contains(&format!("host: engine.invalid:{}", addr.port())) && !req.to_ascii_lowercase().contains("origin:"), "{req}");
            let body = r#"{"model":"m + Human SL","fingerprint":{"models":{"model":"a","human-model":"b"}}}"#;
            tcp.write_all(format!("HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n{:x}\r\n{body}\r\n0\r\n\r\n", body.len()).as_bytes()).await.unwrap();
            std::future::pending::<()>().await; // a complete body does not require the server to close
        });
        let h = tokio::time::timeout(fast().connect, health(&format!("ws://engine.invalid:{}/ws?room=1", addr.port()), addr, &Trust::default())).await.unwrap().unwrap();
        assert_eq!(server_from_health(&h).human, Some(true));
    }

    #[tokio::test]
    async fn switching_servers_and_disabling_send_close_to_each_peer() {
        async fn peer() -> (String, tokio::task::JoinHandle<()>) {
            let listener = TcpListener::bind((std::net::Ipv4Addr::LOCALHOST, 0)).await.unwrap();
            let address = format!("ws://{}", listener.local_addr().unwrap());
            let closed = tokio::spawn(async move {
                let (tcp, _) = listener.accept().await.unwrap();
                let mut ws = tokio_tungstenite::accept_async(tcp).await.unwrap();
                loop {
                    if matches!(ws.next().await.unwrap().unwrap(), Message::Close(_)) { break }
                }
            });
            (address, closed)
        }
        let (one, first) = peer().await;
        let (two, second) = peer().await;
        let (r, _) = remote(&one, fast());
        assert!(r.connect().await);
        r.configure(Config { enabled: true, url: two.clone() });
        assert!(r.connect().await);
        r.configure(Config { enabled: false, url: two });
        for closed in [first, second] { tokio::time::timeout(fast().connect, closed).await.unwrap().unwrap() }
    }

    #[tokio::test]
    async fn server_close_reports_the_code_and_reason() {
        use tokio_tungstenite::tungstenite::protocol::{CloseFrame, frame::coding::CloseCode};
        let listener = TcpListener::bind((std::net::Ipv4Addr::LOCALHOST, 0)).await.unwrap();
        let (r, _) = remote(&format!("ws://{}", listener.local_addr().unwrap()), fast());
        tokio::spawn(async move {
            let (tcp, _) = listener.accept().await.unwrap();
            let mut ws = tokio_tungstenite::accept_async(tcp).await.unwrap();
            ws.close(Some(CloseFrame { code: CloseCode::Again, reason: "server busy".into() })).await.unwrap();
        });
        let mut link = r.link.subscribe();
        r.connect().await;
        let status = tokio::time::timeout(fast().connect, link.wait_for(|l| matches!(l, Link::Fallback { .. }))).await.unwrap().unwrap();
        let Link::Fallback { error, .. } = &*status else { unreachable!() };
        assert_eq!(error, &Failure::with("remote_lost", "server busy (1013)"));
    }

    #[tokio::test]
    async fn turning_it_off_sends_everything_local_and_closes_the_socket() {
        let (url, seen, _h) = server(Mode::Silent).await;
        let (r, ev) = remote(&url, Timings { query: Duration::from_secs(30), silence: Duration::from_secs(30), ..fast() });
        assert!(r.connect().await);
        let r2 = r.clone();
        let q = tokio::spawn(async move { r2.analyze(&json!({"moves": []})).await });
        wait_until(|| !seen.lock().unwrap().is_empty()).await;
        r.configure(Config { enabled: false, url });
        assert_eq!(q.await.unwrap().unwrap_err().code, "remote_off", "the waiting query goes local");
        assert_eq!(r.analyze(&json!({"moves": []})).await.unwrap_err().code, "remote_off");
        assert_eq!(links(&ev).last().map(String::as_str), Some("off"));
    }

    #[tokio::test]
    async fn reconfiguration_retires_socket_tasks_and_rejects_stale_requests() {
        let (url, _, _) = server(Mode::Silent).await;
        let (r, _) = remote(&url, fast());
        let old = r.connection().await.unwrap();
        r.configure(Config { enabled: false, url });
        assert_eq!(r.action(old, "query_version").await.unwrap_err().code, "remote_lost");
        // Even a peer that never finishes a closing handshake cannot keep the reader alive.
        tokio::time::timeout(fast().connect, async {
            while Arc::strong_count(&r) > 1 { tokio::task::yield_now().await }
        }).await.unwrap();
    }

    #[tokio::test]
    async fn cancelled_and_expired_requests_release_the_id_and_terminate_only_their_analysis() {
        let (r, _) = remote("", Timings { query: Duration::from_millis(100), ..fast() });
        let (socket, mut frames) = mpsc::unbounded_channel();
        r.state().conn = Some(socket);
        for cancel in [true, false] {
            let query = json!({"id": "ui", "moves": []});
            let task = tokio::spawn({ let r = r.clone(); let q = query.clone(); async move { r.analyze(&q).await } });
            let next = |m: Message| serde_json::from_str::<Value>(m.to_text().unwrap()).unwrap();
            let sent = next(frames.recv().await.unwrap());
            let duplicate = r.analyze(&query).await.unwrap_err();
            assert_eq!(duplicate.code, "query_pending");
            assert!(!falls_back(&duplicate));
            if cancel {
                task.abort();
                assert!(task.await.unwrap_err().is_cancelled());
            } else {
                assert_eq!(task.await.unwrap().unwrap_err().code, "remote_timeout");
            }
            let stop = next(frames.try_recv().unwrap());
            assert_eq!(stop["action"], "terminate");
            assert_eq!(stop["terminateId"], sent["id"]);
            assert!(r.state().pending.is_empty());
        }
    }

    #[tokio::test]
    async fn dropping_the_client_releases_an_idle_connection() {
        let (url, _, _) = server(Mode::Answer).await;
        let (r, _) = remote(&url, fast());
        assert!(r.connect().await);
        described(&r).await;
        let weak = Arc::downgrade(&r);
        drop(r);
        tokio::time::timeout(fast().connect, async {
            while weak.upgrade().is_some() { tokio::task::yield_now().await }
        }).await.unwrap();
    }

    #[tokio::test]
    async fn an_idle_dead_socket_leaves_connected_state() {
        let listener = TcpListener::bind((std::net::Ipv4Addr::LOCALHOST, 0)).await.unwrap();
        let (r, _) = remote(&format!("ws://{}", listener.local_addr().unwrap()), fast());
        let peer = tokio::spawn(async move {
            let (tcp, _) = listener.accept().await.unwrap();
            let _ws = tokio_tungstenite::accept_async(tcp).await.unwrap();
            std::future::pending::<()>().await
        });
        assert!(r.connect().await);
        let mut link = r.link.subscribe();
        tokio::time::timeout(fast().connect, link.wait_for(|l| matches!(l, Link::Fallback { .. }))).await.unwrap().unwrap();
        assert!(r.state().pending.is_empty());
        peer.abort();
    }

    #[tokio::test]
    async fn queries_wait_for_the_first_attempt_only() {
        let (url, _seen, _h) = server(Mode::Answer).await;
        let (r, _) = remote(&url, fast());
        // No connect() first: the very first query opens the link and waits for it.
        assert!(r.analyze(&json!({"moves": []})).await.is_ok());
    }

    #[cfg(unix)]
    #[test]
    fn mdns_fast_path_uses_the_requested_port() {
        let addrs = lookup_v4("localhost", 80);
        assert!(!addrs.is_empty());
        assert!(addrs.iter().all(|a| a.is_ipv4() && a.port() == 80));
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn mdns_can_connect_when_ipv4_is_unavailable() {
        let listener = TcpListener::bind((std::net::Ipv6Addr::LOCALHOST, 0)).await.unwrap();
        let peer = listener.local_addr().unwrap();
        let tcp = connect_mdns(&peer.ip().to_string(), peer.port()).await.unwrap();
        assert_eq!(tcp.peer_addr().unwrap(), peer);
    }

    /// MASAME_REMOTE_URL=ws://<host>:<port> cargo test remote_server_end_to_end -- --ignored
    #[tokio::test]
    #[ignore = "requires MASAME_REMOTE_URL pointing to a KataGo server"]
    async fn remote_server_end_to_end() {
        let url = std::env::var("MASAME_REMOTE_URL").expect("set MASAME_REMOTE_URL");
        let (r, _) = remote(&url, TIMINGS);
        assert!(r.connect().await);
        let mut q = json!({"rules": "japanese", "komi": 6.5, "boardXSize": 19, "boardYSize": 19, "moves": [["B", "Q16"], ["W", "D4"]],
            "maxVisits": 100, "includeOwnership": true});
        let a = r.analyze(&q).await.unwrap();
        assert!((0.0..=1.0).contains(&a["rootInfo"]["winrate"].as_f64().unwrap()));
        assert_eq!(a["ownership"].as_array().unwrap().len(), 361);
        if described(&r).await.human == Some(true) {
            q["maxVisits"] = json!(1);
            q["includePolicy"] = json!(true);
            q["overrideSettings"] = json!({"humanSLProfile": "rank_10k"});
            assert_eq!(r.analyze(&q).await.unwrap()["humanPolicy"].as_array().unwrap().len(), 362);
        }
    }
}
