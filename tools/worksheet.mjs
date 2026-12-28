import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import { labExamples } from '../src/labExamples.ts'
import { solve } from '../src/physics.ts'
import assert from 'node:assert/strict'

const examples = labExamples().map((l) => l.project)
const amExamples = labExamples(true).map((l) => l.project)
const [water, load, springs] = examples.map(solve)
const [wood, al] = water.frames.at(-1).b
const rope = load.frames.at(-1).joints[0]
const [first, second] = springs.frames.at(-1).b
assert.equal(load.duration, 6)
assert.equal(springs.duration, 7)
assert.equal(water.duration, 4)
assert.deepEqual(
  examples.map((e) => e.assembly.parts.map((p) => p.mass)),
  [[6, 27], [2], [1.75, 1.75]],
)
const url = (path, mime) => 'data:' + mime + ';base64,' + readFileSync(path).toString('base64')
const inter = url(
  'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  'font/woff2',
)
const ethiopic = url(
  'node_modules/@fontsource-variable/noto-sans-ethiopic/files/noto-sans-ethiopic-ethiopic-wght-normal.woff2',
  'font/woff2',
)
const logo = url('public/mark.svg', 'image/svg+xml')
const head = (n) =>
  `<header><b><img src="${logo}" alt="">Physink</b><span> AIGen Hackathon 2026 &nbsp; / &nbsp; Ethiopia &nbsp; · &nbsp; 0${n} / 03</span></header>`
