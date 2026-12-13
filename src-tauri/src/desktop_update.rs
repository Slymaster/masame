// The updater selects OS-arch-installer first, then falls back to OS-arch.
// Our historical linux-x86_64 entry is an AppImage. Never install it as a system package.
use crate::failure::{Failure, Res};
use serde_json::Value;
use tauri::utils::config::BundleType;
use tauri_plugin_updater::Update;

/// The update mutex serialises attempts. Keep a separate, very short lock so a cancel
/// command never has to wait for the network. Only the download is cancellable.
#[derive(Default)]
pub(crate) struct Transfer(std::sync::Mutex<Option<tokio::sync::oneshot::Sender<()>>>);

impl Transfer {
    pub fn cancel(&self) -> bool {
        self.0.lock().unwrap().take().is_some_and(|stop| stop.send(()).is_ok())
    }

    pub async fn run<T>(&self, fetch: impl std::future::Future<Output = Res<T>>) -> Res<T> {
        let (stop, mut stopped) = tokio::sync::oneshot::channel();
        *self.0.lock().unwrap() = Some(stop);
        let cancelled = || Failure::new("update_cancelled");
        let result = tokio::select! {
            biased;
            _ = &mut stopped => Err(cancelled()),
            result = fetch => result,
        };
        // A cancellation accepted in the very same poll as the last chunk must also win.
        // Once we disarm the sender, the installer is outside the reach of this command.
        if self.0.lock().unwrap().take().is_none() { Err(cancelled()) } else { result }
    }
}

#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub(crate) enum Package {
    Native,
    AppImage,
    Deb,
    Rpm,
    Unknown,
}

impl Package {
    pub fn running() -> Self {
        if cfg!(target_os = "linux") {
            Self::linux(tauri::utils::platform::bundle_type())
        } else {
            Self::Native // Windows NSIS and macOS app use Tauri's native updater.
        }
    }

    fn linux(bundle: Option<BundleType>) -> Self {
        match bundle {
            Some(BundleType::AppImage) => Self::AppImage,
            Some(BundleType::Deb) => Self::Deb,
            Some(BundleType::Rpm) => Self::Rpm,
            _ => Self::Unknown,
        }
    }

    pub fn system_format(self) -> Option<&'static str> {
        match self {
            Self::Deb => Some("deb"),
            Self::Rpm => Some("rpm"),
            _ => None,
        }
    }

    pub fn accepts(self, update: &Update) -> bool {
        self.matches(
            &update.raw_json,
            update.download_url.as_str(),
            &update.signature,
            std::env::consts::ARCH,
        )
    }

    fn matches(self, manifest: &Value, url: &str, signature: &str, arch: &str) -> bool {
        if signature.trim().is_empty() {
            return false;
        }
        let path = url.split(['?', '#']).next().unwrap_or("");
        match self {
            Self::Native => true,
            Self::Unknown => false,
            Self::AppImage => path.ends_with(".AppImage"),
            Self::Deb | Self::Rpm => {
                let ext = self.system_format().unwrap();
                let entry = &manifest["platforms"][format!("linux-{arch}-{ext}")];
                path.ends_with(&format!(".{ext}"))
                    && entry["url"] == url
                    && entry["signature"] == signature
            }
        }
    }

    fn valid_payload(self, bytes: &[u8]) -> bool {
        match self {
            Self::Deb => bytes.starts_with(b"!<arch>\ndebian-binary"),
            Self::Rpm => bytes.len() > 96 && bytes.starts_with(&[0xed, 0xab, 0xee, 0xdb]),
            Self::AppImage => bytes.starts_with(b"\x7fELF") && bytes.get(8..11) == Some(b"AI\x02"),
            Self::Native => true,
            Self::Unknown => false,
        }
    }

    // Only call after Update::download has checked both the signature and signed version.
    pub fn validate(self, bytes: &[u8]) -> Res<()> {
        if self.valid_payload(bytes) {
            Ok(())
        } else {
            Err(Failure::new("update_format"))
        }
    }

    pub fn install(self, update: Update, bytes: Vec<u8>) -> Res<()> {
        self.validate(&bytes)?;
        #[cfg(target_os = "linux")]
        if self.system_format().is_some() {
            return linux::install(self, &bytes);
        }
        update
            .install(bytes)
            .map_err(|e| Failure::with("update_failed", e))
    }
}

