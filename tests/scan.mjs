import assert from 'node:assert/strict'
import { readdirSync,writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { boot,origin } from './driver.mjs'
import { cases, fixture } from './scan-fixtures.mjs'
const {page,go,browser,errors}=await boot()
const folder=process.env.PHYSINK_TEST_LITE?join(process.env.PHYSINK_TEST_LITE,'dist'):process.env.PHYSINK_QA==='1'?'dist-qa':'dist'
const worker=readdirSync(folder+'/assets').find(n=>n.startsWith('photo.worker-'))
assert.ok(worker)
const locations=[],sizes=[]
const request=page.context()
request.on('request',r=>{
  if(r.url().startsWith('http')&&!r.url().startsWith(origin+'/'))errors.push(r.url())
  if(/opencv|\/api\/(?:interpret|connect|tutor|edit)/.test(r.url()))locations.push(r.url())
})
const repeat=Number(process.env.PHYSINK_SCAN_REPEATS||1)
const rows=[]
function expected(kind){
  if(kind==='blank')return []
  if(['multi','tilted-boxes','grid'].includes(kind))return ['box','box','box','disk','disk','track']
  return ['disk','triangle']
}
function types(outlines){
  return outlines.map(o=>o.type==='polygon'&&o.points.length===3?'triangle':o.type).sort()
}
function metrics(kind,outlines) {
  const need=expected(kind), found=types(outlines)
  let tp=0
  for(const object of outlines){
    const name=types([object])[0],i=need.indexOf(name)
    if(i!==-1){tp++;need.splice(i,1)}
  }
  let incline
  const tri=outlines.find(o=>o.type==='polygon'&&o.points.length===3)
  if(tri){
    const p=tri.points.slice().sort((a,b)=>a.y-b.y)
    const toe=Math.abs(p[1].x-p[0].x)>Math.abs(p[2].x-p[0].x)?p[1]:p[2]
    incline=Math.round(Math.atan2(toe.y-p[0].y,Math.abs(toe.x-p[0].x))*1800/Math.PI)*.1
  }
  return {found,tp,miss:need.length,extra:found.length-tp,incline,exact:!need.length&&tp===found.length}
}
try{
  await go()
  await page.evaluate(async()=>{await navigator.serviceWorker.ready})
  assert.deepEqual(locations,[])
  await page.evaluate((worker)=>{
    window.reader=new Worker('/assets/'+worker,{type:'module'})
    window.reader.onerror=e=>{window.issue=String(e.message)}
  },worker)
  for(let r=0;r<repeat;r++)for(const kind of cases){
    const url=await page.evaluate(fixture,{kind,seed:1223+r*27})
    if(!r)writeFileSync('qa/scan-'+kind+'.jpg',Buffer.from(url.split(',')[1],'base64'))
    const outputs=await page.evaluate(async (url)=>{
      const img=new Image();img.src=url;await img.decode()
      const w=img.width,h=img.height,c=document.createElement('canvas')
      c.width=w;c.height=h
      const cx=c.getContext('2d',{willReadFrequently:true})
      cx.drawImage(img,0,0);const rgba=cx.getImageData(0,0,w,h).data
      function read(legacy){
        return new Promise((resolve,reject)=>{
          const stop=setTimeout(()=>reject(Error(window.issue||'worker timeout')),22000)
          window.reader.onmessage=e=>{clearTimeout(stop);if(e.data)resolve(e.data);else reject(Error('reader failure'))}
          window.reader.postMessage({w,h,rgba,legacy})
        })
      }
      const base=await read(true)
      const next=await read(false)
      return {base,next}
    },url)
    const base=metrics(kind,outputs.base.outlines),next=metrics(kind,outputs.next.outlines)
    const info=outputs.next.info
    const oldMs=Math.round(outputs.base.info.elapsedMs)
    const ms=Math.round(info.elapsedMs-info.initMs)
    const init=Math.round(info.initMs)
    const entry={kind,iteration:r+1,oldMs,ms,init,base,next,info}
    rows.push(entry)
    if(!r||!next.exact) console.log(kind.padEnd(15),oldMs,base.exact?'ok':base.found.join(','),'→',ms,next.exact?'ok':next.found.join(','),info.engine,Math.round(info.angle*10)/10,info.rules,info.perspective?'page':'',next.incline?.toFixed(1)||'',init)
    if(info.engine==='OpenCV')sizes.push(info.elapsedMs)
    if(!r&&!next.exact)writeFileSync('qa/scan-'+kind+'.json',JSON.stringify(outputs.next,null,2))
  }
  function summary(name,field){
    const sum=(key)=>rows.reduce((n,row)=>n+Number(row[name][key]),0)
    const count=rows.length
    const tp=sum('tp'),extra=sum('extra'),miss=sum('miss')
    const times=rows.map(row=>row[field]).sort((a,b)=>a-b)
    return {exact:sum('exact'),count,tp,extra,miss,precision:tp/(tp+extra),recall:tp/(tp+miss),median:times[Math.floor(count/2)],p90:times[Math.floor(count*.9)]}
  }
  const base=summary('base','oldMs'),next=summary('next','ms')
  console.log(JSON.stringify({base,next,worker:sizes.length,locations}))
  writeFileSync('qa/scan-results.json',JSON.stringify({base,next,rows},null,2))
  await page.evaluate(()=>window.reader.terminate())
  assert.deepEqual(errors,[])
  assert.ok(locations.every(u=>/\/vision\/opencv/.test(u)))
  assert.equal(sizes.length,repeat*(cases.length-1))
  assert.equal(next.exact,next.count)
  assert.ok(next.exact>=base.exact)
  assert.ok(rows.every(row=>!row.next.incline||Math.abs(row.next.incline-26.6)<4))
}finally{await browser.close()}