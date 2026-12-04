// A text document keeps its keyboard caret in view when the caret moves,
// but not when the text merely gets the focus back (#41): after Find or a
// query result moved the view, the caret is still where it was last put,
// and clicking the text scrolled back there, so the click landed on
// another page.

async function spec(t) {
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const text = docs.getState().sources.filter((s) => (s.sourceType ?? 'text') === 'text')
  t.check('the sample has a text document', text.length > 0)
  docs.getState().viewDocument(text[0].guid)
  const el = await t.until(() => [...document.querySelectorAll('.text-document[tabindex="0"]')].find((x) => x.offsetParent !== null), 5000)
  t.check('it opens, its text taking the focus', !!el)
  if (!el) return

  // The view that scrolls: made very short (the sample's interviews are
  // short), so the document runs well past it.
  let view = el.parentElement
  while (view && !/(auto|scroll)/.test(getComputedStyle(view).overflowY)) view = view.parentElement
  t.check('the text scrolls in a view', !!view)
  if (!view) return
  view.style.maxHeight = '30px'
  await t.sleep(300)
  t.check('the document is longer than the view', view.scrollHeight > view.clientHeight * 3, `${view.scrollHeight} / ${view.clientHeight}`)

  // Click near the end: the caret goes there.
  const spans = [...el.querySelectorAll('[data-cpoffset]')].filter((s) => s.textContent.trim())
  const last = spans[spans.length - 1]
  last.scrollIntoView({ block: 'center' })
  const node = [...last.childNodes].find((n) => n.nodeType === Node.TEXT_NODE) ?? last.firstChild
  el.focus()
  const sel = window.getSelection()
  sel.removeAllRanges()
  const r = document.createRange()
  r.setStart(node, 1)
  r.collapse(true)
  sel.addRange(r)
  el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  await t.sleep(300)
  const atCaret = view.scrollTop
  t.check('the caret is placed near the end', atCaret > view.clientHeight, `scrollTop ${atCaret}`)

  // Find (or a query result) takes the focus and moves the view to the top.
  el.blur()
  view.scrollTop = 0
  await t.sleep(300)

  // Clicking the text gives it the focus back: the view stays where it is.
  el.focus()
  await t.sleep(400)
  t.check('focusing the text again leaves the view where it is', view.scrollTop === 0, `scrollTop ${view.scrollTop}`)

  // Moving the caret still brings it into view.
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
  t.check('moving the caret brings it back into view', !!(await t.until(() => view.scrollTop > view.clientHeight, 3000)), `scrollTop ${view.scrollTop}`)

  view.style.maxHeight = ''
}
