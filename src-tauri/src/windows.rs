//! Window lifecycle: the welcome screen, the main project window and the
//! pop-out child windows (codebook, logbook, the memos list, each memo,
//! query results, inter-coder agreement results), plus the
//! flush-on-close handshake and quitting.

use crate::i18n;
use crate::menu;
use crate::state::AppState;
use crate::storage;
use serde_json::{Value, json};
use std::time::Duration;
use tauri::{
    AppHandle, Emitter, EventTarget, LogicalPosition, LogicalSize, Manager, PhysicalSize, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder, WindowEvent,
};

pub const MAIN: &str = "main";
pub const WELCOME: &str = "welcome";
pub const CODEBOOK: &str = "codebook";
pub const LOGBOOK: &str = "logbook";
/// The window listing every memo in the project (each memo opens in its
/// own `memo-<guid>` window).
pub const MEMOS: &str = "memos";
pub const QUERY_RESULTS: &str = "query-results";
pub const INTERCODER_RESULTS: &str = "intercoder-results";
pub const RESULTS_MAP: &str = "results-map";
pub const UPDATE: &str = "update";
const MEMO_PREFIX: &str = "memo-";

/// How long the renderer may stay silent mid-flush before the main window is
/// force-closed. Each heartbeat pushes the deadline back.
const HEARTBEAT_TIMEOUT: Duration = Duration::from_secs(4);

fn state(app: &AppHandle) -> &AppState {
    app.state::<AppState>().inner()
}

/// Send an event to one window.
pub fn emit_to(app: &AppHandle, label: &str, event: &str, payload: impl serde::Serialize + Clone) {
    let _ = app.emit_to(EventTarget::webview_window(label), event, payload);
}

/// Send to a window once its renderer is listening for `event` (see
/// `UiState::queued_events`). Used for messages to a window that may still
/// be loading.
pub fn emit_when_ready(app: &AppHandle, label: &str, event: &str, payload: Value) {
    state(app)
        .ui
        .lock()
        .unwrap()
        .queued_events
        .entry((label.to_string(), event.to_string()))
        .or_default()
        .push(payload);
    // Also emit now: if the listener is already up it gets it immediately and
    // the drain the renderer does on (re)subscribe finds the queue cleared.
    emit_to(
        app,
        label,
        "queued-event-available",
        json!({ "event": event }),
    );
}

pub fn drain_queued(app: &AppHandle, label: &str, event: &str) -> Vec<Value> {
    state(app)
        .ui
        .lock()
        .unwrap()
        .queued_events
        .remove(&(label.to_string(), event.to_string()))
        .unwrap_or_default()
}

fn app_url(page: &str) -> WebviewUrl {
    WebviewUrl::App(page.into())
}

/// External links open in the browser; the app never navigates away. The
/// app's own pages are at tauri://localhost (macOS, Linux) or
/// http(s)://tauri.localhost (Windows); a development build's also at the
/// dev server (`dev`). Any other "localhost" — some other program's
/// server on this computer — is not the app.
fn is_app_url(url: &tauri::Url, dev: Option<&tauri::Url>) -> bool {
    let host = url.host_str();
    match url.scheme() {
        "about" | "data" | "blob" => true,
        "tauri" => host == Some("localhost"),
        "http" | "https" if host == Some("tauri.localhost") => true,
        _ => dev.is_some_and(|d| d.origin() == url.origin()),
    }
}

/// The dev server the pages come from, in a development build only.
fn dev_url(app: &AppHandle) -> Option<tauri::Url> {
    if cfg!(debug_assertions) {
        app.config().build.dev_url.clone()
    } else {
        None
    }
}

