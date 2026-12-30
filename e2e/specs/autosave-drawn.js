// A project changed before its window is first drawn is still saved,
// once it is.

const drawing = window.requestAnimationFrame.bind(window)
const held = []
let hold = true
window.requestAnimationFrame = (f) => (hold ? held.push(f) : drawing(f))

async function spec(t) {
  const project = (await t.module('stores/project-store')).useProjectStore
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const saved = () => t.until(() => !project.getState().isDirty, 10000)
  docs.getState().addFolder('Early')
  t.check('changed before it was drawn', held.length > 0 && project.getState().isDirty)
  hold = false
  for (const f of held.splice(0)) drawing(f)
  t.check('it saves', !!(await saved()))
  docs.getState().addFolder('Later')
  t.check('and goes on saving', project.getState().isDirty && !!(await saved()))
}
