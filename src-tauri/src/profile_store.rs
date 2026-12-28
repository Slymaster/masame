// The archive contains only game data and an explicit list of portable WebView stores.
// Secrets, device IDs, diagnostic logs, engine binaries and network weights stay outside.
use super::*;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::time::{SystemTime, UNIX_EPOCH};

pub type Stores = BTreeMap<String, String>;
pub const MAX_ARCHIVE: u64 = 128 * 1024 * 1024;
const MAX_STORES: u64 = 16 * 1024 * 1024;
const FORMAT: &str = "masame-profile";
const PREVIOUS: &str = "profile-previous.masame";
const BEFORE_COACH: &str = "profile-before-1.2.masame";
const AUTOMATIC: &str = "profile-daily.masame";
const SWAP: &str = ".profile-swap";
const DONE: &str = ".profile-complete";
const STORE_KEYS: &[&str] = &[
    "baduk.settings", "masame.exercises", "masame.rank", "masame.today", "masame.counting",
    "masame.tsumego", "masame.classics", "masame.journal", "masame.joseki", "masame.fuseki",
    "masame.stones", "masame.reviewQueue", "masame.firstLesson.joseki", "masame.firstLesson.fuseki",
    "masame.learn.tab", "masame.workspace", "masame.practicePlan", "masame.firstSteps", "masame.studyDraft", "masame.studio", "masame.coach",
];

fn invalid() -> Failure { Failure::new("profile_invalid") }
fn require(ok: bool) -> Res<()> { if ok { Ok(()) } else { Err(invalid()) } }
fn now() -> u64 { SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64 }
fn parse(s: &str) -> Res<Value> { serde_json::from_str(s).map_err(|_| invalid()) }
fn safe_keys(v: &Value) -> bool {
    match v {
        Value::Object(m) => m.iter().all(|(k,v)| {
            let key = k.to_ascii_lowercase().replace(['_', '-'], "");
            !matches!(key.as_str(), "proto" | "prototype" | "constructor" | "password" | "secret" | "token" |
                "accesstoken" | "refreshtoken" | "authorization" | "cookie" | "apikey" | "deviceid") && safe_keys(v)
        }),
        Value::Array(a) => a.iter().all(safe_keys),
        _ => true,
    }
}

fn validate_stores(stores: &Stores) -> Res<()> {
    cap(stores.values().map(|s| s.len() as u64).sum(), MAX_STORES)?;
    for (k, s) in stores {
        require(STORE_KEYS.contains(&k.as_str()))?;
        if k == "masame.learn.tab" { require(matches!(s.as_str(), "today" | "progress"))?; continue }
        let v = parse(s)?;
        require(safe_keys(&v))?;
        match k.as_str() {
            "masame.firstLesson.joseki" | "masame.firstLesson.fuseki" => require(s == "1")?,
            "masame.firstSteps" => require(v.is_u64())?,
            "masame.coach" => require(v["v"] == 1
                && matches!(v["mode"].as_str(), Some("beginner" | "intermediate" | "advanced" | "off"))
                && v["positions"].as_array().is_some_and(|a| a.len() <= 100)
                && v["attempts"].as_array().is_some_and(|a| a.len() <= 40))?,
            "masame.reviewQueue" => require(v.is_array())?,
            "masame.journal" if v.is_array() => {},
            "baduk.settings" | "masame.workspace" | "masame.practicePlan" | "masame.studyDraft" | "masame.studio" => require(v.is_object())?,
            _ => require(v.is_object() && v["v"] == 1)?,
        }
    }
    Ok(())
}

#[derive(Serialize, Deserialize, Debug)]
#[serde(deny_unknown_fields)]
pub struct Archive {
    format: String, version: u32, created: u64,
    stores: Stores, files: BTreeMap<String, String>,
    network: Option<String>, sha256: String,
}

