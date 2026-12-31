//! Official KGS JSON transport. One in-memory session per app, one long poll
//! and a serial stream of commands. No general request, chat or file interface.
//! https://www.gokgs.com/json/protocol.html
use crate::{
    failure::{Failure, Res},
    networks,
};
use reqwest::header::{HeaderValue, CONTENT_TYPE, COOKIE, SET_COOKIE};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{sync::Arc, time::Duration};
use tauri::State;
use tokio::sync::Mutex;

const ACCESS: &str = "https://www.gokgs.com/json/access";
const MAX_RESPONSE: usize = 8 * 1024 * 1024;
const WAIT: Duration = Duration::from_secs(75);
fn offline() -> Failure {
    Failure::new("kgs_offline")
}
fn expired() -> Failure {
    Failure::new("kgs_expired")
}
fn invalid() -> Failure {
    Failure::new("kgs_invalid")
}

#[derive(Default)]
pub struct Kgs(Mutex<Option<Arc<Session>>>);
struct Session {
    owner: u64,
    http: reqwest::Client,
    cookie: HeaderValue,
    write: Mutex<()>,
    read: Mutex<()>,
}
impl Kgs {
    async fn current(&self, owner: u64) -> Res<Arc<Session>> {
        self.0
            .lock()
            .await
            .as_ref()
            .filter(|s| s.owner == owner)
            .cloned()
            .ok_or_else(expired)
    }
    async fn remove(&self, owner: u64) -> Option<Arc<Session>> {
        let mut active = self.0.lock().await;
        if active.as_ref()?.owner == owner {
            active.take()
        } else {
            None
        }
    }
}

// Only the same HTTPS origin receives the session cookies. No redirects, disk jar,
// raw response, transport error text or headers cross the WebView boundary.
fn cookies(headers: &reqwest::header::HeaderMap) -> Res<HeaderValue> {
    let pair = headers
        .get_all(SET_COOKIE)
        .iter()
        .filter_map(|h| h.to_str().ok()?.split(';').next())
        .filter(|s| s.contains('='))
        .collect::<Vec<_>>()
        .join("; ");
    if pair.is_empty() || pair.len() > 8192 {
        return Err(expired());
    }
    let mut value = HeaderValue::from_str(&pair).map_err(|_| expired())?;
    value.set_sensitive(true);
    Ok(value)
}

async fn request(
    http: &reqwest::Client,
    cookie: Option<&HeaderValue>,
    msg: Value,
) -> Res<reqwest::Response> {
    let mut req = http
        .post(ACCESS)
        .timeout(Duration::from_secs(18))
        .header(CONTENT_TYPE, "application/json;charset=UTF-8")
        .body(serde_json::to_vec(&msg).map_err(|_| invalid())?);
    drop(msg);
    if let Some(c) = cookie {
        req = req.header(COOKIE, c.clone())
    }
    let response = req.send().await.map_err(|_| offline())?;
    match response.status().as_u16() {
        200 => Ok(response),
        400 => Err(invalid()),
        401 | 403 => Err(expired()),
        _ => Err(offline()),
    }
}

impl Session {
    async fn send(&self, msg: Value) -> Res<()> {
        let _write = self.write.lock().await;
        request(&self.http, Some(&self.cookie), msg)
            .await
            .map(|_| ())
    }
    async fn poll(&self) -> Res<Vec<Value>> {
        let _read = self.read.try_lock().map_err(|_| invalid())?;
        let response = self
            .http
            .get(ACCESS)
            .header(COOKIE, self.cookie.clone())
            .timeout(WAIT)
            .send()
            .await
            .map_err(|_| offline())?;
        if response.status() != 200 {
            return Err(expired());
        }
        let data = networks::capped(response, MAX_RESPONSE)
            .await
            .map_err(|_| offline())?
            .ok_or_else(invalid)?;
        let mut response: Value = serde_json::from_slice(&data).map_err(|_| invalid())?;
        if !response.is_object() {
            return Err(invalid());
        }
        let mut batch = vec![];
        if let Some(items) = response.get_mut("messages") {
            for item in items.as_array_mut().ok_or_else(invalid)? {
                if let Some(event) = event(item.take()) {
                    batch.push(event)
                }
            }
        }
        Ok(batch)
    }
}

