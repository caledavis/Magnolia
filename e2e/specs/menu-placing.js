// Menus are where they were put, and on screen, even where the browser goes
// on giving a menu's first position after it's moved, until it next draws
// (WebKit on macOS 26 does).

async function spec(t) {
  const real = Element.prototype.getBoundingClientRect
  const first = new WeakMap()
  Element.prototype.getBoundingClientRect = function () {
    const r = real.call(this)
    if (!this.classList.contains('context-menu')) return r
    if (!first.has(this)) first.set(this, r)
    return first.get(this)
  }
  const menu = () => document.querySelector('.context-menu:not([data-submenu])')
  const close = async () => { t.press(document.body); await t.until(() => !menu(), 3000) }
  const where = (el) => { const r = real.call(el); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom } }
  const panel = document.querySelector('[data-spotlight="code-browser"]')

  const button = panel.querySelector('.panel-header-sort')
  t.press(button)
  await t.until(menu, 3000)
  const [b, m] = [where(button), where(menu())]
  t.check('the sort menu is beneath its button', Math.abs(m.left - b.left) < 1 && Math.abs(m.top - b.bottom - 2) < 1, JSON.stringify([b, m]))
  t.press(button)
  await t.until(() => !menu(), 3000)

  // Right-clicked near the window's corner, it's moved in just far enough.
  const rightClick = async (row, x, y) => {
    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: x, clientY: y }))
    await t.until(menu, 3000)
    await t.sleep(50)
    return where(menu())
  }
  const inCorner = (r) => Math.abs(innerWidth - 4 - r.right) < 1 && Math.abs(innerHeight - 4 - r.bottom) < 1
  for (const [name, row] of [['a code', panel.querySelector('[role="treeitem"]')], ['a document', document.querySelector('[data-document-guid][role="treeitem"]')]]) {
    const r = await rightClick(row, innerWidth - 20, innerHeight - 20)
    t.check(`${name}'s menu is in the corner, all of it on screen`, inCorner(r), `${JSON.stringify(r)} in ${innerWidth}x${innerHeight}`)
    await close()
  }
  // A menu that isn't placed by anything else is still brought on screen.
  const plain = document.createElement('div')
  plain.className = 'context-menu'
  plain.textContent = 'x'
  plain.style.cssText = `left:${innerWidth - 20}px;top:${innerHeight - 10}px`
  document.body.append(plain)
  await t.sleep(50)
  t.check('as is one that doesn\'t place itself', inCorner(where(plain)), JSON.stringify(where(plain)))
  plain.remove()
  Element.prototype.getBoundingClientRect = real
}
