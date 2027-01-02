# Changelog

All notable changes to Magnolia are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [2.5.0]

### Added
- **Clearer charts in Code Frequencies.** Switch the results between **Table**, **Visual**, **Bar Chart** and **Grid**, as in the other analysis tools. **Visual** draws each percentage in the table as a box, bigger and darker the higher it is. In the charts, choose a document or group, or **All**, from the list beside them. New analyses start with the Bar Chart, which shows its codes longest first, with any not used there at the bottom (tick **Nest Subcodes** to have them beneath their parent codes); in the Grid, each code fills its share of a rectangle, gently shaded in its colour. Click a code to see its passages, or the **x** beside its name (in the Grid, in its corner when you point at it) to remove it. **100% =** sets what the percentages are of, in the table as well as the charts: **Codings**, where each code has a share and they add up to 100%, or **Document Length**, how much of the document each code covers (the Grid then has a grey block, **Not coded with the selected codes**, for what none of them cover). Analyses you saved in an earlier version stay on **Document Length**, so their figures don't change. All of them can be included in reports, and the charts exported as SVG.
- **Word Frequencies you can read.** The results are one box with **Table**, **Bar Chart** and **Word Cloud**. The **Table** now has a column for each document or group, so you can compare how often each one uses a word. In the Bar Chart and the Word Cloud, choose a document or group, or **All**, from the list beside them to see its own most frequent words, with the bars longest first. The Word Cloud's words fit closely together, and every one is there, however many you show. **Show** sets how many words there are in every view. Reports have the new charts too, and the CSV has every column.
- **Graphs without their table in reports.** Untick **Table** beneath a Code Frequencies or Word Frequencies analysis to include only its charts.
- **Leave out what isn't coded in Code Orders.** Tick **Exclude Uncoded Segments** to close the gaps, so that the coded passages fill each document's stripe. Reports have the same choice.
- **Sort your codes.** A new button at the top of the Codes pane puts codes in alphabetical order, reverse alphabetical order or order of code frequency (the number beside each code, highest first). Subcodes stay under their parent, sorted among themselves. The codes are sorted once, there and then: drag them wherever you like afterwards, or Undo to go back to the order they were in.
- **Sort your documents.** The same button at the top of the Documents pane puts documents and folders in alphabetical or reverse alphabetical order, with folders above documents as before. A notebook's notes aren't affected: they stay newest first.
- **Sort one code's subcodes, or one folder.** Right-click a code that has subcodes, or a folder, and point at **Sort** for the same orders, applied only to what's directly inside it.
- **Recolour child codes.** Right-click a code that has subcodes and choose **Recolour Child Codes** to give them all a lighter shade of its colour, lighter again at each level down.

### Changed
- **Word Frequencies' Count only these words (was Only these words) counts exactly the words you list.** Leave out these words is greyed out meanwhile, as it no longer applies. A word on both lists, such as a stop word, used to be left out. An analysis saved with such a word now counts it.
- **Drag a whole notebook onto the Document Selector.** It goes into a Documents box, or joins the box you drop it on, with its notes listed beneath it, newest first. Remove a note on its own, or the notebook with all of them.
- **Arrange the Documents pane however you like.** Documents can now be dragged above folders, and folders and notebooks above, below or between documents and each other: drop on the top or bottom edge of a folder to put something beside it, or on its middle to put it inside. Surveys can be dropped beside too. Sorting puts folders back on top.
- **Query a code with its subcodes.** A code's right-click menu, in the Codes pane and the Codebook, has a new **Query** menu in place of Show in All Documents and Show in Active Document. Tick **Include Subcodes** to query the code's subcodes as well, then choose the active document or all documents.
- **Charts are in the same font as the rest of Magnolia.** Exported SVGs and reports stay in Helvetica, so they look the same in other programs.
- **No more hints beneath the Document Selector and the Query Builder.** The Query Builder still shows there whether the query is ready to run.
- **A code's right-click menu is shorter.** Change Colour is gone from it, in the Codes pane and the Codebook: change a code's colour in **Edit Code**, by clicking the colour beside its name.

### Fixed
- **Autosave can no longer stop without a word.** If a project was changed in the instant after it opened, before its window was first drawn, nothing was saved automatically from then on, until it was saved by hand.
- **Code Orders looks the same in a report as in the tool:** a stripe for each document, showing where its codes fall, in place of a list of code names.
- **The information in Code Frequencies** no longer has the hint to drag codes showing through it.
- **Phrase networks exported as SVG** no longer have words over their dots when opened in some other programs.
- **Wide tables in reports keep their bottom edge.** One shrunk to fit the page could lose its last line.
- **No more blank last page in some PDFs.** One whose contents ended right at the foot of a page had an empty page after it.
- **Codes' colours beside their names** are no longer missing from a report's PDF.
- **Code Frequencies' table indents subcodes beneath their parent codes,** as Codes in Documents and Code Co-Occurrences do.
- **Wide tables in a report's preview are no longer cut off.** Making the preview narrower could leave a table's last columns and rows outside the page.
- **Survey questions and respondents dropped on the Document Selector show on its canvas.** Dropping one used to change nothing you could see there, and did nothing at all if its survey wasn't already selected. It now makes a Documents box, as dropping a document does, or joins the one you drop it on: the survey, with the questions (numbered, as Q1) and respondents chosen listed beneath it, each with a button to remove it. Connect the box to Result to use it.
- **Right-click menus by keyboard: a mouse lying in the way no longer interferes.** If a menu or submenu opened from the keyboard appeared where the mouse was resting, the item under it was selected instead of the first one. The mouse now counts only once it's moved.
- **macOS 26: right-click menus near the edge of the window open where they should.** They could open further from the pointer than they needed to.
- **An open Query Builder keeps up with the project.** Documents, folders and tags made or renamed after its tab was opened were missing from its Document Selector until it was opened again.
- **Clicking in a PDF no longer moves the view.** After coding a selection with a new code, clicking between two lines of a PDF jumped to the top of the page, and clicking beside the page went back to the selection. A click now leaves the view where it is, and one between two lines puts the caret in the nearest text.

## [2.4.2]

### Changed
- **Microsoft Store version: Magnolia keeps to Windows' sandbox for packaged apps.** On a computer that has not run Magnolia before, its settings are kept in the package's own folder and go when it is uninstalled; where an earlier Magnolia left settings behind, those stay where they are and go on being used. "Add Magnolia to Claude Desktop" still adds Magnolia to Claude's settings, but if Claude Desktop hasn't made its settings file yet, Magnolia asks you to have Claude make it (its settings' Edit config, for local MCP servers) rather than making it somewhere Claude wouldn't look.

### Fixed
- **Windows: opening a project no longer hangs Magnolia.** Double-clicking a `.qdpx` while Magnolia sat on the welcome screen left two windows nobody could see and a process that had to be killed. Every Windows build had it, not only the Store's.
- **Windows: charts read in the same letters as the rest of the app.** The word tree, the phrase network, Code Frequencies and Code Orders came out unicase — "Because" as "BeCaUSe", every letter at cap height — because the font Windows falls back to for chart text reads the interface font's stylistic sets as unicase. Exported SVGs were never affected.
- **Windows: a project opens when double-clicked after moving to the Microsoft Store version.** Installing the Store version over the one from the installer, then uninstalling that, left `.qdpx` and `.qdc` opening with a program Windows no longer had: a double-click did nothing whatever, not even offering to open the file with something else. Magnolia now clears a file type left pointing at a Magnolia that has gone, each time it starts, so the project opens in the Magnolia installed now.
- **"Add Magnolia to Claude Desktop" keeps Claude's settings as they first were.** The copy it leaves beside them, `claude_desktop_config.json.before-magnolia`, is the settings as they were before Magnolia was ever added; pressing the button again (after reinstalling, or for the Store version over the installer's) wrote over that copy with the settings Magnolia had already added itself to, so the originals were gone.

## [2.4.0]

### Added
- **A high-contrast map.** In the High Contrast theme, every map (Results in Documents, the Results Map, Edit Location) has a map of its own, after the black-and-white Toner style: black land, white borders and bold white place names, water edged in cyan, and roads in greys (streets only close in). Results in Documents' query dots take bright colour-blind-safe colours there (Okabe and Ito's palette).
- **Select tag categories.** In the Tags pane, a click now selects a category (its arrow, or a double-click, opens and closes it), and Shift and Cmd/Ctrl-click select several categories and tags together. Drag them all at once, for example into Group by, where each category gets its own band.
- **Latitude and Longitude variables give a location.** A file with a variable named Latitude and one named Longitude (from another program, or kept as tags by a version of Magnolia without locations) now shows each document's location, named from a Location variable if there is one. They become the location, not tags as well.
- **Map view in Results in Documents.** Beside Table, Visual and Sankey, Map shows where the documents each query finds come from, a colour for each query, with a key. A place more than one query found documents at is split between their colours. Click a dot to zoom in and list its documents under each query, with the groups each is in; click a document to see that query's results in it. With Group by in use, each group has a checkbox above the map, all ticked to begin with: untick a group to hide its documents.
- **Locations for documents.** Any document, and each note in a notebook, can now have a location: right-click it in the Document Browser and choose **Edit Location...**, then search for an address or place, or click the map. A location is a single point or a whole region, such as a city or a state, with its boundary. A pin beside the document's name shows its location; click it to change it. Maps and place search come from OpenStreetMap, so they need an internet connection; only the place you search for, or the spot you click, is sent. Surveys, their questions and respondents can't have locations.
- **Choose documents by location.** The Document Selector has a new **Location** box: documents inside a place, within a distance of its edge, or with or without a location. A small map shows the place chosen, and the distance shaded red. It works without an internet connection, from the locations already saved.
- **See query results on a map.** **Show Map** in Query Results opens a map of where the documents behind the results come from, with how many results have a location and how many don't. It follows the query as it changes. Nearby documents merge into one dot, showing how many it holds, and part as you zoom in; click a dot to zoom in to it and see its place and documents, and click a document to scroll Query Results to its results. In a report, a saved query's **Include Map** adds the same map under its results.
- **Connect a code to its subcodes on a Relationship Map.** Drag a parent code onto a map together with some of its subcodes and Magnolia asks "Connect subcodes to …?": Yes connects each subcode to its parent and arranges them as a tree, the parent on the left and its subcodes in a column to its right (on the right and to the left in a right-to-left language). Grandchildren go a column further; codes dropped with them that have no relative among them go underneath.
- **Tidy Layout.** A new button in the Relationship Map's toolbar arranges the whole map: each group of connected boxes as a tree, starting from the box its connections come from, and the unconnected boxes and texts in rows underneath.
- **Image previews on a Relationship Map.** An image document is a card with a preview of the picture.
- **Locations are saved in the project file the standard way,** as three variables of each document (Location, Latitude and Longitude), which other qualitative analysis programs show; a region's boundary is kept too.