fn base_builder<'a>(
    app: &'a AppHandle,
    label: &'a str,
    page: &str,
) -> WebviewWindowBuilder<'a, tauri::Wry, AppHandle> {
    let handle = app.clone();
    let dev = dev_url(app);
    let automated = crate::automation::active();
    let b = WebviewWindowBuilder::new(app, label, app_url(page))
        // Keep HTML5 drag-and-drop (codes, documents, OS file drops) in the
        // page; the native handler would swallow it.
        .disable_drag_drop_handler()
        .visible(false)
        // An automated run's windows don't take the focus.
        .focused(!automated);
    // ...and keep running at full speed behind the user's windows, where
    // the page would otherwise be throttled, stalling the run.
    let b = if automated {
        b.background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)
    } else {
        b
    };
    // Where the players stream recordings from on Linux (media.rs, `http`).
    #[cfg(target_os = "linux")]
    let b = match crate::media::http::base_url(app) {
        Some(base) => b.initialization_script(format!("window.__MAGNOLIA_MEDIA_BASE__ = {};", Value::from(base))),
        None => b,
    };
    // Run from an AppImage, which plays media with the codecs it carries,
    // not the system's: installing more doesn't help it
    // (MediaPlayError.tsx).
    #[cfg(target_os = "linux")]
    let b = if std::env::var_os("APPIMAGE").is_some() {
        b.initialization_script("window.__MAGNOLIA_APPIMAGE__ = true;")
    } else {
        b
    };
    b
        .on_page_load(|w, p| {
            if matches!(p.event(), tauri::webview::PageLoadEvent::Finished) {
                let _ = w.show();
            }
        })
        .on_navigation(move |url| {
            if is_app_url(url, dev.as_ref()) {
                return true;
            }
            if matches!(url.scheme(), "http" | "https" | "mailto") {
                use tauri_plugin_opener::OpenerExt;
                let _ = handle.opener().open_url(url.as_str(), None::<&str>);
            }
            false
        })
}

/// Chromeless on every platform: macOS keeps its traffic lights inset into
/// the page; Windows/Linux draw their own controls in the toolbar. `lights_y`
/// is handed to tao; `None` leaves the lights to `keep_traffic_lights_placed`.
fn chromeless<'a>(
    b: WebviewWindowBuilder<'a, tauri::Wry, AppHandle>,
    lights_y: Option<f64>,
) -> WebviewWindowBuilder<'a, tauri::Wry, AppHandle> {
    #[cfg(target_os = "macos")]
    {
        let b = b
            .title_bar_style(tauri::TitleBarStyle::Overlay)
            .hidden_title(true);
        match lights_y {
            Some(y) => b.traffic_light_position(LogicalPosition::new(20.0, y)),
            None => b,
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (lights_y, LogicalPosition::<f64>::new(0.0, 0.0));
        b.decorations(false)
    }
}

/// Main-window traffic-light offset (close button's top-left, in points from
/// the window's top-left): y=20 centres the 14px light cluster in the 54px
/// toolbar.
const MAIN_LIGHTS: (f64, f64) = (20.0, 20.0);