fn file_limit(name: &str) -> Option<u64> {
    if name == INDEX { return Some(MAX_ARCHIVE) }
    if matches!(name, CURRENT | DELETED) { return Some(MAX_JSON) }
    let (id, ext) = name.split_once('.')?;
    if !valid_id(id) { return None }
    // Windows treats these base names as devices, even when followed by an extension.
    let upper = id.to_ascii_uppercase();
    if matches!(upper.as_str(), "CON" | "PRN" | "AUX" | "NUL") ||
        (upper.len() == 4 && (upper.starts_with("COM") || upper.starts_with("LPT")) && upper.as_bytes()[3].is_ascii_digit()) { return None }
    match ext {
        "sgf" => Some(crate::MAX_SGF),
        "review.json" | "entry.json" | "notes.json" | "annotations.json" => Some(MAX_JSON),
        _ => None,
    }
}

impl Archive {
    fn digest(&self) -> Res<String> {
        let mut hasher = Sha256::new();
        serde_json::to_writer(&mut hasher, &(&self.format, self.version, self.created, &self.stores, &self.files, &self.network)).map_err(io)?;
        Ok(format!("{:x}", hasher.finalize()))
    }
    fn validate(&self) -> Res<()> {
        require(self.format == FORMAT && self.version == 1 && self.created > 0 && self.digest()? == self.sha256)?;
        validate_stores(&self.stores)?;
        if let Some(net) = &self.network {
            require(!net.is_empty() && net.len() <= 128 && !net.starts_with('.') && net.bytes().all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c)))?;
        }
        let mut seen = HashSet::new();
        let index = parse(self.files.get(INDEX).ok_or_else(invalid)?)?;
        require(index["v"] == 1)?;
        let mut ids = HashSet::new();
        for e in index["entries"].as_array().ok_or_else(invalid)? {
            let id = e["id"].as_str().filter(|id| valid_id(id)).ok_or_else(invalid)?;
            require(ids.insert(id) && self.files.contains_key(&format!("{id}.sgf")) && e["date"].is_number()
                && matches!(e["source"].as_str(), Some("file"|"two"|"position"|"ai"|"ogs"))
                && e["size"].as_u64().is_some_and(|n| (2..=25).contains(&n)) && e["komi"].is_number()
                && e["black"]["name"].is_string() && e["white"]["name"].is_string()
                && e["black"]["rank"].is_string() && e["white"]["rank"].is_string()
                && matches!(e["me"].as_i64(), Some(-1..=1)))?;
        }
        for (name, data) in &self.files {
            require(seen.insert(name.to_ascii_lowercase()))?;
            cap(data.len() as u64, file_limit(name).ok_or_else(invalid)?)?;
            if name == INDEX { require(safe_keys(&index))?; continue }
            if name == DELETED {
                let v = parse(data)?;
                for i in v.as_array().ok_or_else(invalid)? {
                    let id = i.as_str().ok_or_else(invalid)?;
                    require(id.starts_with("ogs-") && valid_id(id) && !ids.contains(id))?;
                }
            } else if name == CURRENT {
                let v = parse(data)?;
                require(safe_keys(&v) && v["id"].as_str().is_some_and(|id| ids.contains(id)) && v["cursor"].is_u64())?;
            } else {
                let id = name.split_once('.').ok_or_else(invalid)?.0;
                require(ids.contains(id))?;
                if name.ends_with(".sgf") {
                    require(data.trim_start().starts_with('(') && data.trim_end().ends_with(')'))?;
                } else {
                    let v = parse(data)?;
                    require(v.is_object() && safe_keys(&v))?;
                    if name.ends_with(".entry.json") { require(v["id"] == id)?; }
                }
            }
        }
        Ok(())
    }
    pub fn decode(bytes: &[u8]) -> Res<Self> {
        cap(bytes.len() as u64, MAX_ARCHIVE)?;
        let a: Self = serde_json::from_slice(bytes).map_err(|_| invalid())?;
        a.validate()?;
        Ok(a)
    }
    pub fn encode(&self) -> Res<Vec<u8>> {
        let data = serde_json::to_vec(self).map_err(io)?;
        cap(data.len() as u64, MAX_ARCHIVE)?;
        Ok(data)
    }
    pub fn preview(&self) -> Value {
        json!({"digest":self.sha256,"created":self.created,"stores":self.stores,
            "games":self.files.iter().filter(|(n,_)| n.ends_with(".sgf")).map(|(_,s)| s).collect::<Vec<_>>(),
            "reviews":self.files.keys().filter(|n| n.ends_with(".review.json")).count() })
    }
    pub fn id(&self) -> &str { &self.sha256 }
    pub fn read_backup(base: &Path, source: &str) -> Res<Self> {
        let name = match source { "beforeCoach" => BEFORE_COACH, "previous" => PREVIOUS, "daily" => AUTOMATIC, _ => return Err(invalid()) };
        let bytes = get(&base.join(name), MAX_ARCHIVE)?.ok_or_else(|| Failure::new("profile_missing"))?;
        Self::decode(&bytes)
    }
}

