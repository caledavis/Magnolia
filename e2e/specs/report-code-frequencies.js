// Code Frequencies in a report: its charts, for all the documents or one, and
// a table too wide for the page, which is shrunk to fit it whatever the
// preview's size.

async function spec(t) {
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const codes = (await t.module('stores/code-store')).useCodeStore
  const tabs = (await t.module('stores/analysis-tabs-store')).useAnalysisTabsStore
  const project = (await t.module('stores/project-store')).useProjectStore
  const { emptyDocumentFilter } = await t.module('utils/document-graph')
  const tabIds = await t.module('utils/tab-ids')
  // A column for each of the survey's respondents, under its heading.
  const survey = docs.getState().sources.find((s) => s.sourceType === 'survey').guid
  const analysis = (guid, name, extra) => ({ guid, toolType: 'code-frequencies', name, config: { codeGuids: codes.getState().flatCodes().map((c) => c.guid), docFilter: emptyDocumentFilter(), groupBy: [{ kind: 'survey', surveyGuid: survey }], ...extra } })
  const [asGrid, asTable] = [analysis('aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa', 'As a grid', { view: 'grid', percentOf: 'coding' }), analysis('bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb', 'As a table', {})]
  project.getState().setSavedAnalyses([...project.getState().savedAnalyses, asGrid, asTable])
  await t.call('automation_set_size', { width: 1400, height: 900 })
  const id = tabIds.makeAnalysisTabId('reports', 'frequencies')
  tabs.getState().add(id, { toolType: 'reports', title: 'Report', config: { items: [asGrid, asTable].map((a) => ({ id: a.name, kind: 'analysis', refGuid: a.guid, toolType: 'code-frequencies', options: {} })) }, poppedOut: false })
  docs.getState().openToolTab(id)
  const blocks = () => [...document.querySelectorAll('.rp-body .report-block')]
  const labels = (i) => [...(blocks()[i]?.querySelectorAll('svg.wf-viz text') ?? [])].map((x) => x.textContent)
  const caption = (i) => blocks()[i]?.querySelector('.report-wf-viz .report-note')?.textContent ?? ''
  const boxes = () => [...document.querySelectorAll('label')].filter((l) => t.visible(l) && l.textContent === 'Grid').map((l) => l.querySelector('input'))
  // (With those listed beneath, whose blocks have no room for their labels.)
  const beneath = (i) => [...blocks()[i].querySelectorAll('.report-wf-viz .co-chip')].map((c) => c.textContent.match(/: (.*%)$/)[1])
  const total = (i) => [...labels(i), ...beneath(i)].filter((l) => l.endsWith('%')).reduce((sum, l) => sum + parseFloat(l), 0)

  await t.until(() => labels(0).length > 0, 15000)
  t.check('one saved as a grid has its grid in the report', labels(0).length > 0 && /^All: /.test(caption(0)) && Math.abs(total(0) - 100) < 0.6, `${caption(0)} | ${labels(0)}`)
  // (The preview resets Magnolia's styles, but not a drawing's own.)
  const drawn = [...blocks()[0].querySelectorAll('svg.wf-viz rect')].map((r) => [r.getBoundingClientRect().width, getComputedStyle(r).fill])
  t.check('drawn in the codes\' colours', drawn.length > 1 && drawn.every(([w]) => w > 5) && new Set(drawn.map(([, f]) => f)).size > 1, drawn.map((d) => d.join(' ')).join(', '))
  t.check('one saved as a table doesn\'t', labels(1).length === 0 && boxes().map((b) => b.checked).join() === 'true,false')
  boxes()[1].click()
  t.check('until it\'s ticked', !!(await t.until(() => labels(1).length > 0, 8000)))
  boxes()[0].click()
  t.check('and unticking it takes it away', !!(await t.until(() => labels(0).length === 0, 8000)))
  const select = [...document.querySelectorAll('select[aria-label="Chart"]')].find(t.visible)
  const option = [...select.options].find((o) => o.textContent === 'Respondent 1')
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, option.value)
  select.dispatchEvent(new Event('change', { bubbles: true }))
  t.check('it can show one of the columns instead', !!(await t.until(() => /^Respondent 1: /.test(caption(1)), 8000)), caption(1))

  // Its 100%: this one doesn't say, being from before there was a choice.
  const share = [...document.querySelectorAll('label')].filter((l) => t.visible(l) && l.textContent.startsWith('100% =')).pop().querySelector('select')
  t.check('one from an older version is of the document', share.value === 'document' && /how much of the document/.test(caption(1)), caption(1))
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(share, 'coding')
  share.dispatchEvent(new Event('change', { bubbles: true }))
  t.check('unless told otherwise', !!(await t.until(() => /share of the coding/.test(caption(1)) && Math.abs(total(1) - 100) < 0.6, 8000)), caption(1))
  const barBox = [...document.querySelectorAll('label')].filter((l) => t.visible(l) && l.textContent === 'Bar chart').pop().querySelector('input')
  barBox.click()
  t.check('it can have the bar chart too', !!(await t.until(() => blocks()[1].querySelectorAll('svg.wf-viz').length === 2, 8000)))

  // The table can be left out, but only for a chart.
  const tick = (label, i) => [...document.querySelectorAll('label')].filter((l) => t.visible(l) && l.textContent === label).map((l) => l.querySelector('input'))[i]
  const hasTable = (i) => !!blocks()[i].querySelector('table')
  t.check('with no charts, the table can\'t be unticked', tick('Table', 0).checked && tick('Table', 0).disabled && hasTable(0))
  tick('Table', 1).click()
  t.check('unticking Table leaves the charts', !!(await t.until(() => !hasTable(1), 8000)) && blocks()[1].querySelectorAll('svg.wf-viz').length === 2)
  tick('Bar chart', 1).click()
  tick('Grid', 1).click()
  t.check('it\'s back when they\'re all unticked', !!(await t.until(() => hasTable(1) && tick('Table', 1).checked && tick('Table', 1).disabled, 8000)))
  tick('Bar chart', 1).click()
  tick('Grid', 1).click()
  await t.until(() => !hasTable(1), 8000)
  tick('Table', 1).click()
  await t.until(() => hasTable(1), 8000)

  // The Contents' links scroll the pane, and leave the page in place in it.
  const pane = [...document.querySelectorAll('[role="region"][aria-label="Preview"]')].find(t.visible)
  const left = () => document.querySelector('.rp-body').getBoundingClientRect().left
  const before = left()
  ;[...document.querySelectorAll('.rp-body .report-toc a')].pop().click()
  await t.sleep(300)
  t.check('a link in the Contents goes to its item', pane.scrollTop > 0 && left() === before && blocks()[1].getBoundingClientRect().top < pane.getBoundingClientRect().bottom, `scrolled ${pane.scrollTop}, page ${before} to ${left()}`)

  // The table fits its page at any size of the preview.
  const wide = () => blocks()[1]?.querySelector('.report-wide')
  const measure = () => { const [w, b] = [wide().getBoundingClientRect(), wide().querySelector('table').getBoundingClientRect()]; return { ok: b.right <= w.right + 1 && b.bottom <= w.bottom + 1 && b.left >= w.left - 1, is: `${b.width.toFixed(0)}x${b.height.toFixed(0)} in ${w.width.toFixed(0)}x${w.height.toFixed(0)}` } }
  // More columns than the sample has: every cell twice over.
  for (const row of wide().querySelectorAll('tr')) for (const c of [...row.children].slice(1)) row.append(c.cloneNode(true), c.cloneNode(true))
  const { fitWideTables } = await t.module('components/Analysis/report-export')
  fitWideTables(document.querySelector('.rp-body'))
  const sizes = []
  for (const width of [1400, 1000, 1700]) {
    await t.call('automation_set_size', { width, height: 900 })
    await t.sleep(500)
    sizes.push(measure())
  }
  t.check('a wide table is shrunk to fit, whatever the preview\'s size', /scale/.test(wide().querySelector('table').style.transform) && sizes.every((s) => s.ok), sizes.map((s) => s.is).join(', '))

  // The table's percentages are of what's chosen too, and it says so.
  const { renderAnalysisItemHtml: tableOf } = await t.module('components/Analysis/report-analysis')
  const cellsOf = (options) => { const el = document.createElement('div'); el.innerHTML = tableOf({ id: 'p', kind: 'analysis', refGuid: asTable.guid, toolType: 'code-frequencies', options }, 'p'); return { note: el.querySelector('.report-note').textContent, first: [...el.querySelectorAll('tbody tr')].map((r) => parseFloat(r.children[1].textContent)) } }
  const [ofCoding, ofDocument] = [cellsOf({ percentOf: 'coding' }), cellsOf({})]
  t.check('the table follows 100% =', Math.abs(ofCoding.first.reduce((a, b) => a + b, 0) - 100) < 1 && ofCoding.first.join() !== ofDocument.first.join() && /share of the coding/.test(ofCoding.note) && /How much of the document/.test(ofDocument.note), `${ofCoding.first} | ${ofDocument.first} | ${ofCoding.note}`)

  // The table can be drawn as boxes.
  const { renderAnalysisItemHtml: render } = await t.module('components/Analysis/report-analysis')
  const boxesIn = (options) => (render({ id: 'v', kind: 'analysis', refGuid: asTable.guid, toolType: 'code-frequencies', options }, 'v').match(/class="cw"/g) ?? []).length
  t.check('Visual draws the table as boxes', boxesIn({}) === 0 && boxesIn({ visual: true }) > 10, `${boxesIn({ visual: true })}`)

  // One saved as bars has them.
  const { showsBars, showsGrid } = await t.module('components/Analysis/report-analysis')
  t.check('one saved as a bar chart has that, unless it\'s unticked', showsBars({ view: 'bars' }, {}) && !showsBars({ view: 'bars' }, { barChart: false }) && !showsBars({}, {}) && !showsGrid({ view: 'bars' }, {}))

  // Word Frequencies has the same choice.
  const words = analysis('dddddddd-1111-4111-8111-dddddddddddd', 'Words', {})
  Object.assign(words, { toolType: 'word-frequencies', config: { docFilter: emptyDocumentFilter() } })
  project.getState().setSavedAnalyses([...project.getState().savedAnalyses, words])
  const { renderAnalysisItemHtml } = await t.module('components/Analysis/report-analysis')
  const html = (options) => renderAnalysisItemHtml({ id: 'w', kind: 'analysis', refGuid: words.guid, toolType: 'word-frequencies', options }, 'w')
  const has = (options) => { const h = html(options); return `${/<table/.test(h)},${/<svg/.test(h)}` }
  t.check('Word Frequencies too', has({ table: false, wordCloud: true }) === 'false,true' && has({ wordCloud: true }) === 'true,true' && has({ table: false }) === 'true,false', [has({ table: false, wordCloud: true }), has({ wordCloud: true }), has({ table: false })].join(' | '))
}
