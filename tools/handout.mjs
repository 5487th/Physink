import { chromium } from 'playwright-core'
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 794, height: 1123 } })
const script = readFileSync('docs/Hackathon.md', 'utf8')
  .split('\n')
  .filter((l) => /^\| \d/.test(l))
  .map((l) => {
    const [, time, line] = l.split('|')
    const [action, speech] = line.trim().split('**').slice(1)
    return (
      '<div class="step"><time>' +
      time.trim() +
      '</time><div><b>' +
      action +
      '</b><p>' +
      speech +
      '</p></div></div>'
    )
  })
  .join('')
const top = (num) =>
  '<header><strong><img src="../public/mark.svg">Physink</strong><small>AIGen Hackathon 2026 &nbsp; / &nbsp; Ethiopia &nbsp; · &nbsp; ' +
  num +
  '</small></header>'
const footer =
  '<footer><span>Physink &nbsp;·&nbsp; Interactive physics laboratory</span><span class="motto">Draw it. Simulate it. Understand it.</span></footer>'
copyFileSync('qa/cascade-split.png', 'docs/Studio.png')
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Physink | AIGen Hackathon 2026</title><style>
@font-face{font-family:Inter;src:url('../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2');font-weight:100 900}
@page{size:A4;margin:0}
*{box-sizing:border-box}
body{margin:0;background:#e8e8ee;font:15px/1.48 Inter,sans-serif;letter-spacing:-.2px;color:#171b30}
section{width:210mm;height:297mm;background:#fff;position:relative;padding:42px 55px;break-after:page;margin:auto}
section:last-child{break-after:auto}
header,footer{display:flex;align-items:center;justify-content:space-between}
header{padding-bottom:17px;border-bottom:1px solid #dde0eb}
strong{font-size:25px;display:flex;gap:8px;align-items:center;letter-spacing:-1px}
img{width:36px}
small,time,.kicker{font:12px Consolas,monospace;letter-spacing:.3px;color:#6356aa}
.kicker{margin-top:32px;text-transform:uppercase;color:#10786e;letter-spacing:1.2px;font-weight:700}
h1{font-size:42px;letter-spacing:-2px;line-height:1.1;margin:9px 0 16px;font-weight:660}
h2{font-size:19px;letter-spacing:-.45px;margin:0 0 7px}
p{margin:0;color:#404861}
.lead{font-size:17px;line-height:1.5}
.studio{display:block;width:100%;border-radius:13px;margin:26px auto 10px}
.caption{font-size:12px;color:#61677e}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:24px}
.cols p{font-size:14px}
footer{position:absolute;bottom:31px;left:55px;right:55px;padding-top:14px;border-top:1px solid #dde0eb;color:#646a80;font-size:12px}
.motto{font-weight:550;color:#644bcc}
.banner{margin-top:22px;padding:16px 18px;border-left:3px solid #735bde;background:#f2f0ff;font-size:14px}
.step{display:grid;grid-template-columns:92px 1fr;border-bottom:1px solid #e1e3ea;padding:10px 0}
.step p{font-size:14px;margin-top:3px}
time{font-size:15px;font-weight:600}
#script{margin-top:16px}
</style></head><body>
<section>${top('01 / 02')}<div class="kicker">A local physics studio for secondary schools</div>
<h1>From a sketch to a working lab</h1>
<p class="lead">A single ramp can serve a class of curious students. With Physink, each student can change the slope, compare predictions and replay the experiment on a computer, even when internet access is unavailable.</p>
<img class="studio" src="Studio.png" alt="Drawn discs, ramp, spring and blocks next to a ten-body simulation in Physink">
<p class="caption">The marble sketch on the left and its ten interacting bodies in Split View.</p>
<div class="cols"><div><h2>What students control</h2><p>Draw a diagram or import a photo. Check the traced shapes, edit a mass and compare motion on Earth and the Moon. AI can help interpret the labels.</p></div>
<div><h2>What the computer calculates</h2><p>A local solver computes collisions, gravity, rotation and spring forces at 120 samples per second. The studio includes 12 starters, 3 interactive labs, English and Amharic controls, and local saving.</p></div></div>
<div class="banner"><b>Try one prediction.</b> Will the marbles reach the blocks first on Earth or on the Moon? Keep all other settings fixed, play both versions and watch the time of first contact.</div>
${footer}</section>
<section>${top('02 / 02')}<div class="kicker">Presenter guide &nbsp; / &nbsp; 90 seconds</div>
<h1>Live demonstration</h1>
<p>Launch Start Physink.bat. Choose Start drawing. Begin with a blank canvas and the drawing guide open.</p>
<div id="script">${script}</div>
<div class="banner"><b>If you demonstrate the optional model</b><br>Choose On device and connect before timing. Choose Review now without AI to continue with the traced outlines. The reviewed Marble cascade.json file is also available through Examples → Import JSON.</div>${footer}</section>
</body></html>`
writeFileSync('docs/Demo.html', html)
try {
  await page.goto(pathToFileURL(resolve('docs/Demo.html')).href)
  await page.evaluate(() => document.fonts.ready)
  const sections = page.locator('section')
  for (let i = 0; i < 2; i++) {
    const gap = await sections
      .nth(i)
      .evaluate(
        (el) =>
          el.querySelector('footer').getBoundingClientRect().top -
          el.querySelector('.banner').getBoundingClientRect().bottom,
      )
    console.log('page clearance', i + 1, gap)
    if (gap < 6) throw Error('Handout content overlaps')
    await sections.nth(i).screenshot({ path: 'qa/page' + i + '.png' })
  }
  await page.pdf({
    path: 'docs/Physink Demo.pdf',
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
  })
} finally {
  await browser.close()
}
