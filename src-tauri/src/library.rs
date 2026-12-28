// Native command boundary. The portable store is also exercised without the GUI runtime.
#[path = "library_store.rs"]
mod store;
pub use store::Library;
use crate::failure::{Failure, Res};
use serde_json::Value;
use std::path::PathBuf;
use tauri::{AppHandle, State};
fn io(e: impl ToString) -> Failure { Failure::with("library_io", e) }

fn dir(app: &AppHandle) -> Res<PathBuf> { Ok(crate::data_dir(app).map_err(|e| io(e.detail.unwrap_or_default()))?.join("games")) }

// async: off the main thread, since every write syncs to disk.
#[tauri::command]
pub async fn library_list(app: AppHandle, lib: State<'_, Library>) -> Res<Vec<Value>> { lib.list(&dir(&app)?) }
#[tauri::command]
pub async fn library_admit(app: AppHandle, lib: State<'_, Library>, id: String, reimport: bool) -> Res<bool> { lib.admit(&dir(&app)?, &id, reimport) }
#[tauri::command]
pub async fn library_read(app: AppHandle, lib: State<'_, Library>, id: String) -> Res<String> { lib.read(&dir(&app)?, &id) }
#[tauri::command]
pub async fn library_write(app: AppHandle, lib: State<'_, Library>, id: String, sgf: Option<String>, entry: Option<Value>) -> Res<()> {
    lib.write(&dir(&app)?, &id, sgf.as_deref(), entry)
}
#[tauri::command]
pub async fn library_delete(app: AppHandle, lib: State<'_, Library>, id: String) -> Res<()> { lib.delete(&dir(&app)?, &id) }
#[tauri::command]
pub async fn library_sidecar_read(app: AppHandle, lib: State<'_, Library>, id: String, name: String) -> Res<Value> { lib.sidecar_read(&dir(&app)?, &id, &name) }
#[tauri::command]
pub async fn library_sidecar_write(app: AppHandle, lib: State<'_, Library>, id: String, name: String, json: Value) -> Res<()> {
    lib.sidecar_write(&dir(&app)?, &id, &name, &json)
}
#[tauri::command]
pub async fn library_current_read(app: AppHandle, lib: State<'_, Library>) -> Res<Value> { lib.current_read(&dir(&app)?) }
#[tauri::command]
pub async fn library_current_write(app: AppHandle, lib: State<'_, Library>, json: Value) -> Res<()> { lib.current_write(&dir(&app)?, &json) }

#[tauri::command]
pub async fn library_checkpoint(app: AppHandle, lib: State<'_, Library>, sgf: String, entry: Value, current: Value) -> Res<()> {
    lib.checkpoint(&dir(&app)?, &sgf, entry, current)
}

use store::profile::{self, Archive, Stores};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_fs::{FsExt, OpenOptions};
use std::io::Read;
#[cfg(mobile)]
use std::io::Write;
use std::sync::Mutex;

#[derive(Default)]
pub struct Preview(Mutex<Option<Archive>>);

#[cfg(desktop)]
pub fn lease(app: &AppHandle) -> Res<std::fs::File> {
    profile::lease(&crate::data_dir(app)?)
}

#[tauri::command]
pub async fn profile_status(app: AppHandle) -> Res<Value> {
    Ok(profile::available(&crate::data_dir(&app)?))
}

#[tauri::command]
pub async fn profile_pending(app: AppHandle, lib: State<'_, Library>) -> Res<Option<Value>> {
    lib.pending(&crate::data_dir(&app)?)
}

#[tauri::command]
pub async fn profile_finish(app: AppHandle, lib: State<'_, Library>, commit: bool) -> Res<()> {
    let base = crate::data_dir(&app)?;
    let pending = lib.pending(&base)?.ok_or_else(|| Failure::new("profile_invalid"))?;
    let network = &pending[if commit { "network" } else { "priorNetwork" }];
    let compatible = network.as_str().is_some_and(|n| crate::networks::valid_name(n) && crate::networks::listed(n));
    if compatible || network.is_null() { crate::write_setting(&app, "activeNetwork", network.clone())?; }
    lib.finish_profile(&base, commit)
}

#[tauri::command]
pub async fn profile_before_coach(app: AppHandle, lib: State<'_, Library>, stores: Stores) -> Res<()> {
    lib.before_coach(&crate::data_dir(&app)?, stores, crate::active_network(&app))
}

#[tauri::command]
pub async fn profile_daily(app: AppHandle, lib: State<'_, Library>, stores: Stores) -> Res<()> {
    lib.daily(&crate::data_dir(&app)?, stores, crate::active_network(&app))
}

#[tauri::command]
pub async fn profile_export(app: AppHandle, lib: State<'_, Library>, stores: Stores, title: String) -> Res<bool> {
    let Some(path) = app.dialog().file().set_title(title).add_filter("Masame", &["masame"])
        .set_file_name("Masame.masame").blocking_save_file() else { return Ok(false) };
    let base = crate::data_dir(&app)?;
    let bytes = lib.archive(&base, stores, crate::active_network(&app))?.encode()?;
    #[cfg(desktop)]
    profile::export_to(&base, &path.into_path().map_err(io)?, &bytes)?;
    #[cfg(mobile)]
    {
        // Document providers may expose a URI instead of a path.
        let mut opts = OpenOptions::new();
        opts.create(true).write(true).truncate(true);
        let result = app.fs().open(path.clone(), opts).and_then(|mut f| {
            f.write_all(&bytes)?;
            f.sync_all()
        });
        #[cfg(target_os = "ios")]
        let _ = app.fs().stop_accessing_security_scoped_resource(path);
        result.map_err(io)?;
    }
    Ok(true)
}

/// The chosen archive is kept in memory between inspection and confirmation. No second
/// filesystem read can silently substitute another profile for the one the player approved.
#[tauri::command]
pub async fn profile_preview(app: AppHandle, lib: State<'_, Library>, preview: State<'_, Preview>, source: String, title: String) -> Res<Option<Value>> {
    preview.0.lock().map_err(io)?.take();
    let archive = if source == "file" {
        let picker = app.dialog().file().set_title(title);
        #[cfg(desktop)]
        let picker = picker.add_filter("Masame", &["masame"]);
        let Some(path) = picker.blocking_pick_file() else { return Ok(None) };
        let mut opts = OpenOptions::new();
        opts.read(true);
        let mut bytes = Vec::new();
        let result = app.fs().open(path.clone(), opts).and_then(|f| f.take(profile::MAX_ARCHIVE + 1).read_to_end(&mut bytes));
        #[cfg(target_os = "ios")]
        let _ = app.fs().stop_accessing_security_scoped_resource(path);
        result.map_err(io)?;
        Archive::decode(&bytes)?
    } else { Archive::read_backup(&crate::data_dir(&app)?, &source)? };
    let mut result = archive.preview();
    if cfg!(desktop) {
        result["current"] = lib.compare_profile(&crate::data_dir(&app)?, &archive)?;
    }
    *preview.0.lock().map_err(io)? = Some(archive);
    Ok(Some(result))
}

#[tauri::command]
pub fn profile_cancel(preview: State<'_, Preview>) -> Res<()> {
    preview.0.lock().map_err(io)?.take();
    Ok(())
}

#[tauri::command]
pub async fn profile_apply(app: AppHandle, lib: State<'_, Library>, preview: State<'_, Preview>, digest: String, stores: Stores) -> Res<()> {
    let archive = preview.0.lock().map_err(io)?.take().filter(|a| a.id() == digest)
        .ok_or_else(|| Failure::new("profile_invalid"))?;
    lib.stage(&crate::data_dir(&app)?, &archive, stores, crate::active_network(&app))
}
