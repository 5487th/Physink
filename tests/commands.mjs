import assert from 'node:assert/strict'
import { connectFixture, localOnly } from './assistantFixture.mjs'
import { boot } from './driver.mjs'
import { readFileSync } from 'node:fs'
const { page, go, browser, btn, snap, drag, oval, errors, getfile } = await boot({
  viewport: { width: 1430, height: 860 },
})
const command = page.locator('.command textarea')
const preview = page.locator('dialog .edit-review')
const run = async (q, accept = true) => {
  await command.fill(q)
  await command.press('Enter')
  await preview.waitFor({ timeout: 5000 })
  if (accept) await btn('Apply changes', preview)
}
const read = async (name = 'changes') => {
  await btn('Export')
  await getfile('Experiment · JSON', name + '.json')
  return JSON.parse(readFileSync('qa/' + name + '.json', 'utf8')).project
}
try {
  await go()
  await connectFixture(page)
  await page.locator('.pad canvas').first().waitFor()
  await page.keyboard.press('Control+k')
  assert.ok(await command.evaluate((e) => e === document.activeElement))
  await page.keyboard.press('Escape')
  await btn('Triangle (G)')
  await drag([
    [245, 251],
    [625, 456],
  ])
  await btn('Pencil (P)')
  await oval(343, 235, 30)
  await snap('command-drawing')
  await run('Add another ball twice as heavy.', false)
  const image = preview.locator('.edit-image .board svg').first()
  await image.waitFor()
  const bounds = await image.boundingBox()
  assert.ok(bounds.height > 85 && bounds.width > 150, 'the proposed scene needs visible drawing space')
  const visible = await preview.locator('.edit-image [data-body]').evaluateAll(
    (nodes) =>
      nodes.filter((n) => {
        const b = n.getBoundingClientRect(),
          s = n.closest('svg').getBoundingClientRect()
        return (
          b.width > 1 &&
          b.height > 1 &&
          b.left < s.right &&
          b.top < s.bottom &&
          b.right > s.left &&
          b.bottom > s.top
        )
      }).length,
  )
  assert.equal(visible, 3)
  assert.equal(await preview.locator('[data-body][data-highlight]').count(), 1)
  await btn('Before', preview)
  assert.equal(await preview.locator('[data-body]').count(), 2)
  await btn('After', preview)
  assert.equal(await preview.locator('[data-body]').count(), 3)
  await snap('command-preview')
  await btn('Cancel', preview)
  await command.press('Enter')
  await btn('Apply changes', preview)
  await page.waitForTimeout(200)
  await command.fill('Connect @Di')
  await page.getByRole('option', { name: /Disc1/ }).first().waitFor()
  await snap('mention-list')
  await command.press('Tab')
  assert.match(await command.inputValue(), /@Disc1/)
  await command.press('End')
  await command.pressSequentially('and @Disc2')
  await command.press('Tab')
  await command.pressSequentially('with a rope.')
  await command.press('Enter')
  await preview.waitFor()
  await btn('Apply changes', preview)
  await run('Make the rope longer.')
  await run('Remove friction from the ramp.')
  await run('Add water at the bottom.')
  await run('Now show me the forces acting on both balls.')
  let p = await read()
  assert.equal(p.assembly.parts.length, 3)
  assert.equal(p.assembly.parts[2].mass, p.assembly.parts[0].mass * 2)
  assert.equal(p.assembly.links[0].type, 'rope')
  assert.equal(p.assembly.parts[1].friction, 0)
  assert.equal(p.assembly.waters.length, 1)
  assert.equal(p.display['Net force'], true)
  assert.equal(p.marks.length, 2)
  await btn('Undo')
  const undo = await read('undo-changes')
  assert.equal(undo.display['Net force'], false)
  await btn('Redo')
  assert.equal(await page.locator('.context-tags button').count(), 2)
  await page.locator('.context-tags button').first().click()
  assert.equal(await page.locator('.context-tags button').count(), 1)
  await snap('command-applied')
  await btn('Simulate')
  await btn('Run experiment')
  await btn('Pause')
  await command.fill('Set @Disc2 mass to 3.5 kg')
  await command.press('Enter')
  await btn('Apply changes', preview)
  p = await read('sim-edit')
  assert.equal(p.assembly.parts.find((o) => o.name === 'Disc 2').mass, 3.5)
  assert.equal(p.assembly.parts.find((o) => o.name === 'Disc 1').mass, 1)
  await localOnly(page)
  await run('የጨረቃ ስበት ተጠቀም')
  p = await read('moon-edit')
  assert.equal(p.p.g, 1.62)
  await btn('What if?')
  await page.locator('.stats').waitFor()
  await run('Set gravity to 3.71')
  assert.match(await page.locator('.simulation .surface-label').first().textContent(), /3.71/)
  await btn('What if?')
  await command.fill('Set @Missing mass to 6')
  await command.press('Enter')
  await page.locator('.cmd-alert').waitFor()
  await snap('command-missing')
  await command.press('Escape')
  await btn('New drawing')
  await command.fill('A 5 kg ball rolling down a 30 degree ramp, friction 0.12')
  await command.press('Enter')
  await page.locator('.build-layout').waitFor()
  await btn('Run experiment')
  await btn('Pause')
  await btn('Language')
  await command.fill('ስበትን ግማሽ አድርግ')
  await command.press('Enter')
  await preview.waitFor()
  await snap('command-amharic')
  await btn('ለውጦቹን ተግብር', preview)
  assert.deepEqual(errors, [])
  console.log(
    'PASS offline command previews, dismissal, chained canvas edits, @mentions, undo/redo, measurements, compare A and Amharic commands',
  )
} catch (err) {
  await snap('commands-error')
  throw err
} finally {
  await browser.close()
}
