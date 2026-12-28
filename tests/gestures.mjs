import { boot } from './driver.mjs'
import assert from 'node:assert/strict'
const { page, browser, btn, drag, go, snap, getfile, errors } = await boot({ hasTouch: true })
const pad = page.locator('.pad canvas').first()
const doc = async () => {
  await page.waitForTimeout(700)
  return page.evaluate(async () => {
    const db = await new Promise((res, rej) => {
      const req = indexedDB.open('physink')
      req.onsuccess = () => res(req.result)
      req.onerror = rej
    })
    const docs = await new Promise((res, rej) => {
      const req = db.transaction('projects').objectStore('projects').getAll()
      req.onsuccess = () => res(req.result)
      req.onerror = rej
    })
    db.close()
    return docs.sort((a, b) => b.updated - a.updated)[0]
  })
}
try {
  await go()
  await btn('Explore without AI')
  await btn('New drawing')
  await pad.waitFor()
  await btn('Rectangle (R)')
  await drag([
    [300, 200],
    [540, 340],
  ])
  await btn('Select (V)')
  await drag([
    [404, 270],
    [404, 270],
  ])
  await snap('selected')
  await drag([
    [542, 342],
    [570, 360],
    [620, 400],
  ])
  const resized = (await doc()).marks[0]
  assert.ok(resized.w > 260 && resized.h > 160, 'resize ' + JSON.stringify(resized))
  await drag([
    [460, 173],
    [480, 174],
    [502, 190],
    [560, 200],
  ])
  const rotated = (await doc()).marks[0]
  assert.ok(Math.abs(rotated.rotation) > 3, 'rotation ' + JSON.stringify(rotated))
  await snap('rotated')
  await btn('Pencil (P)')
  const client = await page.context().newCDPSession(page)
  const rect = await pad.boundingBox()
  const at = (x, y) => ({ x: x + rect.x, y: y + rect.y })
  for (let i = 0; i < 19; i++)
    await client.send('Input.dispatchMouseEvent', {
      type: i === 0 ? 'mousePressed' : 'mouseMoved',
      button: 'left',
      buttons: 1,
      pointerType: 'pen',
      force: 0.7,
      clickCount: 1,
      ...at(160 + 10 * i, 360 + Math.sin(i / 2) * 18),
    })
  await client.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    button: 'left',
    pointerType: 'pen',
    ...at(340, 366),
  })
  assert.equal((await doc()).marks.length, 2)
  await page.setViewportSize({ width: 393, height: 852 })
  await page.waitForTimeout(350)
  const box = await pad.boundingBox()
  for (let i = 0; i < 15; i++) {
    await client.send('Input.dispatchTouchEvent', {
      type: i === 0 ? 'touchStart' : 'touchMove',
      touchPoints: [{ x: box.x + 80 + 14 * i, y: box.y + 150 + Math.cos(i * 0.5) * 20 }],
    })
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  assert.equal((await doc()).marks.length, 3)
  await snap('touch')
  await btn('Simulate view')
  await page.locator('dialog .build-layout').waitFor()
  await btn('Run experiment')
  await btn('Pause')
  await btn('Draw view')
  await pad.waitFor()
  await btn('Export')
  await getfile('Sketch · PNG', 'transformed.png')
  console.log(
    'PASS pointer resize, rotation, pen, mobile touch, simulate tab review and preserved drawing',
  )
  assert.deepEqual(errors, [])
} catch (e) {
  await snap('gestures-error')
  throw e
} finally {
  await browser.close()
}
