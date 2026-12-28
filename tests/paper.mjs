// Development-only optical tests. The paper, erratic pen paths and shadows
// are synthetic and created entirely in memory. No personal images are used.
import assert from 'node:assert/strict'
import { boot } from './driver.mjs'
import { photoOutlines } from '../src/photo.ts'
const direct = process.argv.includes('--raw')
const { page, go, btn, browser, errors, snap } = await boot({ viewport: { width: 1366, height: 820 } })
try {
  if (!direct) {
    await go()
    await btn('Explore without AI')
  }
  for (const mode of ['notebook', 'boxes', 'transparent', 'white-chalk']) {
    if (!direct) await btn('New drawing')
    const input = page.locator('.pad input[type=file]')
    if (!direct) await input.waitFor({ state: 'attached' })
    const data = await page.evaluate((mode) => {
      const c = document.createElement('canvas'),
        w = (c.width = 1100),
        h = (c.height = 760)
      const ctx = c.getContext('2d')
      const chalk = mode === 'white-chalk'
      if (mode !== 'transparent') {
        const light = ctx.createLinearGradient(0, 0, w, h)
        light.addColorStop(0, chalk ? '#202f3c' : '#a9a9a1')
        light.addColorStop(0.62, chalk ? '#324744' : '#fffdeb')
        light.addColorStop(1, chalk ? '#182028' : '#c9c9b9')
        ctx.fillStyle = light
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = chalk ? '#ffffff12' : '#618ec83b'
        for (let y = 23; y < h; y += 42) ctx.fillRect(0, y, w, 1.5)
      }
      ctx.translate(23, -12)
      ctx.rotate(0.047)
      ctx.scale(1, 0.955)
      ctx.strokeStyle = chalk ? '#f2f1df' : mode === 'transparent' ? '#111111' : '#283863'
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      function line(...pts) {
        ctx.beginPath()
        ctx.moveTo(...pts[0])
        for (let i = 1; i < pts.length; i++) {
          const [x, y] = pts[i - 1],
            [u, v] = pts[i]
          const count = Math.max(1, Math.floor(Math.hypot(u - x, v - y) / 9))
          for (let j = 1; j <= count; j++)
            ctx.lineTo(
              x + ((u - x) * j) / count + 1.4 * Math.sin(j * 0.21 + i),
              y + ((v - y) * j) / count + 1.1 * Math.cos(j * 0.4),
            )
        }
        ctx.stroke()
      }
      function circle(x, y, r) {
        line(
          ...Array.from({ length: 55 }, (_, i) => [
            x + (r + 1.9 * Math.sin(0.5 * i)) * Math.cos((Math.PI * 2 * i) / 54),
            y + (r + 3 * Math.cos(0.8 * i)) * Math.sin((Math.PI * 2 * i) / 54),
          ]),
        )
      }
      ctx.lineWidth = 5.5
      if (mode === 'boxes') {
        for (let i = 0; i < 3; i++) {
          const x = 210 + i * 209
          line([x, 320], [x + 115, 318], [x + 119, 447], [x - 3, 445], [x, 319])
        }
        line([89, 611], [922, 613])
        circle(188, 130, 57)
        circle(730, 130, 65)
      } else {
        line([116, 266], [115, 640], [890, 635], [623, 510], [120, 265])
        circle(320, 252, 67)
        ctx.lineWidth = 3.8
        line(
          [473, 184],
          [447, 184],
          [446, 203],
          [462, 201],
          [472, 207],
          [471, 219],
          [455, 225],
          [443, 221],
        )
        line([490, 184], [488, 222])
        line([504, 201], [490, 211], [505, 221])
        line(
          [521, 202],
          [513, 210],
          [516, 221],
          [532, 216],
          [530, 201],
          [531, 230],
          [527, 236],
          [515, 234],
        )
      }
      return mode === 'transparent' ? c.toDataURL() : c.toDataURL('image/jpeg', 0.69)
    }, mode)
    if (direct) {
      const pixels = await page.evaluate(async (url) => {
        const c = document.createElement('canvas')
        const img = new Image()
        img.src = url
        await img.decode()
        c.width = 1050
        c.height = 725
        const ctx = c.getContext('2d')
        ctx.fillStyle = 'white'
        ctx.fillRect(0, 0, c.width, c.height)
        ctx.drawImage(img, 0, 0, c.width, c.height)
        const rgba = ctx.getImageData(0, 0, c.width, c.height).data
        let out = ''
        for (let i = 0; i < rgba.length; i += 16000)
          out += String.fromCharCode(...rgba.slice(i, i + 16000))
        return btoa(out)
      }, data)
      const items = photoOutlines(new Uint8ClampedArray(Buffer.from(pixels, 'base64')), 1050, 725)
      console.log(
        mode,
        items.map((o) => [o.type, o.points.length, Math.round(o.width), Math.round(o.height)]),
      )
      const actual = items.map((o) => o.type).sort()
      const expected =
        mode === 'boxes' ? ['disk', 'disk', 'box', 'box', 'box', 'track'] : ['disk', 'polygon']
      if (JSON.stringify(actual) !== JSON.stringify(expected.sort()))
        errors.push(mode + ' got ' + actual.join(' '))
      continue
    }
    const mimeType = mode === 'transparent' ? 'image/png' : 'image/jpeg'
    await input.setInputFiles({
      name: mode + (mode === 'transparent' ? '.png' : '.jpg'),
      mimeType,
      buffer: Buffer.from(data.split(',')[1], 'base64'),
    })
    await page.locator('.pad[data-images="1"]').waitFor()
    await page.waitForTimeout(120)
    await snap('paper-' + mode + '-ink')
    await btn('Simulate')
    await page
      .locator('dialog')
      .filter({ hasText: /Detected shapes|separate any bodies/ })
      .waitFor()
    await snap('paper-' + mode)
    const names = await page.locator('.body-key button').allTextContents()
    const report = await page
      .locator('.trace-report')
      .textContent({ timeout: 2800 })
      .catch(() => null)
    console.log(mode, names.join(', '), report)
    if (!report?.includes('OpenCV')) errors.push('Reader did not process ' + mode)
    if (mode !== 'boxes') {
      const mass = await page
        .getByLabel('Mass', { exact: true })
        .inputValue({ timeout: 2500 })
        .catch(() => null)
      if (Number(mass) !== 5) errors.push('Handwriting ' + mode + ' expected 5 kg, got ' + mass)
    }
    const expected =
      mode === 'boxes' ? ['Disc', 'Disc', 'Block', 'Block', 'Block', 'Rail'] : ['Disc', 'Ramp']
    const found = names.map((s) => s.split(' · ')[1]?.split(' ')[0]).sort()
    if (JSON.stringify(found) !== JSON.stringify(expected.sort())) {
      errors.push(mode + ' got ' + found.join(', '))
      await btn(names.length ? 'Cancel' : 'Edit sketch')
      continue
    }
    await btn('Run experiment')
    await page.locator('.simulation .readouts').waitFor()
    await btn('Pause')
    await btn('Restart')
    await btn('Step')
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS generated notebook and chalk inputs, tilt, paper rules, JPEG, clear PNG and multiple separate bodies',
  )
} finally {
  await browser.close()
}
