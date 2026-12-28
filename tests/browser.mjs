import { boot, origin } from './driver.mjs'
import { assertLabOnly } from './assistantFixture.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const { page, browser, go, btn, snap, drag, getfile, label, roughRamp, errors } = await boot()
const dialog = page.locator('dialog')
const tool = async (k) => page.keyboard.press(k)
const canvas = page.locator('.pad canvas').first()
const file = page.locator('.pad input[type=file]')
const status = async () =>
  page.waitForFunction(() => document.querySelector('nav .save')?.innerText.includes('Saved'))
const read = async () =>
  page.evaluate(async () => {
    const db = await new Promise((res, rej) => {
      const req = indexedDB.open('physink')
      req.onsuccess = () => res(req.result)
      req.onerror = rej
    })
    const projects = await new Promise((res, rej) => {
      const req = db.transaction('projects').objectStore('projects').getAll()
      req.onsuccess = () => res(req.result)
      req.onerror = rej
    })
    db.close()
    return projects.sort((a, b) => b.updated - a.updated)[0]
  })
const current = async () => {
  await page.waitForTimeout(720)
  await status()
  return read()
}
const assertMarks = async (n) => assert.equal((await current()).marks.length, n)
const check = (m) => console.log('PASS', m)
try {
  await go()
  assert.equal(await page.locator('h2').textContent(), 'Choose your AI engine')
  await btn('Explore without AI')
  await btn('New drawing')
  await canvas.waitFor()
  await page.locator('.name').fill('Notebook lab')
  await page.locator('.name').blur()
  await roughRamp()
  await assertMarks(6)
  await btn('Undo')
  await assertMarks(5)
  await btn('Redo')
  await assertMarks(6)
  await btn('Brush style')
  await page.locator('.stylepop .swatch').nth(2).click()
  await page.locator('.stylepop input').focus()
  await tool('ArrowRight')
  await btn('Brush style')
  await btn('Snap to grid')
  for (const [key, i] of ['l', 'r', 'c', 'g', 'a', 's', 'o'].map((v, i) => [v, i])) {
    await tool(key)
    await drag([
      [150 + 110 * i, 80],
      [220 + 110 * i, 140],
    ])
  }
  await assertMarks(13)
  assert.equal((await read()).marks.at(-1).color, '#41d6c4')
  await btn('Snap to grid')
  await tool('v')
  await drag([
    [294, 108],
    [298, 110],
    [313, 133],
    [321, 145],
  ])
  const moved = await current()
  assert.ok(moved.marks[7].y > 80)
  await btn('Duplicate')
  await assertMarks(14)
  await tool('Delete')
  await assertMarks(13)
  await btn('Zoom in')
  await btn('Zoom out')
  await btn('Fit drawing')
  await tool('h')
  await drag([
    [270, 310],
    [315, 355],
  ])
  await btn('Fit drawing')
  await snap('all-tools')
  await btn('Clear canvas')
  await btn('Clear canvas', dialog)
  await assertMarks(0)
  await tool('Control+z')
  await assertMarks(13)
  await tool('Control+y')
  await assertMarks(0)
  check(
    'freehand, labels, undo/redo, shapes, select, drag, delete, duplicate, style, pan, zoom, snap, clear',
  )
  await tool('r')
  await drag([
    [250, 180],
    [450, 360],
  ])
  await tool('e')
  await drag([
    [340, 200],
    [342, 230],
  ])
  await assertMarks(0)
  await tool('p')
  await roughRamp()
  await btn('Export')
  await getfile('Sketch · PNG', 'upload.png')
  assert.ok(readFileSync('qa/upload.png').length > 10000)
  await file.setInputFiles('qa/upload.png')
  await assertMarks(7)
  await btn('Undo')
  for (const op of ['paste', 'drop']) {
    await page.evaluate(
      async ({ op, bytes }) => {
        const blob = Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))
        const dt = new DataTransfer()
        dt.items.add(new File([blob], 'test.png', { type: 'image/png' }))
        if (op === 'paste')
          window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }))
        else
          document
            .querySelector('.pad')
            .dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true }))
      },
      { op, bytes: readFileSync('qa/upload.png').toString('base64') },
    )
    await assertMarks(7)
    await btn('Undo')
  }
  check('eraser, drawing PNG, image upload, drop and paste')
  await btn('Simulate')
  await btn('Textbook model')
  assert.equal(await dialog.locator('.model-select').inputValue(), 'ramp')
  assert.equal(await dialog.getByLabel('Mass', { exact: true }).inputValue(), '5')
  await btn('Rolling ball')
  await btn('Run experiment')
  await btn('Pause')
  await btn('Restart')
  await btn('Step')
  assert.equal(
    parseFloat(await page.locator('.playback code').innerText()),
    Number((1 / 120).toFixed(3)),
  )
  await page.getByLabel('Speed', { exact: true }).selectOption('2')
  await btn('Play')
  await page.waitForTimeout(260)
  await btn('Pause')
  await page.getByLabel('Time', { exact: true }).focus()
  await tool('ArrowRight')
  await btn('Split view')
  await canvas.waitFor()
  await snap('split-tested')
  await btn('Export')
  await getfile('Simulation · PNG', 'both.png')
  await btn('Simulate view')
  await btn('Overlays')
  for (const box of await dialog.getByRole('checkbox').all()) {
    await box.click()
    await box.click()
  }
  await btn('Close', dialog)
  await btn('Hide inspector')
  await btn('Show inspector')
  await btn('Fullscreen')
  await page.waitForTimeout(300)
  await btn('Fullscreen')
  await page.locator('summary').first().click()
  await page.locator('summary').last().click()
  await btn('Equations')
  await page.locator('.katex').first().waitFor()
  await assertLabOnly(page)
  await btn('Settings')
  await btn('Close', dialog)
  await btn('Properties')
  await page.locator('.world select').selectOption('Mars')
  assert.equal((await current()).p.g, 3.71)
  await page.locator('.world select').selectOption('Custom')
  await page.locator('.world input[type=number]').fill('7.2')
  assert.equal((await current()).p.g, 7.2)
  await btn('What if?')
  await page.locator('.stats').waitFor()
  assert.equal(await page.locator('.stats tbody tr').count(), 5)
  await btn('A · Original')
  await btn('B · Variant')
  await btn('Export')
  await getfile('Measurements B · CSV', 'variant.csv')
  await btn('What if?')
  await btn('Export')
  await getfile('Simulation · PNG', 'simulation.png')
  assert.ok(readFileSync('qa/simulation.png').length > 15000)
  await btn('Export')
  await getfile('Experiment · JSON', 'project.json')
  const json = JSON.parse(readFileSync('qa/project.json', 'utf8'))
  assert.equal(json.project.marks.length, 6)
  assert.equal(json.project.p.g, 7.2)
  assert.ok(!/apiKey|authorization|credential|token|password/i.test(JSON.stringify(json)))
  check('review, rolling, playback, overlays, fullscreen, panels, environment, What If, exports')
  await btn('Examples')
  await dialog.locator('.sample').first().waitFor()
  assert.equal(await dialog.locator('.sample').count(), 12)
  await btn('Saved', dialog)
  const row = dialog.locator('.savedrow').filter({ hasText: 'Notebook lab' }).first()
  await btn('Duplicate', row)
  await dialog.locator('.savedrow').filter({ hasText: 'Notebook lab · 2' }).waitFor()
  await btn('Rename', dialog.locator('.savedrow').first())
  await dialog.locator('.savedrow input').fill('Renamed')
  await btn('Save', dialog)
  await btn('Delete', dialog.locator('.savedrow').filter({ hasText: 'Renamed' }))
  await btn('Delete', dialog.locator('.savedrow').filter({ hasText: 'Renamed' }))
  await btn('Open', row)
  await btn('Draw view')
  await canvas.waitFor()
  assert.equal((await current()).marks.length, 6)
  await btn('Examples')
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"invalid":1}'),
  })
  await dialog.locator('.error').waitFor()
  await dialog.locator('input[type=file]').setInputFiles('qa/project.json')
  await dialog.waitFor({ state: 'hidden' })
  await page.waitForTimeout(800)
  assert.notEqual((await current()).id, json.project.id)
  check('library save, reopen, duplicate, rename, delete, valid/invalid import')
  for (let i = 0; i < 12; i++) {
    await btn('Examples')
    await dialog.locator('.sample').nth(i).click()
    await page.locator('.simulation').waitFor()
    await btn('Play')
    await page.waitForTimeout(110)
    await btn('Pause')
    await btn('Equations')
    await page.locator('.katex').first().waitFor()
    await snap('model' + i)
    await btn('Properties')
    if (i === 6) {
      await btn('Graphs')
      await page.locator('.graphs select').waitFor()
      for (const opt of await page.locator('.graphs select option').all())
        await page.locator('.graphs select').selectOption(await opt.getAttribute('value'))
      await page.locator('.graphs .checkrow').first().click()
      await page.locator('.graphs .checkrow').first().click()
      await page.locator('.grip').focus()
      await tool('ArrowUp')
      await getfile('CSV', 'data.csv')
      assert.ok(readFileSync('qa/data.csv', 'utf8').split('\n').length > 1000)
      await btn('Graphs')
    }
  }
  check('all twelve experiments, KaTeX, every graph mode, graph resize and multi-body CSV')
  await btn('Settings')
  await page.locator('dialog .toggle').click()
  await btn('Keyboard shortcuts')
  await btn('Close', dialog)
  await btn('Language')
  assert.equal(await page.locator('html').getAttribute('lang'), 'am')
  await page.locator('.navprefs button').first().click()
  await btn('Theme')
  await btn('Theme')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.context().setOffline(true)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await btn('Explore without AI')
  await btn('Examples')
  await btn('Saved', dialog)
  await btn('Open', row)
  await btn('Draw view')
  await canvas.waitFor()
  await btn('Simulate')
  await btn('Textbook model')
  await dialog.locator('.review').waitFor()
  await btn('Run experiment')
  await btn('Pause')
  await page.context().setOffline(false)
  check('offline reload, offline sketch and saved work, shortcuts, language, theme, low bandwidth')
  assert.deepEqual(errors, [])
  const bad = await fetch(origin + '/api/connect', {
    method: 'POST',
    headers: { origin: 'https://example.org', 'Content-Type': 'application/json' },
    body: '{}',
  })
  assert.equal(bad.status, 403)
  assert.equal((await fetch(origin + '/models/Qwen3.5-2B-Q4_K_M.gguf')).status, 404)
  check('origin restriction, model files inaccessible, no console errors, no remote requests')
} catch (e) {
  await snap('failure')
  throw e
} finally {
  await browser.close()
}
