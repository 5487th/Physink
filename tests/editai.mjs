import assert from 'node:assert/strict'
import {make} from '../src/schema.ts'
import {part} from '../src/assembly.ts'
import {applyPlan} from '../src/patch.ts'
import {aliases,references} from '../src/editSchema.ts'
import {origin} from './driver.mjs'
assert.equal(process.env.PHYSINK_QA,'1')
async function call(op,body={}){
 const r=await fetch(origin+'/api/'+op,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(127000)})
 const result=await r.json()
 console.log(op,r.status,JSON.stringify(result).slice(0,430))
 assert.equal(r.status,200)
 return result
}
const {kind,p,rolling}=make('ramp')
let setup={kind,p,rolling,assembly:{duration:3,pixelsPerMeter:48,floor:true,parts:[
part('first',{name:'Ball 1',mass:2,x:2,y:5}),part('slope',{name:'Ramp 1',shape:'polygon',fixed:true,width:6,height:3,x:4,y:1,vertices:[{x:-2,y:-1},{x:4,y:-1},{x:-2,y:2}]})],links:[]}}
const history=[]
let recent=[]
async function edit(instruction,selected=[]){
 const ids=aliases(setup.assembly)
 const d={setup,selected,mentioned:references(instruction,ids).mentioned,recent,history:history.slice(-4),time:0,samples:[],am:false,playing:false,live:false,vectors:'Original sketch: one disc over a slope',instruction}
 const result=await call('edit',d)
 const patch=applyPlan(d,result)
 setup=patch.setup;recent=aliases(setup.assembly).filter(x=>patch.focus.includes(x.id)).map(x=>x.token)
 history.push(instruction)
}
try{
 await call('connect')
 await edit('Add another ball twice as heavy.',['B1'])
 assert.equal(setup.assembly.parts.length,3)
 assert.equal(setup.assembly.parts[2].mass,4)
 await edit('Connect @Ball1 and @Ball2 with a rope.')
 const rope=setup.assembly.links[0]
 assert.equal(rope.type,'rope');assert.ok(rope.a)
 await edit('Make the rope longer.')
 assert.ok(setup.assembly.links[0].length>rope.length)
 await edit('Remove friction from the ramp.')
 assert.equal(setup.assembly.parts[1].friction,0)
 await edit('Add water at the bottom.')
 assert.equal(setup.assembly.waters.length,1)
 assert.equal(setup.assembly.parts[0].mass,2)
 console.log('PASS on-device Qwen incremental edits through HTTP and scene validation')
}finally{await call('disconnect')}
