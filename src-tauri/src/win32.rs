//! Windows: WebView2 settings Tauri doesn't expose.

use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings3;
use windows::core::Interface;

/// Turn off WebView2's browser keys in a release build. They are on by
/// default (wry leaves them so), and they include F5 and Ctrl+R, which
/// reload the window without the save that closing makes — so the
/// project's latest edits were lost, as reloading did on macOS before the
/// View menu's Reload became a development-only item (menu.rs) — and
/// Alt+Left, which navigates the window back. Editing keys (copy, paste,
/// undo, select all) are not browser keys and keep working; Magnolia's own
/// shortcuts are the page's (utils/menu-keys.ts). Development builds keep
/// them for reloading and the inspector.
pub fn setup_webview<R: tauri::Runtime>(webview: &tauri::Webview<R>) {
    if cfg!(debug_assertions) {
        return;
    }
    let _ = webview.with_webview(|pv| {
        // SAFETY: COM calls on wry's live WebView2 controller, on the
        // thread that owns it.
        unsafe {
            let Ok(core) = pv.controller().CoreWebView2() else { return };
            let Ok(settings) = core.Settings() else { return };
            if let Ok(settings) = settings.cast::<ICoreWebView2Settings3>() {
                let _ = settings.SetAreBrowserAcceleratorKeysEnabled(false);
            }
        }
    });
}
