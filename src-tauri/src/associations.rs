//! Windows: `.qdpx` and `.qdc` left pointing at a Magnolia that has gone.
//!
//! Windows keeps what opens a file type as a ProgID — a name under
//! `Software\Classes` whose `shell\open\command` is the command line to
//! run — and the file type's own key names the ProgID that opens it. The
//! NSIS and MSI installs write `QDPX Project` and `QDC Codebook`
//! (tauri.conf.json, `fileAssociations`); the Microsoft Store's package
//! registers an `AppX…` ProgID of its own when Windows installs it.
//!
//! A package can't take a file type whose default another program already
//! holds, so installing the Store build over the NSIS one leaves `.qdpx`
//! opening with `QDPX Project` and the package only among the extension's
//! `OpenWithProgids`. Uninstalling the NSIS build then deletes
//! `QDPX Project` but leaves `.qdpx` naming it, and a double-click does
//! nothing whatever: no Magnolia, and no "how do you want to open this"
//! either, so nothing says what is wrong. That is the path a user takes
//! moving to the Store build, and it was found on 2026-12-08 taking it
//! (`e2e/MANUAL-TESTS.md`, item 18).
//!
//! So, at each launch: where a file type's default names a ProgID that
//! nothing registers any more, take the default away. The extension is
//! then as it is on a machine that never had the older Magnolia — opened
//! by whatever is registered for it, the running Magnolia among them —
//! which is what makes the double-click work again.
//!
//! Only ever a name that has gone, and only this user's own settings: a
//! default that still opens something belongs to whoever set it, even when
//! that isn't Magnolia.
//!
//! A default somebody chose by hand (Open with → Always, or Settings →
//! Default apps) is kept somewhere else again — `UserChoice`, under
//! `Explorer\FileExts` — which Windows guards against exactly this sort of
//! writing, and which nothing here touches.

use windows_registry::{CURRENT_USER, Key, LOCAL_MACHINE};

/// The file types Magnolia registers (tauri.conf.json, `fileAssociations`).
const EXTENSIONS: [&str; 2] = [".qdpx", ".qdc"];

/// Clear this user's default for each of Magnolia's file types whose
/// ProgID has gone. Cheap enough to do at every launch: four registry
/// reads when there is nothing to mend.
pub fn repair_dead_defaults() {
    let mut cleared = false;
    for ext in EXTENSIONS {
        cleared |= clear_dead_default(ext);
    }
    if cleared {
        tell_the_shell();
    }
}

/// Clear `ext`'s default if it names a ProgID nothing can open a file
/// with. Whether it did.
fn clear_dead_default(ext: &str) -> bool {
    // The shell takes this user's default over the machine's, so that is
    // the one to mend. A machine-wide default (an MSI's) needs an
    // administrator, and is only worth a line in the log.
    let Some(progid) = dead_default(CURRENT_USER, ext) else {
        if let Some(progid) = dead_default(LOCAL_MACHINE, ext) {
            log::warn!(
                "[associations] {ext} opens with {progid} for every user on this computer, and nothing registers it any more; an administrator has to clear it"
            );
        }
        return false;
    };
    let cleared = CURRENT_USER
        .options()
        .read()
        .write()
        .open(format!(r"Software\Classes\{ext}"))
        .and_then(|key| key.remove_value(""));
    match cleared {
        Ok(()) => {
            log::info!(
                "[associations] {ext} opened with {progid}, which is gone: cleared, so a double-click opens it with what is registered now"
            );
            true
        }
        Err(e) => {
            log::warn!("[associations] {ext} opens with {progid}, which is gone, and clearing that failed: {e}");
            false
        }
    }
}

/// The ProgID named as `ext`'s default under `root`, if it is there and
/// nothing can open a file with it any more.
fn dead_default(root: &Key, ext: &str) -> Option<String> {
    let progid = root.open(format!(r"Software\Classes\{ext}")).ok()?.get_string("").ok()?;
    let progid = progid.trim().to_owned();
    (!progid.is_empty() && !opens_something(&progid)).then_some(progid)
}

