// Right-clicking a parent code offers Recolour Child Codes, which gives its
// subcodes a lighter shade of its colour, as one Undo step.

async function spec(t) {
  const codes = (await t.module('stores/code-store')).useCodeStore
  const undo = (await t.module('stores/undo-store')).useUndoStore
  const panel = document.querySelector('[data-spotlight="code-browser"]')
  const row = (n) => [...panel.querySelectorAll('[role="treeitem"]')].find((r) => r.textContent.includes(n))
  const open = async (n) => {
    row(n).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 200, clientY: 200 }))
    await t.until(() => document.querySelector('.context-menu'), 3000)
    return [...document.querySelectorAll('.context-menu-item')].find((i) => i.textContent === 'Recolour Child Codes')
  }
  const colours = () => codes.getState().flatCodes().map((c) => `${c.name} ${c.color.toLowerCase()}`).join()
  const before = colours()

  t.check('a code without subcodes doesn\'t offer it', !(await open('Wellbeing')))
  t.press(document.body)
  await t.until(() => !document.querySelector('.context-menu'), 3000)

  const item = await open('Money')
  if (!t.check('a parent code offers it', !!item)) return
  const labels = [...document.querySelectorAll('.context-menu-item')].map((i) => i.textContent)
  t.check('the menu starts Rename, Edit Code, Recolour Child Codes', labels.slice(0, 3).join() === 'Rename,Edit Code,Recolour Child Codes' && !labels.includes('Change Colour'), labels.join())
  t.press(item)
  await t.sleep(1500)
  const after = colours()
  t.check('its subcodes become a lighter shade, the rest stay', after === 'Money #e5674b,Debt #ed9581,Rent #ed9581,Wellbeing #4c9f70,Belonging #3d7dca', after)
  t.check('the pane shows it', getComputedStyle(row('Debt').querySelector('.color-pip')).backgroundColor === 'rgb(237, 149, 129)')
  undo.getState().undo()
  await t.sleep(300)
  t.check('one Undo puts the colours back', colours() === before, colours())
}
