import { boot, origin } from './driver.mjs'
import { fixture } from './scan-fixtures.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const {page,browser,btn,go,errors,snap,drag,getfile}=await boot()
const context=page.context()
const outbound=[],posted=[]
context.on('request', r=>{
  if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outbound.push(r.url())
  if(r.method()==='POST')posted.push(new URL(r.url()).pathname)
})
const upload=async (kind)=>{
  const url=await page.evaluate(fixture,{kind})
  await page.locator('.pad input[type=file]').setInputFiles({name:kind+'.jpg',mimeType:'image/jpeg',buffer:Buffer.from(url.split(',')[1],'base64')})
  await page.locator('.pad[data-images="1"]').waitFor()
}
async function project(name){
  await btn('Export');await getfile('Experiment · JSON',name+'.json')
  return JSON.parse(readFileSync('qa/'+name+'.json','utf8')).project
}
const compare=async name=>{
  await page.locator('.trace-report').filter({hasText:name}).waitFor({timeout:19000})
  const labels=await page.locator('.body-key button').allTextContents()
  assert.ok(labels.some(s=>s.includes('Ramp'))&&labels.some(s=>s.includes('Disc')),labels.join(' / '))
}
try{
  await go()
  await page.evaluate(async()=>{await navigator.serviceWorker.ready})
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
  await btn('Start drawing')
  await upload('mixed')
  await btn('Pencil (P)')
  await drag([[210,180],[221,185],[232,182]],true)
  const before=await project('scan-source')
  assert.ok(before.marks.some(m=>m.type==='pencil'))
  assert.ok(before.marks.some(m=>m.type==='image'))
  await btn('Simulate')
  await compare('OpenCV')
  await snap('scan-open-review')
  await btn('Run experiment')
  await btn('Pause')
  await btn('Split view')
  await page.locator('.pad canvas').first().waitFor()
  await snap('scan-split')
  const after=await project('scan-finished')
  assert.deepEqual(after.marks,before.marks)
  assert.equal(after.assembly.parts.length,2)
  await page.waitForFunction(async()=>!!(await caches.match('/vision/opencv-4.13.0.wasm')))
  await context.setOffline(true)
  await page.reload()
  await btn('Start drawing')
  await upload('pencil')
  await btn('Simulate')
  await compare('OpenCV')
  await snap('scan-offline-pencil')
  await btn('Cancel')
  await btn('Pencil (P)')
  await drag([[240,125],[260,127]])
  await btn('Undo');await btn('Redo')
  const saved=await project('scan-offline')
  assert.equal(saved.marks.length,2)
  // Remove only the optional reader from this disposable test profile.
  // With the server unreachable the cached worker must still trace with TS.
  await page.evaluate(async()=>{
    for(const key of await caches.keys()){
      const c=await caches.open(key)
      for(const r of await c.keys())if(r.url.includes('/vision/'))await c.delete(r)
    }
  })
  await page.reload()
  await btn('Start drawing')
  await upload('rough')
  await btn('Simulate')
  await compare('TypeScript')
  await btn('Run experiment')
  await page.locator('.simulation .readouts').waitFor()
  await btn('Pause')
  assert.deepEqual(outbound,[])
  assert.deepEqual(posted,[])
  assert.deepEqual(errors,[])
  console.log('PASS offline OpenCV after reload, unmodified editable image and pen, no server posts, TS fallback without WASM')
}catch(e){await snap('scan-offline-error');throw e}finally{await browser.close()}