### Changed
- **Find can find whole sentences.** The Find popup (Ctrl+F, or Cmd+F on a Mac) has the Text box's **Find sentences containing** option: each result is the whole sentence the word or phrase occurs in.
- **Saved analyses on a Relationship Map** are cards headed ANALYSIS, like memos and quotes, with the tool's name and icon (as in the Saved Analyses Panel) and the analysis's own name beneath.
- **Documents on a Relationship Map** have the same icons as in the Document Browser, and are all the same size.
- **Interface text can no longer be selected,** as in other desktop programs: code names, buttons, pane headings and the like. The text you read, copy or code still can be: documents, PDFs, memos, notes, fields and messages.
- **Opening a file with things Magnolia can’t keep names them.** Under each kind the warning now lists what they’re in or on (the variables, memos or documents), so they can be found before saving.

### Fixed
- **An analysis tool's Document Selector that selects nothing counts nothing.** When the boxes wired to Result matched no documents, Codes in Documents, Code Frequencies and the other tools counted every document instead; they now show none, as a query does.
- **A number clicked with the main window hidden.** Clicking a number in a popped-out analysis while the main window was wholly behind other windows started its query but never finished it, until the main window was shown. It now runs straight away.
- **Edit Query shows the query you just ran.** Once a Query Builder tab had been opened with Edit Query, pressing it again after another Find or query brought back that tab as it was, showing the earlier query, or nothing. It now loads the current query; a tab with changes you haven't run or saved is kept, and a new one opens.
- **Query Results' buttons in a narrow pane or window.** They no longer squeeze their labels onto two or three lines: when they don't fit beside the query's name, they move onto a row of their own beneath it. A note above the results (such as a document no longer in the project) has space under it too.
- **Analysis tables in reports show everything.** Codes in Documents, Results in Documents and Code Co-occurrences cut long document and code names short in a report; they're now shown whole. Word Frequencies and Code Frequencies tables with a column per document ran off the page; with more than four columns their names now read bottom to top, as in the other tables, so they fit. The live preview also shrinks a table that's still too wide, as the PDF does.
- **Relationship Map connections meet their boxes.** When several lines left one end of a box, all but one started in mid-air beside it; lines leaving a box's left side could also cross. They now start on its outline, in order.
- **A Relationship Map's SVG export no longer has a stray dashed line** (the one drawn while connecting two boxes), and its icons keep their colours.
- **Clicking in a text document no longer jumps the view elsewhere.** Since the keyboard caret came in (2.3.0), Magnolia kept the caret in view by scrolling to its whole paragraph, so a click in the later part of a long paragraph jumped back to its start (GitHub #39). And after Find or a query result moved the view, the first click back in the document scrolled to wherever the caret had last been, often another page, so the passage you meant to code was gone (GitHub #41). The view now moves only to follow the caret when it moves, and only as far as its line, in text documents, transcripts, notebooks and PDFs. In a PDF, a click now also puts the keyboard caret where you clicked, as it does in a text document.

## [2.3.1]

### Fixed
- **Windows: "Add Magnolia to Claude Desktop" is back, and Claude Desktop finds Magnolia.** Claude Desktop for Windows now keeps its settings in a folder of its own, which Magnolia didn't look in, so the button didn't appear, and Claude never started Magnolia's connector. Magnolia now finds Claude's settings where it keeps them.

## [2.3.0]

### Security
- **A shared project can no longer run code in Magnolia.** Memos, code descriptions and logbook entries are written in Markdown, which can include HTML, and Magnolia showed that HTML as it was, so a project someone sent you could carry a script that ran when you looked at it, with access to your files. Magnolia now removes anything that could run (scripts, event handlers, javascript: links, frames and forms) and keeps the formatting; it also stops any script it didn't ship from running at all, and lets the app read or overwrite only files you chose. PDF exports are made the same way, and the editor libraries behind notebooks and memos are updated past their published security fixes.
- **Pictures from the web no longer load in memos, notes and descriptions.** A picture written in Markdown with a web address (`![](https://…)`) was fetched from that address each time it was shown, which let whoever runs the site see that the project had been opened, and when — and a project someone sent you could use that to follow you. Magnolia now shows only pictures held in the project itself; one from the web shows as a missing picture.
- **A damaged or crafted project can't crash Magnolia, fill its memory, or take files from your computer.** A project that was damaged, or made to cause harm, could crash Magnolia as it opened, or make it unpack gigabytes; one could also name a file elsewhere on your computer, which the next save then copied into the project. Magnolia now refuses what it can't read safely, and says why; a project's documents can only come from inside the project; and Magnolia opens, saves over or checks out only projects you opened, created or saved yourself.
- **Windows: a shared project can't make Magnolia connect to another computer.** A saved Inter-coder Agreement analysis names the other coders' projects, and Magnolia checks that each is still there. On Windows, checking a network path such as `\\server\share\…` connects to that server and hands it your user name and a password hash, and a project someone sent you could name any server. Magnolia now looks only for files on this computer, or ones you chose yourself.

### Added
- **AI Assistance, with Claude Desktop.** Magnolia can now work with an AI app on your computer: with a Claude subscription, Claude Desktop can read the open project, answer questions about your data, and suggest codes and codings, with no API key. Turn it on in Preferences → AI Assistance, which can also add Magnolia to Claude Desktop for you (other apps that support the Model Context Protocol work too). The first time an app asks about a project, the new AI Assistance Viewer opens to ask whether it may; once it may, every change the app suggests (a new code, a change to a code, a coding, or a coding's removal) appears there as it comes, shown in context with its reason, for you to approve or reject. The app can't change your project itself. View → AI Assistance opens the Viewer at any time. Approved codings are recorded under a coder named for you and the app, such as **Dr Jane Smith (AI: Claude Desktop)**, so other programs see who made each one, too; in the document, their codes have the AI Assistance sparkle beside their names. A new code's description ends with which app added it, and when. Each approval is noted in the Logbook, and Undo takes back an approval or a rejection (bringing the suggestion back to review).
- **The Reports tab shows the report as you build it.** The builder is on the left and a live preview of the exported page on the right, updating as you change the report or anything it shows. Its text and tables can be selected and copied into a word processor. **Hide Preview** gives the builder the whole tab; the preview is on to begin with (GitHub #38).
- **Magnolia tells you what it can't keep from another program's project.** Some things other programs write have no place in Magnolia: coding inside memos, memos attached to codes or codings, links between items, and a few more. When a project holding any of them opens, a notice lists them, and offers to save your work as a new project, so the original file keeps them. Before, they were left out without a word.
- **A project from a newer Magnolia opens read-only.** Every project now records which version of Magnolia's file format it was saved in. If a later Magnolia ever saves projects in a way this one doesn't fully understand, this one opens them so you can look through them, says that it can't save them and why, and doesn't save over them or copy them, so nothing the newer version added is lost. Update Magnolia to work on such a project.

### Changed
- **Tags in a category are saved as the standard's variables.** A tag such as **Student type: Domestic** is an attribute of what it's on, which the REFI-QDA standard calls a variable, so Magnolia now saves each tag category as a variable and each of its tags as a value on the documents (or survey respondents) it's on, several where a document has several, as a paper has several authors. Other programs read them as attributes. Tags without a category are still saved as sets. **If you share projects, update everyone together:** Magnolia 2.2 and earlier don't show tags in a category in a project saved by this version, so anyone still using one can't see, filter by or query on them. Nothing is lost if they save the project: the tags come back the next time this version opens it. But deleting a category there, even one that looks empty, deletes its tags.
- **Checking a project out and in no longer copies the whole file.** Magnolia marks who is working on a project inside the project file, and changing that mark used to rewrite the entire file, so with a long video in a project, starting to edit it and closing it each copied gigabytes, and a synced folder uploaded them again. Magnolia now changes just the few hundred bytes of the mark. A project saved by an earlier Magnolia is rewritten once the old way, then never again.
- **Coded text looks as if it were marked with a highlighter.** Highlights have rounded ends, each line of a passage that wraps is a stroke of its own, and there's a touch more colour along the bottom. The same in documents, transcripts, surveys, PDFs, the Query Results pane and the AI Assistance Viewer.
- **Magnolia keeps a log.** Warnings and errors are written to `magnolia.log`, beside your preferences, and **Help → Diagnostic Information** says where it is, so a bug report can include it. Nothing in it leaves your computer unless you send it.

### Removed
- **The Icons toolbar.** The ribbon is now Magnolia's only toolbar, so **Toolbar Style** has gone from Preferences → Appearance. If you used the Icons toolbar, Magnolia shows the ribbon instead; double-click one of its tabs to fold it away to just the tabs.
- **.avi video.** Magnolia no longer imports `.avi` files. It accepted them, but only Linux could ever play one — on Windows and macOS the web view they play through has no AVI support, so an imported recording sat there and said it couldn't be played. Rather than a format that works on one computer and not another, `.avi` is now declined on every system, with a note saying so; convert such a recording to `.mp4` and import that. A project that already holds an `.avi` keeps the document, its transcript and its codings, and saves as it always did.

### Fixed
- **Saving can't put one project into another's file.** If you opened another project while a large one was still saving, the save could finish after the new project had opened and give it the old project's file, so the new project's next autosave wrote over the one you had left. Opening another project now waits for the save to finish.
- **Edits made while Magnolia is saving are saved too.** An edit made during a save could be marked as saved without having been written. Closing while a project was still opening, or after it failed to open, could write a half-loaded project over it. And a second click on the close button, or Quit, during a save closed the window and quit part-way through writing the file. Magnolia now saves again after such an edit, never writes a project that hasn't finished opening, and waits for the save before it closes. Leaving or closing an untitled project with work in it asks whether to save it first.
- **Memo windows ask before their unsaved changes are lost.** Closing a memo window, closing the project, quitting or opening another project now asks whether to **Save**, **Discard** or **Cancel** changes in an open memo window; **Cancel** keeps you where you are. Opening a memo that was already open no longer swaps its unsaved changes for the last saved text, and a memo window, Codebook, Logbook or Memos window left open from another project can't change this one.
- **Projects with unusual files save.** A project from another program whose recording or picture was stored without a file extension couldn't be saved at all, and some file permissions on a Mac stopped every save. Both now save. Saving also keeps the project file's permissions, so a project shared through a group's folder stays writable by the group.
- **A saved project always opens again.** Characters that project files can't hold, which are common in text copied from PDFs and Word documents, could make a saved project impossible to open. They're saved as spaces now, and Magnolia checks that the project reads back before it replaces the file.
- **A text too large to open is refused, not emptied.** A document's text over 512 MB opened empty, and the next save wrote it back empty. Such a project now doesn't open, with a message saying why, and the file is left as it was.
- **Quitting while an update installs waits for it.** Quitting from the Dock or the menu, or logging out, while Magnolia said "Installing…" could stop it part-way through replacing itself. The update now finishes first. The Installing window also no longer freezes while Linux asks for your password.
- **Undo straight after an edit undoes that edit.** Pressing Undo within half a second of a change skipped the change, and Redo could then lose it.
- **Merging keeps the codings on documents both projects imported, and who made each coding.** A document each project had imported for itself is recognised as the same document, so the other project's codings on it are offered for review instead of being left out.
- **Text search finds the right place after letters such as Turkish İ.** A letter that changes length when its case changes shifted every match after it. A word used in **Overlap**, **Inside**, **Outside**, **Before** or **Followed By** now means the places the word appears, not every coded passage containing it.
- **Typing and hovering stay quick.** An analysis tool open in another tab no longer works out its results again on every keystroke, and typing in a transcript no longer redraws every list of documents. PDFs free their memory when they're closed, and zooming quickly no longer leaves pages whose text can't be selected.
- **Magnolia says when something can't be saved or read,** rather than losing it quietly: preferences on a full or read-only disk, a codebook the Codebook window can't import or export, and a Zotero import that fails.
- **Windows: the keyboard shortcuts work.** Not one of the menus' shortcuts worked on Windows — **Ctrl+S** didn't save, and **Ctrl+O**, **Ctrl+I**, **Ctrl+N**, **Ctrl+Tab**, **Ctrl+Q** and **F11** did nothing — because the keys never reached the menu. They do now, in every window.
- **Windows: F5 and Ctrl+R no longer reload the window,** which lost the changes made since the last save; **Alt+←** no longer takes the window back a page.
- **Windows: smaller fixes.** **Ctrl**-click adds to the selection in the Query Builder, relationship maps and the Document Selector, as it does in the Documents and Codes panes. A save waits a moment for a virus scanner or OneDrive that has the file open, rather than failing. A window that was maximised when it closed comes back with a smaller size to restore to. **Create a Copy** of a project whose name ends in a capital-letter `.QDPX` no longer names the copy `….QDPX.qdpx`.
- **Undo can no longer empty a project.** Undo's history began before a project finished opening, so pressing Undo enough times, or once, straight after opening, stepped back past the opening to an empty project, which the next automatic save wrote over the file. Undo now starts afresh whenever a project is opened or created.
- **Panes that can't be used with the current tab are out of the keyboard's way.** When a tab can't use a pane (the Codes pane beside a report, for example), Magnolia fades it and ignores clicks on it, but `Tab` still reached its buttons and screen readers still read them. Now they skip it too. Every Markdown editor (memos, code descriptions, the logbook, project details and report text) also has a name a screen reader can say, and the small grey labels in exported reports are dark enough to read easily.
- **PDF export works on Linux in every language, and says when it can't.** On Linux, Magnolia makes PDFs with the system's “Print to File” printer, which it asked for by its English name; on a system in another language the printer is called something else (“Imprimir a archivo”), so exporting a report, or anything else, as a PDF wrote no file, without a word. Magnolia now finds the printer whatever it is called, and any PDF export that fails, on any system, says why (GitHub #38).
- **Cases from other programs become tags, and their documents stay.** A project from NVivo (or another program that writes REFI-QDA cases) lost every document a case referred to, with its coding, because Magnolia took those documents for a survey's answers. Now each case becomes a tag in a **Case** category on its documents, and each of its attributes a tag in a category of that attribute's name (Age: 34, Country: Australia), so you can filter and compare by them. Document variables (as MAXQDA writes them) become tags in the same way.
- **Coded PDF text from other programs lands where it was coded.** The REFI-QDA standard defines a PDF's coded text as positions in the plain text the project file carries with the PDF. Magnolia threw that text away and read the PDF again itself, and since programs read PDFs slightly differently, passages landed on the wrong words: in one ATLAS.ti project, every one of 228 coded PDF passages. Magnolia now uses the text in the file as the PDF's text, so every passage is exactly where it was coded, and draws highlights on the matching words of the page. Magnolia's own projects keep their PDF text the same way, so a future change in how PDFs are read can't move their passages.
- **Coded areas of PDF pages follow the standard.** The standard measures an area in PDF points from the bottom-left of the page's media box. Magnolia read areas from other programs (except ATLAS.ti and MAXQDA) as if measured from the top, so they came out upside down, and it wrote areas without allowing for pages whose visible part is cropped or that are rotated, or from the top when it didn't know a page's size. It now converts exactly in both directions, for every page; an area whose PDF is missing keeps the coordinates it came with. Older Magnolia projects are written correctly the next time they're saved.
- **Pictures stored turned (by their EXIF orientation)** are measured as they're shown, as the standard says.
- **Whole-document coding, document descriptions and memos on areas arrive from other programs.** A coding of a whole document now becomes a passage covering all of it (all of a picture, or all of a recording's transcript); a document's description becomes a memo on the document; and a memo on an area of a PDF or picture, or on a passage of a transcript, stays attached to it. Before, all three were lost.
- **More of what other programs write arrives, and is saved again.** A memo whose text is stored inside the project file (rather than in a file of its own) opened empty; coded stretches of an audio recording were dropped; and comments on stretches of video or audio, and on areas of PDFs and pictures, were lost. They're now kept, and written back out, so they survive a trip through Magnolia. Coding without a recorded coder no longer makes the saved file invalid.
- **Save As says why when it can't save.** If one of Magnolia's safeguards refused to save the project to the new file, nothing appeared to happen. It now says why.
- **Preferences can't be half-written.** Magnolia's settings files (preferences, recent projects, window sizes) are now replaced in one step, so a crash or a full disk while saving them leaves the old settings intact rather than a damaged file.
- **Deleting every document in a project is saved.** Magnolia refused to save a project with no documents over a file that had some, to protect against a fault wiping them, so the deletion never stuck and the documents came back when you reopened the project. It now tells the two apart and saves what you deleted, while still refusing if the documents disappeared because something went wrong.
- **Dates and yes/no values in projects from other programs are kept.** Case variables of type Date or DateTime (attributes such as a date of birth, from NVivo for example) were dropped when the project was opened, and a yes/no value written as 1 read as no.
- **PDFs that don't embed their fonts, or use Chinese, Japanese or Korean font encodings, display and read properly.** Magnolia never gave pdf.js the fonts and character maps it needs for them, so their text could be drawn in substitute fonts or missing altogether.
- **Magnolia tells you when it can't save.** If saving the project fails, for example because its folder is read-only, a banner says so and why, keeps trying, and offers Save As to put the project somewhere else. Before, autosaves could fail without a word, and changes went unsaved without anyone knowing. Closing a project whose changes can't be saved now asks first, too, and closing straight after a change no longer risks losing it.
- **Magnolia asks before deleting a memo or a notebook again.** Deleting a memo from its own window, deleting a notebook with notes in it, moving a memo to Project Memos, and removing a Framework Matrix row or column with summaries all went ahead without asking, because the question never appeared. Messages such as a survey file that couldn't be read, or a coded PDF that couldn't be exported, didn't appear either. They now show in a proper dialog.
- **Opening another project saves the one you're leaving first.** Before, changes made in the last moments before you opened another project (from Open Project, Recent Projects, or by double-clicking one in the Finder) could be lost, because Magnolia hadn't saved them yet. If they can't be saved, Magnolia now says why and asks before opening the other project. New Project saves first too, and asks in the same way.
- **When a project can't be saved, Magnolia says why in plain words,** such as the folder being read-only or the disk being full, instead of a system message like "Permission denied (os error 13)".
- **Double-clicking a project opens it without a crash.** On a Mac, opening a .qdpx from the Finder when Magnolia wasn't running made it quit straight away, and macOS then warned that Magnolia had closed unexpectedly.
- **Long videos import and open quickly.** Dragging a large video into a project (a screen recording of an hour or more, say) no longer holds up Magnolia, and a video now plays as soon as you open it, without waiting for the whole file to load. The waveform under the seek bar fills in alongside it.
- **Large recordings no longer need as much memory as their size.** A video or audio file waits on disk between importing it and the next save, rather than in memory, and saving copies it into the project from there. Before, a 1 GB recording took 1 GB of memory until the project was saved, and twice that while saving.
- **Audio and video play on Linux.** No recording played on Linux, in any of its packages. Linux's web view plays media through GStreamer, which can't read the private address Magnolia streamed recordings from, so every player failed to load; Magnolia now streams them to it from this computer only, over a connection no other program can use without a secret it makes each time it starts. Once loading, a recording longer than a few seconds would have stopped after its first 4 MB, which GStreamer took for the whole file; it's now sent whole, a piece at a time, so a long video still never has to fit in memory. And the AppImage carried GStreamer's core but none of its plugins, so it borrowed the system's, which a newer Linux can't load into an older core; it now brings its own, and the .deb and .rpm recommend the system's codecs (H.264 and AAC, as phones and Zoom record, need gstreamer1.0-libav). If a recording still can't be played, on any system, Magnolia now says so, and on Linux what to do about it (which codecs to install, or, for the AppImage, which can only use its own, to install the .deb or .rpm instead), rather than showing a player that does nothing.
- **Double-clicking a project opens it in Magnolia on Linux.** Linux didn't know what a .qdpx file was, and took it for a zip archive; and Magnolia's menu entry didn't pass on the file it was asked to open, so even choosing Open With → Magnolia showed the welcome screen. Both are fixed for the .deb and .rpm. A project named on the command line (`magnolia project.qdpx`) opens too when Magnolia is already running in another folder.
- **Files with capital-letter extensions show in Linux's file dialogs.** Import, Open and Re-import hid files such as a camera's IMG_0001.JPG or a phone's CLIP.MP4, because Linux's dialogs matched `.jpg` and `.mp4` exactly.
- **Linux: the Edit menu's Cut, Copy, Paste and Select All work on Wayland, and View → Full Screen (F11) works.** Chosen from the menu, the four did nothing on Wayland (the default on GNOME and KDE), and Full Screen was greyed out. Full Screen now works on Windows too.
- **Linux: dropping a long recording on the window no longer stalls Magnolia.** Magnolia read a dropped file through the page, all of it into memory; on Linux it now reads it from disk, as on a Mac.
- **The AI-app connector keeps working after Magnolia restarts from an AppImage.** Preferences → AI Assistance gave AI apps a path inside the AppImage's temporary folder, which is gone once Magnolia quits; it now gives the AppImage itself.
- **Linux: Save As asks before replacing a project.** Typing a name without `.qdpx`, such as `Study` where `Study.qdpx` already existed, replaced that project without asking. Magnolia now asks first.
- **Smaller Linux fixes.** Spelling is checked as you type, as on a Mac. The welcome window can be moved by dragging it, and double-clicking the toolbar maximises the window. The menu bar and file dialogs follow Magnolia's light or dark theme. The interface uses the desktop's own font. In the query builder and document selector, and on relationship maps, Shift-click selects several, as Alt-click does, which desktops such as Xfce and Cinnamon keep for moving windows. A media key mapping using the Super key now says Super (Win on Windows) rather than Cmd. PDF export works when the temporary folder's path has a space in it.

## [2.2.0]

### Added
- **Find whole sentences containing a word.** The Query Builder's Text box has a new **Find sentences containing** option: each result is the whole sentence the word or phrase occurs in, once per sentence, using the same idea of a sentence as **Same sentence**. It works with **Case sensitive** and **Whole word**, in surveys, and with the other boxes. In query names it shows as "word" (whole sentences).
- **Magnolia remembers where its windows were.** The main window, a popped-out Query Results window and the Codes, Memos, Logbook and Inter-coder Agreement results windows open where you left them, at the same size, even on a second screen. If Query Results was popped out when you closed the project, it opens popped out again. A window whose screen is no longer connected opens on the main screen.
- **Inter-coder Agreement results can be popped out** into a window of their own, to put them on a second screen beside the documents.

### Changed
- **Queries run in the background.** The Query Results panel calculates its results without holding up the window, so typing in the Query Builder's Text box stays smooth in large projects.

### Fixed
- **The caret no longer jumps to the start of a note while you write.** On a Mac, the grey word predictions macOS offers as you type could move the caret to the far left of the note and drop a letter, so the rest of the word went in at the start.
- **Help → Manual and Help → Donate open in your browser,** as does **Sponsor on GitHub** in Preferences. Before, they did nothing.

## [2.1.0]

### Changes to how results are calculated

This version makes some important corrections to how results are calculated in several analysis tools. **If you have results from an earlier version of Magnolia, some of them may change when you open them in this version.** Saved analyses are recalculated when you open them, so they will show the new figures; results you exported or copied before won't change. We recommend opening your saved analyses again and checking any figures you have already reported, especially for audio, video, images, PDF boxes, grouped columns and tagged survey respondents.

**Code Frequencies**
- **Audio and video are measured by time.** Codings made on a transcript now count for the stretch of the recording they cover. Before, audio always showed 0%.
- **Boxes on images and PDF pages are measured by area:** how much of the page or image they cover. For a PDF coded with both text and boxes, the text percentage and the box percentage are averaged.
- **A coding can no longer count for more than the document holds.** A coding that ran past the end of a document could push a result over 100%.
- **Columns that group several documents show an average** and are now labelled "(average)", so it's clear the figure is not a total. A note under the table says when the size of a page, image or recording had to be estimated.

**Code Co-Occurrences and the Query tool's overlap**
- **Boxes only co-occur when they overlap on the same page.** Before, two boxes could be counted together even when they were on different pages.
- **Codings in audio and video co-occur when they overlap in time.** This includes a coding on the timeline and a coding on the transcript of the same moment. Before, two timeline codings could be counted together because they fell in the same line of a long transcript, even if they were minutes apart.
- Code Co-Occurrences and the Query tool's overlap condition now always give the same answer.

**Codes in Documents and Results in Documents**
- **Totals count each document once.** When a document belonged to more than one of the grouped columns (for example, two tags), the Total counted it once for each column.
- **A tag's column includes only the survey answers the tag covers.** If you tagged some respondents, the column used to include the whole survey.

**Word Frequencies and the other word tools**
- **A tag's column includes only the survey answers the tag covers** (as above).
- **One-character words are counted in Chinese, Japanese and Thai,** where many words are a single character. Before, they were left out.

**Codings kept safe**
- **Codings on a video's timeline keep their exact times** when a project is saved and opened again.
- **Codings on PDFs, images and recordings are kept when the file itself is missing** from the project, instead of being dropped.

### Added
- **Inter-coder Agreement.** A new analysis tool, in the **Team** group of the Analyse tab, compares how two or more people coded the same documents, each in their own copy of the project. Add each coder's project, drag in the documents and codes to compare, and choose how to compare them:
  - **Characters** compares every character of text, moment of a recording and point of a page or image, and gives each pair of coders their % agreement and Cohen's kappa, with Krippendorff's alpha across three or more coders.
  - **Segments** compares the coded passages as wholes, matching them at an **Overlap** you choose, and gives the share of passages matched and Brennan and Prediger's kappa.

  With three or more coders, **By coder** shows how each coder agrees with the rest: their average kappa, and the alpha of everyone else without them, with the change marked in red or amber when a coder is out of step. Click any result to see the two coders' passages side by side, highlighted where they differ. Results are coloured by common guides, every column heading explains itself when you point at it, and the ⓘ button explains what each figure means and how it is calculated. Text, surveys, PDFs, images, audio and video can all be compared. Save the analysis to compare again later, export it as CSV, or add it to a report. If a coder's project has moved, Magnolia says so in Saved Analyses and in the tool, and **Locate…** finds it again.
- **Import from Zotero.** **Import from Zotero** on the Home tab connects to the Zotero app on your computer (Zotero 7 or later), lists your library's collections and items, and imports the items' files into a **Zotero** folder, each named after its title. Every piece of an item's information (authors, year, publication, Zotero's own tags and collections, and so on) becomes a tag on the document, and its abstract and notes become memos. Items you've already imported are marked as such.
- **Type a date range in the Document Selector.** **Between** and **Not Between** on a date category take typed dates, with boxes for the day, month and year (only the year is needed), or dates picked from those in use. Leave one end empty for an open range. Lists of dates are now newest first.
- **Magnolia in 24 languages.** The menus, windows, analysis tools and exports are now available in English, Arabic, Catalan, Chinese (Simplified), Czech, Danish, Dutch, Finnish, French, German, Greek, Hebrew, Hindi, Italian, Japanese, Lithuanian, Norwegian, Portuguese (Brazil), Portuguese (Portugal), Russian, Spanish, Swedish, Turkish and Ukrainian. Magnolia starts in your computer's language, and **Language** in Preferences changes it. Your projects aren't changed: codes, documents and memos stay as you wrote them. In Arabic and Hebrew the interface is mirrored to read from right to left, and your own text reads in its own direction in any language. Numbers, percentages and sorted lists follow the language's conventions, and a **Digits** preference chooses between the sets of digits for languages that have more than one. Word Frequencies, Word Combinations and the other word tools find words in every script, including Chinese and Thai, and have stop words for each interface language.
- **A button on every selection opens its menu.** When you finish selecting, a small round button with a chevron appears on the end of the selected text, or at the bottom-right corner of a box selection in a PDF or an image. Click it for the same menu as right-clicking the selection: New Code, Apply Code, Add as Quote and Add Selection Memo. It works in text documents, notes, transcripts, PDFs, images and survey answers.
- **A notebook has an overview page.** Click a notebook in the Documents panel to open it, as a survey opens on its summary; its arrow still folds it. The page lists the notebook's notes, newest first, with the date of each, its title and the start of its text, how many words it has and how many coded segments. Click a note to open it, or **New note** to write one. **Export** saves the whole notebook as one PDF, every note with its title and date, with its codes marked or without them.
- **Export a document as a PDF, with or without its codes.** Every document now has an **Export** menu in its toolbar with **Export as PDF with Codes** and **Export as PDF**. With codes, each coded segment is highlighted in its code's colour, with the code names in the margin beside it, after a list of the codes used and how often. Without codes, you get just the document. It works for text documents, notes and transcripts (with their timestamps), and for PDFs and images, whose pages are shown with the coded text and boxes marked on them. For a survey, the Export menu on the summary page exports each respondent's answers to the open questions with their codes, or the summary without them.
- **See how an import is going.** While you import, a window lists every document with what's happening to it: waiting, reading, converting to PDF (for Word, RTF and OpenDocument files) and reading its text, then a tick when it's in. It closes by itself when everything has come in. If a document can't be imported, it stays open and says why in plain words, with what to try, for example that a Word file is damaged and could be opened in Word and saved again.
- **Dragging files over Magnolia shows that dropping imports them.** A frame and a "Drop to import" card appear while you drag files over the window. Dropping them on a folder in the Documents panel still imports them into that folder.

### Changed
- **Apply Code lists every code.** The menu for a selection used to list only the codes with hotkeys; it now lists all of them, arranged as in the Code Browser with subcodes under their parents, and still shows each hotkey beside its code. A long codebook scrolls within the menu.
- **One bar above each document.** The document's name and its controls now share a single bar, instead of a title bar with a toolbar under it. The name comes first, then the document's own controls (zoom and the selection tools for PDFs and images; Coding Mode, Import and Export for transcripts), then Export, Split and the memo button, in the same place for every document. In a split PDF, the bar shows the zoom of the half you're working in. When the viewer is narrow, the name is shortened, and the controls move together onto a second line if they still don't fit. The transcript's Coding Mode hint is now the switch's tooltip, and the document type and word count are no longer shown.
- **Survey charts respond to the pointer.** Point at an option in a donut chart's key, or at the chart itself, and its slice pops out of the ring with a soft glow in its colour.
- **Survey charts use the interface's colours,** the same blue, coral, teal, violet and gold as the code colours, in place of the older bright set. Exported survey summaries match.
- **The survey summary's export is in an Export menu,** with the same two choices as every other document: Export as PDF with Codes and Export as PDF.
- **Merge compares where documents are filed.** A document moved to another folder or notebook can be taken like a rename, and a document or note brought in from the other project goes where it was filed there. Notebooks, notes and their codings have a section of their own in the merge review, and **Select All** only touches the section you're looking at.
- **Query is the first button on the Analyse tab.**
- **Word, RTF and OpenDocument files are laid out by Magnolia itself** when you import them, instead of by your system's web view, so they come out the same on Mac, Windows and Linux. They're still imported as PDFs, with their headings, lists, tables, links and pictures, though their spacing and fonts may differ a little from before.

### Fixed
- **Space between the warning icon and "Locked"** on the toolbar button that shows when someone else is working on the project.
- **Arabic, Hebrew and other scripts in imported Word, RTF and OpenDocument files read correctly.** Their words came out reversed, or in broken letter shapes, in Word Frequencies, Word Combinations, search and coded passages. Documents imported before this version keep their old text: import them again to fix it.
- **Right-to-left text reads in its own direction in more places:** passages in Query Results, saved quotes, memo titles and text in the Memos panel and window, and, in exported PDFs, coded documents and notebooks, headings, titles and names. Before, they were laid out left to right, with punctuation and the ends of passages on the wrong side.
- **Highlights on part of a right-to-left line in a PDF** are drawn over the right words, in the viewer and in exported PDFs with codes.
- **In full screen on a Mac,** the toolbar no longer leaves a gap for the window buttons, and the window's corners are square.

## [2.0.1]

### Fixed
- **Linux .deb and .rpm installs can update themselves.** Install Update downloaded the AppImage, which these installs can't use, then reopened on the old version without saying anything. It now downloads the right package and asks for your password to install it.
- **A failed update install now says so.** If an update can't be installed, for example because the password prompt was cancelled, the update window shows the error before Magnolia reopens on the current version.
- **Going to a passage in a text document scrolls to it again.** Double-clicking a query result, or clicking a saved quote or memo, opened the text document but stayed at the place you last read, and the passage stayed highlighted afterwards. It now scrolls to the passage and the highlight fades after a moment.
- **The Linux AppImage starts on older distributions again** ([#31](https://github.com/caledavis/Magnolia/issues/31)). The 2.0.0 AppImage wouldn't start on Ubuntu 22.04 or Debian 12, and could stop with `undefined symbol: gpgrt_add_post_log_func`. It's now built on Ubuntu 22.04 and checked on Ubuntu 22.04, Ubuntu 24.04 and Debian 12 before release.

## [2.0.0]

**Updating from Magnolia 1.x on a Mac:** Magnolia closes to finish the update and doesn't reopen by itself. Open it again from your Applications folder; your projects and preferences are kept.

### Added
- **Notes.** Write your own field notes, observations and reflections in Magnolia, and code them like any other document. Click the notebook button at the top of the Documents panel to create a notebook, then **+** beside it to add a note. Each note has a title and the date and time of the observation, is named after them ("261104 14:30 - Library foyer"), and is listed newest first. Notes are written in Markdown and coded in the same view, with no separate editing mode: codes, quotes and memos stay on the same words as you keep writing, and ⌘Z undoes typing. Lists continue when you press Enter, and ⌘B and ⌘I make text bold or italic. The Document Selector has a **Notes** type, and notes are saved in the project as ordinary text documents, so other QDA software can open them.
- **Keyboard shortcuts for switching tabs.** **Ctrl+Tab** shows the next tab and **Ctrl+Shift+Tab** the previous one, wrapping round at the ends; both are in the View menu. On macOS, **⌘⇧]** and **⌘⇧[** work too, as in Safari and Finder; on Windows and Linux, **Ctrl+PageDown** and **Ctrl+PageUp**.
- **Word Combinations.** A new analysis tool that shows which words go together. **Phrases** lists the sequences of two to five words that repeat in your documents, such as "mental health" or "quality of life". **Network** draws the phrases as a network instead of a list: each word is a dot, and the words that follow each other in a phrase are joined by a line as thick as the phrase is common, so you can see how phrases share words. Click a line to search for its phrase, or a word to open it in the Word Tree. **Associations** takes a word you choose and lists the words that appear in the same sentences as it more often than chance would explain, with a log-likelihood (G²) score. Click a word to find the sentences where the two appear together in Query Results. **Word Tree** shows every context your word appears in: the words that follow it branch to the right and the words before it branch to the left, with shared phrasings merged. Click a phrase or branch to find it in Query Results. It can look at whole documents or only at coded passages, exports to CSV (and the word tree to SVG), and can be added to a Report.
- **Same sentence box in the Query Builder.** Finds the sentences that contain both of its inputs, such as two words, a word and a code, or two codes. Each result is the whole sentence. A sentence ends at a full stop, question mark or exclamation mark, or at a line break. Connect it straight to Result: its sentences can't feed another box.
- **A ribbon toolbar, now the default.** Magnolia's commands are grouped on four tabs, each with large labelled buttons: **Home** (Project Details, Import, Merge, Preferences, Codebook, Logbook, Tags and Query), **Analyse** (every analysis tool), **View** (show or hide each pane) and **Help** (Manual, Licence and Donate). Double-click a tab, or click the arrow beside the tabs, to fold the ribbon away to just its tabs; while it's folded, click a tab to show its buttons until you click elsewhere. **View → Show Ribbon** folds and unfolds it too. On a smaller screen, or in a window less than 850 points tall, the ribbon is more compact, without its group names. The compact Icons toolbar is still in Preferences → Appearance → Toolbar Style. The ribbon's design is adapted from the one in [labiia_quali](https://github.com/cardososampaio/labiia_quali_magnolia), a fork of Magnolia.
- **A Memos window,** which lists every memo in the project, wherever it is attached. The Saved Memos pane shows only project memos and the memos of what's open; the Memos window groups them all by what they're attached to (the project, each document, saved queries, saved analyses and relationship maps), shows the start of the text each selection memo is on, and can be searched. Click a memo to read it; **Edit** changes it and **Show** opens the place it's attached to in the main window. You can also write project memos, delete memos (several at once) and export them all as a PDF. Open it from **Home → Memos** in the ribbon.
- **Right-click a code in the Codebook window** for the same menu as in the Codes panel: Rename, Change Color, Edit Code, Show in All Documents, Show in Active Document, Add Child Code, Move to Top Level and Delete.
- **Word Frequencies can count the words in coded passages.** Choose `Coded Passages` and drag in codes to count only the words in the passages coded with them. Each code gets its own bar in the bar chart, in the code's colour, so you can compare how people talk about different things. Subcodes are included unless you untick `And subcodes`. Clicking a word searches only inside the coded passages.

### Changed
- **Magnolia is rebuilt on a new, much lighter foundation.** It now runs on Tauri, with its core rewritten in Rust, in place of Electron. It takes up far less space (about 25 MB on a Mac, down from over 400 MB). Your projects, preferences and recent projects carry over, and project files are unchanged. On Windows, Magnolia now installs for your user account without needing administrator rights; the old copy stays in Installed apps until you remove it.
- **Icons share one set of four colours.** The ribbon, the Documents panel, the tabs in the Viewer, the analysis tools and the Saved Analyses panel draw their icons in ink, blue, coral and gold, with each colour on a different part of the icon. Before, every document type and analysis tool had a colour of its own. Text documents and PDFs share an icon, so their corner tells them apart: blue for text, coral for PDFs. Memos are gold, like sticky notes. High Contrast stays uncoloured.
- **The Visual view's squares are in the icons' coral,** shaded from a light tint for small counts to the full colour for the largest, in place of the old red. Exported reports match.
- **New default code colours,** built around the icon colours: coral, blue, teal, violet, gold, green, rose and more, in place of the brighter set. New codes take them in turn, starting with coral. Codes you've already coloured keep their colours.
- **The Codebook and Logbook windows look like the Queries window.** Each is one panel with a list on the left and details on the right, under panel headings, with a divider you can drag. The Codebook's list matches the Codes panel, with each code's hotkey and number of coded segments, and the Logbook's **+** adds an entry.
- **Pop-out windows match the rest of the app.** On macOS, a pop-out window's title bar takes the colour of the window behind its panel, and the panel's rounded corners follow the window's. The popped-out Queries panel has the same heading as when it's popped in, including its **×**, which closes the panel.
- **The Memos, Quotes and Analyses panes are now Saved Memos, Saved Quotes and Saved Analyses,** to match Saved Queries.
- **Magnolia's background is lighter,** with softer shadows and a narrower gap between the panes.
- **Grouped by has a chip for each survey and each notebook.** A survey in an analysis now gets its own chip, which shows it as one column; remove the chip to see a column for each respondent. Notebooks work the same way, with a column for each note. Before, a single Respondents chip covered every survey. Analyses saved with it still apply it to every survey.
- **Updates are offered in a Software Update window, and download only when you say so.** When a new version is out, Magnolia opens a window of its own, like other Mac apps, with the release notes and **Skip This Version**, **Remind Me Later** and **Install Update**. Before, the update downloaded in the background first and was offered in a dialog inside the project window. **Install Update** downloads it with a progress bar, then **Install and Relaunch** installs it; close the window instead and it installs when you quit. **Help → Check for Updates…** shows each step in the same window, including "You're up to date" and any error. Skip This Version now also discards an update that had already downloaded, which could otherwise install when you quit.
- **The analysis tools' option boxes say what they do.** The headings now read as a description of the analysis: **From these documents** (was Select Documents), **Grouped by** (was Group by), **Coded with** (was Codes), and **Only these words** and **Leave out these words** (was Include words and Exclude words). From these documents also shows what the analysis reads, such as "All 9 documents" or "4 of 9 documents · 2 questions", without opening it. Every tool's results are now headed **Results** (was Frequency Grid, Code Orders, Co-Occurrence Grid or Word Table, and none in Word Combinations). The Query Builder follows suit: **From these documents** (was Select Documents, with the same summary in place of "Filtered") and **Find this content** (was Select Content).
- **Survey questions and respondents are chosen in the Document Selector.** Each survey in the Selected Documents list now has **All questions** and **All respondents**: click either to tick the ones you want, or drag questions and respondents from the Documents panel onto the selector. This replaces the separate Questions box in the analysis tools and the Questions and Respondents boxes in the Query Builder, so a survey's scope is set in one place, next to the survey. Analyses and queries saved with chosen questions keep them. In Results in Documents, whose documents come from its queries, questions chosen in an older version still apply and can be cleared; choose questions in each query instead.

### Removed
- **The Clean, Clean Dark, Granola and Granola Dark themes.** Magnolia now has three themes: Magnolia, Magnolia Dark and High Contrast. If you used a light theme that has gone, Magnolia opens in Magnolia; if you used a dark one, in Magnolia Dark.
- **The Icons and Text toolbar style,** which the ribbon replaces. If you used it, Magnolia opens with the ribbon.

### Fixed
- **Memo and quote icons no longer disappear beside long code labels.** On a line whose code labels ran to the edge of the document, the memo or quote icon was pushed off the edge, so it couldn't be seen or clicked. Labels on a line with an icon now stop short of it, in text documents, PDFs and images.
- **Misspelt words are underlined again on macOS.** Spelling wasn't checked as you typed anywhere in Magnolia. It now is, in every window; turn it off from a text box's right-click menu under Spelling and Grammar → Check Spelling While Typing.
- **Merging a code no longer deletes its subcodes.** Merging a code that had subcodes removed them along with it, leaving their coded segments attached to codes that no longer existed. The Merge Codes popup now asks what to do with them: **Move Subcodes** puts them under the code you're keeping, with their coded segments intact, and **Merge Subcodes** recodes their segments with it too. A passage coded with both codes keeps a single coding, merging a code into one of its own subcodes no longer does anything, and the popup no longer says a merge can't be undone (⌘Z undoes it).
- **Links are readable in the dark themes** ([#30](https://github.com/caledavis/Magnolia/issues/30)). While you edited a code description, memo or note, links showed in the browser's default dark blue, which was hard to see on a dark background. They now use the theme's link colour, as they already did once saved, and Magnolia Dark uses a lighter blue for links.
- **Playing audio or video no longer keeps redrawing the whole transcript.** The coded transcript was rebuilt about four times a second while a recording played, which kept the processor busy on long transcripts. It now redraws only when the highlighted line changes.
- **Clicking outside a dialog you're typing in no longer closes it and loses what you typed** ([#27](https://github.com/caledavis/Magnolia/issues/27)). New Code and Edit Code, Save Analysis and Save Query, Logbook entries, New Folder and Rename, Edit List Options and the survey import dialog now close only with Cancel, Escape, or by saving. New Code and a few others gained the Escape key.
- **Results in Documents counts what its queries find in Query Results.** It ran queries its own way, which could give different numbers: queries including subcodes found only the parent code's passages, text searches in surveys scanned the raw spreadsheet (headers included) instead of the answers and couldn't be split by respondent, and tags on respondents or questions didn't narrow a query. It now runs each query exactly as Query Results does, in reports too.
- **Query Results show which respondent and question a survey result comes from, for every kind of query.** The "Respondent N · Question N" label only appeared on coded passages; text searches (including clicks in Word Frequencies and Word Combinations) and Same sentence results had none, and double-clicking them didn't jump to the answer in the survey. Hovering the label now also shows the respondent's name and the question's text.
- **Survey respondents and questions show their tags like documents do.** In the Documents panel, each tagged respondent and question now has a single tag-count chip on its row, as documents have had since 1.9.0, instead of a line of tag names under it. Clicking the chip lists the tags, each with a button to remove it, plus Edit Tags... A survey's own tags now show on its row too; before, they weren't shown at all.
- **Whole-word text search finds text that starts or ends with punctuation.** Searching for `, but` with `Whole word` ticked found nothing, because the comma's neighbour had to be a word boundary too. Now only an end of the search text that's part of a word needs one.
- **Whole-word text search inside codes matches the same text as a search of the whole document.** Combined with a code (for example, text inside a code), a whole-word search couldn't find text ending in punctuation, such as `pressure.`, or words with accented letters at an edge, such as `café`.
- **Word Frequencies in Reports counts each word once.** A grouped analysis in a report could count words more than once in its Total column (the fix made on screen in 1.9.0 hadn't reached reports).

## [1.9.0]

### Added
- **Framework Matrix.** A new analysis tool for framework analysis: a grid with documents as rows and codes as columns, where you write a summary of each code in each document. Drag in documents, tags, tag categories, folders, or survey respondents and questions to add rows, and codes to add columns. Click a cell to see its coded segments in Query Results and start writing. Tags, categories and folders become groups that keep up with later tagging changes, and if a document leaves a group after you've summarised it, its row stays (marked "No longer has this tag") so no writing is lost. Rows and columns can be reordered by dragging, the matrix exports to CSV, and it can be added to a Report. In Codes in Documents, **Open as Framework Matrix** starts one from the same codes and documents.
- **Copy Result.** Right-click a result in the Query Results pane to copy it to the clipboard. Text results copy the matched passage; boxes on PDFs and images copy the region as an image.
- **A manual page for every analysis tool,** with screenshots of each way of showing results.

### Changed
- **Clearer results toolbars.** In Codes in Documents, Results in Documents and Code Co-Occurrences, the view is now chosen from joined buttons — Table, Visual or Sankey, and Counts or Binary — with the current choice highlighted, set apart from actions like Export CSV. Word Frequencies' Bar Chart and Word Cloud buttons work the same way.
- **Page numbers in Query Results.** Results from PDFs now show the page they're on instead of a character range, and other results no longer show a range at all.
- **Fit more documents in the Document Browser.** Each document is now a single line: tags are shown as one small count beside the name, which you can click to see the document's tags, remove one, or edit them. The Tags section can be collapsed, and Magnolia remembers its size.
- **Refreshed document icons.** The coloured icons now have a soft gradient fill and a fresher palette, and surveys have their own colour so they no longer look like text documents.
- **Under the hood: a much newer Electron** (the framework Magnolia is built on), bringing the latest Chromium security and performance updates. **Magnolia now requires macOS 13 (Ventura) or later.**

### Fixed
- **Long text documents open instantly.** Opening a large plain-text document could make Magnolia freeze — a book-length text never finished loading — and scrolling long documents was sluggish. Long documents now open straight away and scroll smoothly, and jumping to a result from Query Results lands on it.
- **Word Frequencies counts each word once in grouped tables.** Subtotals, documents with several tags, and surveys split into respondents could count the same word more than once.
- **Shift-click now selects a range of tags** in the Tags pane.
- **More reliable text from PDFs.** When importing a PDF, Magnolia could fail to load the standard fonts and character maps some PDFs rely on (such as those for Chinese, Japanese and Korean text), which could leave text missing or garbled. These now load correctly.
- **Dropping files Magnolia can't import now tells you why,** instead of silently doing nothing.

## [1.8.3]

### Added
- **Sankey view for analysis tables.** Codes in Documents, Results in Documents, and Code Co-Occurrences now have a "Sankey" button next to "Visual" and "Binary" that redraws the grid as a flow diagram: codes (or queries) on the left, documents (or the other codes) on the right, with each band as wide as the count in that cell. Hover over a code, document, or band to highlight its flows and see the number; click to open the matching results, just like clicking a cell or total in the table. Binary works here too, and you can keep dragging codes and queries in while the diagram is showing.

### Changed
- **Cleaner Memos pane.** The memo icon at the end of each memo row has been removed; double-click a memo to open it.

## [1.8.2]

### Added
- **Waveform seek bar for audio and video.** The plain progress bar in the Audio and Video viewers is now a waveform of the recording, so you can see where speech and silences fall and jump straight to them. The played portion is highlighted and moves smoothly as the recording plays.
- **Loading bar in the Query Results pane.** When a query is running, a thin bar now slides along under the Query Results header so you know Magnolia is working. The previous results stay visible (dimmed) until the new ones arrive, and Select Documents, Code All and Export PDF wait until they do.
- **Document count in Results in Documents.** The Total row now also shows how many documents your results come from, e.g. "Total (159 documents)". This is included in the CSV export too.

### Changed
- **Coloured icons.** Documents, tabs and memos now have colour-coded icons by type (text, PDF, audio, video, image, survey…), and new codes get a matching set of preset colours. Granola and High Contrast keep their plain look.
- **Rounded code brackets.** The brackets showing coded passages in the document viewers now have rounded corners.
- **Tidier layout in the Magnolia themes.** Panes sit closer together, and on macOS the panes in the bottom corners follow the rounded corners of the window.

### Fixed
- **Queries now work with box codings on PDFs and images.** Overlapping, Inside, Outside, Before and Followed by previously only looked at text codings. Codings drawn as boxes on a PDF or image were silently left out of Overlapping (so results were far lower than they should have been) and wrongly matched by the others. Boxes are now compared by page and position. If your project codes PDFs or images with boxes, saved queries and Results in Documents analyses using these operators may now show different (correct) numbers.
- **Large projects are much faster.** Several slowdowns that grew with project size have been fixed:
  - Magnolia could freeze for minutes while showing PDF results in the Query Results pane, because it re-read the whole project file for every PDF. It now reads just the file it needs, and previews only load as you scroll to them.
  - Queries using Overlapping, Inside, Outside, Before or Followed by run many times faster.
  - Every edit (coding, tagging, renaming…) no longer copies the whole project behind the scenes for undo, so editing in big projects is noticeably snappier.
  - Dragging nodes in the Query Builder is smooth again, and moving nodes or typing in ones that aren't connected to Result no longer re-runs the query.
- **No more "0–0" on box results.** Query results for PDF and image boxes no longer show a meaningless position label; their page number is shown under the preview instead.
- **File dialogs no longer open behind Magnolia on Linux.** Open and save dialogs are now attached to the Magnolia window on every platform.

## [1.8.1]

### Changed
- **Removed the "Users" category from the Merge tool.** User records exist in a project only for REFI-QDA attribution metadata (who created/modified a code, coding, or document) — they're never shown anywhere in Magnolia's own interface, and checkout locking uses a separate mechanism entirely, so there was nothing meaningful to review or merge there.

### Fixed
- **Merge now actually merges every document type, including surveys.** Previously, a document added on one side of a merge never showed up to review at all — Merge only compared documents that already existed on both sides, so a brand-new survey, PDF, audio/video recording, image, or text document was silently invisible. There's now a "Documents" category in the Merge tool listing documents only found on one side (or renamed), so you can bring any of them in — including pulling a PDF/audio/video/image's actual file across from the other project — or leave them out. Changes to an *existing* shared survey's data — respondents, answers, question/column types — are also now correctly detected and merged; before, Merge compared surveys by their raw imported CSV text, which doesn't reflect edits made in Magnolia and, worse, meant an approved survey change didn't actually update what you'd see in the Survey Viewer after merging.
- **Merge no longer lists the same document twice when it was imported independently into both projects.** If you and a collaborator each dragged in the same photo, PDF, or recording separately (rather than one of you adding it and merging it across), Magnolia previously listed it as "only in mine" AND "only in theirs" — two different adds — because each import gets its own internal ID. The Documents category now checks whether a same-named document on each side is actually identical (comparing its real content, not just its name) before showing anything, so a genuinely shared file no longer shows up as something to review.
- **Saving right after a merge no longer fails with "the binary content … could not be located".** If a merge brought in a PDF, audio, video, or image and autosave kicked in at the same moment you clicked Save & Close, the two saves could trip over each other and one would refuse to save (even though the file did end up merged correctly). This also closes a rare case where a failed save could lose a newly imported file's content.

## [1.8.0]

### Added
- **Multi-user support.** One of the most requested features is finally here! Now, different people can work on a project. This does not allow simultaneous editing (that would require infrastructure beyond the scope of this project!) but it does allow you to compare your work on a project with others, review the changes, and merge projects together. Magnolia does this by 'locking' the file when you are editing it to indicate you are in control of it. If you walk away from your desk or your computer crashes, other people can take control from you to continue working from where you left off. You are also warned if you lose control through a little indicator in the Toolbar.
- **Merge tool.** You will see a new button in the toolbar: that's the Merge tool. It allows you to see how different versions of a project compare (perhaps your colleague worked on one copy while you were working on another copy), review the differences, and selectively merge them together.
- **Icon-only toolbar.** It saves space and looks better. If you want to switch it back to icons and text, do that through Preferences > Appearance.

### Fixed
- **More of a code's name is visible in the Viewer.** In case your codes have long names, you can see more of them now. 
- **Toolbar scrolling indicators.** If your screen is too small to show the whole toolbar, there are now indicators to show you that it is scrollable.
- **The EUPL and licences notices are moved.** To under the Help button.
- **Various other small things.**

## [1.7.1]

### Added
- **Import dialogs remember the last folder used.** These now open to the folder you last imported a file from for that project, instead of resetting every time.

### Fixed
- **Toolbar buttons no longer disappear on narrow or tiled windows.** The project name and window controls now stay pinned and reachable at any window size; the toolbar buttons in between scroll horizontally instead of being pushed off-screen and clipped.

## [1.7.0]

### Added
- **Interface Scale preference.** A new dropdown in Preferences > Appearance lets you scale Magnolia's fonts and icons to 100%, 125%, 150%, or 200%.
- **Search and filter every sidebar panel.** A magnifying-glass toggle now appears in each panel's header. Clicking this opens a small text box that allows you to filter the content of the panel. Close it by hitting the X or ESC.
- **Apply Code hint in context menus.** Right-click contextual menus in the Document Viewer now show a short instructional line explaining that dragging a code from the Code Browser onto a selection applies it.
- **Linux .rpm package.** Magnolia is now available as a native `.rpm`, for Fedora, RHEL, and openSUSE, alongside the existing AppImage and `.deb`. This also works around AppImages failing to launch on distros — like recent Fedora releases — that no longer ship `libfuse2` by default.

### Changed
- **OS-appropriate modifier keys.** Shortcut hints and hotkey labels now show Ctrl-based keys on Windows and Linux instead of macOS's ⌘/⌥ symbols everywhere.

### Fixed
- **Relationship Map node boxes no longer grow indefinitely on some displays.** On displays with fractional scaling (e.g. Windows at 125%/150%), a node's box could slowly stretch taller the longer the map stayed open.
- **Blank transcript text when importing NVivo QDPX files.** NVivo exports its sources folder with a capital "S", which Magnolia's importer didn't expect, so transcripts (and other imported content) came in empty even though the data was present in the file.
- **PDF scroll position no longer resets after visiting a tool tab.** Switching to Preferences, an Analysis tool, or the Query Builder and back to a PDF used to jump you back to page 1.

## [1.6.2]

### Fixed
- **Codes stay put when you edit transcript text.** Editing a line of a transcript in place no longer shifts the codes, quotes, and selection memos anchored further down — every anchor now follows the edit instead of drifting onto the wrong words, and a code's end no longer slips. Video timeline codings keep their timing, since editing a line's words doesn't change when it was spoken.
- **Audio and video imported from MAXQDA open in the right viewer.** MAXQDA names its sources without file extensions and stores audio inside a video source, so Magnolia used to show every imported media file with a generic document icon and open an `.m4a` recording in a black video player. Imported media is now classified by its real type — audio files open in the audio viewer and play correctly.

## [1.6.1]

### Added
- **Import WebVTT and SRT transcripts.** The transcript Import button now reads `.vtt` and `.srt` subtitle files directly — keeping millisecond-accurate timings and stripping the speaker and formatting markup — so a file from a tool like noScribe comes in as clean, timed transcript lines. Any `NOTE` information in the file (such as the transcription tool, the source recording, and the language settings) is kept as a document memo so that context isn't lost.
- **Import noScribe HTML transcripts.** Transcript Import also accepts noScribe's `.html` export, reading each timed segment — with its speaker label and millisecond-accurate timing — as a clean transcript line, and keeping the file's transcription details (tool, source recording, language settings) as a document memo.
- **Auto-code speakers when importing a transcript.** When an imported transcript identifies its speakers (a noScribe HTML export, or a WebVTT file with speaker tags), Magnolia offers to code each speaker's lines for you. A popup lists the detected speakers; drag a code from the Code Browser onto a speaker (or create a new one), and press ▶ to hear a five-second sample to check who it is. Applying codes every one of that speaker's lines.

### Fixed
- **Freshly imported audio and video play reliably after saving.** A media file imported into a project (such as an `.m4a` recording) could fail to play with a "binary not available" error after the project was saved, until the project was closed and reopened. Magnolia now plays imported media straight from the saved project file, so it works immediately.

## [1.6.0]

### Added
- **Relationship Maps work with other QDA software.** Relationship Maps are now saved in the shared REFI-QDA format, so they open as networks in Atlas.ti, and networks made in other tools open in Magnolia — with their nodes, links, and link labels intact and sized to Magnolia's own layout.
- **Audio and video transcripts work with other QDA software.** A media file's synced transcript is now saved in the shared REFI-QDA format, so the transcript — and the codes applied to its text — open in Atlas.ti and come back into Magnolia.
- **Project description.** Project Info now has a Description field that accepts the same Markdown as memos, saved in the shared REFI-QDA format.

### Changed
- **Video transcript coding is now character-precise.** You can code an exact word or phrase in a video's transcript — as you already could with audio and text — instead of a whole line; the code also appears on the video timeline for the span it's spoken.

### Fixed
- **Transcript codes survive a round-trip through Atlas.ti.** A code applied to a video or audio transcript is now written the way Atlas.ti itself stores transcript codes, so it's kept when a project is opened in Atlas, coded further, and brought back — previously the original codes were dropped.
- **Imported transcripts no longer show garbled characters.** Transcript text written in Windows-1252 (as Atlas.ti produces) — curly quotes, apostrophes, dashes, ellipses — is now decoded correctly instead of appearing as "�".
- **Re-importing a transcript's missing media works.** When a project's video or audio file isn't present, the file picker now lets you select it, and re-attaching it keeps the transcript and its codes.
- **PDF area codings work with other QDA software.** Rectangular (box) codings on PDFs are saved as, and imported from, REFI-QDA box selections, so they round-trip with Atlas.ti instead of being turned into text selections or dropped.
- **Standalone codebooks import reliably.** Codes from a `.qdc` codebook are matched correctly regardless of the letter case used in their identifiers.
- **Projects validate against the REFI-QDA schema.** Set membership is written in the order the format requires, so files Magnolia exports are no longer rejected by stricter tools.

## [1.5.1]

### Fixed
- Fixed a bug with regard to the Magnolia icon in the toolbar not showing properly.

## [1.5.0]

### Added
- **Repair a project that's missing its files.** When you open a project whose embedded documents, images, or PDFs aren't actually stored inside it (for example, one saved by an older version), Magnolia now shows a banner listing the affected documents and lets you re-import each one to restore it — keeping its existing codes.
- **Memos work with other QDA software.** Memos are now saved in the shared REFI-QDA format, so Magnolia's memos appear when a project is opened in Atlas.ti or MAXQDA, and memos made in those tools appear in Magnolia. Inside Magnolia each memo still remembers exactly what it is attached to.
- **Scope queries to surveys.** The Document Selector's Type filter now has a Survey option, so a query can be limited to survey sources just like Documents, PDFs, and images.
- **Use text in spatial queries.** The spatial operators (Overlapping, Inside, Outside, Before, Followed by) now accept text terms as inputs — so you can ask, for example, for a word that appears inside a particular phrase or inside a coded passage. Works in documents and surveys.

### Changed
- **Projects are now fully self-contained.** Every file you import — documents, PDFs, images, audio, and video — is stored inside the `.qdpx` project file itself. Magnolia no longer keeps imported media in temporary files on your computer, so a project opens with all its content intact on any machine, and an imported file is written into the project the moment you add it.
- **The toolbar shows the open project's name.** The Magnolia wordmark is now the app icon followed by the current project's name; clicking the name opens Project Info.
- **"Content Memo" is now "Selection Memo"** throughout, to better describe a memo attached to a selection.

### Fixed
- **Imported files can no longer be silently lost.** Magnolia guarantees an imported file's content is written into the project when you save, and refuses to save in a way that would drop it. Re-opening a project restores its media from the project file rather than depending on temporary copies that the system can clear.
- **Projects exported from Magnolia now open in Atlas.ti, and image area-codings appear in MAXQDA.** Image coding coordinates are written as whole numbers, as the interchange format requires; previously the file could be rejected or the codings ignored.
- **Documents and codings from Atlas.ti import correctly.** PDF codes made in Atlas.ti no longer disappear on import, and documents whose stored filename differs from Magnolia's own naming (as Atlas.ti produces) now display and save correctly.

## [1.4.4]

### Added
- **Import button in the toolbar.** Importing documents now has its own dedicated toolbar button, so it's easy to find — it opens the same file picker as before, handling text, PDFs, Word, images, audio/video, and CSV/XLSX surveys.
- **Manual button in the toolbar.** A new button opens Magnolia's online user manual in your browser.
- **Preferences button in the toolbar.** Settings now has its own labelled toolbar button (it previously opened by clicking the Magnolia wordmark). The update-available nudge dot, which used to sit on the wordmark, now appears on this button.

### Changed
- **Toolbar tidy-up.** The toolbar buttons are regrouped as Import / Codebook / Logbook / Tags · Query / Analyse · Studio / Preferences, and the Magnolia wordmark is now simply the app's mark rather than a button.
- **The Query Builder dims the Quotes and Analyses panels** while it's open, signalling that those items can't be dragged into a query — the same treatment Reports already gives its unavailable panels.

### Fixed
- **Code nesting is shown in report tables.** Codes in analysis tables in an exported report (Codes in Documents, Code Frequencies, Code Co-Occurrences) are now indented to reflect their place in the code hierarchy, instead of all appearing on the same level.
- **Dragging a set of codes into a parent keeps their nesting.** Selecting several codes — including a parent and one of its children — and dragging them onto another code no longer flattens the dragged codes; each subtree keeps its existing structure.
- **PDF text selection no longer changes the font.** Selecting text in a PDF (including a Word document converted to PDF) could reveal a different fallback font and even empty boxes for some characters, on Intel Macs in particular. The selectable text layer now stays hidden while selected, so you see only the highlight.
- **The New/Edit Code dialog no longer grows as you type.** Entering a long description kept widening the window; it now stays a fixed width and the description wraps.

## [1.4.3]

### Added
- **Add survey questions, respondents, and answers to a report.** Alongside documents, saved queries, analyses, quotes, and memos, you can now drag individual survey items from the Documents panel onto a report. A question is shown the way it appears in the Survey Overview (its distribution as a donut, option list, or box plot); a respondent is shown as their answers to every question, with their own choice highlighted; and a single answer shows just that question and the respondent's response.

### Changed
- **Report body headings now carry the table-of-contents numbers.** The contents' hierarchical numbering (1, 1.1, 1.1.1) is now repeated on the matching heading in the document, so the two line up.
- **Survey questions and answers in a report flow inline** with the items around them instead of each starting on a fresh page. A whole respondent still begins on its own page.

### Fixed
- **Reports now auto-save.** Changes to a saved report are written back automatically, like everywhere else in Magnolia, rather than only when you press Save.
- **Free-text blocks no longer appear in a report's table of contents**, since they're body prose rather than navigable headings.
- **Total columns line up in exported report tables.** The Total and % of Total cells in an analysis table are now vertically centred to match the rest of the row.

## [1.4.2]

### Added
- **Scope Code Co-Occurrences to specific survey questions.** Like the other analysis tools, Code Co-Occurrences now has a Questions box (shown when a survey is in scope) so you can limit the co-occurrence grid to the answers of one or more questions.

### Fixed
- **Queries and Code Co-Occurrences on surveys now report the right results.** Codings in different survey answers were wrongly treated as overlapping (because each answer's offsets are measured from the start of that answer), which massively inflated co-occurrence counts and query matches, and made query results show the survey's header row instead of the coded answer. Survey codings are now only compared within the same answer cell, and query snippets show the actual coded text.

## [1.4.1]

### Added
- **Add documents to a report.** You can now drag documents from the Documents panel straight onto a report, alongside saved queries, analyses, quotes, and memos. Each document starts on its own page and is included according to its type: text and transcripts appear as their text, an image is embedded scaled to fit the page, a video shows its first frame plus any transcript, a PDF is included as its original pages (scaled to fit), and a survey reproduces the same summary you get from "Export PDF" on the Survey Overview.

### Changed
- **The Documents panel no longer dims while a report is open**, now that documents can be added to a report.

### Fixed
- **Coding a survey answer now lands on exactly the text you selected.** Applying a code to an answer that already had a code could shift the highlight a few characters in (and a code's name in the margin could itself be selected). The margins — code names, brackets, and memo/quote icons — are no longer selectable, so only the answer text can be coded.
- **Selecting a survey answer and releasing the mouse outside the viewer now works.** The selection is kept, and the code applies to that selection rather than to whatever was selected before.
- **Survey question and respondent headers are only clickable on the text itself.** Clicking elsewhere on the header's row no longer jumps to that question or respondent.

## [1.4.0]

### Added
- **Reports** — a new analysis tool for compiling your work into a single, shareable PDF. Drag saved queries, analyses, quotes, and memos onto the canvas, add your own headings (sections and subsections) and free-text notes, and reorder everything by dragging. Everything is regenerated from your current data at export time, so a report never carries stale numbers: analysis tables, saved-query results, and Relationship Maps all render fresh, and survey responses are cited by respondent and question. The exported PDF opens with a numbered, indented table of contents with page numbers. Each analysis can be shown as totals-only, binary, or visual, and a Word Frequencies item can add a bar chart and/or a word cloud beneath its table. Reports save with your project like any other analysis.

### Changed
- **Cleaner quotes in the Quotes panel.** Quote previews now read upright and without the surrounding quotation marks.

### Fixed
- **Delete works while editing rich text.** Pressing Delete or Backspace in a memo, a Relationship-Map note, or a report text block is no longer intercepted when an analysis tool or the Query Builder is open in another tab.

## [1.3.0]

### Added
- **Donut charts in the Survey Overview.** Single-select questions now show a donut chart of the answer distribution alongside the existing percentages, with the option list doubling as a colour-matched legend. The chart is included in the exported PDF too.
- **Contents page in the survey summary PDF.** The exported PDF now opens with a Contents section mirroring the Survey Overview's question table. Open-ended questions show a "Show answers" link that jumps to that question's responses later in the document, keeping the overview compact.
- **Binary view for analysis tables.** Codes in Documents, Results in Documents, and Code Co-Occurrences now have a "Binary" button next to "Visual" that shows each cell as 1 (present) or 0 (absent), with the row and column totals counting how many cells are present. CSV export reflects whichever view is active.
- **Group analysis tools by survey respondent.** Analysis tools can now break their results down by individual survey respondent, with a whole-survey subtotal, so you can compare coding across the people who answered a survey.
- **Scope analysis tools to specific survey questions.** When a survey is in scope, you can now limit an analysis tool to one or more questions, so the results reflect only the responses to those questions.
- **Portable Windows build.** A no-install version of Magnolia for Windows that runs without administrator rights — ideal for managed or work computers where you can't run an installer. Download it from the releases page (linked in the README). It doesn't update itself, so use "Check for Updates" to know when a new version is out.
- **Check for Updates in Preferences.** A new Updates section in Preferences shows your current version and lets you check for a newer one at any time, with the result shown inline — a fallback for when the background updater can't run (for example on a locked-down computer or the portable build).
- **Update-available nudge.** When a newer version has been released, a small badge appears on the Magnolia wordmark in the toolbar; clicking it opens the Updates section, where you can download the latest version. This works on every build, including ones that can't update themselves.
- **Support Magnolia.** Links to Magnolia's GitHub Sponsors page now appear in a new "Support Magnolia" section of Preferences, in the Help menu, and on the Welcome screen, for anyone who'd like to support its development.

### Changed
- **The Windows installer no longer needs an administrator password.** It now installs Magnolia for the current user only, so it runs on computers where you don't have admin rights.
- **Coding a survey response is locked to one answer at a time.** In the Respondent and Question views, a click-drag selection now stays within the answer it began in, so a drag can no longer spill across several respondents' (or questions') answers and code them together.

### Fixed
- **Coding an open response no longer also codes the next one.** In Respondent and Question mode, selecting a response whose selection ran through the invisible line break at its end would also apply the code to the following response. The selection now stops at the response you actually selected.

## [1.2.0]

### Added
- **Studio panel toggle** — a new toolbar button to show or hide the workspace panels (Documents, Codes, Queries, Memos, Quotes, Analyses). On Windows and Linux, which have no menu bar, this is now the way to reopen a panel after you close it; it works on macOS too.

### Changed
- **Cleaner saved-query names.** Auto-suggested names now read like "Choice to study law (incl. subcodes)" and list the tags and documents you actually chose, instead of spelling out every matching subcode and every resolved document.
- **Live document filters.** Re-running a saved query now re-applies its document filter against your current data, so a query scoped to (say) "Female ∩ Domestic" picks up documents you tag that way later — matching how code filters already behave, and what the in-app live re-run already implied.

### Fixed
- **Saved queries reopen as you built them.** Reopening a saved query now restores the exact Document Selector and Query Builder you authored, instead of rebuilding a larger, altered version from the query's resolved output. A code with "And subcodes" stays a single ticked node rather than exploding into one node per subcode, and a document filter keeps its operators instead of collapsing to a union of every matched document.
- **Coding lands on the text you selected.** Applying a code to a selection no longer jumps to a different passage when the cursor passes over a code, memo, or quote label on its way to the codebook.
- **Stronger protection against data loss when saving.** Project files are now written atomically, so an interrupted save — a crash, or quitting mid-save — can no longer truncate or corrupt your project. Magnolia also refuses to overwrite a project with empty content, and simply opening a project no longer triggers an unnecessary full rewrite.

## [1.1.0]

### Added
- **Linux support** — Magnolia is now available for Linux as an AppImage and a Debian/Ubuntu `.deb` package, alongside macOS and Windows.
- **In-app update prompt** — when a new version is available, Magnolia now shows a dialog with the release notes and lets you Install Now, Remind Me Later, or Skip This Version.

### Fixed
- macOS updates now also install when you quit the app, not only when you choose "Restart now".

## [1.0.7]

### Fixed
- macOS auto-update now reliably installs and relaunches. Earlier versions downloaded the update but never applied it (a Squirrel.Mac issue on modern macOS). Users on 1.0.0–1.0.6 need to update manually once; updates are automatic from 1.0.7 onward.

## [1.0.1]

### Added
- Windows installer download.
- Minimise / maximise / close window controls in the toolbar on Windows and Linux, which have no native title bar.

## [1.0.0]

First public release of Magnolia.