/// Place the main window's traffic lights ourselves rather than through
/// tao: tao's layout leaves the cluster 9pt above the toolbar's centre line
/// and re-applies itself on redraw. AppKit puts the buttons back at the top
/// on title changes, resizes and focus changes, so place them after each.
fn keep_traffic_lights_placed(w: &WebviewWindow) {
    #[cfg(target_os = "macos")]
    {
        place_traffic_lights(w);
        let (app, label) = (w.app_handle().clone(), w.label().to_string());
        w.on_window_event(move |e| {
            if matches!(
                e,
                WindowEvent::Resized(_)
                    | WindowEvent::Focused(_)
                    | WindowEvent::ThemeChanged(_)
                    | WindowEvent::ScaleFactorChanged { .. }
            ) && let Some(w) = app.get_webview_window(&label)
            {
                place_traffic_lights(&w);
            }
        });
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (w, MAIN_LIGHTS);
}

/// Move the main window's traffic lights to `MAIN_LIGHTS` (other windows
/// keep tao's placement).
pub fn place_traffic_lights(w: &WebviewWindow) {
    #[cfg(target_os = "macos")]
    if w.label() == MAIN {
        let app = w.app_handle().clone();
        let _ = app.clone().run_on_main_thread(move || {
            let Some(ns_window) = app
                .get_webview_window(MAIN)
                .and_then(|w| w.ns_window().ok())
            else {
                return;
            };
            // SAFETY: looked up on the main thread, where the window is
            // owned and closed, so it is alive for this call.
            unsafe { inset_traffic_lights(&*(ns_window as *const objc2_app_kit::NSWindow)) }
        });
    }
    #[cfg(not(target_os = "macos"))]
    let _ = w;
}

/// Grow the title-bar container to `y` above and below the buttons, then
/// centre them in it and space them from `x`, keeping AppKit's spacing.
#[cfg(target_os = "macos")]
fn inset_traffic_lights(window: &objc2_app_kit::NSWindow) {
    use objc2_app_kit::NSWindowButton;
    let (x, y) = MAIN_LIGHTS;
    let buttons = [
        NSWindowButton::CloseButton,
        NSWindowButton::MiniaturizeButton,
        NSWindowButton::ZoomButton,
    ]
    .map(|b| window.standardWindowButton(b));
    let [Some(close), Some(mini), Some(zoom)] = buttons else {
        return;
    };
    // SAFETY: plain view-hierarchy reads on the main thread.
    let Some(container) = (unsafe { close.superview().and_then(|v| v.superview()) }) else {
        return;
    };
    let close_rect = close.frame();
    let mut bar = container.frame();
    bar.size.height = close_rect.size.height + 2.0 * y;
    bar.origin.y = window.frame().size.height - bar.size.height;
    container.setFrame(bar);
    let spacing = mini.frame().origin.x - close_rect.origin.x;
    for (i, button) in [close, mini, zoom].iter().enumerate() {
        let mut origin = button.frame().origin;
        origin.x = x + i as f64 * spacing;
        origin.y = y;
        button.setFrameOrigin(origin);
    }
}

pub fn show_welcome(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(WELCOME) {
        let _ = w.set_focus();
        return;
    }
    let b = base_builder(app, WELCOME, "welcome.html")
        .title("Magnolia")
        .inner_size(720.0, 520.0)
        .resizable(false)
        .maximizable(false)
        .center();
    match chromeless(b, Some(20.0)).build() {
        Ok(w) => {
            let handle = app.clone();
            w.on_window_event(move |e| {
                if let WindowEvent::Destroyed = e {
                    on_welcome_destroyed(&handle);
                }
            });
        }
        Err(e) => log::error!("could not open welcome window: {e}"),
    }
    menu::rebuild(app);
}

/// Closing the welcome screen by hand (not to open a project) quits on
/// Windows/Linux; macOS apps conventionally stay running.
fn on_welcome_destroyed(app: &AppHandle) {
    let replacing = std::mem::take(&mut state(app).ui.lock().unwrap().replacing_welcome);
    if replacing || app.get_webview_window(MAIN).is_some() {
        return;
    }
    if !cfg!(target_os = "macos") {
        quit(app);
    }
}

fn close_welcome(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(WELCOME) {
        state(app).ui.lock().unwrap().replacing_welcome = true;
        let _ = w.destroy();
    }
}

/// Open (or focus) the main window, closing the welcome screen.
pub fn open_main(app: &AppHandle) -> Option<WebviewWindow> {
    close_welcome(app);
    if let Some(w) = app.get_webview_window(MAIN) {
        let _ = w.set_focus();
        return Some(w);
    }
    {
        let mut ui = state(app).ui.lock().unwrap();
        ui.flush_pending = false;
        ui.awaiting_memos = false;
        ui.is_quitting = false;
    }
    let height = app
        .primary_monitor()
        .ok()
        .flatten()
        .map(|m| {
            let PhysicalSize { height, .. } = m.work_area().size;
            height as f64 / m.scale_factor()
        })
        .unwrap_or(900.0);
    let size = remembered_size(MAIN, (900.0, 600.0)).unwrap_or((1400.0, height));
    let b = base_builder(app, MAIN, "index.html")
        .title("Magnolia")
        .inner_size(size.0, size.1)
        .min_inner_size(900.0, 600.0)
        .center();
    #[cfg(target_os = "macos")]
    let b = b.accept_first_mouse(true);
    let b = match crate::automation::script() {
        Some(script) => b.initialization_script(&script),
        None => b,
    };
    let w = match chromeless(b, None).build() {
        Ok(w) => w,
        Err(e) => {
            log::error!("could not open main window: {e}");
            return None;
        }
    };
    keep_traffic_lights_placed(&w);
    remember_size(&w);
    let handle = app.clone();
    w.on_window_event(move |e| match e {
        WindowEvent::CloseRequested { api, .. } => {
            // Always held: the window only goes once its project is saved
            // (flush_complete, or the watchdog destroys it). Letting a
            // second request through mid-save — a second click, or Quit
            // while closing — closed it and exited halfway through the
            // write. A Quit meanwhile has already noted `is_quitting`
            // (quit), so the close in progress ends in an exit.
            api.prevent_close();
            let memos = {
                let mut ui = state(&handle).ui.lock().unwrap();
                if ui.flush_pending {
                    return;
                }
                let memos = memo_windows(&handle, None);
                ui.awaiting_memos = !memos.is_empty();
                memos
            };
            if memos.is_empty() {
                start_flush(&handle);
            } else {
                // Each memo window asks to save its changes, or is kept by
                // Cancel (memo_close_cancelled); the flush starts once the
                // last has gone (memo_window_gone). Asked again on a
                // second request, in case one was missed.
                for w in memos {
                    let _ = w.close();
                }
            }
        }
        WindowEvent::Destroyed => on_main_destroyed(&handle),
        _ => {}
    });
    crate::updater::schedule_startup_check(app);
    menu::rebuild(app);
    Some(w)
}

/// Ask the renderer to save, then finish the close once it acks
/// (flush_complete) — or force it if it goes silent.
fn start_flush(app: &AppHandle) {
    {
        let mut ui = state(app).ui.lock().unwrap();
        if ui.flush_pending {
            return;
        }
        ui.flush_pending = true;
        ui.awaiting_memos = false;
    }
    emit_to(app, MAIN, "flush-and-close", ());
    arm_flush_watchdog(app);
}

/// The memo windows open now, but for `except` (one being destroyed).
fn memo_windows(app: &AppHandle, except: Option<&str>) -> Vec<WebviewWindow> {
    app.webview_windows()
        .into_iter()
        .filter(|(label, _)| is_memo_label(label) && Some(label.as_str()) != except)
        .map(|(_, w)| w)
        .collect()
}

fn is_memo_label(label: &str) -> bool {
    label.starts_with(MEMO_PREFIX)
}

/// A memo window has gone. If the main window's close was waiting for
/// it and it was the last, the close goes on to the save.
fn memo_window_gone(app: &AppHandle, label: &str) {
    let last = {
        let ui = state(app).ui.lock().unwrap();
        ui.awaiting_memos && memo_windows(app, Some(label)).is_empty()
    };
    if last {
        start_flush(app);
    }
}

/// Every memo window's Cancel so far (see `close_memo_windows`).
static MEMO_CANCELS: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// Close every memo window before another project replaces this one, as
/// quitting does: one with unsaved changes asks to save them first (Save
/// sends them to the project still open), and its Cancel keeps it open
/// and calls the switch off. True once every one has gone, false if one
/// was kept. A memo window left open would belong to the project gone:
/// its Save was refused there, so its edits were lost.
pub async fn close_memo_windows(app: &AppHandle) -> bool {
    use std::sync::atomic::Ordering;
    let cancels = MEMO_CANCELS.load(Ordering::SeqCst);
    let memos = memo_windows(app, None);
    if memos.is_empty() {
        return true;
    }
    for w in memos {
        let _ = w.close();
    }
    loop {
        if memo_windows(app, None).is_empty() {
            return true;
        }
        if MEMO_CANCELS.load(Ordering::SeqCst) != cancels {
            return false;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
}

/// A memo window's Cancel (in its Save / Don't Save / Cancel question)
/// keeps it open, so the main window's close or the quit is off: forget
/// it, so nothing closes later when the other memos go. A project switch
/// waiting on the memo windows is off too (`close_memo_windows`).
pub fn memo_close_cancelled(app: &AppHandle) {
    MEMO_CANCELS.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
    let was_waiting = {
        let mut ui = state(app).ui.lock().unwrap();
        let was = std::mem::take(&mut ui.awaiting_memos);
        if was {
            ui.is_quitting = false;
            ui.restart_after_quit = false;
        }
        was
    };
    if was_waiting {
        crate::updater::install_abandoned(app);
    }
}

/// Listen for memo windows' "memo-close-cancelled" (see
/// `memo_close_cancelled`), from whichever window it comes. Its payload
/// (the memo's guid and project) isn't needed: any Cancel calls the
/// close off.
pub fn listen_for_memo_cancel(app: &AppHandle) {
    use tauri::Listener;
    let handle = app.clone();
    app.listen_any("memo-close-cancelled", move |_| memo_close_cancelled(&handle));
}

/// Re-arm the flush watchdog; it fires only after a full timeout of renderer
/// silence, so a long save on a big project keeps extending it.
pub fn arm_flush_watchdog(app: &AppHandle) {
    let generation = {
        let mut ui = state(app).ui.lock().unwrap();
        if !ui.flush_pending {
            return;
        }
        ui.flush_generation += 1;
        ui.flush_generation
    };
    let handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(HEARTBEAT_TIMEOUT);
        let ui = state(&handle).ui.lock().unwrap();
        if ui.flush_pending && ui.flush_generation == generation {
            drop(ui);
            log::warn!("renderer went silent during flush-on-close; closing anyway");
            if let Some(w) = handle.get_webview_window(MAIN) {
                let _ = w.destroy();
            }
        }
    });
}

/// The close is off: the renderer couldn't save and the person chose to
/// stay. Disarms the watchdog and forgets any quit (or update restart)
/// that started it.
pub fn flush_cancelled(app: &AppHandle) {
    {
        let mut ui = state(app).ui.lock().unwrap();
        ui.flush_pending = false;
        ui.awaiting_memos = false;
        ui.flush_generation += 1;
        ui.is_quitting = false;
        ui.restart_after_quit = false;
    }
    crate::updater::install_abandoned(app);
}

/// Renderer finished its flush-on-close save.
pub fn flush_complete(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(MAIN) {
        let _ = w.destroy();
    }
}

fn on_main_destroyed(app: &AppHandle) {
    let (quitting, restart) = {
        let mut ui = state(app).ui.lock().unwrap();
        ui.flush_pending = false;
        ui.awaiting_memos = false;
        ui.flush_generation += 1;
        ui.window_data.clear();
        ui.queued_events.retain(|(label, _), _| label != MAIN);
        (ui.is_quitting, ui.restart_after_quit)
    };
    storage::set_query_results_popped_out(app.get_webview_window(QUERY_RESULTS).is_some());
    // The update window belongs to the app, not the project: it stays up
    // (showing "Installing…" during Install and Relaunch).
    for (label, w) in app.webview_windows() {
        if label != WELCOME && label != MAIN && label != UPDATE {
            let _ = w.destroy();
        }
    }
    if quitting {
        finish_quit(app, restart);
    } else {
        show_welcome(app);
    }
}

/// The last step of quitting, with everything flushed: apply a downloaded
/// update and exit, or relaunch if this is Install and Relaunch.
fn finish_quit(app: &AppHandle, restart: bool) {
    if restart {
        crate::updater::install_pending_and_relaunch(app);
    } else {
        crate::updater::install_pending_on_quit_and_exit(app);
    }
}

/// Quit: let the main window flush first, then exit.
pub fn quit(app: &AppHandle) {
    state(app).ui.lock().unwrap().is_quitting = true;
    match app.get_webview_window(MAIN) {
        Some(w) => {
            let _ = w.close();
        }
        None => {
            let restart = state(app).ui.lock().unwrap().restart_after_quit;
            finish_quit(app, restart);
        }
    }
}

/// Install the downloaded update: flush and quit, install, relaunch.
pub fn quit_for_update(app: &AppHandle) {
    state(app).ui.lock().unwrap().restart_after_quit = true;
    quit(app);
}

/// Open the project at `path` in the main window (creating it if needed).
/// Every caller is the user opening it — the Open dialog, the file
/// manager or command line, the recent list — so it's theirs to save.
pub fn open_project_in_main(app: &AppHandle, path: &str) {
    crate::access::grant_project(path);
    if open_main(app).is_some() {
        emit_when_ready(app, MAIN, "open-recent-project", json!(path));
    }
}

// ── Software update window ──

/// The Sparkle-style update window (see `updater`): a small status panel
/// while checking or downloading, a larger resizable prompt once an update
/// is ready. A native title bar, unlike the app's own windows.
pub fn show_update_window(app: &AppHandle, prompt: bool) {
    // The status panel's height is a first guess; it fits itself to its
    // content (`fit_update_status`).
    let (width, height) = if prompt { (620.0, 420.0) } else { (UPDATE_STATUS_WIDTH, 150.0) };
    let min = LogicalSize::new(500.0, 340.0);
    if let Some(w) = app.get_webview_window(UPDATE) {
        if w.is_resizable().unwrap_or(prompt) != prompt {
            let _ = w.set_resizable(prompt);
            let _ = w.set_min_size(prompt.then_some(min));
            let _ = w.set_size(LogicalSize::new(width, height));
            let _ = w.center();
        }
        let _ = w.show();
        let _ = w.set_focus();
        return;
    }
    let b = base_builder(app, UPDATE, "update.html")
        .title(update_window_title())
        .inner_size(width, height)
        .resizable(prompt)
        .minimizable(false)
        .maximizable(false)
        .center();
    let b = if prompt { b.min_inner_size(min.width, min.height) } else { b };
    match b.build() {
        Ok(w) => {
            let handle = app.clone();
            w.on_window_event(move |e| {
                if let WindowEvent::Destroyed = e {
                    crate::updater::on_window_destroyed(&handle);
                }
            });
        }
        Err(e) => log::error!("could not open update window: {e}"),
    }
}

/// Keep in step with STATUS_WIDTH in UpdateWindow.tsx.
const UPDATE_STATUS_WIDTH: f64 = 440.0;

/// Grow or shrink the status panel's window by `delta` points so its
/// content fits. The page measures the shortfall against its own viewport,
/// so this needn't know how tall the title bar is. On macOS `set_size`
/// sets the whole frame (and `inner_size` lags behind), so it's applied to
/// the outer size there; elsewhere to the content size.
pub fn fit_update_status(app: &AppHandle, delta: f64) {
    let Some(w) = app.get_webview_window(UPDATE) else { return };
    if w.is_resizable().unwrap_or(true) || delta.abs() < 0.5 {
        return;
    }
    let size = if cfg!(target_os = "macos") { w.outer_size() } else { w.inner_size() };
    if let (Ok(size), Ok(scale)) = (size, w.scale_factor()) {
        let height = (size.height as f64 / scale + delta).clamp(100.0, 520.0);
        let _ = w.set_size(LogicalSize::new(UPDATE_STATUS_WIDTH, height));
    }
}

pub fn close_update_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(UPDATE) {
        let _ = w.close();
    }
}

