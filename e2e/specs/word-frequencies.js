// Word Frequencies as a table (a column for each document), a bar chart or a word cloud. In the charts, choose a
// document, and see its own most frequent words.

async function spec(t) {
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const tabs = (await t.module('stores/analysis-tabs-store')).useAnalysisTabsStore
  const queries = (await t.module('stores/query-store')).useQueryStore
  const { emptyDocumentFilter } = await t.module('utils/document-graph')
  const tabIds = await t.module('utils/tab-ids')
  const button = (label) => [...document.querySelectorAll('.segmented button')].filter(t.visible).find((b) => b.textContent === label)
  const listed = () => [...document.querySelectorAll('.frequency-chart-option')].filter(t.visible)
  const table = () => [...document.querySelectorAll('table')].filter(t.visible).pop()
  const bars = () => [...document.querySelectorAll('.frequency-chart-item')].filter((g) => g.getBoundingClientRect().width > 0)
  const barWords = () => bars().map((g) => [g.querySelector('text').textContent, Number(g.querySelectorAll('text')[1].textContent)])
  const cloud = () => [...document.querySelectorAll('svg[role="group"] text')].filter((x) => x.getBoundingClientRect().width > 0)
  const open = async (id, config) => {
    const tabId = tabIds.makeAnalysisTabId('word-frequencies', id)
    tabs.getState().add(tabId, { toolType: 'word-frequencies', title: 'Word Frequencies', config, poppedOut: false })
    docs.getState().openToolTab(tabId)
    await t.until(() => button('Word Cloud'), 10000)
    await t.sleep(300)
  }
  const results = async (act) => {
    queries.getState().clearQuery()
    await t.sleep(50)
    act()
    return (await t.until(() => { const s = queries.getState(); return s.isActive && !s.isLoading }, 30000)) ? queries.getState().results : null
  }

  const interviews = docs.getState().sources.filter((d) => /^Interview/.test(d.name))
  await open('plain', { docFilter: { ...emptyDocumentFilter(), sourceGuids: interviews.map((d) => d.guid) } })
  t.check('it starts with the table', button('Table').getAttribute('aria-checked') === 'true' && !!table() && listed().length === 0)
  const rows = () => [...table().querySelectorAll('tbody tr')].map((r) => [...r.children].map((c) => c.textContent))
  const read = rows()
  t.check('with a column for each document, after All', read.length > 5 && read[0].length === interviews.length + 2)
  t.check('whose counts add up to All\'s', read.every((r) => r.slice(2).reduce((a, b) => a + Number(b), 0) === Number(r[1])), read[0].join())
  t.check('most frequent first', read.every((r, i) => i === 0 || Number(r[1]) <= Number(read[i - 1][1])))

  // Bars, drawn though the tool opened on the table.
  t.press(button('Bar Chart'))
  await t.until(() => bars().length > 0, 5000)
  t.check('the bars are the table\'s words, longest first', barWords().map((w) => w.join()).join(' ') === read.map((r) => `${r[0]},${r[1]}`).join(' '), barWords().slice(0, 3).join(' '))
  const long = bars().map((g) => g.querySelector('.mark').width.baseVal.value)
  t.check('to scale', long.every((l, i) => Math.abs(l / long[0] - read[i][1] / read[0][1]) < 0.03))
  t.check('All, then the documents, are listed', listed().length === interviews.length + 1 && listed()[0].textContent === 'All' && listed()[0].getAttribute('aria-selected') === 'true')
  t.press(listed()[1])
  await t.sleep(150)
  const own = barWords()
  const inTable = new Map(read.map((r) => [r[0], Number(r[2])]))
  t.check('a document has its own most frequent words', own.length > 3 && own.every(([, n], i) => n > 0 && (i === 0 || n <= own[i - 1][1])) && own.every(([w, n]) => !inTable.has(w) || inTable.get(w) === n) && own.some(([w], i) => w !== read[i]?.[0]), own.slice(0, 5).join(' '))
  const found = await results(() => bars()[0].dispatchEvent(new MouseEvent('click', { bubbles: true })))
  const guid = interviews.find((d) => d.name === listed()[1].textContent).guid
  t.check('clicking a bar finds the word in that document', found?.length === own[0][1] && found.every((r) => r.sourceGuid === guid), `${found?.length} for ${own[0]}`)

  // The cloud: the same words, none of them overlapping or left out.
  t.press(button('Word Cloud'))
  await t.until(() => cloud().length > 0, 5000)
  const shown = cloud().map((x) => x.lastChild.textContent)
  t.check('the cloud has every one of its words', shown.join() === own.map(([w]) => w).join(), `${shown.length} of ${own.length}`)
  const box = cloud()[0].closest('svg').getBoundingClientRect()
  const out = cloud().filter((x) => { const r = x.getBoundingClientRect(); return r.left < box.left - 1 || r.right > box.right + 1 })
  t.check('all in sight', out.length === 0 && cloud()[0].getBoundingClientRect().height > cloud()[shown.length - 1].getBoundingClientRect().height, out.map((x) => x.textContent).join())
  const inCloud = await results(() => cloud()[0].dispatchEvent(new MouseEvent('click', { bubbles: true })))
  t.check('and clicking one finds it there', inCloud?.length === own[0][1] && inCloud.every((r) => r.sourceGuid === guid))

  await open('saved', { docFilter: emptyDocumentFilter(), view: 'cloud', wordCount: 200 })
  await t.until(() => cloud().length > 0, 5000)
  t.check('one saved as a cloud opens as one', button('Word Cloud').getAttribute('aria-checked') === 'true' && cloud().length > 100, `${cloud().length}`)

  // Count only these words: a stop word asked for is counted, and Leave out these words is greyed out.
  t.press(button('Table'))
  await t.until(() => table(), 5000)
  const wordsBox = (label) => [...document.querySelectorAll(`textarea[aria-label="${label}"]`)].find(t.visible)
  const only = (words) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(wordsBox('Count only these words'), words)
    wordsBox('Count only these words').dispatchEvent(new Event('input', { bubbles: true }))
  }
  const picker = () => wordsBox('Leave out these words').parentElement.querySelector('select')
  t.check('Leave out these words is in use', !wordsBox('Leave out these words').disabled && !picker().disabled)
  only('the, students')
  await t.until(() => rows().length === 2, 5000)
  t.check('only the words asked for are counted, stop words too', rows().map((r) => r[0]).sort().join() === 'students,the', rows().map((r) => r[0]).join())
  t.check('and Leave out these words is greyed out', wordsBox('Leave out these words').disabled && picker().disabled)
  only('')
  await t.until(() => rows().length > 2, 5000)
  t.check('until there are none', !wordsBox('Leave out these words').disabled && !rows().some((r) => r[0] === 'the'))
}
