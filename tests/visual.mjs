import { chromium } from 'playwright-core'
import { connectFixture, assertLabOnly } from './assistantFixture.mjs'
import { resolve } from 'node:path'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  downloadsPath: resolve('qa'),
  args: ['--disable-background-networking', '--disable-sync', '--no-first-run'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(6000)
  page.on('console', (msg) => {
    if (['error', 'warning'].includes(msg.type())) console.log('browser', msg.text().slice(0, 200))
  })
  page.on('pageerror', (e) => console.error('pageerror', e))
  const btn = async (title) =>
    title === 'Language'
      ? page.locator('button[title="Language"]').first().click()
      : page.getByRole('button', { name: title, exact: true }).first().click()
  const size = async (width, height) => page.setViewportSize({ width, height })
  const snap = async (name) => {
    await page.waitForTimeout(260)
    await page.evaluate(() => document.fonts.ready)
    const issues = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          'body,nav,.tabs,.modal-body main,.aside-inner,.seg,.stats,.playback,.surface-label,.modebar,.tools,.readouts,.btn,.formula,.review,.setup',
        ),
      ]
        .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
        .map((el) => [el.className || el.tagName, el.scrollWidth - el.clientWidth]),
    )
    if (issues.length) console.log(name, 'overflow', issues)
    await page.screenshot({ path: 'qa/' + name + '.png', animations: 'disabled' })
  }
  await page.goto(process.env.PHYSINK_QA === '1' ? 'http://127.0.0.1:4318/' : 'http://127.0.0.1:4317/', {
    waitUntil: 'networkidle',
    timeout: 30000,
  })
  await snap('welcome')
  await btn('Local AI')
  await snap('welcome-device')
  await btn('Cloud AI')
  await btn('Language')
  await snap('welcome-amharic')
  await page.locator('.welcome header button').first().click()
  await size(390, 844)
  await snap('welcome-mobile')
  await size(1366, 768)
  await btn('Explore without AI')
  await snap('lab')
  await btn('Examples')
  await snap('examples')
  await btn('Close')
  await btn('Equations')
  await snap('equations')
  await assertLabOnly(page)
  await connectFixture(page)
  await btn('Tutor')
  await snap('tutor')
  await btn('Properties')
  await btn('What if?')
  await snap('whatif')
  await btn('What if?')
  await btn('Graphs')
  await btn('Play')
  await page.waitForTimeout(750)
  await btn('Pause')
  await snap('graph')
  await btn('Graphs')
  await btn('Theme')
  await snap('light')
  await btn('Settings')
  await snap('settings')
  await btn('Close')
  await btn('Export')
  await snap('export')
  await btn('Close')
  await btn('New drawing')
  await page.waitForSelector('canvas')
  await snap('draw')
  await page.locator('.sketch-demo').click()
  await btn('Simulate')
  await snap('review')
  await btn('Cancel')
  await btn('Theme')
  await btn('Language')
  await snap('amh')
  await page.locator('.navprefs .btn').first().click()
  await size(390, 844)
  await snap('draw-mobile')
  await btn('Simulate')
  await snap('review-mobile')
  await btn('Run experiment')
  await page.locator('.simulation .readouts').waitFor()
  await snap('mobile')
  await btn('What if?')
  await page.locator('.stats').waitFor()
  await snap('mobile-compare')
  await btn('What if?')
  await btn('Split view')
  await snap('mobile-split')
  await size(1024, 650)
  await snap('split-small')
  await size(1366, 768)
  await btn('Draw view')
  await snap('draw-dark')
} finally {
  await browser.close()
}