// No shell, no password entry inside Masame and no alternative prompt after cancellation.
#[cfg(any(target_os = "linux", test))]
fn manager(package: Package) -> Res<(&'static str, &'static str)> {
    match package {
        Package::Deb => Ok(("/usr/bin/dpkg", "--install")),
        Package::Rpm => Ok(("/usr/bin/rpm", "-U")),
        _ => Err(Failure::new("update_format")),
    }
}

#[cfg(any(target_os = "linux", test))]
fn installation_result(code: Option<i32>) -> Res<()> {
    match code {
        Some(0) => Ok(()),
        Some(126) => Err(Failure::new("update_cancelled")),
        Some(127) => Err(Failure::new("update_permission")),
        _ => Err(Failure::new("update_package")),
    }
}

#[cfg(target_os = "linux")]
pub(crate) mod linux {
    use super::*;
    use rustix::fs::{fcntl_add_seals, memfd_create, MemfdFlags, SealFlags};
    use std::fs::File;
    use std::io::{Seek, Write};
    use std::os::fd::AsRawFd;
    use std::path::Path;
    use std::process::{Command, Stdio};
    use tauri::Manager;

    const PKEXEC: &str = "/usr/bin/pkexec";

    // A relocated binary would restart the old copy after upgrading /usr/bin/masame.
    pub fn preflight(app: &tauri::AppHandle, package: Package) -> Res<()> {
        if package.system_format().is_none() {
            return Ok(());
        }
        if !Path::new(PKEXEC).is_file() || !Path::new(manager(package)?.0).is_file() {
            return Err(Failure::new("update_tools"));
        }
        let expected = Path::new("/usr/bin/masame");
        if app.env().appimage.is_some()
            || !expected.is_file()
            || tauri::utils::platform::current_exe().as_deref().ok() != Some(expected)
        {
            return Err(Failure::new("update_location"));
        }
        Ok(())
    }

    // Keep the verified bytes immutable across the system authorization dialog.
    // The path names our open file descriptor, never a user-selected file or a shell argument.
    fn sealed(bytes: &[u8]) -> std::io::Result<File> {
        let mut file = File::from(memfd_create(
            "masame-update",
            MemfdFlags::CLOEXEC | MemfdFlags::ALLOW_SEALING,
        )?);
        file.write_all(bytes)?;
        file.rewind()?;
        fcntl_add_seals(
            &file,
            SealFlags::WRITE | SealFlags::GROW | SealFlags::SHRINK | SealFlags::SEAL,
        )?;
        Ok(file)
    }

    fn package_path(file: &File) -> String {
        format!("/proc/{}/fd/{}", std::process::id(), file.as_raw_fd())
    }

    pub(super) fn install(package: Package, bytes: &[u8]) -> Res<()> {
        let (program, action) = manager(package)?;
        let file = sealed(bytes).map_err(|_| Failure::new("update_stage"))?;
        let status = Command::new(PKEXEC)
            .args(["--disable-internal-agent", program, action])
            .arg(package_path(&file))
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map_err(|_| Failure::new("update_tools"))?;
        installation_result(status.code())
    }

    #[test]
    fn verified_data_cannot_be_replaced_while_waiting_for_authentication() {
        let mut file = sealed(b"original bytes").unwrap();
        assert!(file.write_all(b"replacement").is_err());
        assert!(file.set_len(0).is_err());
        assert_eq!(
            std::fs::read(package_path(&file)).unwrap(),
            b"original bytes"
        );
    }