// ── Child windows ──

/// The update window's title: Software Update on macOS, as in other Mac apps.
fn update_window_title() -> String {
    i18n::t(if cfg!(target_os = "macos") { "window.softwareUpdate" } else { "window.magnoliaUpdate" })
}

/// Retitle the open windows whose titles Magnolia sets (the language
/// changed). The main window's title is the project's, set by its page.
pub fn retitle(app: &AppHandle) {
    for (label, w) in app.webview_windows() {
        let key = match label.as_str() {
            CODEBOOK => "window.codes",
            LOGBOOK => "window.logbook",
            MEMOS => "window.memos",
            QUERY_RESULTS => "window.queries",
            RESULTS_MAP => "window.resultsMap",
            UPDATE => {
                let _ = w.set_title(&update_window_title());
                continue;
            }
            l if l.starts_with(MEMO_PREFIX) => "window.memo",
            _ => continue,
        };
        let _ = w.set_title(&i18n::t(key));
    }
}

/// Windows whose place and size are remembered between runs, so a layout
/// across two screens — the main window on one, Query Results on the
/// other — comes back after quitting. Memo windows are one per memo, so
/// they aren't kept.
const REMEMBERED: [&str; 7] = [MAIN, QUERY_RESULTS, INTERCODER_RESULTS, RESULTS_MAP, CODEBOOK, LOGBOOK, MEMOS];

