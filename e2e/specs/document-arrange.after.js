// document-arrange.js's project, reopened: everything is where it was put.
async function spec(t) {
  const st = (await t.module('stores/document-store')).useDocumentStore.getState
  await t.until(() => document.querySelector('[data-folder-guid]'), 10000)
  const names = [...document.querySelectorAll('[data-document-guid], [data-folder-guid]')]
    .filter((r) => r.getAttribute('aria-level') === '1')
    .map((r) => r.dataset.documentGuid ?? r.dataset.folderGuid)
    .map((g) => (st().sources.find((s) => s.guid === g) ?? st().folders.find((f) => f.guid === g)).name).join()
  t.check('the arranged order is saved', names === 'Interview - Chen.txt,Round 1,Student Survey,Diary,Interview - Dee.txt', names)
}
