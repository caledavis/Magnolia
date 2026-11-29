//! Where the backend's warnings and errors go.
//!
//! `log::warn!` and friends are thrown away unless something is listening
//! for them, and nothing was: every one of them went nowhere. They now
//! reach `magnolia.log`, beside the preferences in the user-data folder.
//! A file rather than the console, because on Windows a release build is a
//! GUI program with no console at all — a save that failed, a recording
//! that wouldn't play or an update that wouldn't install left no trace
//! anywhere on the one platform where you can't go and look. Development
//! builds print to stderr as well, where `npm run dev` and the
//! end-to-end harness can see it.
//!
//! The file is kept to `MAX_BYTES`: when it has grown past that at launch,
//! it becomes `magnolia.log.1` and a new one starts. So the last two
//! runs' worth is always there and it can never grow without end.
//!
//! `MAGNOLIA_LOG=debug` (or `trace`, `warn`, `error`, `off`) says how much
//! to keep. The default, info, takes in Tauri's own lines and its
//! plugins' — the updater's among them, which say what it did and why.

use std::fs::File;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// How large the log may grow before the next launch starts a new one.
const MAX_BYTES: u64 = 2 << 20;

static LOGGER: Logger = Logger { file: Mutex::new(None) };

struct Logger {
    /// `None` until `init`, and if the file couldn't be opened (a full or
    /// read-only disk): logging must never stop the app from running.
    file: Mutex<Option<File>>,
}

impl log::Log for Logger {
    fn enabled(&self, metadata: &log::Metadata) -> bool {
        metadata.level() <= log::max_level()
    }

    fn log(&self, record: &log::Record) {
        if !self.enabled(record.metadata()) {
            return;
        }
        let line = format!(
            "{} {:<5} {} {}\n",
            chrono::Local::now().format("%Y-%m-%d %H:%M:%S%.3f"),
            record.level(),
            record.target(),
            record.args()
        );
        #[cfg(debug_assertions)]
        eprint!("{line}");
        // Flushed line by line: what explains a crash is written before it.
        if let Ok(mut file) = self.file.lock()
            && let Some(file) = file.as_mut()
        {
            let _ = file.write_all(line.as_bytes());
            let _ = file.flush();
        }
    }

    fn flush(&self) {
        if let Ok(mut file) = self.file.lock()
            && let Some(file) = file.as_mut()
        {
            let _ = file.flush();
        }
    }
}

/// The log file, named in the diagnostic information so a bug report can
/// say where it is.
pub fn path() -> PathBuf {
    crate::storage::user_data_dir().join("magnolia.log")
}

/// Start logging, and say what is running. Called once, as soon as the
/// user-data folder is known (`storage::init`); the little that happens
/// before then is Tauri starting itself up.
pub fn init(version: &str) {
    let path = path();
    roll_over(&path, MAX_BYTES);
    if let Ok(file) = std::fs::OpenOptions::new().create(true).append(true).open(&path) {
        *LOGGER.file.lock().unwrap() = Some(file);
    }
    log::set_max_level(level());
    // Fails only if a logger is already set, and nothing else sets one.
    let _ = log::set_logger(&LOGGER);
    log::info!(
        "Magnolia {version} on {} {}",
        std::env::consts::OS,
        std::env::consts::ARCH
    );
}

/// Keep a log that has grown past `max` as `<name>.1`, replacing the one
/// kept last time, and start again. Only the size at launch is looked at,
/// so a long session is never cut off part-way through.
fn roll_over(path: &Path, max: u64) -> bool {
    if !std::fs::metadata(path).is_ok_and(|m| m.len() > max) {
        return false;
    }
    std::fs::rename(path, path.with_extension("log.1")).is_ok()
}

/// How much to keep, from `MAGNOLIA_LOG`; info unless it says otherwise.
fn level() -> log::LevelFilter {
    match std::env::var("MAGNOLIA_LOG")
        .unwrap_or_default()
        .trim()
        .to_ascii_lowercase()
        .as_str()
    {
        "trace" => log::LevelFilter::Trace,
        "debug" => log::LevelFilter::Debug,
        "warn" => log::LevelFilter::Warn,
        "error" => log::LevelFilter::Error,
        "off" => log::LevelFilter::Off,
        _ => log::LevelFilter::Info,
    }
}

#[cfg(test)]
mod tests {
    use super::roll_over;

    #[test]
    fn a_log_that_has_grown_too_big_is_kept_as_the_previous_one() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("magnolia.log");
        std::fs::write(&path, "small").unwrap();
        // Under the limit: left alone.
        assert!(!roll_over(&path, 1024));
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "small");

        std::fs::write(&path, "x".repeat(2048)).unwrap();
        assert!(roll_over(&path, 1024));
        assert!(!path.exists(), "a new log starts");
        let kept = dir.path().join("magnolia.log.1");
        assert_eq!(std::fs::read_to_string(&kept).unwrap().len(), 2048);

        // Rolling over again replaces the one kept, rather than piling up.
        std::fs::write(&path, "y".repeat(2048)).unwrap();
        assert!(roll_over(&path, 1024));
        assert!(std::fs::read_to_string(&kept).unwrap().starts_with('y'));
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn nothing_to_roll_over() {
        let dir = tempfile::tempdir().unwrap();
        assert!(!roll_over(&dir.path().join("magnolia.log"), 1024));
    }
}
