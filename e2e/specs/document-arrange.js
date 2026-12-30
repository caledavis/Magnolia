// Dragging in the Documents pane puts anything anywhere: a document above a
// folder, a folder among or below documents, either beside a survey.

async function spec(t) {
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const project = (await t.module('stores/project-store')).useProjectStore
  const undo = (await t.module('stores/undo-store')).useUndoStore
  const st = docs.getState
  const row = (guid) => document.querySelector(`[data-document-guid="${guid}"], [data-folder-guid="${guid}"]`)
  const nameOf = (guid) => (st().sources.find((s) => s.guid === guid) ?? st().folders.find((f) => f.guid === guid)).name
  const top = () => [...document.querySelectorAll('[data-document-guid], [data-folder-guid]')]
    .filter((r) => r.getAttribute('aria-level') === '1').map((r) => r.dataset.documentGuid ?? r.dataset.folderGuid)
  const names = () => top().map(nameOf).join()
  // Drops at a fraction of the way down a row.
  const drag = async (from, target, at) => {
    const dt = new DataTransfer()
    row(from).dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true, cancelable: true }))
    const r = target.getBoundingClientRect()
    let accepted
    for (const type of ['dragenter', 'dragover', 'drop']) {
      const e = new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true, clientX: r.left + 40, clientY: r.top + r.height * at })
      target.dispatchEvent(e)
      if (type === 'dragover') accepted = e.defaultPrevented
      await t.sleep(80)
    }
    return accepted
  }

  const folder = st().folders[0].guid
  const survey = st().sources.find((s) => s.sourceType === 'survey').guid
  const second = st().addFolder('Second')
  const notebook = st().addFolder('Diary', null, 'notebook')
  await t.until(() => row(notebook), 3000)
  await t.sleep(700) // an Undo step of its own
  const [d1, d2] = top().filter((g) => st().sources.some((s) => s.guid === g) && g !== survey)
  t.check('folders start on top', top().slice(0, 3).join() === [folder, second, notebook].join(), names())
  const start = names()

  await drag(d2, row(folder), 0.1)
  t.check('a document goes above the first folder', top()[0] === d2 && top()[1] === folder, names())
  await t.sleep(700)
  undo.getState().undo()
  await t.sleep(200)
  t.check('Undo takes it back', names() === start, names())

  await drag(second, row(folder), 0.1)
  t.check('a folder goes above another', top()[0] === second && top()[1] === folder, names())
  await drag(second, row(notebook), 0.9)
  t.check('and below a notebook', top().indexOf(second) === top().indexOf(notebook) + 1, names())
  await drag(folder, row(d1), 0.9)
  t.check('a folder goes among the documents', top().indexOf(folder) === top().indexOf(d1) + 1, names())
  await drag(notebook, row(survey), 0.9)
  t.check('a notebook goes below the survey', top().indexOf(notebook) === top().indexOf(survey) + 1, names())
  await drag(d2, row(survey), 0.1)
  t.check('a document goes above the survey', top().indexOf(d2) === top().indexOf(survey) - 1, names())

  await drag(d2, row(second), 0.5)
  t.check('the middle of a folder still puts it inside', st().sourceFolder[d2] === second && !top().includes(d2), names())
  const pane = row(folder).closest('[role="tree"]')
  await drag(d2, pane, 0.99)
  t.check('the empty space below puts it last', top().at(-1) === d2, names())
  await drag(second, row(folder), 0.5)
  t.check('a folder still goes inside another', st().folders.find((f) => f.guid === second).parentGuid === folder)
  await t.sleep(300)
  t.check('it saves', !!(await t.until(() => !project.getState().isDirty, 20000)))
  t.check('the order to reopen with', names() === 'Interview - Chen.txt,Round 1,Student Survey,Diary,Interview - Dee.txt', names())
}