const foot = (a, b) => `<footer><span>${a}</span><b>${b}</b></footer>`
const diagrams = [
  '<path d="M9 31V99H155V31" class="outline"/><path d="M10 56Q27 52 46 56T82 56T118 56T154 56V98H10Z" fill="#def3ef"/><path d="M10 56Q27 52 46 56T82 56T118 56T154 56" class="curve"/><rect x="27" y="6" width="28" height="28" rx="3" class="purple"/><rect x="109" y="6" width="28" height="28" rx="3" class="teal"/><text x="41" y="25">A</text><text x="123" y="25">B</text><text x="82" y="81">1000 kg/m³</text>',
  '<path d="M8 11H156M17 11V16M147 11V16" class="outline"/><path d="M17 16Q38 87 63 48M147 16Q126 87 101 48" class="curve"/><circle cx="17" cy="16" r="3" fill="#171b30"/><circle cx="147" cy="16" r="3" fill="#171b30"/><rect x="59" y="47" width="46" height="31" rx="3" class="purple"/><text x="82" y="67">2 kg</text><text x="82" y="33">2 × 4 m</text>',
  '<path d="M8 9H156" class="outline"/>' +
    [40, 124]
      .map(
        (x, i) =>
          `<path class="outline" d="M${x} 10v5l-7 2${' l14 4 -14 4'.repeat(6)} l7 2 v8"/><circle cx="${x}" cy="86" r="13" class="${i ? 'teal' : 'purple'}"/><text x="${x}" y="91">${i ? 'B' : 'A'}</text>`,
      )
      .join('') +
    '<text x="82" y="37">16 N/m</text><text x="82" y="65">1.75 kg</text>',
]
function sheet(am) {
  const t = (a, b) => (am ? b : a)
  const lesson = (i, task, measurement, why) => `<article>
    <svg aria-hidden="true" viewBox="0 0 164 108">${diagrams[i]}</svg>
    <div><h2><em>0${i + 1}</em>${(am ? amExamples : examples)[i].name}</h2>
    <p>${task}</p>
    <div class="measure">${measurement}</div>
    <p class="reason">${why}</p><div class="blanks"></div></div></article>`
  return `<section lang="${am ? 'am' : 'en'}">${head(am ? 2 : 1)}
   <h1>${t('Predict, test and explain', 'ይገምቱ፣ ይሞክሩ፣ ያብራሩ')}</h1>
   <div class="intro"><span>${t('Name', 'ስም')}</span><i></i><span>${t('Class', 'ክፍል')}</span><i></i><span>${t('Date', 'ቀን')}</span><i></i></div>
   <p class="callout">${t('Open <b>Examples → Labs</b>. Work in pairs. Predict before you press <b>Play</b>. Take turns running the experiment and recording measurements. Use Earth gravity, 9.81 m/s².', '<b>ምሳሌዎች → ላብ</b> ይክፈቱ። በጥንድ ይሥሩ። <b>አጫውት</b> ከመጫንዎ በፊት ውጤቱን ይገምቱ። በተራ ሙከራውን ያካሂዱና ልኬቶቹን ይመዝግቡ። የምድርን ስበት 9.81 m/s² ይጠቀሙ።')}</p>
   ${lesson(
     0,
     t(
       'A is wood, B is aluminium. Both have a volume of 10 L. Which will float? Run for 4 s. Select each block and read its centre height y.',
       'A እንጨት ሲሆን B አሉሚኒየም ነው። የእያንዳንዱ ይዘት 10 ሊትር ነው። የትኛው ይንሳፈፋል? ከ4 ሰከንድ በኋላ እያንዳንዱን ይምረጡና የማዕከሉን ቁመት y ይመዝግቡ።',
     ),
     'y<sub>A</sub> = _______ m &nbsp;&nbsp;&nbsp; y<sub>B</sub> = _______ m',
     t(
       'In Live, set B’s density to 500 kg/m³. Why does its motion change?',
       'በቀጥታ ሁነታ የ B እፍጋትን ወደ 500 kg/m³ ይቀይሩ። እንቅስቃሴው ለምን ተቀየረ?',
     ),
   )}
   ${lesson(
     1,
     t(
       'Predict the tension in each rope at rest. At 6 s, select the load. Open Equations and compare the ideal and measured tensions.',
       'ሸክሙ ሲረጋጋ የእያንዳንዱን ገመድ ውጥረት ይገምቱ። ከ6 ሰከንድ በኋላ ሸክሙን ይምረጡ። ቀመሮችን ከፍተው በስሌትና በልኬት የተገኙትን ውጤቶች ያወዳድሩ።',
     ),
     t(
       'Ideal _______ N &nbsp;&nbsp;&nbsp; Measured _______ N',
       'በስሌት _______ N &nbsp;&nbsp;&nbsp; በልኬት _______ N',
     ),
     t(
       'Which way will it swing if you cut the left rope? Try it in Live.',
       'የግራውን ገመድ ቢቆርጡ ሸክሙ ወደ የት ይወዛወዛል? በቀጥታ ሁነታ ይሞክሩ።',
     ),
   )}
   ${lesson(
     2,
     t(
       'Both springs carry equal masses. B has stronger damping. Predict which settles first. Open Graphs → Height. Read both heights at 7 s.',
       'ሁለቱ ስፕሪንጎች እኩል መጠነ ቁስ ይዘዋል። በ B ላይ ንዝረትን የሚቀንሰው ኃይል ይበልጣል። የትኛው ቀድሞ ይረጋጋል? ግራፎች → ቁመት ይክፈቱ። በ7 ሰከንድ ላይ ቁመታቸውን ይመዝግቡ።',
     ),
     'y<sub>A</sub> = _______ m &nbsp;&nbsp;&nbsp; y<sub>B</sub> = _______ m',
     t(
       'Will they eventually rest at the same height? Explain your prediction.',
       'በመጨረሻ ተመሳሳይ ቁመት ላይ ይረጋጋሉ? ግምትዎን ያብራሩ።',
     ),
   )}
   ${foot(t('Use a fresh copy for each trial.', 'ለእያንዳንዱ ሙከራ አዲስ ቅጂ ይክፈቱ።'), t('Student worksheet  ·  English', 'የተማሪ መልመጃ  ·  አማርኛ'))}</section>`
}
const fig = (b) => b.toFixed(2)
const plot = (i) =>
  springs.frames
    .filter((_, k) => !(k % 4))
    .map(({ t, b }) => fig(49 + t * 88) + ',' + fig(16 + (4.9 - b[i].y) * 54))
    .join(' ')
const chart = `<svg viewBox="0 0 685 185" class="plot" role="img" aria-label="Heights in metres against time in seconds. B settles more quickly than A.">
 ${[2.4, 3, 3.6, 4.2, 4.8].map((y) => `<path d="M49 ${16 + (4.9 - y) * 54}h616" stroke="#d7dbe5"/><text x="25" y="${21 + (4.9 - y) * 54}">${y}</text>`).join('')}
 ${Array.from({ length: 8 }, (_, i) => `<text x="${49 + 88 * i}" y="173">${i}</text>`).join('')}
 <path d="M49 14V151H665" class="outline"/>
 <polyline points="${plot(0)}" class="outline" style="stroke:#6141b6;stroke-width:2.5"/>
 <polyline points="${plot(1)}" class="curve" style="stroke-dasharray:7 4;stroke-width:2.5"/>
 </svg>`
