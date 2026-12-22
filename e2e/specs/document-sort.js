// The Documents pane's sort button: changes how documents and folders are
// listed, never the project's own order.

async function spec(t) {
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const project = (await t.module('stores/project-store')).useProjectStore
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
  const dirty = project.getState().isDirty
  t.check('several documents are listed', rows().length >= 4 && groups().some((g) => g.length > 1), manual)

  t.press(button())
  await t.until(() => document.querySelector('.context-menu'), 3000)
  const labels = [...document.querySelectorAll('.context-menu-item')].map((i) => i.textContent).join()
  t.check('the menu lists three orders', labels === 'Manual Order,Alphabetical,Reverse Alphabetical', labels)
  t.press(button())
  await t.sleep(200)

  await choose('Reverse Alphabetical')
  t.check('reverse alphabetical', inOrder((a, b) => b.name.localeCompare(a.name)) && names() !== manual, names())
  await choose('Alphabetical')
  t.check('alphabetical', inOrder((a, b) => a.name.localeCompare(b.name)), names())
  t.check('sorting leaves the project unchanged', saved() === original && project.getState().isDirty === dirty)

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
  await drag(second, first)
  t.check('dropping a document beside one in the same folder while sorted changes nothing', saved() === original)
  const other = rows().find((g) => folderOf(g) !== folderOf(first))
  if (t.check('there is a document in another folder', !!other)) {
    await drag(first, other)
    t.check('dropping it beside one in another folder moves it there', folderOf(first) === folderOf(other))
    docs.getState().setFolders(JSON.parse(original)[1], JSON.parse(original)[2])
    docs.setState({ sources: JSON.parse(original)[0].map(source) })
  }
  await choose('Manual Order')
  t.check('Manual Order brings the project\'s order back', names() === manual, names())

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
  for (const label of ['Manual Order', 'Alphabetical', 'Reverse Alphabetical']) {
    await choose(label)
    t.check(`notes stay newest first: ${label}`, listed() === newestFirst, listed())
  }
}