/// Place (and true maximising) is the window-state plugin's. Size isn't:
/// the plugin keeps no size for a window that reports itself maximized,
/// and on macOS a window zoomed or tiled to fill a screen does — so it
/// came back in place but at its old size. Sizes are kept below instead.
pub fn window_state_plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    use tauri_plugin_window_state::{Builder, StateFlags};
    Builder::new()
        // Not VISIBLE: windows show themselves once their page has loaded.
        .with_state_flags(StateFlags::POSITION | StateFlags::MAXIMIZED)
        .with_filter(|label| REMEMBERED.contains(&label))
        .build()
}

/// Each remembered window's last size, in points.
static SIZES: std::sync::LazyLock<std::sync::Mutex<serde_json::Map<String, Value>>> =
    std::sync::LazyLock::new(|| std::sync::Mutex::new(storage::window_sizes()));

fn remembers(label: &str) -> bool {
    REMEMBERED.contains(&label) && !crate::automation::active()
}

/// The size `label` had when it was last open, no smaller than `min`.
fn remembered_size(label: &str, min: (f64, f64)) -> Option<(f64, f64)> {
    if !remembers(label) {
        return None;
    }
    let sizes = SIZES.lock().unwrap();
    let s = sizes.get(label)?;
    let (w, h) = (s.get("width")?.as_f64()?, s.get("height")?.as_f64()?);
    Some((w.max(min.0), h.max(min.1)))
}

