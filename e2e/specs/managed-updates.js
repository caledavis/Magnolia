// With updates turned off by the user's organisation, nothing offers to
// check for them: Preferences says who manages them instead, and the
// read-only notice (managed-updates.prepare.mjs) has just OK.

async function spec(t) {
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const badge = await window.api.getUpdateBadge()
  t.check('the backend says updates are managed', badge?.managed === true && badge?.available === false, JSON.stringify(badge))

  const notice = await t.until(() => [...document.querySelectorAll('[role="alertdialog"]')].find((e) => /Opened read-only/.test(e.innerText)), 10000)
  t.check('the read-only notice is shown', !!notice)
  const buttons = () => [...(notice?.querySelectorAll('button') ?? [])].map((b) => b.textContent.trim())
  await t.sleep(300)
  t.check('it has no Check for Updates', !buttons().includes('Check for Updates'), buttons().join(', '))
  t.press([...notice.querySelectorAll('button')].find((b) => b.textContent === 'OK'))

  docs.getState().openToolTab((await t.module('utils/tab-ids')).PREFERENCES_TAB_ID)
  const category = await t.until(() => [...document.querySelectorAll('div')].find((d) => t.visible(d) && d.children.length === 0 && d.textContent === 'Updates'), 5000)
  category?.click()
  const text = await t.until(() => { const p = document.querySelector('[data-testid="updates-text"]'); return p && /Your organisation manages updates/.test(p.textContent) ? p : null }, 5000)
  t.check('Preferences says the organisation manages updates', !!text, document.querySelector('[data-testid="updates-text"]')?.textContent)
  const pane = text?.parentElement
  t.check('and offers no check or download', !!pane && ![...pane.querySelectorAll('button, a')].some((b) => /Check for Updates|Download latest/.test(b.textContent)), pane?.innerText)
  t.check('the version is still shown', !!pane && /Current version/.test(pane.innerText))
}
