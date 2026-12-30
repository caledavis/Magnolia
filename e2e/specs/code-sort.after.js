// code-sort.js's project, reopened: its codes are in the order last chosen.
async function spec(t) {
  const codes = (await t.module('stores/code-store')).useCodeStore
  await t.until(() => codes.getState().codes.length > 0, 10000)
  const names = codes.getState().flatCodes().map((c) => c.name).join()
  t.check('the sorted order is saved', names === 'Wellbeing,Money,Rent,Debt,Belonging,Aardvark', names)
}