/// Keep `w`'s size up to date as it changes (however it's resized:
/// dragging, zooming or tiling), and on disk once it closes.
///
/// A maximised window's size is kept on macOS and not elsewhere. On
/// Windows and Linux maximising is the real thing, which the plugin puts
/// back at the next launch: what's wanted here is the size to restore
/// *down* to, so a window maximised when it closed doesn't come back
/// filling the screen with nothing smaller to return to. macOS reports a
/// zoomed or tiled window as maximised as well, and those do need their
/// size kept (see `window_state_plugin`).
fn remember_size(w: &WebviewWindow) {
    let label = w.label().to_string();
    if !remembers(&label) {
        return;
    }
    let win = w.clone();
    w.on_window_event(move |e| match e {
        WindowEvent::Resized(size) => {
            if size.width == 0
                || size.height == 0
                || win.is_minimized().unwrap_or(false)
                || win.is_fullscreen().unwrap_or(false)
                || (!cfg!(target_os = "macos") && win.is_maximized().unwrap_or(false))
            {
                return;
            }
            let s = size.to_logical::<f64>(win.scale_factor().unwrap_or(1.0));
            SIZES
                .lock()
                .unwrap()
                .insert(label.clone(), json!({ "width": s.width.round(), "height": s.height.round() }));
        }
        WindowEvent::Destroyed => storage::save_window_sizes(&SIZES.lock().unwrap()),
        _ => {}
    });
}