fn snapshot_locked(base: &Path, stores: Stores, network: Option<String>) -> Res<Archive> {
    let dir = base.join("games");
    recover_delete(&dir)?;
    let xs = entries(&dir)?;
    let mut files = BTreeMap::new();
    files.insert(INDEX.into(), json!({"v":1, "entries":xs}).to_string());
    let mut total = files[INDEX].len() as u64;
    if dir.exists() {
        for item in fs::read_dir(&dir).map_err(io)? {
            let item = item.map_err(io)?;
            let Some(name) = item.file_name().to_str().map(str::to_owned) else { continue };
            let Some(limit) = file_limit(&name) else { continue };
            if name == INDEX { continue }
            require(item.file_type().map_err(io)?.is_file())?;
            let bytes = get(&item.path(), limit)?.ok_or_else(invalid)?;
            total += bytes.len() as u64;
            cap(total, MAX_ARCHIVE)?;
            files.insert(name, String::from_utf8(bytes).map_err(|_| invalid())?);
        }
    }
    let mut a = Archive {format: FORMAT.to_string(), version:1, created:now(), stores, files, network, sha256:String::new()};
    a.sha256 = a.digest()?;
    a.validate()?;
    Ok(a)
}

fn remove_dir(p: &Path) -> Res<()> {
    match fs::remove_dir_all(p) {
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
        r => r.map_err(io),
    }
}

pub fn lease(base: &Path) -> Res<fs::File> {
    fs::create_dir_all(base).map_err(io)?;
    let lock = fs::OpenOptions::new().create(true).truncate(false).read(true).write(true).open(base.join(".masame.lock")).map_err(io)?;
    lock.try_lock().map_err(|_| Failure::new("profile_locked"))?;
    Ok(lock)
}

/// A desktop export must not truncate the previous backup, nor overwrite
/// the open application's internal files if the user navigated there.
#[cfg(any(test, not(any(target_os = "ios", target_os = "android"))))]
pub fn export_to(base: &Path, target: &Path, bytes: &[u8]) -> Res<()> {
    let parent = target.parent().ok_or_else(invalid)?.canonicalize().map_err(io)?;
    require(!parent.starts_with(base.canonicalize().map_err(io)?))?;
    let name = target.file_name().and_then(|n| n.to_str()).ok_or_else(invalid)?;
    put(&parent, name, bytes)
}

pub fn available(base: &Path) -> Value {
    json!({"beforeCoach":base.join(BEFORE_COACH).is_file(),"previous":base.join(PREVIOUS).is_file(),"daily":base.join(AUTOMATIC).is_file()})
}

impl Library {
    /// Compare the same files the portable format stores. A review badge or the
    /// length of the index alone cannot distinguish equally large libraries.
    /// Keep filenames and all current game contents on the native side.
    pub fn compare_profile(&self, base: &Path, next: &Archive) -> Res<Value> {
        let _guard = self.lock();
        let dir = base.join("games");
        recover_delete(&dir)?;
        let (mut games, mut reviews, mut missing) = (0usize, 0usize, 0usize);
        if dir.try_exists().map_err(io)? {
            for item in fs::read_dir(&dir).map_err(io)? {
                let item = item.map_err(io)?;
                let Some(name) = item.file_name().to_str().map(str::to_owned) else { continue };
                if file_limit(&name).is_none() { continue }
                require(item.file_type().map_err(io)?.is_file())?;
                if name.ends_with(".sgf") {
                    games += 1;
                    if !next.files.contains_key(&name) { missing += 1; }
                } else if name.ends_with(".review.json") {
                    reviews += 1;
                }
            }
        }
        Ok(json!({"games":games,"reviews":reviews,"missing":missing}))
    }

