import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { boot } from './driver.mjs'
import { connectFixture, localOnly } from './assistantFixture.mjs'

const { page, go, browser, btn, errors, snap, getfile } = await boot()
const submissions = []
page.on('request', (r) => {
  if (r.method() === 'POST') submissions.push(r.url())
})
try {
  await go()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await connectFixture(page)
  await localOnly(page)
  const reference = []
  for (const am of [false, true]) {
    if (am) await btn('Language')
    const t = (en, translated) => am ? translated : en
    for (let i = 0; i < 3; i++) {
      if (am || i) await btn(t('New drawing', 'አዲስ ስዕል'))
      await btn(t('Suggest a change', 'ለውጥ ጠቁም'))
      const options = page.locator('.cmd-menu button')
      assert.equal(await options.count(), 3)
      const prompt = await options.nth(i).innerText()
      await options.nth(i).click()
      assert.equal(await page.locator('.prompt textarea').inputValue(), prompt)
      await page.locator('.prompt textarea').press('Enter')
      await page.locator('.build-layout').waitFor()
      assert.equal(await page.locator('.body-key button').count(), i === 1 ? 1 : 2)
      await btn(t('Run experiment', 'ሙከራውን አስጀምር'))
      await page.locator('.simulation .readouts').waitFor()
      await page.waitForFunction(() => parseFloat(document.querySelector('.playback code').textContent) > 0.2)
      await btn(t('Pause', 'አቁም'))
      const file = 'suggestion-' + (am ? 'am-' : 'en-') + i
      if (am) await snap(file)
      await btn(t('Export', 'አውጣ'))
      await getfile(t('Experiment', 'ሙከራ') + ' · JSON', file + '.json')
      const { project } = JSON.parse(readFileSync('qa/' + file + '.json', 'utf8'))
      assert.equal(project.instructions, prompt)
      const { parts, links } = project.assembly
      if (i === 0) assert.ok(parts.some((o) => o.fixed && o.shape === 'polygon'))
      if (i === 1) {
        assert.equal(parts[0].mass, 2)
        assert.equal(parts[0].y - parts[0].height / 2, 15)
      }
      if (i === 2) {
        assert.equal(links.length, 1)
        assert.equal(links[0].type, 'spring')
        assert.deepEqual(new Set([links[0].a, links[0].b]), new Set(parts.map((o) => o.id)))
      }
      const model = parts.map(({ name, id, ...p }) => p)
      if (am) assert.deepEqual(model, reference[i])
      else reference.push(model)
    }
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(submissions.map(url=>new URL(url).pathname), ['/api/connect',...Array(6).fill('/api/interpret')])
  console.log('PASS six bilingual suggestions offline including geometry, mass, height, spring and export')
} catch (err) {
  await snap('suggestions-error')
  throw err
} finally {
  await browser.close()
}