struct ChildSpec {
    page: &'static str,
    /// The window title's key in the catalogues' `native` section.
    title: &'static str,
    size: (f64, f64),
    min: (f64, f64),
    init_event: &'static str,
}

fn open_child(app: &AppHandle, label: &str, spec: ChildSpec, data: Value) {
    state(app)
        .ui
        .lock()
        .unwrap()
        .window_data
        .insert(label.to_string(), data.clone());
    if let Some(w) = app.get_webview_window(label) {
        let _ = w.set_focus();
        emit_to(app, label, spec.init_event, data);
        return;
    }
    let size = remembered_size(label, spec.min).unwrap_or(spec.size);
    let b = base_builder(app, label, spec.page)
        .title(i18n::t(spec.title))
        .inner_size(size.0, size.1)
        .min_inner_size(spec.min.0, spec.min.1);
    // A transparent title bar shows the window's background colour, which
    // the page keeps matched to its own (see syncWindowBackground in
    // tauri-api.ts), so the title bar and the page read as one surface.
    #[cfg(target_os = "macos")]
    let b = b.title_bar_style(tauri::TitleBarStyle::Transparent);
    match b.build() {
        Ok(w) => {
            remember_size(&w);
            let handle = app.clone();
            let label = label.to_string();
            w.on_window_event(move |e| {
                if let WindowEvent::Destroyed = e {
                    state(&handle).ui.lock().unwrap().window_data.remove(&label);
                    if label == QUERY_RESULTS {
                        emit_to(&handle, MAIN, "query-results-window-closed", ());
                    }
                    if label == INTERCODER_RESULTS {
                        emit_to(&handle, MAIN, "intercoder-results-window-closed", ());
                    }
                    if label == RESULTS_MAP {
                        emit_to(&handle, MAIN, "results-map-window-closed", ());
                    }
                    if is_memo_label(&label) {
                        memo_window_gone(&handle, &label);
                    }
                    menu::rebuild(&handle);
                }
            });
            menu::rebuild(app);
        }
        Err(e) => log::error!("could not open {label} window: {e}"),
    }
}

pub fn open_codebook(app: &AppHandle, data: Value) {
    let spec = ChildSpec {
        page: "codebook.html",
        title: "window.codes",
        size: (650.0, 700.0),
        min: (450.0, 400.0),
        init_event: "codebook-init-data",
    };
    open_child(app, CODEBOOK, spec, data);
}

pub fn open_logbook(app: &AppHandle, data: Value) {
    let spec = ChildSpec {
        page: "logbook.html",
        title: "window.logbook",
        size: (650.0, 700.0),
        min: (450.0, 400.0),
        init_event: "logbook-init-data",
    };
    open_child(app, LOGBOOK, spec, data);
}

pub fn open_memos(app: &AppHandle, data: Value) {
    let spec = ChildSpec {
        page: "memos.html",
        title: "window.memos",
        size: (760.0, 700.0),
        min: (500.0, 400.0),
        init_event: "memos-init-data",
    };
    open_child(app, MEMOS, spec, data);
}

/// Refreshes the Memos window when it is open; does nothing otherwise.
pub fn update_memos(app: &AppHandle, data: Value) {
    if app.get_webview_window(MEMOS).is_none() {
        return;
    }
    state(app)
        .ui
        .lock()
        .unwrap()
        .window_data
        .insert(MEMOS.into(), data.clone());
    emit_to(app, MEMOS, "memos-init-data", data);
}

pub fn open_query_results(app: &AppHandle, data: Value) {
    let spec = ChildSpec {
        page: "query-results.html",
        title: "window.queries",
        size: (900.0, 600.0),
        min: (500.0, 300.0),
        init_event: "query-results-init-data",
    };
    open_child(app, QUERY_RESULTS, spec, data);
}

