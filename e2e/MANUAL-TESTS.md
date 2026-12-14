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
    Then press the button a second time: the copy beside Claude's settings,
    `claude_desktop_config.json.before-magnolia`, must still hold them as
    they were before Magnolia was ever in them, not what Magnolia wrote.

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
    Turn the network off **before starting Magnolia** for that last part:
    a window that has already drawn a map goes on drawing it, because the
    style it fetched is kept for the life of the window (`map-style.ts`)
    and the webview has the tiles cached. That is the right thing for it
    to do — turning the network off with Magnolia open leaves you the map
    you had — but it means the notice only ever stands in for a map that
    has not been drawn yet. Searching says it can't either way.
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
      check that it can list the open project's codes. The package runs
      with file-system virtualisation on (the Store refused
      `unvirtualizedResources` on 2026-12-14), so this is the check that
      changing a file already there reaches Claude's real settings: there
      must be no `claude_desktop_config.json` under
      `%LOCALAPPDATA%\Packages\CaleDavis.Magnolia_…\LocalCache`, and
      Claude's own settings in the file must still be there.
    - Repeat the step above with no `claude_desktop_config.json` yet
      (rename it first). Magnolia must not create one: it says Claude
      hasn't made its settings file yet and to open Claude Desktop's
      settings and choose Edit config for its local MCP servers (on
      2026-12-14 that was Settings → Desktop app → Extensions; the
      Developer tab the step used to name has gone). Do that, press the
      button again, and it adds itself to the file Claude made. A Claude
      that is already running writes its whole settings back, magnolia
      entry and all, rather than an empty file — take magnolia out of
      `mcpServers` first, or there is nothing left for the button to do.
    - Magnolia's own settings and `magnolia.log` are in
      `%LOCALAPPDATA%\Packages\CaleDavis.Magnolia_…\LocalCache\Roaming\Magnolia`
      — but only on a computer that has no `%APPDATA%\magnolia` already.
      Windows writes through to a folder that is already there, so a
      machine which has run any other Magnolia keeps both in
      `%APPDATA%\magnolia`, and this clause can never be seen on it
      (2026-12-14). Either way the connector Claude starts (through the
      alias) still finds the running Magnolia: that is the step above
      passing.
    - The way a real user comes to the Store build: with an NSIS install
      still there, register the package, then uninstall the NSIS one (it
      owns `.qdpx`). Start Magnolia from the Start menu once, then
      double-click a `.qdpx`: it opens in the package. On 2026-12-08 this
      path left `.qdpx` naming the ProgID the uninstaller had just
      deleted, and the double-click then did nothing whatever, with
      nothing to say why — `associations.rs` clears such a name at
      launch and says so in `magnolia.log`. On 2026-12-09 the same
      journey, with the real 2.3.1 installer and in both orderings, left
      nothing dead: the uninstaller cleared the default itself and the
      package took the file type over. So expect no `[associations]`
      line; what matters is that the double-click opens the package.
    Remove the package afterwards with
    `Get-AppxPackage *Magnolia* | Remove-AppxPackage`.

## Results

