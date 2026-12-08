//! Settings an institution's IT team sets for every Magnolia on a machine,
//! in the place each system keeps such settings (the manual's "For IT
//! administrators" page describes them for admins):
//!
//! - Windows: `DisableUpdates`, a DWORD in `HKLM\SOFTWARE\Policies\Magnolia`
//!   (Group Policy, Intune, or the MSI's `DISABLEUPDATES=1`), or the same
//!   key under HKCU for one user.
//! - macOS: `DisableUpdates`, a boolean in the `com.magnolia.app` domain,
//!   set by a configuration profile (Jamf, Intune, Kandji…) or, for one
//!   user, `defaults write com.magnolia.app DisableUpdates -bool true`.
//! - Linux: `"DisableUpdates": true` in `/etc/magnolia/policy.json`.
//! - Anywhere: the environment variable `MAGNOLIA_DISABLE_UPDATES=1`.
//!
//! The Microsoft Store's MSIX package turns them off too
//! (`installed_from_store`): the Store updates it, and a package can't
//! replace its own files anyway.
//!
//! With updates disabled, Magnolia never contacts GitHub about updates: no
//! check at startup, no Check for Updates in the menus, and Preferences
//! says that the organisation manages them.
//!
//! Read once, at first use: a change takes effect the next time Magnolia
//! opens.

use std::sync::OnceLock;

const KEY: &str = "DisableUpdates";

pub fn updates_disabled() -> bool {
    static DISABLED: OnceLock<bool> = OnceLock::new();
    *DISABLED.get_or_init(|| {
        if installed_from_store() {
            log::info!("[policy] installed from the Microsoft Store, which updates it");
            return true;
        }
        let disabled = from_env() || from_system();
        if disabled {
            log::info!("[policy] updates are disabled on this computer");
        }
        disabled
    })
}

/// Whether this is the MSIX package (the Microsoft Store's), which has a
/// package identity; the NSIS and MSI installs don't. The package is the
/// only way Magnolia is installed from the Store.
pub fn installed_from_store() -> bool {
    static PACKAGED: OnceLock<bool> = OnceLock::new();
    *PACKAGED.get_or_init(has_package_identity)
}

#[cfg(target_os = "windows")]
fn has_package_identity() -> bool {
    use windows::Win32::Foundation::ERROR_INSUFFICIENT_BUFFER;
    use windows::Win32::Storage::Packaging::Appx::GetCurrentPackageFullName;
    // With no buffer, a packaged process gets ERROR_INSUFFICIENT_BUFFER
    // (and the name's length) and any other APPMODEL_ERROR_NO_PACKAGE.
    // Anything unexpected counts as not packaged, so that it can't turn a
    // normal install's updates off.
    let mut len = 0u32;
    let result = unsafe { GetCurrentPackageFullName(&mut len, None) };
    result == ERROR_INSUFFICIENT_BUFFER
}

#[cfg(not(target_os = "windows"))]
fn has_package_identity() -> bool {
    false
}

fn from_env() -> bool {
    std::env::var("MAGNOLIA_DISABLE_UPDATES").is_ok_and(|v| truthy(&v))
}

/// `1`, `true` or `yes` in any case; anything else (`0`, empty) is off.
fn truthy(value: &str) -> bool {
    matches!(value.trim().to_ascii_lowercase().as_str(), "1" | "true" | "yes")
}

#[cfg(target_os = "windows")]
fn from_system() -> bool {
    const PATH: &str = r"SOFTWARE\Policies\Magnolia";
    [windows_registry::LOCAL_MACHINE, windows_registry::CURRENT_USER]
        .into_iter()
        .any(|root| {
            root.open(PATH).is_ok_and(|key| {
                key.get_u32(KEY).is_ok_and(|v| v != 0)
                    // Some tools write the value as a string.
                    || key.get_string(KEY).is_ok_and(|v| truthy(&v))
            })
        })
}

/// CFPreferences reads a configuration profile's managed preferences for
/// the domain ahead of the user's own and `/Library/Preferences`. The
/// domain is named rather than taken from the bundle, so a build that runs
/// outside Magnolia.app (development, the e2e tests) reads the same one.
#[cfg(target_os = "macos")]
fn from_system() -> bool {
    use objc2_foundation::NSString;
    use std::ffi::c_void;
    #[link(name = "CoreFoundation", kind = "framework")]
    unsafe extern "C" {
        fn CFPreferencesGetAppBooleanValue(key: *const c_void, app: *const c_void, valid: *mut u8) -> u8;
    }
    // NSString is toll-free bridged to CFString.
    let key = NSString::from_str(KEY);
    let domain = NSString::from_str("com.magnolia.app");
    let mut valid = 0u8;
    let value = unsafe {
        CFPreferencesGetAppBooleanValue(
            objc2::rc::Retained::as_ptr(&key).cast(),
            objc2::rc::Retained::as_ptr(&domain).cast(),
            &mut valid,
        )
    };
    valid != 0 && value != 0
}

#[cfg(target_os = "linux")]
fn from_system() -> bool {
    std::fs::read_to_string("/etc/magnolia/policy.json")
        .ok()
        .is_some_and(|text| linux_disabled(&text))
}

#[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
fn from_system() -> bool {
    false
}

/// `policy.json`'s `DisableUpdates`: `true`, `1` or `"true"`.
#[cfg_attr(not(any(target_os = "linux", test)), allow(dead_code))]
fn linux_disabled(text: &str) -> bool {
    let Ok(policy) = serde_json::from_str::<serde_json::Value>(text) else {
        log::warn!("[policy] /etc/magnolia/policy.json isn't valid JSON, so it's ignored");
        return false;
    };
    match &policy[KEY] {
        serde_json::Value::Bool(b) => *b,
        serde_json::Value::Number(n) => n.as_i64().is_some_and(|n| n != 0),
        serde_json::Value::String(s) => truthy(s),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn truthy_values() {
        for v in ["1", "true", "TRUE", " yes "] {
            assert!(truthy(v), "{v}");
        }
        for v in ["0", "", "false", "no", "2"] {
            assert!(!truthy(v), "{v}");
        }
    }

    #[test]
    fn policy_json() {
        assert!(linux_disabled(r#"{"DisableUpdates": true}"#));
        assert!(linux_disabled(r#"{"DisableUpdates": 1}"#));
        assert!(linux_disabled(r#"{"DisableUpdates": "true"}"#));
        assert!(!linux_disabled(r#"{"DisableUpdates": false}"#));
        assert!(!linux_disabled(r#"{"DisableUpdates": 0}"#));
        assert!(!linux_disabled(r#"{}"#));
        assert!(!linux_disabled("not json"));
    }
}
