// The Codes pane's sort button: a menu of orders, each putting the project's
// codes in that order once. Nothing stays sorted: codes can be dragged
// afterwards, and Undo brings the old order back.

async function spec(t) {
  const codeStore = (await t.module('stores/code-store')).useCodeStore
  const project = (await t.module('stores/project-store')).useProjectStore
  const undo = (await t.module('stores/undo-store')).useUndoStore
  const panel = document.querySelector('[data-spotlight="code-browser"]')
  const button = () => panel.querySelector('.panel-header-sort')
  const menu = () => document.querySelector('.context-menu')
  const rows = () => [...panel.querySelectorAll('[role="treeitem"]')]
  const nameOf = (row) => row.querySelector('.color-pip').parentElement.nextElementSibling.textContent
  const shown = () => rows().map(nameOf).join()
  const own = () => codeStore.getState().flatCodes().map((c) => c.name).join()
  const choose = async (label) => {
    t.press(button())
    const item = await t.until(() => [...document.querySelectorAll('.context-menu-item')].find((i) => i.textContent === label), 3000)
    if (!item) return t.check(`the menu has ${label}`, false)
    t.press(item)
    await t.sleep(200)
    return true
  }

  const manual = shown()
  t.check('codes start in the project\'s order', manual === 'Money,Debt,Rent,Wellbeing,Belonging', manual)

  t.press(button())
  await t.until(menu, 3000)
  const items = [...menu().querySelectorAll('.context-menu-item')]
  t.check('the menu lists three orders, none ticked', items.map((i) => i.textContent).join() === 'Alphabetical,Reverse Alphabetical,Code Frequency' && items.every((i) => !i.hasAttribute('aria-checked') && !i.querySelector('svg')))
  t.press(button())
  await t.sleep(200)
  t.check('the button closes its menu', !menu())

  await choose('Alphabetical')
  t.check('alphabetical, subcodes under their parent', shown() === 'Belonging,Money,Debt,Rent,Wellbeing', shown())
  await choose('Reverse Alphabetical')
  t.check('reverse alphabetical', shown() === 'Wellbeing,Money,Rent,Debt,Belonging', shown())
  await choose('Code Frequency')
  const top = rows().filter((r) => r.getAttribute('aria-level') === '1').map((r) => Number(r.lastElementChild.textContent) || 0)
  t.check('by frequency, highest first', top.length === 3 && top.every((n, i) => i === 0 || top[i - 1] >= n), top.join())
  t.check('the project itself is in that order', own() === shown(), own())

  const drag = async (from, to) => {
    const row = (n) => rows().find((r) => nameOf(r) === n)
    const dt = new DataTransfer()
    row(from).dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true, cancelable: true }))
    const target = row(to)
    const r = target.getBoundingClientRect()
    for (const type of ['dragenter', 'dragover', 'drop']) {
      target.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true, clientX: r.left + 40, clientY: r.top + 1 }))
      await t.sleep(100)
    }
  }
  await choose('Alphabetical')
  await t.sleep(700)
  await drag('Wellbeing', 'Belonging')
  t.check('a code can be dragged to a new place after sorting', shown() === 'Wellbeing,Belonging,Money,Debt,Rent', shown())
  await t.sleep(700)
  undo.getState().undo()
  await t.sleep(200)
  t.check('Undo takes back the drag', shown() === 'Belonging,Money,Debt,Rent,Wellbeing', shown())

  codeStore.getState().addCode('Aardvark', '#888888')
  await t.sleep(700)
  t.check('a new code goes last, not into order', shown() === 'Belonging,Money,Debt,Rent,Wellbeing,Aardvark', shown())
  await choose('Reverse Alphabetical')
  await t.sleep(700)
  undo.getState().undo()
  await t.sleep(200)
  t.check('Undo takes back a sort, in one step', shown() === 'Belonging,Money,Debt,Rent,Wellbeing,Aardvark', shown())
  await choose('Reverse Alphabetical')
  t.check('it saves', !!(await t.until(() => !project.getState().isDirty, 20000)))
}
