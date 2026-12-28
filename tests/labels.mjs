// Synthetic numbers and actual drawn labels. Exercise the built worker,
// including its offline WebAssembly and direct pen paths in an isolated tab.
import { boot } from './driver.mjs'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const { page, browser, errors, go } = await boot()
const dist = process.env.PHYSINK_TEST_LITE
  ? join(process.env.PHYSINK_TEST_LITE, 'dist')
  : process.env.PHYSINK_QA === '1'
    ? 'dist-qa'
    : 'dist'
const name = readdirSync(join(dist, 'assets')).find((n) => n.startsWith('photo.worker-'))
const notebook = 'data:image/png;base64,' + readFileSync('docs/Notebook ramp.png').toString('base64')
const cases = [
  ['pen', ['5kg', '30°']],
  ['photo', ['5kg', '30°']],
  ['negative', ['5kg', '30°']],
  ['skew', ['5kg', '30°']],
  ['chalk', ['5kg', '30°']],
  ['faint', ['5kg', '30°']],
  ['typed', ['2kg', '45°', '15N', '20m/s']],
  ['ruled', ['2kg', '45°', '15N', '20m/s']],
  ['fine', ['3.5kg', '12°', '24N', '8m/s']],
  ['large', ['12kg', '65°', '3N', '1.5m/s']],
  ['no units', []],
  ['objects', []],
]
try {
  await go()
  await page.evaluate((name) => {
    window.recognizer = new Worker('/assets/' + name, { type: 'module' })
    window.recognizer.onerror = (e) => (window.problem = e.message)
  }, name)
  const report = []
  for (const [kind, labels] of cases) {
    const row = await page.evaluate(
      async ({ kind, labels, notebook }) => {
        const c = document.createElement('canvas')
        const cx = c.getContext('2d', { willReadFrequently: true })
        const handwritten = ['pen', 'photo', 'negative', 'skew', 'faint', 'chalk'].includes(kind)
        const dark = kind === 'negative' || kind === 'chalk'
        const ruled = kind === 'skew' || kind === 'ruled' || kind === 'faint'
        const w = (c.width = 1010),
          h = (c.height = 700)
        cx.fillStyle = dark ? '#15202a' : '#f7f8ff'
        cx.fillRect(0, 0, w, h)
        cx.save()
        if (kind === 'skew') {
          cx.translate(w / 2, h / 2)
          cx.rotate((8 * Math.PI) / 180)
          cx.translate(-w / 2, -h / 2)
        }
        if (ruled) {
          cx.strokeStyle = '#c3cfde'
          cx.lineWidth = 1.2
          for (let y = 20; y < h; y += 42) {
            cx.beginPath()
            cx.moveTo(26, y)
            cx.lineTo(w - 26, y)
            cx.stroke()
          }
        }
        if (handwritten) {
          const img = new Image()
          img.src = notebook
          await img.decode()
          cx.globalCompositeOperation = 'multiply'
          if (kind === 'faint') cx.globalAlpha = 0.28
          if (kind === 'negative' || kind === 'chalk') {
            cx.globalCompositeOperation = 'screen'
            cx.filter = 'invert(100%)'
          }
          cx.drawImage(
            img,
            kind === 'skew' ? 80 : 15,
            kind === 'skew' ? 65 : 20,
            kind === 'skew' ? 850 : 980,
            kind === 'skew' ? 560 : 645,
          )
        } else {
          cx.fillStyle = '#172741'
          cx.font =
            kind === 'fine' ? '26px Arial' : kind === 'large' ? 'bold 60px Segoe UI' : '42px Arial'
          const values = kind === 'no units' ? ['257', '1.6', '2026', '3.14'] : labels
          values.forEach((label, i) =>
            cx.fillText(
              label.replace(/(?<=\d)(?=[kmN])/, ' '),
              168 + (i % 2) * 462,
              174 + Math.floor(i / 2) * 270,
            ),
          )
          cx.lineWidth = 4
          cx.strokeStyle = '#152343'
          for (const x of [105, 548]) {
            cx.beginPath()
            cx.arc(x, 151, 40, 0, Math.PI * 2)
            cx.stroke()
            cx.strokeRect(x - 50, 380, 92, 80)
          }
          cx.beginPath()
          cx.moveTo(40, 260)
          cx.lineTo(956, 254)
          cx.stroke()
        }
        cx.restore()
        const rgba = cx.getImageData(0, 0, w, h).data
        if (kind === 'pen') for (let i = 0; i < rgba.length; i += 4) rgba[i + 3] = 255 - rgba[i]
        const result = await new Promise((resolve, reject) => {
          const deadline = setTimeout(() => reject(Error(window.problem || 'Scan timeout')), 25000)
          window.recognizer.onmessage = (e) => {
            clearTimeout(deadline)
            resolve(e.data)
          }
          window.recognizer.postMessage({ w, h, rgba, pen: kind === 'pen' })
        })
        return {
          image: c.toDataURL('image/png'),
          info: result.info,
          shapes: result.outlines.map((o) => o.type),
        }
      },
      { kind, labels, notebook },
    )
    const found = (row.info.labels || []).map((l) => l.value + l.unit).sort()
    const pass =
      labels.length === found.length &&
      labels
        .slice()
        .sort()
        .every((s, i) => s === found[i])
    console.log(
      kind,
      found.join(' ') || '—',
      pass ? 'ok' : 'expected ' + labels,
      row.shapes.join(','),
      row.info.engine,
    )
    if (!pass || kind === 'skew' || kind === 'large' || kind === 'typed')
      writeFileSync('qa/labels-' + kind + '.png', Buffer.from(row.image.split(',')[1], 'base64'))
    report.push({ kind, expected: labels, found, pass, shapes: row.shapes, info: row.info })
  }
  writeFileSync('qa/label-results.json', JSON.stringify(report, null, 2))
  for (const row of report) {
    if (row.kind === 'pen') continue
    const expectedShapes =
      row.expected.length === 2 ? ['disk', 'polygon'] : ['box', 'box', 'disk', 'disk', 'track']
    assert.deepEqual(row.shapes.slice().sort(), expectedShapes, row.kind + ' geometry')
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(
    report.filter((r) => !r.pass).map((r) => r.kind),
    [],
  )
} finally {
  await browser.close()
}
