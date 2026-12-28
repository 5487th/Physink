import assert from 'node:assert/strict'
import { boot } from './driver.mjs'
import { readFileSync } from 'node:fs'
const { page, browser, btn, go, drag, snap, errors, getfile } = await boot({
  viewport: { width: 1460, height: 900 },
})
const q = (s) => page.locator(s)
// Use a real ClipboardEvent and an isolated DataTransfer. Windows clipboard
// contents are never inspected or replaced by this test.
const event = async (kind) =>
  page.evaluate((kind) => {
    const dt = kind === 'paste' ? window.selectionData : new DataTransfer()
    const e = new ClipboardEvent(kind, { bubbles: true, cancelable: true, clipboardData: dt })
    document.body.dispatchEvent(e)
    window.selectionData = dt
    return { handled: e.defaultPrevented, text: dt.getData('text/plain') }
  }, kind)
const read = async () => {
  await btn('Export')
  await getfile('Experiment · JSON', 'clipboard-lab.json')
  return JSON.parse(readFileSync('qa/clipboard-lab.json')).project
}
try {
  await go()
  await btn('Start drawing')
  await btn('Advanced')
  await btn('Circle (C)')
  await drag([
    [304, 128],
    [369, 193],
  ])
  await btn('Rectangle (R)')
  await drag([
    [540, 120],
    [615, 182],
  ])
  await btn('Select (V)')
  await page.keyboard.press('Control+a')
  await btn('Add rope')
  await page.keyboard.press('Control+a')
  const first = await event('copy')
  assert.equal(first.handled, true)
  assert.match(first.text, /^Physink selection · [a-f0-9-]{36}$/)
  assert.ok((await event('paste')).handled)
  const after = await read()
  assert.equal(after.assembly.parts.length, 4)
  assert.equal(after.assembly.links.length, 2)
  assert.equal(after.marks.length, 4)
  assert.equal(after.assembly.links[1].b !== after.assembly.links[0].b, true)
  await snap('clipboard-lab')
  await btn('Undo')
  assert.equal((await read()).assembly.parts.length, 2)
  await btn('Redo')
  await page.keyboard.press('Control+a')
  assert.ok((await event('cut')).handled)
  assert.equal((await read()).marks.length, 0)
  assert.ok((await event('paste')).handled)
  const cut = await read()
  assert.equal(cut.assembly.parts.length, 4)
  assert.equal(cut.assembly.links.length, 2)
  await btn('New drawing')
  assert.ok((await event('paste')).handled)
  const next = await read()
  assert.notEqual(cut.id, next.id)
  assert.equal(next.assembly.parts.length, 4)
  assert.equal(next.assembly.links.length, 2)
  await btn('Live sandbox')
  await page.waitForTimeout(150)
  await btn('Pause')
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Control+d')
  assert.equal((await read()).assembly.parts.length, 8)
  await btn('Undo')
  assert.equal((await read()).assembly.parts.length, 4)
  await snap('clipboard-live')
  assert.deepEqual(errors, [])
  console.log(
    'PASS isolated copy, cut, paste across experiments, linked groups, live duplicate and atomic undo',
  )
} catch (err) {
  await snap('clipboard-error')
  throw err
} finally {
  await browser.close()
}
