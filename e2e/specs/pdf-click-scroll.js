// A click in a PDF leaves the view where it is. After coding a selection
// with New Code, the next click could jump: between two lines, to the top
// of the page; beside the page, back to the selection.

/** A PDF of `pages` pages, each of 30 well-spaced lines. */
function makePdf(pages) {
  const objects = []
  const kids = Array.from({ length: pages }, (_, i) => `${4 + i * 2} 0 R`).join(' ')
  objects.push('<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
  for (let p = 0; p < pages; p++) {
    const lines = Array.from({ length: 30 }, (_, i) => `(Page ${p + 1} line ${i + 1} of the test document) Tj 0 -24 Td`).join('\n')
    const stream = `BT /F1 12 Tf 72 760 Td\n${lines}\nET`
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + p * 2} 0 R >>`)
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
  }
  let out = '%PDF-1.4\n'
  const at = objects.map((o, i) => { const start = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return start })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('')}`
  return out + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
}

async function spec(t) {
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const { extractPdfText } = await t.module('platform/pdf-text')
  const pdf = makePdf(3)
  const { text, pageOffsets } = await extractPdfText(Uint8Array.from(pdf, (c) => c.charCodeAt(0)))
  const guid = docs.getState().addSource('Clicks.pdf', text, 'pdf', { pdfBase64: btoa(pdf), pdfPageOffsets: pageOffsets })
  docs.getState().viewDocument(guid)
  const sc = await t.until(() => document.querySelector('.pdf-scroll-area'), 8000)
  const drawn = sc && await t.until(() => sc.querySelectorAll('[data-cpoffset]').length >= 90, 15000)
  if (!t.check('the PDF opens', !!drawn)) return
  await t.sleep(800)

  const line = (name) => [...sc.querySelectorAll('[data-cpoffset]')].find((s) => s.textContent.startsWith(name + ' '))
  const release = (el, x, y) => el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: x, clientY: y }))
  const sel = window.getSelection()

  // Select a line on page 2, then create a code for it.
  const chosen = line('Page 2 line 15')
  chosen.scrollIntoView({ block: 'center' })
  sc.focus({ preventScroll: true })
  sel.selectAllChildren(chosen)
  release(chosen, 0, 0)
  await t.sleep(300)
  const trigger = (await t.module('stores/new-code-trigger-store')).useNewCodeTriggerStore
  trigger.getState().request()
  const name = await t.until(() => document.querySelector('.modal input[type=text]'), 3000)
  if (!t.check('New Code opens', !!name)) return
  name.focus()
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(name, 'From a click')
  name.dispatchEvent(new Event('input', { bubbles: true }))
  await t.sleep(100)
  t.press([...document.querySelectorAll('.modal-actions button')].pop())
  t.check('the selection is coded', !!(await t.until(() => docs.getState().sources.find((s) => s.guid === guid).selections.length === 1, 3000)))
  await t.sleep(300)

  // Scroll on and click beside the page: the focus comes back, and with it
  // the selection.
  sc.scrollTop += 500
  await t.sleep(200)
  let before = sc.scrollTop
  sc.focus({ preventScroll: true })
  await t.sleep(200)
  release(sc, 0, 0)
  await t.sleep(400)
  t.check('a click beside the page leaves the view', Math.abs(sc.scrollTop - before) < 2, `${before} -> ${sc.scrollTop}`)

  // Click between two lines, where the browser's answer is the text layer.
  const near = line('Page 3 line 5')
  near.scrollIntoView({ block: 'start' })
  await t.sleep(200)
  before = sc.scrollTop
  const layer = near.parentElement
  const r = near.getBoundingClientRect()
  sel.collapse(layer, 0)
  release(layer, r.left + 2, r.bottom + 2)
  await t.sleep(400)
  t.check('a click between two lines leaves the view', Math.abs(sc.scrollTop - before) < 2, `${before} -> ${sc.scrollTop}`)
  const caret = await t.until(() => sc.querySelector('.text-caret'), 2000)
  const c = caret?.getBoundingClientRect()
  t.check('and puts the caret in the nearest line', !!c && Math.abs(c.top - r.top) < 8, c && `${Math.round(c.top)} / ${Math.round(r.top)}`)

  // The keyboard still brings its caret into view.
  sc.scrollTop = 0
  await t.sleep(200)
  sc.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
  t.check('moving the caret with a key brings it into view', !!(await t.until(() => sc.scrollTop > 500, 3000)), `scrollTop ${sc.scrollTop}`)
}
