// The Codes pane's sort button: a menu of orders that changes how the codes
// are listed, never the project's own order, and survives a drag.

async function spec(t) {
  const codeStore = (await t.module('stores/code-store')).useCodeStore
  const project = (await t.module('stores/project-store')).useProjectStore
  const panel = document.querySelector('[data-spotlight="code-browser"]')
  const button = () => panel.querySelector('.panel-header-sort')
  const menu = () => document.querySelector('.context-menu')
  const rows = () => [...panel.querySelectorAll('[role="treeitem"]')]
  const nameOf = (row) => row.querySelector('.color-pip').parentElement.nextElementSibling.textContent
  const shown = () => rows().map(nameOf).join()
  const saved = () => JSON.stringify(codeStore.getState().codes)
  const choose = async (label) => {
    t.press(button())
    const item = await t.until(() => [...document.querySelectorAll('.context-menu-item')].find((i) => i.textContent === label), 3000)
    if (!item) return t.check(`the menu has ${label}`, false)
    t.press(item)
    await t.sleep(200)
    return true
  }

  const original = saved()
  const manual = shown()
  const dirty = project.getState().isDirty
  t.check('codes start in the project\'s order', manual === 'Money,Debt,Rent,Wellbeing,Belonging', manual)

  t.press(button())
  await t.until(menu, 3000)
  const items = [...menu().querySelectorAll('[role="menuitemradio"]')]
  t.check('the menu lists four orders, Manual Order ticked', items.map((i) => i.textContent).join() === 'Manual Order,Alphabetical,Reverse Alphabetical,Code Frequency' && items.map((i) => i.getAttribute('aria-checked')).join() === 'true,false,false,false')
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
  t.check('sorting leaves the project unchanged', saved() === original && project.getState().isDirty === dirty)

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
  await drag('Wellbeing', 'Belonging')
  t.check('dropping a code beside its sibling while sorted changes nothing', saved() === original)
  await drag('Debt', 'Belonging')
  t.check('dropping a subcode beside a top-level code moves it to the top level', shown() === 'Belonging,Debt,Money,Rent,Wellbeing' && codeStore.getState().codes.length === 4, shown())

  await choose('Manual Order')
  t.check('Manual Order brings the project\'s order back', shown() === 'Money,Rent,Wellbeing,Debt,Belonging', shown())
}
