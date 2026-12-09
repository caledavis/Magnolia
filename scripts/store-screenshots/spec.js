// Runs inside Magnolia (MAGNOLIA_AUTOMATION, debug builds only): builds the
// demo project, then stops at each view the Store screenshots need. The
// runner captures the window and answers with an ack file, which is what
// lets this script step on.
//
// content.js is inlined ahead of this file by shots.mjs, so PLACES,
// INTERVIEWS, CODES, SURVEY_*, PDF_CODES and MATRIX are already in scope,
// as is PDF_BASE64.

;(async () => {
  const call = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args)
  const log = (m) => call('automation_log', { message: String(m) })
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const until = async (test, ms = 15000, step = 150) => {
    const start = Date.now()
    while (Date.now() - start < ms) {
      const v = await test()
      if (v) return v
      await sleep(step)
    }
    return null
  }
  // The address the app itself loaded a module from (see e2e/harness.js).
  const mod = (path) => {
    const plain = location.origin + '/' + path + '.ts'
    const loaded = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.split('?')[0] === plain).pop()
    return import(loaded ?? plain)
  }
  const visible = (el) => !!el && el.offsetParent !== null
  const press = (el) => {
    for (const type of ['mousedown', 'mouseup']) el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }))
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  }
  const own = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim()
  /** A visible clickable whose own text is `text`. */
  const byText = (text) => [...document.querySelectorAll('button, [role="tab"], [role="radio"], [role="menuitem"], label, a')]
    .filter((e) => visible(e) && (own(e) === text || e.textContent.trim() === text))[0]
  /** What a view offers to click, so the first run can report it. */
  const probe = (label) => {
    const names = [...document.querySelectorAll('button, [role="tab"], [role="radio"]')]
      .filter(visible).map((e) => e.textContent.trim()).filter((s) => s && s.length < 28)
    return log('PROBE ' + label + ' :: ' + [...new Set(names)].join(' | '))
  }

  /** Stop so the runner can capture, then wait for its ack. */
  const shot = async (name, settle = 1400) => {
    await sleep(settle)
    await log('READY ' + name)
    const ok = await until(async () => {
      // Vite answers an unknown path with index.html, so the body is
      // what says the runner has really captured this view.
      try {
        const r = await fetch('/store-ack-' + name + '.txt?t=' + Date.now(), { cache: 'no-store' })
        if (!r.ok) return false
        return (await r.text()).trim() === 'captured'
      } catch {
        return false
      }
    }, 180000, 300)
    await log((ok ? 'SHOT ' : 'ERROR no ack for ') + name)
  }

  try {
    await new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r)))
    const docs = (await mod('stores/document-store')).useDocumentStore
    const codeStore = (await mod('stores/code-store')).useCodeStore
    const tagStore = (await mod('stores/tag-store')).useTagStore
    const queries = (await mod('stores/query-store')).useQueryStore
    const project = (await mod('stores/project-store')).useProjectStore
    const tabIds = await mod('utils/tab-ids')
    const { parseSurveyCsv } = await mod('utils/survey/survey-parser')
    const { buildCellText } = await mod('utils/survey/cell-text')

    if (!(await until(() => project.getState().filePath, 30000))) throw new Error('the project never opened')
    await sleep(1200)
    await call('automation_set_size', { width: 1600, height: 900 })
    await sleep(500)

    // ── Codes ────────────────────────────────────────────────────────
    const code = {}
    for (const c of CODES) {
      code[c.name] = codeStore.getState().addCode(c.name, c.color)
      for (const child of c.children ?? []) code[child.name] = codeStore.getState().addCode(child.name, child.color, code[c.name])
    }
    await log('INFO codes: ' + Object.keys(code).length)

    /** Code each phrase where it first occurs. */
    /** Where `phrase` starts in `text`, allowing any whitespace between
     *  its words: a PDF's text layer breaks lines where the page does. */
    const findPhrase = (text, phrase) => {
      const at = text.indexOf(phrase)
      if (at >= 0) return [at, at + phrase.length]
      const escaped = phrase.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+')
      const m = new RegExp(escaped).exec(text)
      return m ? [m.index, m.index + m[0].length] : null
    }

    const applyCodes = (guid, text, list, surveyCell) => {
      let made = 0
      for (const [phrase, names] of list) {
        const found = findPhrase(text, phrase)
        const at = found ? found[0] : -1
        if (at < 0) {
          // Survey phrases are tried against every answer, so most misses
          // are just another respondent's text.
          if (!surveyCell) log('WARN phrase not found: ' + phrase.slice(0, 40))
          continue
        }
        const start = Array.from(text.slice(0, at)).length
        const end = start + Array.from(text.slice(at, found[1])).length
        const sel = docs.getState().addSelection(guid, start, end, phrase, undefined, surveyCell)
        for (const n of names) {
          if (!code[n]) { log('WARN no code ' + n); continue }
          docs.getState().addCodingToSelection(guid, sel, code[n])
          made++
        }
      }
      return made
    }

    // ── Interviews, with the place each was recorded ─────────────────
    const folder = {
      Queensland: docs.getState().addFolder('Queensland interviews'),
      'New South Wales': docs.getState().addFolder('New South Wales interviews'),
      Reports: docs.getState().addFolder('Reports and survey')
    }
    const docGuid = {}
    for (const i of INTERVIEWS) {
      const place = PLACES[i.place]
      const name = i.place + ' - ' + i.participant + '.txt'
      const guid = docs.getState().addSource(name, i.text, 'text')
      docGuid[i.place] = guid
      docs.getState().setSourceLocation(guid, { kind: 'point', name: place.name, lat: place.lat, lon: place.lon })
      docs.getState().moveSourceToFolder(guid, folder[place.state])
      applyCodes(guid, i.text, i.codes)
    }
    await log('INFO interviews: ' + Object.keys(docGuid).length)

    // ── The PDF report: imported by a file drop, as a user does ──────
    const bytes = Uint8Array.from(atob(PDF_BASE64), (c) => c.charCodeAt(0))
    const file = new File([bytes], 'Fan sentiment interim report.pdf', { type: 'application/pdf' })
    const dt = new DataTransfer()
    dt.items.add(file)
    const target = document.querySelector('.app-toolbar') || document.body
    for (const type of ['dragenter', 'dragover', 'drop']) {
      target.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }))
    }
    const pdfSource = await until(() => docs.getState().sources.find((s) => s.sourceType === 'pdf'), 60000)
    if (!pdfSource) throw new Error('the PDF never imported')
    // Its text layer is read in the background; wait for the text, then code it.
    const pdfText = await until(() => {
      const text = docs.getState().sourceContents[pdfSource.guid]
      return text && text.length > 800 ? text : null
    }, 60000)
    await log('INFO pdf text: ' + (pdfText ? pdfText.length + ' chars' : 'NONE'))
    docs.getState().moveSourceToFolder(pdfSource.guid, folder.Reports)
    if (pdfText) await log('INFO pdf codings: ' + applyCodes(pdfSource.guid, pdfText, PDF_CODES))

    // ── The survey, parsed as an import parses it ────────────────────
    const csvCell = (s) => (/[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s)
    const csv = SURVEY_ROWS.map((r) => r.map(csvCell).join(',')).join('\n') + '\n'
    const survey = parseSurveyCsv(csv, SURVEY_NAME)
    await log('INFO survey questions: ' + survey.questions.map((q) => q.type).join(', '))
    await log('INFO survey respondents: ' + survey.respondents.length)
    const surveyGuid = docs.getState().addSource(SURVEY_NAME, csv, 'survey', { survey, rawCsv: csv })
    docs.getState().moveSourceToFolder(surveyGuid, folder.Reports)
    for (const r of survey.respondents) {
      for (const q of survey.questions.filter((q) => q.type === 'open-ended')) {
        const text = buildCellText(r.answers[q.id])
        if (text) applyCodes(surveyGuid, text, SURVEY_CODES, { respondentId: r.id, questionId: q.id })
      }
    }

    // ── Tags: which state each interview came from ───────────────────
    const stateCat = tagStore.getState().createCategory('State', 'text')
    const stateTag = {}
    for (const s of ['Queensland', 'New South Wales']) stateTag[s] = tagStore.getState().createTag(s, stateCat, s)
    for (const [placeName, place] of Object.entries(PLACES)) {
      if (docGuid[placeName]) tagStore.getState().assignTagToDocument(stateTag[place.state], docGuid[placeName])
    }
    survey.respondents.forEach((r) => {
      const value = r.metadata && Object.values(r.metadata).find((v) => v === 'Queensland' || v === 'New South Wales')
      if (value) tagStore.getState().assignTagToSurveyRespondent(stateTag[value], surveyGuid, r.id)
    })

    // ── Saved queries, including the two the map compares ────────────
    queries.getState().setComplexQuery({ documentFilter: {}, codeCondition: { type: 'code', codeGuid: code['Backs Queensland'] } })
    queries.getState().saveCurrentQuery('Backs Queensland')
    queries.getState().setComplexQuery({ documentFilter: {}, codeCondition: { type: 'code', codeGuid: code['Backs New South Wales'] } })
    queries.getState().saveCurrentQuery('Backs New South Wales')
    queries.getState().setComplexQuery({
      documentFilter: {},
      codeCondition: { type: 'or', conditions: [
        { type: 'code', codeGuid: code['Backs Queensland'] },
        { type: 'code', codeGuid: code['Backs New South Wales'] }
      ] }
    })
    queries.getState().saveCurrentQuery('Backs either side')
    queries.getState().clearQuery()
    const saved = project.getState().savedQueries ?? []
    await log('INFO saved queries: ' + saved.map((q) => q.name).join(', '))

    // ── The Framework Matrix, with its cells already written ─────────
    const matrixCodeGuids = MATRIX.columns.map((n) => code[n])
    const summaries = {}
    for (const [stateName, byCode] of Object.entries(MATRIX.summaries)) {
      for (const [codeName, text] of Object.entries(byCode)) {
        summaries['tag:' + stateTag[stateName] + '|' + code[codeName]] = text
      }
    }
    // The interviews inside the Queensland row, each with cells of its
    // own: the shot opens that row, and a group whose members are blank
    // says nothing about what the tool is for.
    for (const [placeName, byCode] of Object.entries(MATRIX.members)) {
      if (!docGuid[placeName]) { log('WARN no document for ' + placeName); continue }
      for (const [codeName, text] of Object.entries(byCode)) {
        summaries['doc:' + docGuid[placeName] + '|' + code[codeName]] = text
      }
    }
    // Each state row is its interviews: the tag is on the survey's
    // respondents too, and ten of those opening underneath would bury
    // them. `sourceGuids` is the same limit the app sets when a matrix is
    // opened from a grid that left some of a group out.
    const stateDocs = { Queensland: [], 'New South Wales': [] }
    for (const [placeName, place] of Object.entries(PLACES)) {
      if (docGuid[placeName]) stateDocs[place.state].push(docGuid[placeName])
    }
    const matrixRows = [
      { kind: 'tag', tagGuid: stateTag.Queensland, name: 'Queensland', sourceGuids: stateDocs.Queensland },
      { kind: 'tag', tagGuid: stateTag['New South Wales'], name: 'New South Wales', sourceGuids: stateDocs['New South Wales'] }
    ]
    const matrixGuid = 'a1b2c3d4-0000-4000-8000-00000000f00d'
    project.getState().setSavedAnalyses([
      ...(project.getState().savedAnalyses ?? []),
      {
        guid: matrixGuid,
        toolType: 'framework-matrix',
        name: 'What each state says',
        createdDateTime: new Date().toISOString(),
        config: {
          rows: matrixRows,
          codeGuids: matrixCodeGuids,
          summaries
        }
      }
    ])

    // ── Memos and quotes, so the side panes aren't empty ────────
    const memos = (await mod('stores/memo-store')).useMemoStore
    const quotes = (await mod('stores/quote-store')).useQuoteStore
    memos.getState().addMemo('project', 'Where the fieldwork stands', {
      content: 'Forty-two interviews in, split evenly either side of the border. The reasons people give divide much more sharply than the predictions do: Queensland talks about character, New South Wales talks about the squad.'
    })
    memos.getState().addMemo('project', 'To follow up after game one', {
      content: 'Re-interview the ten participants who named a losing side and see whether the reasoning survives the result.'
    })
    for (const [place, name, phrase] of [
      ['Brisbane', 'Brisbane - Participant 02.txt', 'The crowd at Suncorp does half the work'],
      ['Sydney', 'Sydney - Participant 23.txt', 'People talk about Queensland spirit as if it is a tactic']
    ]) {
      const source = INTERVIEWS.find((i) => i.place === place)
      const at = source.text.indexOf(phrase)
      if (at >= 0) quotes.getState().addQuote(docGuid[place], name, at, at + phrase.length, phrase)
    }

    // Saved as any project is: by the autosave.
    project.getState().markDirty()
    await until(() => !project.getState().isDirty, 30000)
    const codings = docs.getState().sources.reduce((n, s) => n + s.selections.reduce((m, sel) => m + sel.codings.length, 0), 0)
    await log('INFO built: ' + docs.getState().sources.length + ' documents, ' + codings + ' codings')

    // ── The screenshots ───────────────────────────────
    const savedQueries = queries.getState().savedQueries ?? project.getState().savedQueries ?? []
    const queryGuid = (name) => (savedQueries.find((q) => q.name === name) || {}).guid
    await log('INFO saved queries: ' + savedQueries.map((q) => q.name).join(', '))
    const tabs = (await mod('stores/analysis-tabs-store')).useAnalysisTabsStore

    /** Open a tool in a tab named as a user would see it. */
    const openTool = async (toolType, title, config, instance) => {
      const tabId = tabIds.makeAnalysisTabId(toolType, instance ?? 'shot-' + toolType)
      tabs.getState().add(tabId, { toolType, title, config: config ?? {}, poppedOut: false })
      docs.getState().openToolTab(tabId)
      await sleep(2800)
    }

    /** The Query Results pane below the tools: useful on a document, just
     *  noise under an analysis tool, and it takes a third of the height. */
    const closeQueryPane = async () => {
      // Every pane header has one (QueryResultViewer.tsx); the Query
      // Results pane is the bottom-most.
      const closers = [...document.querySelectorAll('.panel-header-close')].filter(visible)
      const bottom = closers.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0]
      if (!bottom) return log('WARN no pane close button')
      press(bottom)
      await sleep(1500)
      return log('INFO closed the Query Results pane')
    }

    /** Close the tool in the current tab, so the tab bar stays short. */
    const closeTool = async () => {
      const button = byText('Close')
      if (button) { press(button); await sleep(1500) }
    }

    /** Scroll the pane that has the most to scroll (the document view). */
    const scrollMain = (top) => {
      const all = [...document.querySelectorAll('div')].filter((e) => e.scrollHeight > e.clientHeight + 200 && e.clientHeight > 300)
      const target = all.sort((a, b) => b.scrollHeight - a.scrollHeight)[0]
      if (target) target.scrollTop = top
      return !!target
    }

    // 1. A coded PDF, scrolled to where the codings gather, with a
    //    query's results in the pane beneath it — which is where a
    //    reader works: the passage on the page, every other passage like
    //    it underneath.
    docs.getState().openToolTab(pdfSource.guid)
    await sleep(4000)
    queries.getState().runSavedQuery(queryGuid('Backs either side'))
    const found = await until(() => (queries.getState().results ?? []).length || null, 20000)
    await log((found ? 'INFO query results: ' + found : 'WARN the query found nothing'))
    // Section 2, where the passages carry a mix of codes rather than one
    // repeated down the margin.
    await log('INFO pdf scrolled: ' + scrollMain(430))
    await shot('coded-pdf', 2000)

    // 2. The graphical query builder, on a query that matches.
    const qbTab = 'query-builder:shot'
    tabs.getState().add(qbTab, {
      toolType: 'query-builder', title: 'Query Builder',
      config: { editSavedQueryGuid: queryGuid('Backs either side') }, poppedOut: false
    })
    docs.getState().openToolTab(qbTab)
    await sleep(3200)
    // The builder wants the room the results pane is taking.
    await closeQueryPane()
    await shot('query-builder')

    // 3. Code co-occurrences, Visual mode: every code against every other,
    //    which is the shape the tool is for — a two-row strip left most of
    //    the view empty and most of its cells with nothing in them.
    const coocCodes = ['Backs Queensland', 'Backs New South Wales', 'Home advantage', 'Squad depth', 'Key players', 'History and tradition', 'Media coverage']
    await openTool('code-cooccurrences', 'Code Co-Occurrences', {
      rowCodeGuids: coocCodes.map((n) => code[n]),
      colCodeGuids: coocCodes.map((n) => code[n]),
      docFilter: {},
      guid: 'cooc-shot',
      name: 'Who they back, and why'
    })
    const visual = byText('Visual')
    if (visual) press(visual)
    await shot('cooccurrences-visual', 2800)
    await closeTool()

    // 4. Word Combinations, the word tree around "will".
    await openTool('word-combinations', 'Word Combinations', { view: 'tree', focusWord: 'will', guid: 'tree-shot', name: 'What they say will happen' })
    const treeButton = byText('Word Tree')
    if (treeButton) press(treeButton)
    await sleep(1500)
    // The focus word is a controlled input: set it the way React hears it.
    const input = [...document.querySelectorAll('input[type="text"]')].filter(visible)[0]
    if (input) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(input, 'will')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    // Light up one branch, as hovering it does: React turns a mouseover
    // into the onMouseEnter the chart listens for, and nothing moves the
    // pointer afterwards, so the highlight holds for the capture.
    await sleep(1200)
    const branches = [...document.querySelectorAll('svg text')].filter((n) => n.textContent.trim().length > 12)
    const branch = branches.find((n) => n.textContent.includes('squad is deeper')) || branches.sort((a, b) => b.textContent.length - a.textContent.length)[0]
    if (branch) {
      branch.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true, relatedTarget: document.body }))
      branch.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, cancelable: true }))
      await log('INFO hovered branch: ' + branch.textContent.trim().slice(0, 48))
    } else {
      await log('WARN no branch to hover')
    }
    await shot('word-tree', 2000)
    await closeTool()

    // 5. Results in Documents, Map mode, the two state queries. Zoom out
    //    until both states are in frame: it opens tight on Queensland.
    await openTool('results-in-documents', 'Results in Documents', {
      queryGuids: [queryGuid('Backs Queensland'), queryGuid('Backs New South Wales')].filter(Boolean),
      guid: 'rid-shot',
      name: 'Who backs whom, by place'
    })
    const toMap = async () => {
      const b = byText('Map')
      if (b) press(b)
      await sleep(3000)
    }
    await toMap()
    await closeQueryPane()
    // MapLibre fits its bounds when the view is built, so build it again
    // now that the pane has given it the height for both states.
    const table = byText('Table')
    if (table) { press(table); await sleep(1200) }
    await toMap()
    await log('INFO map canvas: ' + (document.querySelector('.maplibregl-canvas') ? 'present' : 'MISSING'))
    await shot('results-map', 3500)
    await closeTool()

    // 6. The survey's overview.
    docs.getState().openToolTab(surveyGuid)
    await sleep(3000)
    await shot('survey-overview')

    // 7. The Framework Matrix, opened as the saved analysis.
    // The right-hand panes cost the matrix its last column, so they go
    // first: closing one after the tool is open re-mounts the tab from
    // what the project file holds, and the matrix comes back as an
    // unsaved analysis with no name beside its heading. Closing one also
    // re-renders the rest, so the buttons found before it went are stale:
    // look again after each.
    let rightPanes = 0
    for (let i = 0; i < 5; i++) {
      const next = [...document.querySelectorAll('.panel-header-close')]
        .filter((b) => visible(b) && b.getBoundingClientRect().left > window.innerWidth * 0.75)[0]
      if (!next) break
      press(next)
      rightPanes++
      await sleep(900)
    }
    await log('INFO closed right panes: ' + rightPanes)
    await sleep(1200)
    await openTool('framework-matrix', 'Framework Matrix', {
      rows: matrixRows,
      codeGuids: matrixCodeGuids,
      summaries,
      // Queensland open, so the shot shows both halves of the tool: a
      // group's summary, and the interview behind each line of it. New
      // South Wales stays shut, which is how a matrix is usually read.
      collapsed: ['tag:' + stateTag['New South Wales']],
      guid: matrixGuid,
      name: 'What each state says'
    }, matrixGuid)
    await sleep(1500)
    await shot('framework-matrix')
  } catch (e) {
    await log('ERROR spec threw: ' + String((e && e.message) || e) + (e && e.stack ? ' at ' + e.stack : ''))
  }
  await log('DONE')
  await call('automation_quit')
})()