| Date | System | Items | Result |
| --- | --- | --- | --- |
| 2026-12-08 | Windows 11 Pro 10.0.26200, 2.4.0 release build | 17 | Passed, except one clause that can't be checked on Windows. `magnolia.admx` + the `en-US` folder copied into `C:\Windows\PolicyDefinitions`; `Turn off Magnolia's updates` appeared under `Magnolia` in `gpedit.msc` with its explanation. **Enabled** (`HKLM\SOFTWARE\Policies\Magnolia\DisableUpdates=1`): `magnolia.log` recorded `[policy] updates are disabled on this computer`, and Preferences -> Software Updates said updates are managed by the organisation, with no Check for Updates button. **Disabled** (value `0`; needs a restart, as the policy is read once per launch): no policy line, the startup check ran without error, and Check for Updates was back in Preferences. The step also asks that "the menus have no `Check for Updates`" — not observable on Windows, which has no visible menu bar (the main window is built `decorations(false)`, so the menu `menu.rs` attaches to it is never drawn; menus are a macOS/Linux thing by design). Preferences is the only place the item shows on Windows. |
| 2026-12-08 | Windows 11 Pro 10.0.26200, 2.4.0 MSIX (`CaleDavis.Magnolia_2.4.0.0_x64__awbz07sxc3g4p`, built and registered with `-Register`) | 18 | **Passed, after fixing a hang it exposed.** Package registered; alias at `%LOCALAPPDATA%\Microsoft\WindowsApps\magnolia.exe`; icon crisp in the Start menu and taskbar; Preferences gave the Store wording with no Check for Updates button; `[policy] installed from the Microsoft Store, which updates it` logged; `%APPDATA%` writes not virtualized. Claude Desktop both ways — into an existing config, and with none present (created at `%LOCALAPPDATA%\Claude-Data\claude_<id>\`, where this Claude Desktop reads, and never under `Packages\CaleDavis.Magnolia...`) — `command` the alias with `args: ["--mcp"]` each time; after a restart Claude listed the open project’s codes. Two things worth knowing next time. **(1)** The first `.qdpx` double-click hung Magnolia, but it had launched the **NSIS 2.3.1** install, which owned `.qdpx` through its `QDPX Project` progid and still carried the unfixed single-instance bug; once 2.3.1 was uninstalled the double-click opened the project in the package, in the welcome state that used to hang. **(2)** Uninstalling the NSIS build leaves `.qdpx` and `.qdc` pointing at the `QDPX Project` progid it deletes — MSIX had backed the association up as `QDPX Project_backup` rather than taking the default — so a double-click silently does nothing until that dead default is cleared and the package re-registered. That is the path a real user takes moving from the NSIS build to the Store one. Also seen: adding Magnolia to Claude Desktop overwrites any existing `claude_desktop_config.json.before-magnolia` with the file it has just written, losing the original pre-Magnolia copy. |
| 2026-12-08 | Windows 11 Pro 10.0.26200, 2.4.0 development build | 1 | **Passed.** Driven through the automation hook, with the Codes pane holding the keyboard: adding a code then `Ctrl+Z` left 2 codes of 3, with the other two untouched, and `Ctrl+Shift+Z` brought it back — one step per press, not two. The clause about Edit → Undo in the menu does not apply on Windows, which draws no menu bar. |
| 2026-12-08 | Windows 11 Pro 10.0.26200, 2.4.0 development build | 2 | ****Not done.** It needs real typing: `Ctrl+Z` in a text field unwinds the webview's own undo stack, which only keystrokes fill — setting a value from a script leaves that stack empty, so a scripted run would prove nothing either way. Still wants a person. |
| 2026-12-08 | Windows 11 Pro 10.0.26200, 2.4.0 development build | 3 | **Passed.** With a code row focused, `Shift+F10` opened its menu (8 items), `↓` moved to "Change Color", and `Escape` closed it with the keyboard back on the code. `keyboard-access.ts` answers `ContextMenu` in the same branch as `Shift+F10`, so the menu key goes down the same path, but no hardware menu key was pressed. |
| 2026-12-08 | Windows 11 Pro 10.0.26200, 2.4.0 development build | 4 | **Passed.** `Ctrl+C` on a code row (the row is `draggable`), then `Ctrl+V` with an empty Code Co-Occurrences focused, put the code into the tool — the same drag events a mouse would send (`utils/keyboard-access.ts`). The tag-onto-a-document half of the step was not run. |
| 2026-12-08 | Windows 11 Pro 10.0.26200, 2.4.0 development build | 5 | **Passed for a text document.** Selecting a passage and pressing `Ctrl+1` coded it (1 selection, 1 coding on "the crowd carried us through the hard games"). Worth knowing: `Ctrl+<n>` only codes when a code has that hotkey (`code.hotkey`), so a project whose codes have none will look broken. **Not run:** the PDF (text and the area tool), a picture, and a video's `I` / `O` marks, which need real pointer work. |
| 2026-12-08 | Windows 11 Pro 10.0.26200, 2.4.0 development build | 6 | **Passed at three widths.** With the project read-only (saved by a newer Magnolia), the pill sat immediately left of the window buttons with no overlap and in the same band: at 1100px pill right edge 956 against buttons left edge 956, at 1400px 1256/1256, at 1700px 1556/1556. Confirmed in the captures, which also show the "Opened read-only" notice. |
| 2026-12-08 | Windows 11 Pro 10.0.26200, 2.4.0 development build | 7 | **Passed.** With two projects on the recent list, the Welcome screen titled each by its name — **Study** and **Fieldwork 2026** — not by its path. Note for whoever reads the step next: the whole path *is* shown, as a muted second line under the name, truncated with an ellipsis. The name leads, which is what the step asks. |
| 2026-12-08 | Windows 11 Pro 10.0.26200, 2.4.0 development build | 8 | **Passed.** `diagnostics_info` returned `Microsoft Windows [Version 10.0.26200.9974]` — the system's own string. No console window was seen in any capture, and `commands.rs` runs `cmd /c ver` with `CREATE_NO_WINDOW`, but nothing here watched for a flash frame by frame. |
| 2026-12-09 | Windows 11 Pro 10.0.26200, 2.4.0 development build | 14 | **Passed.** Driven through the automation hook (`scripts/store-screenshots/geo.js`) against the live OpenStreetMap services, which is the half of this step a build machine can't do. The document's own right-click menu offered `Edit Location...`; the map drew from OpenFreeMap, nine of its layers asking for place names in capitals, light in the Magnolia theme and dark in Magnolia Dark (both captured). `Brisbane` searched through Nominatim found three places; taking the Region drew its outline — two MultiPolygon shapes rendered in the `loc-line` layer. A click on the map put a point there, named from its address inside two seconds ("Serene Court, Pinelands Estate, Bray Park, Brisbane…"), with the view unmoved: centre and zoom identical before and after. `Save` kept it and the document's row carried its pin (`Location: …`). The clicks were synthetic DOM events, not a real pointer: nothing on this machine answers `automation_input`. |
| 2026-12-09 | Windows 11 Pro 10.0.26200, 2.4.0 development build | 15 | **Passed, except the clause with the network off.** `From these documents` opened, `+ Location` added the box, `Queensland` searched and chosen, and its map drew inside the box. Switched to `Within a distance of`, one MultiPolygon band was rendered outside its edge in the `circle-fill` layer, shaded red (captured). **Half-run by hand the same day, with the network off:** searching refused with "Can't search for places: no internet connection", which is the part that matters most, and the map stayed where it was — Magnolia had been running, so its style was already fetched and its tiles cached. The step now says to turn the network off before starting Magnolia for the notice to stand in; that ordering is **still unchecked**, as is removing a location while offline. `offline.js` runs both when the machine is off the network — which it can't be while Claude is being asked to run it. |
| 2026-12-09 | Windows 11 Pro 10.0.26200, 2.4.0 development build | 16 | **Passed as far as a script can drive it.** Three documents with locations, two of them in Brisbane: `Show Map` in Query Results opened the Results Map window, which said `6 results with a location` and `7 results without a location` and drew two dots, the Brisbane one labelled 2 (captured). Zoomed out to zoom 1 the dots merged into one; clicking the merged dot zoomed to 2.00 and they parted again. A second query changed the window to `2 results with a location` and `1 result without a location`, so the map follows the query. The window was asked about itself with `automation_eval`, and reports through the same log as the rest. The rest was **run by hand the same day and passed**: popping Query Results out and back, each window coming forward scrolled to the document's results with its header flashing, and the saved query dragged into a report with `Include Map` showing the map under its results in the preview and the exported PDF. Item 16 passes whole. |
| 2026-12-09 | Windows 11 Pro 10.0.26200, 2.4.0 development build | 9 | **Passed for what was tried.** Cale imported a Word (`.docx`), an RTF and an ODT file by hand: each opened as a PDF that looked like the original. An **Arabic** Word file was imported too, later the same day, and read the right way round — the half most likely to break, since it goes through Typst's typesetting (`crates/magnolia-core/src/convert/typeset.rs`) and nothing automated covers it. **Not exercised:** selecting and coding the imported text — long-standing behaviour that has never failed for him, but not looked at this time — and a file carrying a table and a picture. |
| 2026-12-09 | Windows 11 Pro 10.0.26200, 2.4.0 development build | 10 | **Passed for `.mp4` and `.mp3`.** Cale imported one of each into the sample project and reported them working, having been asked for the three things the step wants: they play, they seek, and the waveform draws. **Not tried:** `.mov` and `.m4a`, which go through the same WebView2 codecs on Windows and so usually stand or fall with these. The long-recording half of this (a 60 min WAV) passed on 2026-11-30. |
| 2026-12-09 | Windows 11 Pro 10.0.26200, 2.4.0 MSIX (`CaleDavis.Magnolia_2.4.0.0_x64__awbz07sxc3g4p`, built from the 20:56 release build and registered with `-Register`) | 18 | **Passed.** Package registered; alias at `%LOCALAPPDATA%\Microsoft\WindowsApps\magnolia.exe`; icon crisp in the Start menu and taskbar, and Preferences gave the Store wording with no Check for Updates (Cale looked at both); `[policy] installed from the Microsoft Store, which updates it` logged at each launch. A `.qdpx` opened from the shell started the package's `magnolia.exe`. **Claude Desktop:** `command` was the alias with `args: ["--mcp"]`, Claude's own settings (`coworkUserFilesPath`, the whole `preferences` block) were left alone, nothing was written under the package's redirected AppData, and after a restart Claude listed the open project's codes. Pressing the button a **second** time left `claude_desktop_config.json.before-magnolia` untouched — still dated 2026-12-08 20:40 — which is this morning's fix holding; note that this machine's copy of that file is itself a Magnolia-written config, since the old behaviour had already written over the original. **The NSIS → Store hand-over did not break this time.** It was run twice with the real 2.3.1 installer from the v2.3.1 release: once with the package registered first, once in the 2026-12-08 order (2.3.1 installed, package registered over it, 2.3.1 uninstalled). In both, 2.3.1's uninstaller cleared the `.qdpx` and `.qdc` defaults it owned, the `QDPX Project` ProgID went with it, and a double-click opened the package — no `[associations]` line, because nothing was dead. What left the default pointing at a deleted ProgID on 2026-12-08 is **still unexplained**; the fix is proven against that state (staged by hand on 2026-12-09, `associations.rs` tests) but was not needed by either journey today. **Loose end:** `Explorer\FileExts\.qdpx\UserChoiceLatest\ProgId` still names `AppX50cfdbqtvvpvy1remrv23xfjc9akepxn`, a package instance removed on 2026-12-08. Windows is not honouring it (the double-click works), and `associations.rs` deliberately leaves UserChoice alone — it is the user's own choice and Windows guards it. |
| 2026-12-14 | Windows 11 Pro 10.0.26300, 2.4.1 MSIX (`CaleDavis.Magnolia_2.4.1.0_x64__awbz07sxc3g4p`, built from a fresh `npm run tauri build` and registered with `-Register`) | 18 | **Passed, bar one clause that cannot hold on this computer.** Nothing else was installed first: no package, no alias, and `.qdpx` owned by nobody. `makeappx` accepted the manifest this pull changed — no `desktop6:FileSystemWriteVirtualization` and no `unvirtualizedResources` (`runFullTrust` stays, and still wants its note at certification), 24 `<Resource Language=…>` to match the 24 locale files, real Partner Center identity, `2.4.1.0`. Icon crisp in the Start menu and taskbar; `[policy] installed from the Microsoft Store, which updates it` logged; Preferences gave the Store wording with no Check for Updates button. **No `[associations]` line, as the step now expects** — `.qdpx`'s default was empty with the package's ProgID in `OpenWithProgids`, which `associations.rs` rightly leaves alone. Worth knowing: the `QDPX Project_backup` that MSIX leaves behind is a value *name* in the `.qdpx` key, not a dead default; reading it as one wastes a detour. The double-click opened the project **in the running instance** — one process throughout, so the 2.4.0 hang stays fixed. Claude Desktop is itself the Store package (`Claude_18.57950.1.0_x64__pzs8sxrjxfjjc`), its settings at `%LOCALAPPDATA%\Claude-Data\claude_pzs8sxrjxfjjc`, which `windows_claude_config` finds by scanning for `claude_*` rather than by any hard-coded name. Into that existing file the button wrote through to the real one (mtime moved, nothing anywhere under `LocalCache`), `command` the alias with `args: ["--mcp"]`, Claude's own `coworkUserFilesPath` and 41 `preferences` keys untouched, and `….before-magnolia` left as it was from 8/12 — the 2.4.0 overwrite bug stays fixed. After a restart Claude listed the open project's codes and showed magnolia *Running* on the alias. With the file renamed away it created **nothing**, anywhere: the new `claudeSettingsMissing` guard holds. **Two things the step got wrong, both now mended here.** (1) The way out it named is gone: Claude Desktop has no Developer tab, it is Settings → Desktop app → Extensions → Edit config. `ai.apps.noSettingsYet` was reworded to name the button, not the path, so the next reshuffle doesn't stale it again. Also: a Claude already running writes its whole settings back rather than an empty file, so take magnolia out of `mcpServers` first or the second press has nothing to do. (2) **The clause that failed:** settings and `magnolia.log` did *not* move to `LocalCache\Roaming\Magnolia`. Virtualization writes through to what is already there, and `%APPDATA%\magnolia` dates from April, so today's log lines, `mcp.json` and `recent-projects.json` all landed in the real `%APPDATA%\magnolia` while `LocalCache` held nothing but empty `Local`/`Roaming` scaffolding. The clause can only be seen on a machine that never ran another Magnolia; it is now written as conditional. The 2.4.1 CHANGELOG still tells users their settings "are kept in the package's own folder, and go when it is uninstalled", which is true of a first-time user only. **Not re-run:** the NSIS → Store hand-over (last bullet), covered clean twice on 2026-12-09; nothing in this pull touches associations. |
