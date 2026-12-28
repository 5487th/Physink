import { boot } from './driver.mjs'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const { page, go, btn, browser, snap, errors, getfile } = await boot({
  viewport: { width: 1366, height: 840 },
  reducedMotion: 'no-preference',
})
const dialog = page.locator('dialog')
const cards = dialog.locator('.sample')
const captionCheck = async () => {
  const issues = await page
    .locator('.simulation .board')
    .first()
    .evaluate((board) => {
      const text = [...board.querySelectorAll('[data-caption]')].map((t) => ({
        label: t.textContent,
        box: t.getBoundingClientRect(),
      }))
      const hits = []
      for (const l of board.querySelectorAll('[data-vectors] line')) {
        for (let i = 1; i <= 40; i++) {
          const p = l.getPointAtLength((l.getTotalLength() * i) / 40).matrixTransform(l.getScreenCTM())
          for (const { box, label } of text)
            if (p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom)
              hits.push(label)
        }
      }
      return hits
    })
  assert.deepEqual(issues, [])
}
const ready = async () => page.locator('.simulation .readouts').first().waitFor({ timeout: 20000 })
const fit = async () => {
  await page.evaluate(() => document.fonts.ready)
  const errors = await dialog
    .locator('main,.samples,.sample,.seg,.library-tabs,.lab-intro,.btn')
    .evaluateAll((nodes) =>
      nodes
        .filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 3)
        .map((n) => [n.className, n.clientWidth, n.scrollWidth]),
    )
  assert.deepEqual(errors, [])
}
try {
  await go()
  await btn('Start drawing')
  const names = ['Float or sink?', 'Two ropes, one load', 'Which settles first?']
  for (const [i, name] of names.entries()) {
    await btn('Examples')
    await btn('Labs', dialog)
    await cards.first().waitFor()
    assert.equal(await cards.count(), 3)
    await fit()
    if (i === 0) {
      await snap('labs')
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        dialog.getByRole('link', { name: 'Lab sheet · PDF' }).click(),
      ])
      const pdf = readFileSync(await download.path())
      assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
      assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length, 3)
      assert.ok(pdf.equals(readFileSync('docs/Physink-Classroom.pdf')))
      await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, {
        timeout: 20000,
      })
      await page.context().setOffline(true)
      const status = await dialog.locator('.lab-intro a').evaluate(async (link) => {
        const response = await fetch(link.href)
        return [response.ok, (await response.arrayBuffer()).byteLength]
      })
      assert.deepEqual(status, [true, pdf.byteLength])
      await page.context().setOffline(false)
    }
    const card = cards.filter({ hasText: name })
    const body = card.locator('[data-body]').first()
    const start = await body.getAttribute('transform')
    await card.hover()
    await page.waitForFunction(
      ([i, s]) =>
        document
          .querySelectorAll('dialog .sample')
          [i].querySelector('[data-body]')
          .getAttribute('transform') !== s,
      [i, start],
      { timeout: 15000 },
    )
    if (i === 0) await snap('lab-preview')
    await card.click()
    await ready()
    await btn('Play')
    await page.waitForTimeout(865)
    await btn('Pause')
    await btn('Equations')
    await page.locator('.equations').waitFor()
    assert.equal(await page.locator('.katex-error').count(), 0)
    const at = (await page.locator('.equations code').first().innerText()).split(' ')[0]
    assert.ok((await page.locator('.playback code').first().innerText()).startsWith(at))
    const lesson = await page.locator('.equations').innerText()
    if (i === 0) assert.match(lesson, /fully submerged/)
    if (i === 1) assert.match(lesson, /largest tension/)
    if (i === 2) assert.match(lesson, /spring deformation/)
    await captionCheck()
    await snap('lab-' + i)
    await btn('Properties')
    await btn('Live sandbox')
    await page.waitForTimeout(350)
    await btn('Pause')
    const forTime = async (dt) => {
      const t = parseFloat(await page.locator('.playback code').first().innerText())
      await btn('Play')
      await page.waitForFunction(
        (end) => parseFloat(document.querySelector('.playback code').innerText) > end,
        t + dt,
      )
      await btn('Pause')
    }
    if (i === 0) {
      await forTime(0.55)
      const metal = page.locator('.simulation [data-body=metal]')
      await metal.press('Enter')
      const density = page.getByLabel('Density', { exact: true }).first()
      assert.equal(await density.inputValue(), '2700')
      const start = (await metal.boundingBox()).y
      await density.fill('500')
      await density.press('Enter')
      await forTime(1.1)
      assert.ok((await metal.boundingBox()).y < start - 40, 'less dense block rises from the bottom')
      await captionCheck()
      await snap('labs-density')
      await btn('Undo')
      assert.equal(await density.inputValue(), '2700')
    } else if (i === 1) {
      await page.locator('.simulation [data-link="support-0"]').press('Enter')
      await btn('Cut rope')
      await page.locator('.simulation [data-link="support-0"][data-cut]').waitFor()
      await forTime(0.95)
      await snap('labs-swing')
      await btn('Reconnect')
      await page.locator('.simulation [data-link="support-0"]:not([data-cut])').waitFor()
    } else {
      await btn('Graphs')
      await page.locator('.graphs select').first().selectOption('y')
      await forTime(2)
      await page.locator('.graphs .recharts-line-curve').nth(1).waitFor()
      await captionCheck()
      await snap('labs-height')
      await btn('Graphs')
    }
    await btn('Exit live sandbox')
    await ready()
    await btn('Export')
    await getfile('Experiment · JSON', 'lab-' + i + '.json')
    const saved = JSON.parse(readFileSync('qa/lab-' + i + '.json')).project
    assert.equal(saved.name, name)
    assert.equal(saved.assembly.parts.length, i === 1 ? 1 : 2)
    if (i === 0) assert.ok(saved.assembly.waters[0].tank)
    else assert.equal(saved.assembly.links[0].type, i === 1 ? 'rope' : 'spring')
    await page.keyboard.press('Control+s')
    await page.waitForFunction(() => document.querySelector('nav .save')?.innerText.includes('Saved'))
  }
  await btn('Examples')
  await btn('Saved', dialog)
  await btn('Open', dialog.locator('.savedrow').filter({ hasText: names[0] }).first())
  await ready()
  await page.locator('.simulation [data-body=wood]').first().waitFor()
  await btn('Language')
  await btn('ምሳሌዎች')
  await btn('ላብ', dialog)
  assert.match(await cards.nth(1).innerText(), /ሸክም/)
  for (const width of [912, 599, 375, 320]) {
    await page.setViewportSize({ width, height: 720 })
    await page.waitForTimeout(250)
    await fit()
  }
  await snap('labs-phone')
  assert.deepEqual(errors, [])
  console.log(
    'PASS three bilingual dynamic lab previews, launch, equations, play, Live, JSON, reopen and widths through 320px',
  )
} catch (error) {
  await snap('labs-test-error')
  throw error
} finally {
  await browser.close()
}