    pub fn archive(&self, base: &Path, stores: Stores, network: Option<String>) -> Res<Archive> {
        let _guard = self.lock();
        snapshot_locked(base, stores, network)
    }

    // This archive is independent of both the daily rotation and the restore journal.
    pub fn before_coach(&self, base: &Path, stores: Stores, network: Option<String>) -> Res<()> {
        let _guard = self.lock();
        if base.join(BEFORE_COACH).try_exists().map_err(io)? || stores.contains_key("masame.coach") {
            return Ok(());
        }
        let a = snapshot_locked(base, stores, network)?;
        if a.stores.is_empty() && a.files.len() == 1 && parse(&a.files[INDEX])?["entries"] == json!([]) { return Ok(()) }
        put(base, BEFORE_COACH, &a.encode()?)
    }

    pub fn daily(&self, base: &Path, stores: Stores, network: Option<String>) -> Res<()> {
        let _guard = self.lock();
        let path = base.join(AUTOMATIC);
        if let Ok(age) = path.metadata().and_then(|m| m.modified()).and_then(|m| m.elapsed().map_err(std::io::Error::other)) {
            if age.as_secs() < 86_400 { return Ok(()) }
        }
        let a = snapshot_locked(base, stores, network)?;
        if a.stores.is_empty() && a.files.len() == 1 && parse(&a.files[INDEX])?["entries"] == json!([]) { return Ok(()) }
        put(base, AUTOMATIC, &a.encode()?)
    }

    /// The new games are fully materialized before changing the active directory.
    /// After either rename, no game command can proceed until the WebView commits
    /// the portable stores on next launch. Pre-commit crashes are replayable.
    pub fn stage(&self, base: &Path, next: &Archive, stores: Stores, network: Option<String>) -> Res<()> {
        let _guard = self.lock();
        next.validate()?;
        let previous = snapshot_locked(base, stores, network)?;
        let tx = base.join(SWAP);
        let games = base.join("games");
        let fresh = tx.join("new");
        fs::create_dir_all(&games).map_err(io)?;
        fs::create_dir(&tx).map_err(io)?;
        let attempt = (|| {
            fs::create_dir(&fresh).map_err(io)?;
            for (name,data) in &next.files { put(&fresh,name,data.as_bytes())?; }
            put(base, PREVIOUS, &previous.encode()?)?;
            put(&tx, "intent.json", json!({"stores":next.stores, "previous":previous.stores,
                "network":next.network,"priorNetwork":previous.network}).to_string().as_bytes())?;
            fs::rename(&games,tx.join("old")).map_err(io)?;
            fs::rename(&fresh,&games).map_err(io)?;
            put(&tx,"installed",b"1")
        })();
        if attempt.is_err() { undo_swap(base)?; }
        attempt
    }

    pub fn pending(&self, base: &Path) -> Res<Option<Value>> {
        let _guard = self.lock();
        let tx = base.join(SWAP);
        if !tx.exists() { return Ok(None) }
        if !tx.join("installed").is_file() { undo_swap(base)?; return Ok(None) }
        let raw = get(&tx.join("intent.json"), 6 * 2 * MAX_STORES)?.ok_or_else(invalid)?;
        let intent: Value = serde_json::from_slice(&raw).map_err(|_| invalid())?;
        for k in ["stores","previous"] { validate_stores(&serde_json::from_value(intent[k].clone()).map_err(|_| invalid())?)?; }
        Ok(Some(intent))
    }

    pub fn finish_profile(&self, base: &Path, commit: bool) -> Res<()> {
        let _guard = self.lock();
        let tx = base.join(SWAP);
        if !tx.join("installed").is_file() { return Err(invalid()) }
        if !commit { return undo_swap(base) }
        let done = base.join(DONE);
        tidy_completed(base)?;
        fs::rename(&tx,&done).map_err(io)?;
        // The verified previous archive remains available for a deliberate rollback.
        let _ = tidy_completed(base);
        Ok(())
    }
}