const answers = `<section class="answers">${head(3)}<h1>Teacher notes &nbsp;·&nbsp; <span lang="am">ለመምህሩ</span></h1>
<p>Use the default setups and let each trial finish before switching to Live. Values below come from the local solver. Small changes in timing or setup can change the readings.</p>
<p lang="am">እያንዳንዱን ሙከራ በመነሻ ቅንብሩ ያጠናቅቁ። ከዚያ ወደ ቀጥታ ሁነታ ይቀይሩ። ጊዜና ቅንብር ሲለወጡ ልኬቶቹ ሊለያዩ ይችላሉ።</p>
<div class="key"><h2><em>01</em>Buoyancy &nbsp;·&nbsp; <span lang="am">የማንሳፈፍ ኃይል</span></h2>
<div class="measure">4 s &nbsp;&nbsp; A ${fig(wood.y)} m &nbsp;&nbsp; B ${fig(al.y)} m &nbsp;&nbsp; F<sub>max</sub> = 1000 × 9.81 × 0.010 = 98.10 N</div>
<p>The wood weighs 58.86 N. It floats with roughly 60% of its volume submerged at rest. The aluminium weighs 264.87 N and sinks. Reducing B’s density at fixed mass increases the displaced volume. Its weight stays constant and it rises.</p>
<p lang="am">የእንጨቱ ክብደት 58.86 N ነው። ሲረጋጋ ወደ 60% የሚሆነው ይዘቱ በውሃ ውስጥ ሆኖ ይንሳፈፋል። አሉሚኒየሙ 264.87 N ይመዝናልና ይሰጥማል። የ B መጠነ ቁስ ሳይለወጥ እፍጋቱ ሲቀንስ ይዘቱ ይጨምራል። ወደ ላይም ይወጣል።</p></div>
<div class="key"><h2><em>02</em>Tension &nbsp;·&nbsp; <span lang="am">ውጥረት</span></h2>
<div class="measure">6 s &nbsp;&nbsp; sin θ = 2.5 / 4 &nbsp;&nbsp; T = mg / (2 cos θ) ≈ ${fig(9.81 / Math.sqrt(1 - (2.5 / 4) ** 2))} N &nbsp;&nbsp; T<sub>max</sub> ≈ ${fig(rope.force)} N</div>
<p>Measure θ from vertical. The vertical components of both tensions balance the load in the ideal model. Each simulated rope adds 0.06 kg. Cutting the left rope lets the remaining support pull the load to the right.</p>
<p lang="am">ማዕዘኑ ከቁመት ይለካል። በቀላል ስሌቱ የሁለቱ ገመዶች ቋሚ የኃይል ክፍሎች ክብደቱን ያመዛዝናሉ። በሙከራው የእያንዳንዱ ገመድ መጠነ ቁስ 0.06 kg ነው። የግራ ገመድ ሲቆረጥ ሸክሙ ወደ ቀኝ ይወዛወዛል።</p></div>
<div class="key"><h2><em>03</em>Damping &nbsp;·&nbsp; <span lang="am">የንዝረት ቅነሳ</span></h2>
<div class="measure">7 s &nbsp;&nbsp; A ${fig(first.y)} m &nbsp;&nbsp; B ${fig(second.y)} m &nbsp;&nbsp; y<sub>eq</sub> = 6.85 − 2.20 − mg/k ≈ 3.58 m</div>
<p>Stronger damping removes energy faster. Both springs stretch by mg/k at rest, so the final heights agree even though A is still oscillating at 7 seconds.</p>
<p lang="am">ከፍተኛ የንዝረት ቅነሳ ኃይልን ቶሎ ይቀንሳል። ሁለቱ ስፕሪንጎች ሲረጋጉ በ mg/k ይለጠጣሉ። በ7 ሰከንድ ላይ A እየተወዛወዘ ቢሆንም የመጨረሻው ቁመት እኩል ነው።</p>
<div class="legend"><b>Height (m) vs time (s)</b><span>A &nbsp;━━━━</span><span>B &nbsp;━ ━ ━</span></div>${chart}</div>
${foot('Physink &nbsp;·&nbsp; A 2D teaching model', 'Draw it. Simulate it. Understand it.')}</section>`
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Physink · Three experiments · ሦስት ሙከራዎች</title><style>
@font-face{font-family:Inter;src:url('${inter}');font-weight:100 900}
@font-face{font-family:Ethiopic;src:url('${ethiopic}');font-weight:100 900}
@page{size:A4;margin:0}
*{box-sizing:border-box}
body{margin:0;font:15px/1.47 Inter,Ethiopic,sans-serif;letter-spacing:-.14px;color:#191e34}
section{width:210mm;height:297mm;position:relative;padding:39px 52px;break-after:page}
section:last-child{break-after:auto}
:lang(am){letter-spacing:0}
header,footer,.intro,.legend{display:flex;align-items:center;justify-content:space-between}
header{padding-bottom:13px;border-bottom:1px solid #dadddf}
header b{display:flex;align-items:center;gap:7px;font-size:24px;letter-spacing:-1px}
header span,footer{font:12px Inter,Ethiopic,sans-serif;color:#494568}
footer{position:absolute;bottom:34px;left:52px;right:52px;border-top:1px solid #dadddf;padding-top:12px}
img{width:35px}
h1{font-size:34px;letter-spacing:-1.2px;margin:20px 0 14px;line-height:1.25}
.intro{gap:10px;margin-bottom:23px;color:#3e4864;font-size:14px}
.intro i{flex:1;height:18px;border-bottom:1px solid #9095a8}
.intro i:first-of-type{flex:2.5}
.callout{background:#f5f3ff;padding:13px 18px;border-left:3px solid #6751b8}
article{display:grid;grid-template-columns:160px auto;gap:25px;padding:24px 0;align-items:start}
[lang="am"] article{padding:20px 0}
article+article,.key{border-top:1px solid #dcddea}
article svg{margin-top:22px}
text{text-anchor:middle;fill:#1c243e;font:600 12px Inter}
.outline,.curve{fill:none;stroke:#29354f;stroke-width:1.9;stroke-linejoin:round}
.curve{stroke:#067469}
.purple{stroke:#6347b5;fill:#e7e0ff;stroke-width:1.8}
.teal{stroke:#067469;fill:#d2f3ef;stroke-width:1.8}
h2{font-size:19px;line-height:1.35;letter-spacing:-.4px;margin:0 0 8px}
em{font:600 13px Inter;color:#644aba;margin-right:12px;letter-spacing:0}
p{margin:0;color:#313b54}
.measure{font:600 14px/1.4 Inter,Ethiopic;color:#085d57;background:#eff8f6;margin:10px 0;padding:7px 11px}
.blanks{border-bottom:1px solid #b1b7c5;border-top:1px solid #b1b7c5;height:27px;margin-top:23px}
.answers p{font-size:13.6px;line-height:1.42;margin:4px 0}
.answers h2{font-size:17px}
.key{padding:13px 0 0;margin-top:13px}
.legend{color:#5340a3;font-size:12px;justify-content:flex-end;gap:18px;margin:12px 0 0}
.legend b{color:#303b51;margin-right:auto}
.legend span:last-child{color:#067469}
.plot{width:100%}
</style><body>${sheet(false)}${sheet(true)}${answers}</body></html>`
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 794, height: 1123 } })
  await page.setContent(html)
  await page.evaluate(() => document.fonts.ready)
  let bad = false
  for (let i = 0; i < 3; i++) {
    const section = page.locator('section').nth(i)
    const gap = await section.evaluate(
      (el) =>
        el.querySelector('footer').getBoundingClientRect().top -
        el.querySelector('footer').previousElementSibling.getBoundingClientRect().bottom,
    )
    await section.screenshot({ path: 'qa/worksheet-' + (i + 1) + '.png' })
    console.log('Footer clearance', i + 1, gap)
    if (gap < 5) bad = true
  }
  if (bad) throw new Error('Worksheet content too close to footer')
  await page.pdf({
    path: 'docs/Physink-Classroom.pdf',
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
  })
} finally {
  await browser.close()
}
