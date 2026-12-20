// Both mobile 0.5.0 tags point to 6e942f0. Seed the *old* files directly:
// the 1.0 writer would add per-game metadata and hide compatibility bugs.
use crate::library::profile::{Archive, Stores};
use crate::library::Library;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};

const LIVE: &str = "ai-mvi28ao0-evem1a";
const STUDY: &str = "file-1gla954j9jpw9";
const FIXTURE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../fixtures/mobile-050/games");

struct Profile(PathBuf);
impl Drop for Profile {
    fn drop(&mut self) { let _ = fs::remove_dir_all(&self.0); }
}

fn install(name: &str) -> Profile {
    let base = std::env::temp_dir().join(format!("masame-050-{name}-{}", std::process::id()));
    fs::create_dir(&base).unwrap();
    let profile = Profile(base);
    let dir = profile.0.join("games");
    fs::create_dir(&dir).unwrap();
    for file in fs::read_dir(FIXTURE).unwrap() {
        let file = file.unwrap();
        fs::copy(file.path(), dir.join(file.file_name())).unwrap();
    }
    profile
}

fn fixture(name: &str) -> Value {
    serde_json::from_slice(&fs::read(Path::new(FIXTURE).join(name)).unwrap()).unwrap()
}

fn original_sgf(id: &str) -> String {
    fs::read_to_string(Path::new(FIXTURE).join(format!("{id}.sgf"))).unwrap()
}

fn assert_study(lib: &Library, dir: &Path) {
    let xs = lib.list(dir).unwrap();
    assert_eq!(xs.len(), 2);
    assert_eq!(xs[1], fixture("index.json")["entries"][0]);
    let review = lib.sidecar_read(dir, STUDY, "review").unwrap();
    assert_eq!(review, fixture(&format!("{STUDY}.review.json")));
    assert_eq!(lib.read(dir, STUDY).unwrap(), original_sgf(STUDY));
}

fn assert_legacy(lib: &Library, dir: &Path) {
    assert_study(lib, dir);
    assert_eq!(lib.list(dir).unwrap()[0], fixture("index.json")["entries"][1]);
    assert_eq!(lib.current_read(dir).unwrap(), fixture("current.json"));
    assert_eq!(lib.read(dir, LIVE).unwrap(), original_sgf(LIVE));
}

#[test]
fn opening_050_preserves_the_original_library_and_paused_variation() {
    let profile = install("open");
    let dir = profile.0.join("games");
    let lib = Library::default();
    assert_legacy(&lib, &dir);
    let current = lib.current_read(&dir).unwrap();
    assert_eq!(current["line"], json!([0, 0, 1, 0]));
    assert_eq!(current["clock"]["turn"], Value::Null);
    assert_eq!(current["clock"]["b"]["main"], 288250);
    assert_eq!(fs::read_dir(&dir).unwrap().count(), 5);
    for file in fs::read_dir(FIXTURE).unwrap() {
        let file = file.unwrap();
        assert_eq!(fs::read(dir.join(file.file_name())).unwrap(), fs::read(file.path()).unwrap());
    }
}

#[test]
fn first_checkpoint_adds_resume_data_without_losing_the_other_record() {
    let profile = install("checkpoint");
    let dir = profile.0.join("games");
    let lib = Library::default();
    let mut current = lib.current_read(&dir).unwrap();
    current["line"] = json!([0, 0, 1]); // 1.0 omits trailing first-child indices
    let mut entry = lib.list(&dir).unwrap().remove(0);
    entry["resume"] = current.clone();
    let sgf = lib.read(&dir, LIVE).unwrap().replace("Masame:0.5.0", "Masame:1.0.0");
    lib.checkpoint(&dir, &sgf, entry.clone(), current.clone()).unwrap();

    let reopened = Library::default();
    assert_study(&reopened, &dir);
    assert_eq!(reopened.read(&dir, LIVE).unwrap(), sgf);
    assert_eq!(reopened.list(&dir).unwrap()[0], entry);
    assert_eq!(reopened.sidecar_read(&dir, LIVE, "entry").unwrap(), entry);
    assert_eq!(reopened.current_read(&dir).unwrap(), current);
}

#[test]
fn daily_backup_restores_a_050_library_and_can_be_undone() {
    let profile = install("daily");
    let base = &profile.0;
    let dir = base.join("games");
    let lib = Library::default();
    let old = json!({"lang":"fr","renderer":"3d","aiRank":"5k"});
    let settings = Stores::from([("baduk.settings".into(), old.to_string())]);
    lib.daily(base, settings.clone(), None).unwrap();
    let daily = Archive::read_backup(base, "daily").unwrap();
    assert_eq!(daily.preview()["reviews"], 1);
    lib.delete(&dir, STUDY).unwrap(); // only in this disposable profile
    assert_eq!(lib.compare_profile(base, &daily).unwrap(), json!({"games":1,"reviews":0,"missing":0}));
    lib.stage(base, &daily, Stores::new(), None).unwrap();
    let restarted = Library::default();
    assert_eq!(restarted.pending(base).unwrap().unwrap()["stores"], json!(settings));
    restarted.finish_profile(base, true).unwrap();
    assert_legacy(&restarted, &dir);

    let previous = Archive::read_backup(base, "previous").unwrap();
    restarted.stage(base, &previous, settings, None).unwrap();
    restarted.finish_profile(base, true).unwrap();
    assert_eq!(restarted.list(&dir).unwrap(), vec![fixture("index.json")["entries"][1].clone()]);
    assert_eq!(restarted.current_read(&dir).unwrap(), fixture("current.json"));
    assert!(restarted.read(&dir, STUDY).is_err());
}
