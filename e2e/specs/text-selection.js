// As in a native app, the interface's own text can't be selected (code names,
// pane rows, ribbon buttons), but the text people read, copy or code can (a
// document's text, fields, editors, read-only Markdown).

async function spec(t) {
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const selectable = (el) => {
    const s = getComputedStyle(el)
    return (s.webkitUserSelect || s.userSelect) !== 'none'
  }
  const byText = (text) => [...document.querySelectorAll('body *')].find((e) => t.visible(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() === text))

  const code = await t.until(() => byText('Money'), 8000)
  t.check('a code name in the Code Browser: not selectable', !!code && !selectable(code), code?.outerHTML.slice(0, 80))
  const ribbon = [...document.querySelectorAll('.ribbon-body button')].find(t.visible)
  t.check('a ribbon button: not selectable', !!ribbon && !selectable(ribbon) && ![...ribbon.querySelectorAll('*')].some(selectable), ribbon?.textContent)
  const heading = [...document.querySelectorAll('.panel-header, .panel-title, h2, h3')].find(t.visible)
  t.check('a pane heading: not selectable', !!heading && !selectable(heading), heading?.textContent)

  const source = docs.getState().sources.find((s) => (s.sourceType ?? 'text') === 'text')
  docs.getState().viewDocument(source.guid)
  const textEl = await t.until(() => [...document.querySelectorAll('[data-cpoffset]')].find((e) => t.visible(e) && e.textContent.trim()), 8000)
  t.check('a document\'s text: selectable', !!textEl && selectable(textEl), textEl?.outerHTML.slice(0, 80))

  const input = document.createElement('input')
  const editable = document.createElement('div')
  editable.contentEditable = 'true'
  const md = document.createElement('div')
  md.className = 'markdown-content'
  const p = document.createElement('p')
  md.appendChild(p)
  document.body.append(input, editable, md)
  t.check('fields, editors and read-only Markdown: selectable', selectable(input) && selectable(editable) && selectable(p))
  input.remove(); editable.remove(); md.remove()
}
