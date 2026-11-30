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

/// How large it may grow while Magnolia runs. Only the size at launch is
/// looked at for rolling over, and Magnolia can be left open for days: a
/// warning that repeats (one per path in a crafted project, each time a
/// window is focused) would otherwise fill the disk.
const SESSION_MAX_BYTES: u64 = 16 << 20;

static LOGGER: Logger = Logger { file: Mutex::new(None) };

struct Logger {
    /// `None` until `init`, and if the file couldn't be opened (a full or
    /// read-only disk): logging must never stop the app from running.
    file: Mutex<Option<Sink>>,
}

struct Sink {
    file: File,
    /// The file's size: what it held at launch plus what has been added.
    written: u64,
    /// The file reached `SESSION_MAX_BYTES` and said so.
    full: bool,
}

impl Sink {
    /// Append `line`, unless that would take the file past `max`; the first
    /// line that doesn't fit is replaced by one saying the rest is left out.
    fn append(&mut self, line: &str, max: u64) {
        if self.full {
            return;
        }
        let bytes = if self.written + line.len() as u64 <= max {
            line.to_string()
        } else {
            self.full = true;
            format!(
                "{} the log is full; nothing more is written until Magnolia is started again\n",
                chrono::Local::now().format("%Y-%m-%d %H:%M:%S%.3f")
            )
        };
        if self.file.write_all(bytes.as_bytes()).is_ok() {
            self.written += bytes.len() as u64;
        }
        // Flushed line by line: what explains a crash is written before it.
        let _ = self.file.flush();
    }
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
        if let Ok(mut sink) = self.file.lock()
            && let Some(sink) = sink.as_mut()
        {
            sink.append(&line, SESSION_MAX_BYTES);
        }
    }

    fn flush(&self) {
        if let Ok(mut sink) = self.file.lock()
            && let Some(sink) = sink.as_mut()
        {
            let _ = sink.file.flush();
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
        let written = file.metadata().map(|m| m.len()).unwrap_or(0);
        *LOGGER.file.lock().unwrap() = Some(Sink { file, written, full: false });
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
    use super::{Sink, roll_over};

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
    fn a_session_stops_writing_at_its_limit_and_says_so_once() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("magnolia.log");
        let file = std::fs::OpenOptions::new().create(true).append(true).open(&path).unwrap();
        let mut sink = Sink { file, written: 0, full: false };
        for _ in 0..100 {
            sink.append("0123456789\n", 50);
        }
        let text = std::fs::read_to_string(&path).unwrap();
        assert_eq!(text.lines().filter(|l| *l == "0123456789").count(), 4);
        assert_eq!(text.matches("the log is full").count(), 1);
        assert_eq!(sink.written, text.len() as u64);
    }

    #[test]
    fn nothing_to_roll_over() {
        let dir = tempfile::tempdir().unwrap();
        assert!(!roll_over(&dir.path().join("magnolia.log"), 1024));
    }
}