// Keep the game and its public state. Never forward personal messages, subscriber
// information, the list of friends, observers, chat, or SGF comments.
fn event(mut m: Value) -> Option<Value> {
    let kind = m.get("type")?.as_str()?;
    match kind {
        "LOGIN_SUCCESS" => {
            return Some(
                json!({"type":"LOGIN_SUCCESS","name":m["you"]["name"],"rank":m["you"]["rank"]}),
            )
        }
        k if k.starts_with("LOGIN_FAILED") => return Some(json!({"type":"LOGIN_FAILED"})),
        "LOGOUT" | "RECONNECT" => return Some(json!({"type":"LOGOUT"})),
        "GAME_JOIN" | "GAME_STATE" | "GAME_UPDATE" | "GAME_OVER" | "GAME_TIME_EXPIRED"
        | "AUTOMATCH_STATUS" | "GAME_PREP_STATUS" | "GAME_NOTIFY" | "GAME_STARTED" | "UNJOIN" => (),
        _ => return None,
    }
    m.as_object_mut()?.retain(|k, _| {
        matches!(
            k.as_str(),
            "type"
                | "channelId"
                | "actions"
                | "clocks"
                | "whiteDoneSent"
                | "blackDoneSent"
                | "whiteScore"
                | "blackScore"
                | "score"
                | "doneId"
                | "game"
                | "gameSummary"
                | "enabled"
                | "over"
                | "paused"
                | "adjourned"
                | "sgfEvents"
                | "prepType"
        )
    });
    if let Some(events) = m["sgfEvents"].as_array_mut() {
        let supported = |prop: &Value| {
            matches!(
                prop["name"].as_str().or(prop["type"].as_str()),
                Some("RULES" | "MOVE" | "ADDSTONE" | "DEAD" | "SETWHOSEMOVE" | "TERRITORY")
            )
        };
        events.retain_mut(|e| {
            if e.get("prop").is_some() && !supported(&e["prop"]) {
                return false;
            }
            if let Some(props) = e.get_mut("props").and_then(Value::as_array_mut) {
                props.retain(supported)
            }
            true
        });
    }
    Some(m)
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum Action {
    Match {
        robot: bool,
        rank: String,
    },
    Cancel,
    Join {
        game: u32,
    },
    Stone {
        game: u32,
        x: u8,
        y: u8,
    },
    Pass {
        game: u32,
    },
    Resign {
        game: u32,
    },
    Time {
        game: u32,
    },
    Mark {
        game: u32,
        x: u8,
        y: u8,
        alive: bool,
    },
    Score {
        game: u32,
        done: u32,
    },
}

fn action(a: Action) -> Res<Value> {
    use Action::*;
    let m = match a {
        Match { robot, rank } => {
            let valid = rank
                .strip_suffix('k')
                .and_then(|n| n.parse::<u8>().ok())
                .is_some_and(|n| (1..=30).contains(&n));
            if !valid {
                return Err(invalid());
            }
            json!({"type":"AUTOMATCH_CREATE","estimatedRank":rank,"maxHandicap":0,"freeOk":true,"rankedOk":false,
                "robotOk":robot,"humanOk":!robot,"blitzOk":false,"fastOk":true,"mediumOk":true,"unrankedOk":true})
        }
        Cancel => json!({"type":"AUTOMATCH_CANCEL"}),
        Join { game } => json!({"type":"JOIN_REQUEST","channelId":game}),
        Stone { game, x, y } if x < 19 && y < 19 => {
            json!({"type":"GAME_MOVE","channelId":game,"loc":{"x":x,"y":y}})
        }
        Pass { game } => json!({"type":"GAME_MOVE","channelId":game,"loc":"PASS"}),
        Resign { game } => json!({"type":"GAME_RESIGN","channelId":game}),
        Time { game } => json!({"type":"GAME_TIME_EXPIRED","channelId":game}),
        Mark { game, x, y, alive } if x < 19 && y < 19 => {
            json!({"type":"GAME_MARK_LIFE","channelId":game,"x":x,"y":y,"alive":alive})
        }
        Score { game, done } => json!({"type":"GAME_SCORING_DONE","channelId":game,"doneId":done}),
        _ => return Err(invalid()),
    };
    if m.get("channelId")
        .and_then(Value::as_u64)
        .is_some_and(|n| n == 0 || n > i32::MAX as u64)
    {
        return Err(invalid());
    }
    Ok(m)
}

#[tauri::command]
pub async fn kgs_login(
    s: State<'_, Kgs>,
    owner: u64,
    name: String,
    password: String,
    locale: String,
) -> Res<()> {
    if owner == 0
        || name.is_empty()
        || name.len() > 32
        || !name
            .bytes()
            .all(|x| x.is_ascii_alphanumeric() || x == b'-' || x == b'_')
        || password.is_empty()
        || password.len() > 512
        || locale.len() > 10
        || !locale.bytes().all(|x| x.is_ascii_alphabetic() || x == b'_')
    {
        return Err(invalid());
    }
    let mut active = s.0.lock().await;
    if let Some(old) = active.take() {
        tokio::time::timeout(Duration::from_secs(4), old.send(json!({"type":"LOGOUT"})))
            .await
            .ok();
    }
    let http = networks::builder()
        .https_only(true)
        .read_timeout(WAIT)
        .build()
        .map_err(|_| offline())?;
    let msg = json!({"type":"LOGIN","name":name,"password":password,"locale":locale});
    drop(password);
    let response = request(&http, None, msg).await?;
    *active = Some(Arc::new(Session {
        owner,
        http,
        cookie: cookies(response.headers())?,
        write: Mutex::new(()),
        read: Mutex::new(()),
    }));
    Ok(())
}

#[tauri::command]
pub async fn kgs_poll(s: State<'_, Kgs>, owner: u64) -> Res<Vec<Value>> {
    let session = s.current(owner).await?;
    let messages = session.poll().await?;
    s.current(owner).await?;
    if messages.iter().any(|m| m["type"] == "LOGOUT") {
        s.remove(owner).await;
    }
    Ok(messages)
}

#[tauri::command]
pub async fn kgs_play(s: State<'_, Kgs>, owner: u64, command: Action) -> Res<()> {
    s.current(owner).await?.send(action(command)?).await
}

#[tauri::command]
pub async fn kgs_close(s: State<'_, Kgs>, owner: u64) -> Res<()> {
    if let Some(session) = s.remove(owner).await {
        session.send(json!({"type":"LOGOUT"})).await?
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn free_automatch_never_requests_humans_and_robots_together() {
        for robot in [true, false] {
            let m = action(Action::Match {
                robot,
                rank: "15k".into(),
            })
            .unwrap();
            assert_eq!(m["freeOk"], true);
            assert_eq!(m["rankedOk"], false);
            assert_eq!(m["robotOk"], robot);
            assert_eq!(m["humanOk"], !robot);
        }
        assert!(action(Action::Match {
            robot: true,
            rank: "1d".into()
        })
        .is_err());
        assert!(serde_json::from_value::<Action>(
            json!({"kind":"match","rank":"1k","robot":true,"rankedOk":true})
        )
        .is_err());
    }

    #[test]
    fn moves_do_not_allow_raw_commands() {
        assert_eq!(
            action(Action::Stone {
                game: 2,
                x: 3,
                y: 4
            })
            .unwrap(),
            json!({"type":"GAME_MOVE","channelId":2,"loc":{"x":3,"y":4}})
        );
        assert_eq!(action(Action::Pass { game: 2 }).unwrap()["loc"], "PASS");
        assert_eq!(
            action(Action::Score { game: 2, done: 5 }).unwrap()["doneId"],
            5
        );
        assert!(action(Action::Stone {
            game: 2,
            x: 19,
            y: 4
        })
        .is_err());
        assert!(action(Action::Resign { game: 0 }).is_err());
        assert!(serde_json::from_value::<Action>(json!({"kind":"chat"})).is_err());
    }

    #[test]
    fn session_data_does_not_enter_the_event_stream() {
        let m=event(json!({"type":"LOGIN_SUCCESS","you":{"name":"Test","rank":"5k"},"friends":[{}],"rooms":[{}]})).unwrap();
        assert_eq!(m, json!({"type":"LOGIN_SUCCESS","name":"Test","rank":"5k"}));
        assert!(event(json!({"type":"CHAT"})).is_none());
        let update = event(
            json!({"type":"GAME_UPDATE","channelId":1,"users":[{}],"sgfEvents":[
            {"type":"PROP_ADDED","nodeId":2,"prop":{"name":"COMMENT","text":"Example"}},
            {"type":"PROP_ADDED","nodeId":2,"prop":{"name":"MOVE","loc":"PASS"}}]}),
        )
        .unwrap();
        assert_eq!(update["sgfEvents"].as_array().unwrap().len(), 1);
        assert!(update.get("users").is_none());
    }

    #[test]
    fn cookie_attributes_are_never_sent_back() {
        let mut headers = reqwest::header::HeaderMap::new();
        assert!(cookies(&headers).is_err());
        headers.append(
            SET_COOKIE,
            HeaderValue::from_static("one=a; Path=/; Secure"),
        );
        headers.append(SET_COOKIE, HeaderValue::from_static("two=b; HttpOnly"));
        let c = cookies(&headers).unwrap();
        assert!(c.is_sensitive());
        assert_eq!(c, "one=a; two=b");
    }

    // Exercise the public JSON example with an ephemeral guest only. Never
    // log the response body. A rejected guest proves reachability, not login.
    #[tokio::test]
    #[ignore = "public KGS gateway, no account credentials or match request"]
    async fn public_guest_transport() {
        let http = networks::builder()
            .https_only(true)
            .read_timeout(WAIT)
            .build()
            .unwrap();
        let n = getrandom::u32().unwrap();
        let r = request(
            &http,
            None,
            json!({"type":"LOGIN","name":format!("Ms{n:08x}"),"password":"","locale":"fr_FR"}),
        )
        .await
        .unwrap();
        let s = Session {
            owner: 1,
            http,
            cookie: cookies(r.headers()).unwrap(),
            read: Mutex::new(()),
            write: Mutex::new(()),
        };
        let events = s.poll().await.unwrap();
        if events.iter().any(|e| e["type"] == "LOGIN_SUCCESS") {
            s.send(json!({"type":"LOGOUT"})).await.unwrap();
            println!("Guest accepted and signed out");
        } else {
            assert!(events.iter().any(|e| e["type"] == "LOGIN_FAILED"));
            println!("Guest unavailable, typed reply received");
        }
    }
}
