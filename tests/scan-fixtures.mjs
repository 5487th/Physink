// Development-only procedural fixtures. No photos of students or AI outputs.
// This function is serialized by Playwright into its isolated page.
export function fixture({kind,seed=1223}) {
  const w=990,h=704,W=852,H=582
  const c=document.createElement('canvas');c.width=w;c.height=h
  const ctx=c.getContext('2d',{willReadFrequently:true})
  const perspective=kind==='perspective'||kind==='mixed'
  const tilt=kind==='tilted'||kind==='mixed'||kind==='tilted-boxes'
  const rules=['tilted','ruled','mixed','tilted-boxes','grid','ruled-pencil'].includes(kind)
  const faint=['pencil','ruled-pencil','mixed'].includes(kind)
  const dark=kind==='chalk'
  const multi=['multi','tilted-boxes','grid'].includes(kind)
  const grain=kind==='noise'||kind==='mixed'||kind==='ruled-pencil'
  const angle=tilt?(kind==='tilted'?-12:9)*Math.PI/180:0
  let state=seed
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  function project(x,y) {
    if(perspective){
      // A plane viewed along a slanted line of sight.
      const u=(x/W-.5),v=(y/H-.5)
      const z=1+.21*u-.13*v
      return [w/2+(u*755-v*57)/z,h/2+(u*53+v*531)/z]
    }
    const X=x-W/2,Y=y-H/2
    return [w/2+X*Math.cos(angle)-Y*Math.sin(angle),h/2+X*Math.sin(angle)+Y*Math.cos(angle)]
  }
  ctx.fillStyle=perspective?'#494039':dark?'#1c3532':'#e7e6de'
  ctx.fillRect(0,0,w,h)
  ctx.save()
  if(perspective){
    ctx.beginPath();ctx.moveTo(...project(0,0))
    for(const p of [[W,0],[W,H],[0,H]])ctx.lineTo(...project(...p))
    ctx.closePath();ctx.clip()
  }
  const shade=ctx.createLinearGradient(35,80,w-50,h)
  shade.addColorStop(0,dark?'#22382f':'#faf9e9')
  shade.addColorStop(.18,dark?'#182527':'#e4dfd8')
  shade.addColorStop(.51,dark?'#2a483f':'#faf9ef')
  shade.addColorStop(1,dark?'#293a36':'#e2ddcd')
  ctx.fillStyle=shade;ctx.fillRect(0,0,w,h)
  ctx.lineJoin='round';ctx.lineCap='round'
  function pen(points,wiggle=0,closed=false) {
    ctx.beginPath();ctx.moveTo(...project(...points[0]))
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i-1],[tx,ty]=points[i],n=Math.ceil(Math.hypot(tx-x,ty-y)/7)
      for(let j=1;j<=n;j++){
        const a=x+(tx-x)*j/n,b=y+(ty-y)*j/n
        ctx.lineTo(...project(a+wiggle*(Math.sin((i*15+j)*.59)+.9*(rand()-.5)),b+wiggle*(Math.cos((j+i*9)*.3)+.8*(rand()-.5))))
      }
    }
    if(closed)ctx.closePath()
    ctx.stroke()
  }
  if(rules) {
    ctx.strokeStyle=faint?'rgba(36,80,148,.22)':'rgba(45,93,166,.40)'
    ctx.lineWidth=kind==='tilted-boxes'?1.8:2.1
    for(let y=perspective?20:-130;y<(perspective?H:H+145);y+=36)pen([[perspective?0:-170,y],[perspective?W:W+170,y]])
    if(kind==='grid')for(let x=-95;x<w;x+=36)pen([[x,-140],[x,h+100]])
  }
  ctx.strokeStyle=dark?'#fbffef':faint?'rgba(22,27,33,.145)':'#23365b'
  ctx.lineWidth=faint?4.3:5
  function loop(x,y,r) {
    const p=[]
    for(let i=0;i<=42;i++){
      const t=i*Math.PI/21
      p.push([x+(r+2.2*Math.sin(3*t))*Math.cos(t),y+(r+1.5*Math.sin(5*t))*Math.sin(t)])
    }
    pen(p,.95,true)
  }
  if(multi){
    for(const x of [111,346,587])pen([[x,239],[x+119,241],[x+122,358],[x-2,355],[x+2,240]],1.7)
    loop(216,111,57);loop(576,108,48)
    pen([[65,490],[297,488],[781,491]],1.4)
  }else if(kind!=='blank') {
    pen([[101,173],[98,334],[101,508],[767,505],[555,401],[104,173]],1.8)
    loop(293,184,65)
    // Handwriting and a rough measurement tick should not become bodies.
    ctx.lineWidth=faint?3.3:3
    pen([[409,77],[388,78],[385,93],[401,91],[410,102],[405,114],[389,115]],.6)
    pen([[419,78],[418,114]],.3);pen([[432,92],[419,102],[435,114]],.6)
    pen([[465,92],[448,94],[447,110],[466,105],[466,89],[466,124],[447,126]],.5)
  }
  if(['shadow','pencil','mixed','noise','ruled-pencil'].includes(kind)){
    const shadow=ctx.createLinearGradient(30,414,830,220)
    shadow.addColorStop(0,'#17192800');shadow.addColorStop(.22,'#12152270');shadow.addColorStop(.42,'#14162058');shadow.addColorStop(.58,'#1016260f');shadow.addColorStop(.90,'#09071459')
    ctx.fillStyle=shadow;ctx.fillRect(0,0,w,h)
  }
  if(grain){
    const pixels=ctx.getImageData(0,0,w,h),data=pixels.data
    for(let i=0;i<data.length;i+=4){
      const delta=(rand()+rand()-1)*(faint?10:22)+(rand()>.9997?-63:0)
      for(let j=0;j<3;j++)data[i+j]+=delta
    }
    ctx.putImageData(pixels,0,0)
  }
  ctx.restore()
  return c.toDataURL('image/jpeg',kind==='noise'?.46:.78)
}
export const cases=['rough','tilted','ruled','pencil','multi','shadow','noise','perspective','tilted-boxes','grid','ruled-pencil','mixed','chalk','blank']