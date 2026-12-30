// The Documents pane's sort button: puts the project's documents and folders
// in order once. Nothing stays sorted, and Undo brings the old order back.

async function spec(t) {
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const undo = (await t.module('stores/undo-store')).useUndoStore
  const button = () => document.querySelector('.panel-header-sort[aria-label="Sort documents"]')
  const tree = () => document.querySelector('[data-document-guid]').closest('[role="tree"]')
  const row = (guid) => document.querySelector(`[data-document-guid="${guid}"]`)
  const rows = () => [...tree().querySelectorAll('[data-document-guid]')].map((r) => r.dataset.documentGuid)
  const saved = () => JSON.stringify([docs.getState().sources.map((s) => s.guid), docs.getState().folders, docs.getState().sourceFolder])
  const source = (guid) => docs.getState().sources.find((s) => s.guid === guid)
  const folderOf = (guid) => docs.getState().sourceFolder[guid] ?? null
  // The documents of each folder, as listed.
  const groups = () => {
    const m = new Map()
    for (const g of rows()) m.set(folderOf(g), [...(m.get(folderOf(g)) ?? []), g])
    return [...m.values()]
  }
  const inOrder = (cmp) => groups().every((g) => g.every((x, i) => i === 0 || cmp(source(g[i - 1]), source(x)) <= 0))
  const names = () => rows().map((g) => source(g).name).join()
  const choose = async (label) => {
    t.press(button())
    const item = await t.until(() => [...document.querySelectorAll('.context-menu-item')].find((i) => i.textContent === label), 3000)
    if (!item) return t.check(`the menu has ${label}`, false)
    t.press(item)
    await t.sleep(200)
  }

  const original = saved()
  const manual = names()
  t.check('several documents are listed', rows().length >= 4 && groups().some((g) => g.length > 1), manual)

  t.press(button())
  await t.until(() => document.querySelector('.context-menu'), 3000)
  const labels = [...document.querySelectorAll('.context-menu-item')].map((i) => i.textContent).join()
  t.check('the menu lists two orders', labels === 'Alphabetical,Reverse Alphabetical', labels)
  t.press(button())
  await t.sleep(200)

  await choose('Reverse Alphabetical')
  await t.sleep(700)
  t.check('reverse alphabetical', inOrder((a, b) => b.name.localeCompare(a.name)) && names() !== manual, names())
  t.check('the project itself has changed', saved() !== original)
  await choose('Alphabetical')
  t.check('alphabetical', inOrder((a, b) => a.name.localeCompare(b.name)), names())

  const drag = async (from, to) => {
    const dt = new DataTransfer()
    row(from).dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true, cancelable: true }))
    const target = row(to)
    const r = target.getBoundingClientRect()
    for (const type of ['dragenter', 'dragover', 'drop']) {
      target.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true, clientX: r.left + 40, clientY: r.top + 1 }))
      await t.sleep(100)
    }
  }
  const [first, second] = groups().find((g) => g.length > 1)
  await t.sleep(700)
  await drag(second, first)
  const group = groups().find((g) => g.includes(first))
  t.check('a document can be dragged to a new place after sorting', group.indexOf(second) === 0 && group.indexOf(first) === 1, names())
  await t.sleep(700)
  for (let i = 0; i < 3; i++) undo.getState().undo()
  await t.sleep(200)
  t.check('Undo takes back the drag and each sort', saved() === original && names() === manual, names())

  // Notes stay newest first, whichever way documents are sorted.
  const notebook = docs.getState().addFolder('Diary', null, 'notebook')
  const notes = ['2026-03-01', '2026-01-01', '2026-02-01'].map((day) => {
    const guid = docs.getState().addNote(notebook)
    docs.getState().updateNote(guid, { title: `Note ${day}`, noteDateTime: `${day}T10:00:00.000Z` })
    return guid
  })
  const newestFirst = [notes[0], notes[2], notes[1]].join()
  const listed = () => rows().filter((g) => folderOf(g) === notebook).join()
  await t.until(() => listed().length > 0, 3000)
  for (const label of ['Alphabetical', 'Reverse Alphabetical']) {
    await choose(label)
    t.check(`notes stay newest first: ${label}`, listed() === newestFirst, listed())
  }
}
