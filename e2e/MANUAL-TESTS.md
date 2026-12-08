# Tests to run by hand on Windows and Linux

The automated tests (unit, Rust and the end-to-end specs in `e2e/specs`)
run on Windows, macOS and Linux on every push to GitHub. This list is what
they can't check: real menus and keyboards, screen readers, media codecs,
fonts, the updater, and anything that only shows on a real screen. Each
item says how to check it and what should happen.

**For Claude, on the Windows or Linux machine:** when asked to "do the
Windows tests" (or Linux), work through the items marked for that system
with the user: build and start Magnolia (`npm ci`, then `npm run dev`),
open a copy of a sample project (never the user's own), walk the user
through each step they need to do by hand, and record each result in the
table at the end of this file (date, system, passed, or failed and what happened).
Fix what fails on that machine, then commit both the fix and the updated
table.

Mark each item with the systems it is for: (Windows), (Linux) or
(Windows, Linux). Add new items as features are
built that need them; remove an item once it has passed on both systems
since its last change.

## Keyboard and menus

1. (Windows, Linux) **Undo and Redo, once per press.** Create a code, then press
   `Ctrl+Z` with the Codes pane selected: the code goes, and only that (one
   step, not two). `Ctrl+Shift+Z` brings it back. The menu's Edit → Undo
   and Redo (if the window shows a menu) do the same.
2. (Windows, Linux) **Undo in text.** Type in a text field (a code's name, a memo):
   `Ctrl+Z` undoes the typing, and doesn't undo a change to the project.
3. (Windows, Linux) **Menus from the keyboard.** Select a code and press `Shift+F10`
   (and the menu key, if the keyboard has one): the code's menu opens;
   `↑` `↓` and `Enter` choose; `Escape` closes it and the code keeps the
   keyboard.
4. (Windows, Linux) **Dragging by copy and paste.** With a code selected press
   `Ctrl+C`, `Tab` to an empty analysis tool's `Results` area and press
   `Ctrl+V`: the code is added, as if dragged. The same for a tag onto a
   document.
5. (Windows, Linux) **Coding from the keyboard** in a text document, a PDF (text, and
   an area with the area tool), a picture and a video (`I` and `O` to mark
   a stretch): select, then a code's shortcut (`Ctrl` and its number), and
   the coding appears.
14. (Windows) **No reloading in an installed copy.** In Magnolia installed from
    the release (not `npm run dev`, which keeps the browser keys), make an
    edit, then press `F5`, `Ctrl+R` and `Alt+←`: nothing happens, and the
    edit is still there. `Ctrl+C`, `Ctrl+V`, `Ctrl+Z` and `Ctrl+A` still
    work in a memo. (WebView2's browser keys are turned off, win32.rs.)
15. (Linux) **Save As over an existing project.** With `Study.qdpx` in a
    folder, choose File → Save As and type just `Study` (no extension):
    Magnolia asks whether to replace “Study.qdpx”; Cancel leaves it as it
    was, and Replace saves over it.

## Windows and the screen

6. (Windows, Linux) **The red reminders in the toolbar.** Open a project saved by a
   newer Magnolia (the `newer-format` test makes one), or one locked by
   someone else: the `Read-only` / `Locked` pill sits in the toolbar's
   top-right corner beside the window's own buttons (minimise, maximise,
   close), not under or over them, at any window width.
7. (Windows) **Recent projects show their names.** Open two projects, then
   return to the Welcome screen: each is listed by its name (`Study`), not
   its whole path (`C:\Users\…\Study`).
8. (Windows, Linux) **Help → Diagnostics** shows the system's own name for its version
   (Windows: `Microsoft Windows [Version 10.0.…]`; Linux: the
   distribution, such as `Ubuntu 22.04.4 LTS`), and on Windows no console
   window flashes up while it gathers it.

## Documents and media

9. (Windows, Linux) **Word, RTF and ODT import** (typeset with Typst): import a
   `.docx` with headings, a table, a picture and some Arabic or Hebrew
   text; it opens as a PDF that looks like the original, its text can be
   selected and coded, and right-to-left lines read the right way.
10. (Windows, Linux) **Video and audio play** (`.mp4`, `.mov`, `.mp3`, `.m4a`): they
    play, seek, and show their waveform. On Linux this depends on the
    system's GStreamer codecs; note which formats don't play.
10b. (Linux) **A long pause.** Play a video, pause it for six minutes or more
    (the media server lets a player go after five minutes of reading
    nothing), then play on: it carries on from where it was, and seeking
    still works.

11b. (Linux) **PDF export on KDE Plasma (Wayland), with the system in
    another language** (GitHub #38, reported on CachyOS in Spanish): export
    a report, a query's results and a coded document as PDFs; each file is
    written where the save dialog said. If a PDF can't be made, a message
    says why (it used to fail without a word). The build machine checks
    this on Ubuntu in Spanish, but not with KDE's own save dialog.

## AI Assistance

13. (Windows) **Claude Desktop uses Magnolia** (Windows: Claude Desktop isn't made
    for Linux; on Linux, try another app that supports MCP). In Preferences
    → AI Assistance tick "Let AI apps on this computer use Magnolia" and
    press `Add Magnolia to Claude Desktop`, then quit and reopen Claude
    Desktop: Magnolia is among its connectors. Open a copy of a sample
    project, and in Claude Desktop ask "Suggest codes for one of the
    interviews in my Magnolia project": the AI Assistance Viewer opens to
    ask whether Claude may use the project; once allowed, Claude's
    proposals appear in the Viewer as they come, and approving one codes
    the passage. On Windows, check that no console window opens when Claude
    Desktop starts the connector. With Claude Desktop installed from
    claude.ai (an MSIX package), the button must appear and the settings
    must go to the folder Claude keeps this account's data in,
    `%LOCALAPPDATA%\Claude-Data\claude_…\claude_desktop_config.json` (the
    message after pressing it doesn't name the file: check that it has a
    `magnolia` entry, and that the settings already in it are still
    there). Two folders Claude leaves behind are the wrong ones, and a
    `magnolia` entry in either means nothing reaches Claude: its package's
    redirected AppData,
    `%LOCALAPPDATA%\Packages\Claude_…\LocalCache\Roaming\Claude`, which
    holds a `.user-data-left…` marker once Claude has moved its data out,
    and `%APPDATA%\Claude`, from the installer before the package. The
    surest check is that Claude lists Magnolia's tools after a restart.

## Geotags

14. (Windows, Linux) **Maps and place search**: right-click a document in
    the Document Browser → `Edit Location...`. The map should draw (light
    in the Magnolia theme, dark in Magnolia Dark) with place names in
    capitals; type `Brisbane`, press `Enter`, and choose "Brisbane,
    Queensland, Australia" (Region): its outline shows. Click the map:
    a dot goes there, named after the address within a second or two, and
    the view stays put. `Save`: a pin shows beside the document's name.
    (WebView2 and WebKitGTK load MapLibre's worker their own way, and the
    search goes through the system's TLS and proxy settings.)
15. (Windows, Linux) **The Location box**: in an analysis tool's `From these
    documents`, add `+ Location`, search for `Queensland` and choose it:
    a small map of it shows in the box. Switch it to `Within a distance of`:
    the area that far outside Queensland's edge is shaded red. Then, with the network off, open
    `Edit Location...` again: a "No internet connection" notice stands in
    for the map, and the saved location is still listed and can be removed.
16. (Windows, Linux) **The Results Map**: give three documents locations
    (two in the same city), run a query that finds passages in them, and
    press `Show Map` in Query Results: a window like the other pop-outs
    opens, saying how many results have a location and how many don't,
    with a dot for each place (the shared one counted). Zoom out until the
    dots merge, then click the merged dot: the map zooms in and they part.
    Run another query: the map follows it. Pop Query Results out and press
    `Show Map` there: the same window comes forward. Click a dot, then a
    document's name in its popup: the Query Results window comes to the
    front, scrolled to that document's results, its header flashing. Pop
    Query Results back in and do the same: the main window comes forward
    with the pane scrolled to them. Then drag the saved
    query into a report and tick `Include Map`: the preview and the
    exported PDF show the map under the query's results.

## Screen readers

11. (Windows, Linux) **NVDA** on Windows, **Orca** on Linux: with the screen reader on, move through the
    Codes and Documents panes, open a code's menu with `Shift+F10`, select
    text in a document with `Shift` and the arrows, and open an analysis
    tool. Each item, menu, cell and selection should be read out by name;
    note anything read as "button" or "group" with no name, or not read
    at all.

## Updating

12. (Windows, Linux) **The updater** (after the next release is published): from the
    previous version, `Preferences` → `Check for Updates` finds the new
    version, downloads and installs it, and Magnolia restarts into it.
    (Its archive library was replaced in this release.)

## Group Policy

17. (Windows) **The Group Policy template**: copy `magnolia.admx` and the
    `en-US` folder from `src-tauri/windows/policy-templates` into
    `C:\Windows\PolicyDefinitions` (admin rights). In `gpedit.msc`, under
    `Computer Configuration` → `Administrative Templates` → `Magnolia`,
    `Turn off Magnolia's updates` appears with its explanation. Enable it
    and open Magnolia: Preferences says the organisation manages updates.
    Set it to `Disabled` and reopen Magnolia (the policy is read once per
    launch): updates are offered again. Nothing to check in the menus —
    Windows draws no menu bar, so Preferences is the only place the item
    appears.

## Microsoft Store (MSIX)

18. (Windows) **The MSIX package**: with Developer Mode on, build Magnolia
    (`npm run tauri build`), then `pwsh scripts/build-msix.ps1 -Register`
    (`powershell` works too, and is all a plain Windows box has). No
    other Magnolia may be installed: whichever build owns `.qdpx` is the
    one a double-click starts.
    Start Magnolia from the Start menu. Then check each of these:
    - Its icon is crisp in the Start menu and the taskbar.
    - Double-clicking a `.qdpx` file opens it in Magnolia.
    - `Preferences` → Software Updates says the Microsoft Store keeps
      Magnolia up to date, and has no `Check for Updates` button.
    - In `Preferences`, add Magnolia to Claude Desktop. In Claude's
      settings file, the `command` is
      `…\AppData\Local\Microsoft\WindowsApps\magnolia.exe`, not a path in
      `WindowsApps\Magnolia_…` or `target`. Restart Claude Desktop and
      check that it can list the open project's codes.
    - Repeat the step above with no `claude_desktop_config.json` yet
      (rename it first). The file must be created where Claude reads it,
      not in `%LOCALAPPDATA%\Packages\Magnolia…`.
    Remove the package afterwards with
    `Get-AppxPackage *Magnolia* | Remove-AppxPackage`.

## Results

| Date | System | Items | Result |
| --- | --- | --- | --- |
| 2026-12-08 | Windows 11 Pro 10.0.26200, 2.4.0 release build | 17 | Passed, except one clause that can't be checked on Windows. `magnolia.admx` + the `en-US` folder copied into `C:\Windows\PolicyDefinitions`; `Turn off Magnolia's updates` appeared under `Magnolia` in `gpedit.msc` with its explanation. **Enabled** (`HKLM\SOFTWARE\Policies\Magnolia\DisableUpdates=1`): `magnolia.log` recorded `[policy] updates are disabled on this computer`, and Preferences -> Software Updates said updates are managed by the organisation, with no Check for Updates button. **Disabled** (value `0`; needs a restart, as the policy is read once per launch): no policy line, the startup check ran without error, and Check for Updates was back in Preferences. The step also asks that "the menus have no `Check for Updates`" — not observable on Windows, which has no visible menu bar (the main window is built `decorations(false)`, so the menu `menu.rs` attaches to it is never drawn; menus are a macOS/Linux thing by design). Preferences is the only place the item shows on Windows. |
| 2026-12-08 | Windows 11 Pro 10.0.26200, 2.4.0 MSIX (`CaleDavis.Magnolia_2.4.0.0_x64__awbz07sxc3g4p`, built and registered with `-Register`) | 18 | **Passed, after fixing a hang it exposed.** Package registered; alias at `%LOCALAPPDATA%\Microsoft\WindowsApps\magnolia.exe`; icon crisp in the Start menu and taskbar; Preferences gave the Store wording with no Check for Updates button; `[policy] installed from the Microsoft Store, which updates it` logged; `%APPDATA%` writes not virtualized. Claude Desktop both ways — into an existing config, and with none present (created at `%LOCALAPPDATA%\Claude-Data\claude_<id>\`, where this Claude Desktop reads, and never under `Packages\CaleDavis.Magnolia...`) — `command` the alias with `args: ["--mcp"]` each time; after a restart Claude listed the open project’s codes. Two things worth knowing next time. **(1)** The first `.qdpx` double-click hung Magnolia, but it had launched the **NSIS 2.3.1** install, which owned `.qdpx` through its `QDPX Project` progid and still carried the unfixed single-instance bug; once 2.3.1 was uninstalled the double-click opened the project in the package, in the welcome state that used to hang. **(2)** Uninstalling the NSIS build leaves `.qdpx` and `.qdc` pointing at the `QDPX Project` progid it deletes — MSIX had backed the association up as `QDPX Project_backup` rather than taking the default — so a double-click silently does nothing until that dead default is cleared and the package re-registered. That is the path a real user takes moving from the NSIS build to the Store one. Also seen: adding Magnolia to Claude Desktop overwrites any existing `claude_desktop_config.json.before-magnolia` with the file it has just written, losing the original pre-Magnolia copy. |
