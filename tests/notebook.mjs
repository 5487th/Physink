import assert from 'node:assert/strict'
import { resultOf, boot } from './driver.mjs'
const { page, browser, go, btn, drag, oval, snap, getfile, errors } = await boot()
try {
  await go()
  await btn('Explore without AI')
  await btn('Theme')
  await btn('New drawing')
  await page.locator('canvas').first().waitFor()
  await page.locator('.name').fill('Notebook · hillside')
  await page.locator('.name').blur()
  await drag(
    [
      [209, 168],
      [208, 223],
      [214, 352],
      [210, 462],
      [353, 465],
      [490, 463],
      [705, 460],
      [604, 400],
      [450, 306],
      [288, 208],
      [214, 169],
    ],
    true,
  )
  await oval(353, 202, 41)
  await drag(
    [
      [354, 200],
      [356, 317],
      [341, 297],
      [356, 318],
      [372, 297],
    ],
    true,
  )
  await drag(
    [
      [621, 412],
      [609, 430],
      [606, 459],
    ],
    true,
  )
  for (const stroke of [
    [
      [447, 176],
      [427, 177],
      [425, 193],
      [438, 191],
      [446, 195],
      [445, 207],
      [434, 214],
      [421, 209],
    ],
    [
      [463, 175],
      [461, 213],
    ],
    [
      [478, 185],
      [462, 199],
      [479, 211],
    ],
    [
      [502, 190],
      [496, 185],
      [486, 189],
      [483, 202],
      [487, 209],
      [495, 206],
      [502, 186],
      [499, 216],
      [492, 224],
      [481, 218],
    ],
    [
      [526, 408],
      [537, 405],
      [545, 409],
      [542, 419],
      [531, 425],
      [544, 423],
      [547, 431],
      [541, 442],
      [526, 443],
      [521, 437],
    ],
    [
      [570, 404],
      [561, 407],
      [556, 421],
      [557, 437],
      [562, 443],
      [570, 440],
      [576, 427],
      [576, 410],
      [571, 404],
    ],
    [
      [591, 403],
      [588, 408],
      [593, 413],
      [599, 410],
      [598, 403],
      [591, 403],
    ],
  ])
    await drag(stroke)
  await btn('Export')
  await getfile('Sketch · PNG', 'notebook.png')
  await btn('Export')
  await getfile('Experiment · JSON', 'notebook.json')
  await btn('Settings')
  await btn('Local AI')
  await btn('Connect')
  await page.locator('dialog').waitFor({ state: 'hidden', timeout: 125000 })
  await btn('New drawing')
  await page.locator('.pad input[type=file]').setInputFiles('qa/notebook.png')
  await page.waitForTimeout(500)
  await snap('handwritten')
  const result = page.waitForResponse((r) => r.url().endsWith('/api/interpret'), { timeout: 130000 })
  await btn('Simulate')
  const raw = await resultOf(result)
  await page.locator('.build-layout').waitFor()
  console.log(
    'handwriting',
    raw,
    'review',
    await page.locator('.body-key').textContent(),
    await page.locator('.build-layout input[type=number]').evaluateAll((els) => els.map((e) => e.value)),
  )
  await snap('handwriting-review')
  assert.ok((await page.locator('.body-key').textContent()).includes('Ramp'))
  assert.equal(+(await page.getByLabel('Mass', { exact: true }).inputValue()), 5)
  assert.deepEqual(errors, [])
} finally {
  await page
    .evaluate(() =>
      fetch('/api/disconnect', {
        method: 'POST',
        headers: { 'Content-type': 'application/json' },
        body: '{}',
      }),
    )
    .catch(() => {})
  await browser.close()
}