/// Whether a ProgID still has something to open a file with: an
/// `shell\open\command`, in this user's classes or the machine's.
fn opens_something(progid: &str) -> bool {
    [CURRENT_USER, LOCAL_MACHINE].into_iter().any(|root| {
        root.open(format!(r"Software\Classes\{progid}\shell\open\command"))
            .is_ok_and(|key| match key.get_string("") {
                // A packaged app (the Store's own build among them) keeps
                // no command line there, only a DelegateExecute for the
                // shell to call. For those the key is the program: the
                // package's registration is what writes it, and removing
                // the package takes it away again.
                Err(_) => true,
                Ok(command) => runs_something(&command),
            })
    })
}

/// Whether an `open` command line starts a program that is still there.
fn runs_something(command: &str) -> bool {
    program(command).is_none_or(|path| std::path::Path::new(path).is_file())
}

/// The program an `open` command starts, where the command line says so
/// plainly: a quoted path. `None` for anything else — an unquoted path
/// (whose spaces Windows resolves by trying each prefix of it in turn), or
/// one holding an environment variable — and `None` counts as a program
/// that is there, since the point is to know a program that has certainly
/// gone, not to judge every command line Windows will run.
fn program(command: &str) -> Option<&str> {
    let path = command.trim().strip_prefix('"')?.split('"').next()?;
    (!path.is_empty() && !path.contains('%')).then_some(path)
}

/// Explorer remembers what opens a file type until something tells it
/// otherwise, so without this the next double-click still does nothing —
/// which is why mending it by hand took the package being registered
/// again.
fn tell_the_shell() {
    use windows::Win32::UI::Shell::{SHCNE_ASSOCCHANGED, SHCNF_IDLIST, SHChangeNotify};
    // SAFETY: an event about no particular item, so it takes no pointers.
    unsafe { SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, None, None) };
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A file type of the test's own, so that a run can't touch the
    /// `.qdpx` association of the Magnolia installed on the machine.
    const EXT: &str = ".magnolia-test-qdpx";

    fn set_default(ext: &str, progid: &str) {
        CURRENT_USER
            .create(format!(r"Software\Classes\{ext}"))
            .unwrap()
            .set_string("", progid)
            .unwrap();
    }

    fn default_of(ext: &str) -> Option<String> {
        CURRENT_USER.open(format!(r"Software\Classes\{ext}")).ok()?.get_string("").ok()
    }

    #[test]
    fn the_program_an_open_command_starts() {
        assert_eq!(
            program(r#""C:\Program Files\Magnolia\magnolia.exe" "%1""#),
            Some(r"C:\Program Files\Magnolia\magnolia.exe")
        );
        assert_eq!(program(r#"  "C:\magnolia.exe"  "#), Some(r"C:\magnolia.exe"));
        // Nothing a path can be read out of plainly, so: taken as there.
        assert_eq!(program(r#"C:\Program Files\App\app.exe "%1""#), None);
        assert_eq!(program(r#""%LOCALAPPDATA%\Magnolia\magnolia.exe" "%1""#), None);
        assert_eq!(program(r#""" "%1""#), None);
        assert_eq!(program(""), None);
    }

    #[test]
    fn a_progid_nothing_registers_opens_nothing() {
        assert!(!opens_something("Magnolia.NoSuchProgId.Test"));
    }

    #[test]
    fn a_dead_default_is_cleared_and_a_live_one_left() {
        let dead = "Magnolia.Test.Dead";
        set_default(EXT, dead);
        assert!(clear_dead_default(EXT));
        assert_eq!(default_of(EXT).as_deref(), None, "the dead default is gone");

        // One that opens something: left exactly as it was, ProgID and all.
        let live = "Magnolia.Test.Live";
        let exe = std::env::current_exe().unwrap();
        CURRENT_USER
            .create(format!(r"Software\Classes\{live}\shell\open\command"))
            .unwrap()
            .set_string("", format!(r#""{}" "%1""#, exe.display()))
            .unwrap();
        set_default(EXT, live);
        assert!(!clear_dead_default(EXT));
        assert_eq!(default_of(EXT).as_deref(), Some(live));

        CURRENT_USER.remove_tree(format!(r"Software\Classes\{EXT}")).unwrap();
        CURRENT_USER.remove_tree(format!(r"Software\Classes\{live}")).unwrap();
    }

    #[test]
    fn a_file_type_with_no_default_is_left_alone() {
        assert!(!clear_dead_default(".magnolia-no-such-file-type"));
    }
}