    #[test]
    #[ignore = "requires Linux packages built by the desktop CI job"]
    fn packaged_update_inputs() {
        // The Ubuntu builder has the wrong package database for an RPM. Check
        // format, architecture and the transaction path without installing or
        // trying to satisfy distribution-specific dependencies on this host.
        for (kind, var, flags) in [
            (
                Package::Deb,
                "MASAME_TEST_DEB",
                &["--no-act", "--force-not-root", "--force-depends"][..],
            ),
            (Package::Rpm, "MASAME_TEST_RPM", &["--test", "--nodeps"][..]),
        ] {
            let bytes = std::fs::read(std::env::var_os(var).unwrap()).unwrap();
            kind.validate(&bytes).unwrap();
            let file = sealed(&bytes).unwrap();
            let (program, action) = manager(kind).unwrap();
            let result = Command::new(program)
                .args(flags)
                .arg(action)
                .arg(package_path(&file))
                .stdin(Stdio::null())
                .output()
                .unwrap();
            assert!(
                result.status.success(),
                "{program} dry run failed: {}",
                String::from_utf8_lossy(&result.stderr)
            );
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[tokio::test]
    async fn cancel_releases_a_stalled_transfer_and_allows_a_fresh_attempt() {
        let task = Transfer::default();
        assert!(!task.cancel());
        let download = task.run(std::future::pending::<Res<()>>());
        tokio::pin!(download);
        assert!(futures_util::poll!(&mut download).is_pending());
        assert!(task.cancel());
        assert!(!task.cancel());
        assert_eq!(download.await, Err(Failure::new("update_cancelled")));
        assert_eq!(task.run(async { Ok(42) }).await, Ok(42));
        assert!(!task.cancel());
    }

    #[tokio::test]
    async fn accepted_cancellation_beats_simultaneous_completion() {
        let task = Transfer::default();
        let result = task.run(async {
            assert!(task.cancel());
            Ok(vec![1, 2, 3])
        }).await;
        assert_eq!(result, Err(Failure::new("update_cancelled")));
        assert!(!task.cancel());
    }

    #[tokio::test]
    async fn failures_do_not_arm_a_late_cancel_or_cancel_the_next_attempt() {
        let task = Transfer::default();
        let failure = Err::<(), _>(Failure::new("update_failed"));
        assert_eq!(task.run(async { failure.clone() }).await, failure);
        assert!(!task.cancel());
        assert_eq!(task.run(async { Ok(()) }).await, Ok(()));
        assert!(!task.cancel());
    }

    #[test]
    fn linux_requires_the_installed_package_and_the_correct_signed_entry() {
        let app = "https://example.org/Masame.AppImage";
        let deb = "https://example.org/Masame.deb";
        let rpm = "https://example.org/Masame.rpm";
        let legacy = json!({"platforms":{"linux-x86_64":{"url":app,"signature":"old"}}});
        assert!(Package::AppImage.matches(&legacy, app, "old", "x86_64"));
        let v = json!({"platforms":{
            "linux-x86_64-deb":{"url":deb,"signature":"deb"},
            "linux-x86_64-rpm":{"url":rpm,"signature":"rpm"}
        }});
        for (bundle, url, sig) in [(BundleType::Deb, deb, "deb"), (BundleType::Rpm, rpm, "rpm")] {
            let kind = Package::linux(Some(bundle));
            assert!(kind.matches(&v, url, sig, "x86_64"));
            assert!(!kind.matches(&v, url, "other", "x86_64"));
            assert!(!kind.matches(&v, url, sig, "aarch64"));
            assert!(!kind.matches(&legacy, app, "old", "x86_64"));
            assert!(!kind.matches(&legacy, url, sig, "x86_64"));
        }
        assert!(!Package::linux(None).matches(&legacy, app, "old", "x86_64"));
        assert!(!Package::AppImage.matches(&v, deb, "deb", "x86_64"));
        assert!(!Package::Deb.matches(&v, rpm, "rpm", "x86_64"));
        assert!(Package::Native.matches(
            &Value::Null,
            "https://example.org/setup.exe",
            "signed",
            "x86_64"
        ));
    }

    #[test]
    fn only_the_matching_manager_can_receive_a_system_package() {
        let deb = b"!<arch>\ndebian-binary    ";
        let mut rpm = vec![0; 128];
        rpm[..4].copy_from_slice(&[0xed, 0xab, 0xee, 0xdb]);
        assert!(Package::Deb.validate(deb).is_ok());
        assert!(Package::Rpm.validate(&rpm).is_ok());
        assert!(Package::Rpm.validate(deb).is_err());
        assert!(Package::Deb.validate(&rpm).is_err());
        assert!(Package::AppImage
            .validate(b"\x7fELF\x02\x01\x01\x00AI\x02")
            .is_ok());
        assert!(Package::AppImage.validate(deb).is_err());
        assert_eq!(
            manager(Package::Deb).unwrap(),
            ("/usr/bin/dpkg", "--install")
        );
        assert_eq!(manager(Package::Rpm).unwrap(), ("/usr/bin/rpm", "-U"));
        assert!(manager(Package::AppImage).is_err());
        assert!(manager(Package::Unknown).is_err());
    }

    #[test]
    fn system_authorization_has_no_password_fallback() {
        assert!(installation_result(Some(0)).is_ok());
        for (code, expected) in [
            (Some(126), "update_cancelled"),
            (Some(127), "update_permission"),
            (Some(1), "update_package"),
            (None, "update_package"),
        ] {
            assert_eq!(installation_result(code).unwrap_err().code, expected);
        }
    }
}