pub fn update_query_results(app: &AppHandle, data: Value) {
    state(app)
        .ui
        .lock()
        .unwrap()
        .window_data
        .insert(QUERY_RESULTS.into(), data.clone());
    if app.get_webview_window(QUERY_RESULTS).is_some() {
        emit_to(app, QUERY_RESULTS, "query-results-init-data", data);
    }
}

/// The Inter-coder Agreement results, popped out of their tool (to put
/// them on a bigger screen, say).
pub fn open_intercoder_results(app: &AppHandle, data: Value) {
    let spec = ChildSpec {
        page: "intercoder-results.html",
        title: "window.intercoder",
        size: (1100.0, 760.0),
        min: (500.0, 300.0),
        init_event: "intercoder-results-init-data",
    };
    open_child(app, INTERCODER_RESULTS, spec, data);
}

/// Refreshes the Inter-coder Agreement results window when it is open.
pub fn update_intercoder_results(app: &AppHandle, data: Value) {
    if app.get_webview_window(INTERCODER_RESULTS).is_none() {
        return;
    }
    state(app)
        .ui
        .lock()
        .unwrap()
        .window_data
        .insert(INTERCODER_RESULTS.into(), data.clone());
    emit_to(app, INTERCODER_RESULTS, "intercoder-results-init-data", data);
}

/// A map of where the query results' documents come from.
pub fn open_results_map(app: &AppHandle, data: Value) {
    let spec = ChildSpec {
        page: "results-map.html",
        title: "window.resultsMap",
        size: (900.0, 640.0),
        min: (400.0, 300.0),
        init_event: "results-map-init-data",
    };
    open_child(app, RESULTS_MAP, spec, data);
}

/// Refreshes the results map when it is open; does nothing otherwise.
pub fn update_results_map(app: &AppHandle, data: Value) {
    if app.get_webview_window(RESULTS_MAP).is_none() {
        return;
    }
    state(app)
        .ui
        .lock()
        .unwrap()
        .window_data
        .insert(RESULTS_MAP.into(), data.clone());
    emit_to(app, RESULTS_MAP, "results-map-init-data", data);
}

/// Close a pop-out from the main window (its Pop back in button).
pub fn close_child(app: &AppHandle, label: &str) {
    if let Some(w) = app.get_webview_window(label) {
        let _ = w.close();
    }
}

/// One window per memo; labels allow only `[a-zA-Z0-9-/:_]`.
pub fn open_memo(app: &AppHandle, data: Value) {
    let guid = data
        .pointer("/memo/guid")
        .and_then(Value::as_str)
        .unwrap_or("memo");
    let safe: String = guid
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let label = format!("{MEMO_PREFIX}{safe}");
    let spec = ChildSpec {
        page: "memo-edit.html",
        title: "window.memo",
        size: (550.0, 500.0),
        min: (400.0, 350.0),
        init_event: "memo-edit-init-data",
    };
    open_child(app, &label, spec, data);
}

pub fn window_data(app: &AppHandle, label: &str) -> Value {
    state(app)
        .ui
        .lock()
        .unwrap()
        .window_data
        .get(label)
        .cloned()
        .unwrap_or(Value::Null)
}

/// When a drag starts in the main window, raise every other window so their
/// drop targets are reachable, focusing the topmost.
pub fn raise_other_windows(app: &AppHandle, source: &str) {
    // Focusing each in turn raises them all; the last one keeps focus.
    for (label, w) in app.webview_windows() {
        if label != source && label != WELCOME {
            let _ = w.set_focus();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::is_app_url;
    use tauri::Url;

    fn url(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    #[test]
    fn only_the_apps_own_pages_are_the_app() {
        assert!(is_app_url(&url("tauri://localhost/index.html"), None));
        assert!(is_app_url(&url("http://tauri.localhost/index.html"), None));
        assert!(is_app_url(&url("https://tauri.localhost/memo-edit.html"), None));
        assert!(is_app_url(&url("about:blank"), None));
        // Some other program's server on this computer, or the media server.
        assert!(!is_app_url(&url("http://localhost:8080/"), None));
        assert!(!is_app_url(&url("http://127.0.0.1:4000/x"), None));
        assert!(!is_app_url(&url("ftp://localhost/"), None));
        assert!(!is_app_url(&url("tauri://elsewhere/"), None));
        assert!(!is_app_url(&url("https://example.com/"), None));
        // The dev server, in a development build only.
        let dev = url("http://localhost:5173");
        assert!(is_app_url(&url("http://localhost:5173/index.html"), Some(&dev)));
        assert!(!is_app_url(&url("http://localhost:5174/index.html"), Some(&dev)));
    }
}
