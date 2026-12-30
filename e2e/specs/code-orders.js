// Code Orders: its stripes, with and without the uncoded segments, and the
// same stripes in a report.

async function spec(t) {
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const codes = (await t.module('stores/code-store')).useCodeStore
  const tabs = (await t.module('stores/analysis-tabs-store')).useAnalysisTabsStore
  const project = (await t.module('stores/project-store')).useProjectStore
  const { emptyDocumentFilter } = await t.module('utils/document-graph')
  const tabIds = await t.module('utils/tab-ids')
  const analysis = { guid: 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa', toolType: 'code-orders', name: 'Orders', config: { codeGuids: codes.getState().flatCodes().map((c) => c.guid), docFilter: emptyDocumentFilter() } }
  project.getState().setSavedAnalyses([...project.getState().savedAnalyses, analysis])
  const open = (type, id, title, extra) => {
    const tab = tabIds.makeAnalysisTabId(type, id)
    tabs.getState().add(tab, { toolType: type, title, poppedOut: false, ...extra })
    docs.getState().openToolTab(tab)
  }
  const tick = () => [...document.querySelectorAll('label')].filter((l) => t.visible(l) && l.textContent === 'Exclude Uncoded Segments').pop()?.querySelector('input')
  const num = (r, a) => parseFloat(r.getAttribute(a))
  // Each stripe's segments, from 0 to 1, by the stripe they lie on.
  const stripes = (rects) => {
    const out = []
    for (const r of rects) {
      if (!r.hasAttribute('stroke')) out[out.length - 1].segments.push([(num(r, 'x') - out[out.length - 1].x) / 600, num(r, 'width') / 600])
      else out.push({ x: num(r, 'x'), segments: [] })
    }
    return out.map((o) => o.segments)
  }
  const inTool = () => stripes([...document.querySelectorAll('svg')].filter((s) => t.visible(s) && s.getAttribute('width') >= 700).pop().querySelectorAll('rect'))
  const inReport = () => stripes(document.querySelectorAll('.rp-body .report-orders rect'))
  const covered = (segments) => { let [end, sum] = [0, 0]; for (const [x, w] of segments) { sum += Math.max(0, x + w - Math.max(end, x)); end = Math.max(end, x + w) } return { sum, end } }
  const same = (a, b) => a.length === b.length && a.every((s, i) => s.length === b[i].length && s.every((v, j) => Math.abs(v[0] - b[i][j][0]) < 0.001 && Math.abs(v[1] - b[i][j][1]) < 0.001))

  open('code-orders', 'orders', 'Orders', { savedAnalysisGuid: analysis.guid })
  await t.until(() => tick(), 10000)
  await t.sleep(300)
  const before = inTool()
  t.check('it starts with the uncoded segments', !tick().checked && before.some((s) => s.length > 1 && covered(s).sum < 0.9), `${before.length} rows`)
  tick().click()
  await t.sleep(200)
  const after = inTool()
  // (Hairlines apart, and those too short to see are drawn a pixel wide.)
  const short = after.filter((s) => s.length > 0 && (covered(s).end < 0.99 || covered(s).sum < 1 - (s.length + 1) / 600))
  t.check('without them, the coded ones fill each stripe', short.length === 0 && after.some((s) => s.length > 1), short.map((s) => JSON.stringify(covered(s))).join())
  t.check('in the same order', after.every((s, i) => s.length === before[i].length && s.every(([x], j) => j === 0 || x >= s[j - 1][0] - 0.001)))

  const items = [{ id: 'a', kind: 'analysis', refGuid: analysis.guid, toolType: 'code-orders', options: {} }]
  open('reports', 'orders', 'Report', { config: { items } })
  await t.until(() => document.querySelector('.rp-body .report-orders svg'), 15000)
  t.check('a report draws the tool\'s stripes', same(inReport(), before), `${inReport().length} rows, ${before.length} in the tool`)
  t.check('with a key to the codes', document.querySelectorAll('.rp-body .co-chip').length === analysis.config.codeGuids.length)
  tick().click()
  t.check('and can leave out the uncoded segments', !!(await t.until(() => same(inReport(), after), 8000)))
}