// A future extension, a damaged legacy index or an unrelated file manually placed
// in games/ is not part of the archive. Never discard it during a profile swap.
fn tidy_completed(base: &Path) -> Res<()> {
    let done = base.join(DONE);
    let old = done.join("old");
    if old.exists() {
        let saved = base.join(format!("profile-other-{}",now()));
        for item in fs::read_dir(&old).map_err(io)? {
            let item = item.map_err(io)?;
            let supported = item.file_name().to_str().and_then(file_limit).is_some();
            if supported && item.file_type().map_err(io)?.is_file() { continue }
            if !saved.exists() { fs::create_dir(&saved).map_err(io)?; }
            fs::rename(item.path(),saved.join(item.file_name())).map_err(io)?;
        }
    }
    remove_dir(&done)
}

fn undo_swap(base: &Path) -> Res<()> {
    let tx = base.join(SWAP);
    let old = tx.join("old");
    let games = base.join("games");
    if old.exists() {
        if games.exists() { fs::rename(&games,tx.join("unused")).map_err(io)?; }
        fs::rename(old,games).map_err(io)?;
    }
    remove_dir(&tx)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    struct Temp(PathBuf);
    impl Drop for Temp {
        fn drop(&mut self) { let _ = fs::remove_dir_all(&self.0); }
    }
    fn sandbox(test: &str) -> Temp {
        let path = std::env::temp_dir().join(format!("masame-profile-{test}-{}-{}", std::process::id(), TMP.fetch_add(1,Ordering::Relaxed)));
        fs::create_dir(&path).unwrap();
        Temp(path)
    }
    fn e(id: &str) -> Value {
        json!({"id":id,"source":"ai","size":9,"komi":6.5,"date":1234,"handicap":0,"me":1,
            "black":{"name":"Joueur","rank":"5k"},"white":{"name":"KataGo","rank":"3k"}})
    }
    fn stores(rank: &str) -> Stores {
        Stores::from([("baduk.settings".into(),json!({"myRank":rank}).to_string()),
            ("masame.journal".into(),"[]".into()),
            ("masame.stones".into(),json!({"v":1,"renewedAt":0,"said":["ambre"]}).to_string())])
    }
    fn game(lib: &Library, base: &Path, id: &str) {
        let games = base.join("games");
        lib.checkpoint(&games, "(;SZ[9]C[白];B[aa])", e(id), json!({"id":id,"cursor":1})).unwrap();
        lib.sidecar_write(&games,id,"review",&json!({"v":2,"leads":[-1.25,0.5]})).unwrap();
    }
    #[test]
    fn preview_counts_local_files_without_exposing_names_or_equating_equal_totals() {
        let (a, b) = (sandbox("source"), sandbox("local"));
        let lib = Library::default();
        game(&lib, &a.0, "shared");
        game(&lib, &a.0, "only-in-backup");
        let archive = lib.archive(&a.0, stores("5k"), None).unwrap();
        assert_eq!(lib.compare_profile(&b.0, &archive).unwrap(), json!({"games":0,"reviews":0,"missing":0}));
        game(&lib, &b.0, "shared");
        game(&lib, &b.0, "only-local");
        let dir = b.0.join("games");
        fs::remove_file(dir.join("shared.review.json")).unwrap();
        fs::write(dir.join("unrelated.data"), "ignored").unwrap();
        assert_eq!(lib.compare_profile(&b.0, &archive).unwrap(), json!({"games":2,"reviews":1,"missing":1}));
        assert_eq!(lib.compare_profile(&a.0, &archive).unwrap(), json!({"games":2,"reviews":2,"missing":0}));
        assert!(lib.read(&dir, "only-local").is_ok());
        assert!(lib.pending(&b.0).unwrap().is_none());
    }

    #[test]
    fn round_trip_overwrite_rollback_and_secret_exclusions() {
        let (a,b) = (sandbox("new"),sandbox("old"));
        let lib = Library::default();
        game(&lib,&a.0,"ai-new");
        game(&lib,&b.0,"ai-old");
        lib.delete(&a.0.join("games"),"ogs-42").unwrap();
        fs::write(a.0.join("session.json"),"unrelated").unwrap();
        fs::write(a.0.join("games").join("ogs-session.json"),"unrelated").unwrap();
        let bytes = lib.archive(&a.0,stores("5k"),Some("model-1".into())).unwrap().encode().unwrap();
        assert!(!std::str::from_utf8(&bytes).unwrap().contains("unrelated"));
        let new = Archive::decode(&bytes).unwrap();
        lib.stage(&b.0,&new,stores("20k"),None).unwrap();
        let fresh = Library::default();
        let games = b.0.join("games");
        assert!(fresh.write(&games,"ai-new",Some("(;)"),None).is_err());
        let pending = fresh.pending(&b.0).unwrap().unwrap();
        assert_eq!(pending["stores"]["baduk.settings"],stores("5k")["baduk.settings"]);
        assert_eq!(pending["previous"]["baduk.settings"],stores("20k")["baduk.settings"]);
        fresh.finish_profile(&b.0,true).unwrap();
        assert_eq!(fresh.list(&games).unwrap()[0]["id"],"ai-new");
        assert_eq!(fresh.current_read(&games).unwrap()["cursor"],1);
        assert_eq!(fresh.sidecar_read(&games,"ai-new","review").unwrap()["leads"][0],-1.25);
        assert!(!fresh.admit(&games,"ogs-42",false).unwrap());
        let previous = Archive::read_backup(&b.0,"previous").unwrap();
        assert_eq!(previous.stores,stores("20k"));
        fresh.stage(&b.0,&previous,stores("5k"),None).unwrap();
        fresh.finish_profile(&b.0,true).unwrap();
        assert_eq!(fresh.list(&games).unwrap()[0]["id"],"ai-old");
        assert!(fresh.pending(&b.0).unwrap().is_none());
        assert!(fresh.read(&games,"ai-new").is_err());
    }
    #[test]
    fn rejects_changed_json_untrusted_files_future_versions_and_private_stores() {
        let d = sandbox("reject");
        let lib = Library::default();
        game(&lib,&d.0,"ai-game");
        let mut a = lib.archive(&d.0,stores("5k"),None).unwrap();
        a.created += 1;
        assert!(Archive::decode(&a.encode().unwrap()).is_err());
        a.version = 2;
        a.sha256 = a.digest().unwrap();
        assert!(a.validate().is_err());
        a.version = 1;
        for name in ["../test.sgf", "/tmp/user.sgf", "bad\\hello.sgf", "NUL.sgf", "lpt1.sgf", "id.secret.json", "AI-GAME.sgf"] {
            a.files.insert(name.into(),"(;)".into());
            a.sha256 = a.digest().unwrap();
            assert!(a.validate().is_err(),"{name}");
            a.files.remove(name);
        }
        let mut private = stores("5k");
        private.insert("masame.ogs.device".into(),"{}".into());
        assert!(lib.archive(&d.0,private,None).is_err());
        assert!(lib.archive(&d.0,Stores::from([("baduk.settings".into(),r#"{"access_token":"example"}"#.into())]),None).is_err());
        assert!(!d.0.join(SWAP).exists());
        assert_eq!(lib.list(&d.0.join("games")).unwrap().len(),1);
    }
    #[test]
    fn quota_failure_or_interrupted_rename_recovers_original_directory() {
        let (a,b) = (sandbox("next"),sandbox("origin"));
        let lib = Library::default();
        game(&lib,&a.0,"ai-new");
        game(&lib,&b.0,"ai-old");
        let archive = lib.archive(&a.0,stores("2d"),None).unwrap();
        lib.stage(&b.0,&archive,stores("1k"),None).unwrap();
        lib.finish_profile(&b.0,false).unwrap();
        let games = b.0.join("games");
        assert_eq!(lib.list(&games).unwrap()[0]["id"],"ai-old");
        let tx = b.0.join(SWAP);
        fs::create_dir(&tx).unwrap();
        fs::rename(&games,tx.join("old")).unwrap();
        assert!(Library::default().pending(&b.0).unwrap().is_none());
        assert_eq!(lib.list(&games).unwrap()[0]["id"],"ai-old");
    }
    #[test]
    fn replay_interrupted_checkpoint_rebuild_missing_or_corrupt_index_skip_optouts() {
        let d = sandbox("journal");
        let games = d.0.join("games");
        let lib = Library::default();
        game(&lib,&d.0,"ai-current");
        let checkpoint = json!({"sgf":"(;SZ[9];B[ab];W[bc])","entry":e("ai-current"),"current":{"id":"ai-current","cursor":2}});
        put(&games,CHECKPOINT,checkpoint.to_string().as_bytes()).unwrap();
        assert_eq!(Library::default().current_read(&games).unwrap()["cursor"],2);
        assert!(!games.join(CHECKPOINT).exists());
        assert_eq!(lib.read(&games,"ai-current").unwrap(),"(;SZ[9];B[ab];W[bc])");
        fs::remove_file(games.join(INDEX)).unwrap();
        assert_eq!(lib.list(&games).unwrap()[0],e("ai-current"));
        fs::write(games.join(INDEX),b"{").unwrap();
        fs::write(games.join("file-old.sgf"),"(;SZ[13])").unwrap();
        fs::write(games.join("ogs-87.sgf"),"(;SZ[9])").unwrap();
        save_deleted(&games,&["ogs-87".to_string()]).unwrap();
        let xs = lib.list(&games).unwrap();
        assert_eq!(xs.len(),2);
        assert!(xs.iter().any(|x| x["id"]=="file-old" && x["recoverMetadata"]==true));
        assert!(xs.iter().all(|x| x["id"]!="ogs-87"));
        assert!(games.join("index.json.bad").exists());
    }
    #[test]
    fn export_is_atomic_and_cannot_target_the_open_profile() {
        let (d, out) = (sandbox("internal"), sandbox("external"));
        let lib = Library::default();
        game(&lib, &d.0, "ai-current");
        let bytes = lib.archive(&d.0, stores("5k"), None).unwrap().encode().unwrap();
        let target = out.0.join("étude.masame");
        fs::write(&target, "old").unwrap();
        export_to(&d.0, &target, &bytes).unwrap();
        assert_eq!(Archive::decode(&fs::read(&target).unwrap()).unwrap().stores, stores("5k"));
        assert!(export_to(&d.0, &d.0.join("games").join(INDEX), &bytes).is_err());
        assert_eq!(lib.list(&d.0.join("games")).unwrap()[0]["id"], "ai-current");
        let folder = out.0.join("folder");
        fs::create_dir(&folder).unwrap();
        assert!(export_to(&d.0, &folder, &bytes).is_err());
        assert_eq!(fs::read_dir(&out.0).unwrap().count(), 2);
    }
    #[test]
    fn unmodified_legacy_copy_survives_coaching_and_restore() {
        let d = sandbox("before-coach");
        let lib = Library::default();
        game(&lib, &d.0, "ai-before");
        lib.before_coach(&d.0, stores("20k"), None).unwrap();
        lib.before_coach(&d.0, stores("9k"), None).unwrap();
        let mut after = stores("8k");
        after.insert("masame.coach".into(), json!({"v":1,"mode":"off","positions":[],"attempts":[],"quiet":0}).to_string());
        lib.daily(&d.0, after.clone(), None).unwrap();
        let prior = Archive::read_backup(&d.0, "beforeCoach").unwrap();
        assert_eq!(prior.stores, stores("20k"));
        assert_eq!(Archive::read_backup(&d.0, "daily").unwrap().stores, after);
        lib.stage(&d.0, &prior, after.clone(), None).unwrap();
        lib.finish_profile(&d.0, true).unwrap();
        assert_eq!(Archive::read_backup(&d.0, "previous").unwrap().stores, after);
        assert_eq!(Archive::read_backup(&d.0, "beforeCoach").unwrap().stores, stores("20k"));
    }
    #[test]
    fn single_writer_and_once_a_day_snapshot() {
        let d = sandbox("lock");
        let held = lease(&d.0).unwrap();
        assert!(lease(&d.0).is_err());
        drop(held);
        let _next = lease(&d.0).unwrap();
        let lib = Library::default();
        game(&lib,&d.0,"ai-current");
        lib.daily(&d.0,stores("20k"),None).unwrap();
        lib.daily(&d.0,stores("1d"),None).unwrap();
        assert_eq!(Archive::read_backup(&d.0,"daily").unwrap().stores,stores("20k"));
    }
}
