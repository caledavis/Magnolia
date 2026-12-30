// Notebooks, and survey questions and respondents, dragged from the Documents pane onto the
// Document Selector: they show in a Documents box, as documents do, and the
// box limits the survey to them once it's connected to Result.

async function spec(t) {
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const tabs = (await t.module('stores/analysis-tabs-store')).useAnalysisTabsStore
  const tabIds = await t.module('utils/tab-ids')
  const key = (el, k, o = {}) => { el.focus(); el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o })) }
  const id = tabIds.makeAnalysisTabId('query-builder', 'dss')
  tabs.getState().add(id, { toolType: 'query-builder', title: 'QB', config: {}, poppedOut: false })
  docs.getState().openToolTab(id)
  await t.sleep(800)
  const head = [...document.querySelectorAll('[aria-expanded="false"]')].find((b) => t.visible(b) && /from these documents/i.test(b.textContent))
  if (head) key(head, 'Enter')
  const canvas = await t.until(() => [...document.querySelectorAll('[data-drop-zone][aria-label="Document selection"]')].find(t.visible), 5000)
  const survey = docs.getState().sources.find((s) => s.sourceType === 'survey')
  const { questions, respondents } = survey.formatData.survey

  // Open the survey, and its Questions and Respondents, in the pane.
  const row = (text) => [...document.querySelectorAll('[role="treeitem"]')].find((r) => t.visible(r) && (r.title === text || r.textContent.includes(text)))
  for (const name of [survey.name, 'Questions', 'Respondents']) {
    const r = await t.until(() => row(name), 3000)
    if (r && r.getAttribute('aria-expanded') !== 'true') key(r, 'ArrowRight')
    await t.sleep(300)
  }
  const drag = async (text, onto) => {
    const from = await t.until(() => row(text), 3000)
    const dt = new DataTransfer()
    const r = onto.getBoundingClientRect()
    const o = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + r.width / 2, clientY: r.top + 90 }
    from.dispatchEvent(new DragEvent('dragstart', o))
    const over = new DragEvent('dragover', o)
    onto.dispatchEvent(over)
    onto.dispatchEvent(new DragEvent('drop', o))
    await t.sleep(300)
    return over.defaultPrevented
  }
  const boxes = () => [...canvas.querySelectorAll('[data-selector-node]')]
  const lines = (b) => [...b.querySelectorAll('[data-box-line]')].map((l) => `${l.dataset.boxLine}: ${l.title}`)
  const before = boxes().length

  const taken = await drag(questions[1].text, canvas)
  const box = boxes().find((b) => b.querySelector('[data-box-line]'))
  t.check('a question dropped on the canvas makes one Documents box', taken && boxes().length === before + 1 && !!box, `${before} -> ${boxes().length}`)
  t.check('with its survey, and the question beneath, numbered as in the survey', JSON.stringify(lines(box)) === JSON.stringify([`document: ${survey.name}`, `questions: Q2: ${questions[1].text}`]), lines(box).join(' | '))
  const name = respondents[0].displayName
  await drag(name, box)
  t.check('a respondent dropped on the box joins it', boxes().length === before + 1 && lines(box).length === 3 && lines(box)[2].startsWith('respondents: '), lines(box).join(' | '))

  // Connect it to Result, from its menu.
  key(box, 'F10', { shiftKey: true })
  const menu = await t.until(() => document.querySelector('.context-menu[role="menu"]'), 3000)
  const toResult = [...menu.querySelectorAll('[role="menuitem"]')].find((i) => i.textContent.startsWith('Result'))
  toResult.click()
  const side = canvas.parentElement
  const shows = (text) => t.until(() => side.textContent.includes(text), 2000)
  t.check('connected, the selection is that question', !!(await shows(`1 of ${questions.length} questions`)))
  t.check('and that respondent', !!(await shows(`1 of ${respondents.length} respondents`)))

  const remove = (i) => box.querySelectorAll('[data-box-line] button')[i].click()
  remove(1)
  t.check('removing the question leaves the respondent', !!(await t.until(() => lines(box).length === 2 && lines(box)[1].startsWith('respondents: '), 2000)), lines(box).join(' | '))
  t.check('and every question counts again', !!(await shows('All questions')))
  remove(1)
  t.check('removing the last takes the survey out of the box', !!(await t.until(() => lines(box).length === 0, 2000)), lines(box).join(' | '))

  // A notebook brings its notes, as documents.
  const notebook = docs.getState().addFolder('Field Diary', null, 'notebook') ?? docs.getState().folders.find((f) => f.name === 'Field Diary').guid
  const notes = []
  for (const [title, at] of [['First', '2026-01-05T09:00:00Z'], ['Second', '2026-02-05T09:00:00Z']]) {
    const guid = docs.getState().addNote(notebook)
    docs.getState().updateNote(guid, { title, noteDateTime: at })
    notes.push(guid)
  }
  await t.sleep(400)
  const nameOf = (guid) => docs.getState().sources.find((s) => s.guid === guid).name
  // Adding a note may have brought another tab to the front.
  docs.getState().openToolTab(id)
  await t.sleep(400)
  const wanted = JSON.stringify(['notebook: Field Diary', ...[...notes].reverse().map((g) => `note: ${nameOf(g)}`)])
  const count = boxes().length
  await drag('Field Diary', canvas)
  const made = boxes().find((b) => b !== box && b.querySelector('[data-box-line]'))
  t.check('a notebook dropped on the canvas makes a box: the notebook, its notes beneath, newest first', boxes().length === count + 1 && !!made && JSON.stringify(lines(made)) === wanted, made ? lines(made).join(' | ') : 'no box')
  await drag('Field Diary', box)
  t.check('dropped on a box, its notes join it', boxes().length === count + 1 && JSON.stringify(lines(box)) === wanted, lines(box).join(' | '))
  await drag('Field Diary', box)
  t.check('once each', lines(box).length === 3, lines(box).join(' | '))
  remove(1)
  t.check('a note can be removed by itself', !!(await t.until(() => JSON.stringify(lines(box)) === JSON.stringify(['notebook: Field Diary', `note: ${nameOf(notes[0])}`]), 2000)), lines(box).join(' | '))
  await drag('Field Diary', box)
  remove(0)
  t.check('removing the notebook removes its notes', !!(await t.until(() => lines(box).length === 0, 2000)), lines(box).join(' | '))
}
