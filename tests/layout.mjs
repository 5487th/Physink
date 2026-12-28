import { boot } from './driver.mjs'
import { connectFixture, assertLabOnly } from './assistantFixture.mjs'
import assert from 'node:assert/strict'
const { page, browser, btn, go, snap, errors } = await boot()
const sizes = [
  [320, 650],
  [375, 667],
  [412, 915],
  [568, 320],
  [768, 1024],
  [844, 390],
  [910, 630],
  [1024, 768],
  [1152, 720],
  [1280, 720],
  [1536, 864],
  [1920, 1080],
]
const failures = []
async function measure(name) {
  await page.waitForTimeout(120)
  const issues = await page.evaluate(() => {
    const elements = [
      ...document.querySelectorAll(
        'body,nav,.studio,.welcome main,.setup,.connection,.key-label,.lab-entry,.proposal-table,.chat, .provider-picker,.prompt,.tabs,.modal-body main,.aside-inner,.seg,.stats,.playback,.surface-label,.modebar,.tools,.readouts,.btn,.formula,.review,.build-layout,.body-controls,.build-actions,.fields,.body-key,.field-box,.custom-plot,.sketch-readout,.savedrow,.graphs,.inspector,.seg button,.enginecard,.heading,.library-tabs,.checkrow',
      ),
    ]
    const issues = elements
      .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 3)
      .map((el) => [el.className || el.tagName, el.scrollWidth - el.clientWidth])
    const pad = document.querySelector('.pad')?.getBoundingClientRect()
    const tools = document.querySelector('.tools')?.getBoundingClientRect()
    if (
      pad &&
      tools &&
      (tools.left < pad.left - 2 ||
        tools.right > pad.right + 2 ||
        tools.top < pad.top - 2 ||
        tools.bottom > pad.bottom + 2)
    )
      issues.push(['tools bounds', Math.round(pad.height)])
    const surf = document.querySelector('.surfaces')?.getBoundingClientRect()
    if (surf && surf.height < 78) issues.push(['low canvas', surf.height])
    return issues
  })
  if (issues.length) failures.push([name, page.viewportSize().width, ...issues])
}
const matrix = async (name) => {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await measure(name)
  }
}
try {
  await go()
  await matrix('welcome')
  await btn('Language')
  await matrix('amharic entry')
  await page.locator('.welcome header button').first().click()
  await btn('Local AI')
  await matrix('local connection')
  await btn('Cloud AI')
  await btn('Explore without AI')
  await matrix('sim')
  await assertLabOnly(page)
  await connectFixture(page)
  await btn('Tutor')
  await btn('Make gravity half as strong')
  await page.locator('.proposal-table').waitFor()
  await matrix('before and after')
  await page.setViewportSize({width:1366,height:768})
  await btn('Properties')
  await btn('Language')
  await matrix('am')
  await page.locator('.navprefs button').first().click()
  await btn('What if?')
  await page.locator('.stats').waitFor()
  await page.locator('.inspector .toggle').click()
  await snap('match-scale')
  await matrix('compare')
  await btn('Graphs')
  await matrix('compare-graphs')
  await btn('Graphs')
  await btn('What if?')
  await btn('New drawing')
  await page.locator('canvas').first().waitFor()
  await matrix('draw')
  await page.locator('.sketch-demo').click()
  await btn('Simulate')
  await matrix('review')
  await btn('Run experiment')
  await btn('Split view')
  await matrix('split')
  await btn('Examples')
  await page.locator('.sample').first().waitFor()
  await matrix('library')
  await btn('Close', page.locator('dialog'))
  await btn('Settings')
  await matrix('settings')
  await btn('Close', page.locator('dialog'))
  await btn('New drawing')
  await btn('Open marble sketch')
  await page.locator('.sketch-readout').waitFor()
  await matrix('live trace')
  await btn('Simulate')
  await page.locator('.build-layout').waitFor()
  await matrix('10-body review')
  await page.locator('dialog summary').filter({ hasText: 'Size & position' }).click()
  await page.locator('dialog summary').filter({ hasText: 'Forces & spin' }).click()
  await matrix('body geometry and forces')
  await btn('Links 1')
  await matrix('spring settings')
  await btn('Run experiment')
  await btn('Pause')
  await btn('Graphs')
  await matrix('10-body graphs')
  await btn('Graphs')
  await btn('What if?')
  await page.locator('.stats').waitFor()
  await matrix('10-body variants')
  await btn('Language')
  await matrix('Amharic variants')
  console.log('LAYOUT', JSON.stringify(failures))
  assert.deepEqual(failures, [])
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
