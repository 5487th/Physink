import { signedArea, distance, type Point } from './assembly.ts'
import { box, hull, path, loopShape, thin, type Outline } from './outline.ts'
import { finishOutlines } from './inkTrace.ts'
import { coords, type Mat, type CV, type Pool } from './photoNormalize.ts'

// Count long lines in a projection of the leveled page. Restrict erasure to
// repeated rules of roughly constant spacing, and retain higher contrast ink
// and crossings. A lone horizontal rail or a ramp base remains an object.
export function removeRules(ink:Mat,weak:number,vertical=false) {
  const w=ink.cols,h=ink.rows,p=ink.data
  const length=vertical?h:w, rows=vertical?w:h
  const index=(x:number,y:number)=>vertical?x*w+y:y*w+x
  const bands:{start:number;end:number;level:number}[]=[]
  for(let y=0;y<rows;y++) {
    let count=0,sum=0
    for(let x=0;x<length;x++){
      const value=p[index(x,y)]
      if(value>=weak){count++;sum+=value}
    }
    if(count<.42*length)continue
    const last=bands.at(-1)
    if(last&&last.end>=y-2){
      last.end=y;last.level=Math.max(last.level,sum/count)
    }else bands.push({start:y,end:y,level:sum/count})
  }
  if(bands.length<4)return 0
  const gaps=bands.slice(1).map((b,i)=>b.start-bands[i].start).sort((a,b)=>a-b)
  const typical=gaps[Math.floor(gaps.length/2)]
  if(typical<7||gaps.filter(gap=>Math.abs(gap-typical)<=Math.max(4,typical*.31)).length<gaps.length*.45)return 0
  const strengths=bands.map(b=>b.level).sort((a,b)=>a-b)
  const mid=strengths[Math.floor(strengths.length/2)]
  let removed=0
  const aligned=(y:number)=>bands.some(b=>Math.abs(b.start-y)<=Math.max(3,typical*.13))
  for(const band of bands){
    if(band.end-band.start>typical*.4||band.level>mid*1.8+10)continue
    if(!aligned(band.start-typical)&&!aligned(band.start+typical))continue
    const lo=Math.max(0,band.start-2),hi=Math.min(rows-1,band.end+2)
    const bridge=Math.max(weak,Math.min(18,band.level*.51))
    // A slanted stroke can enter and leave a rule in different columns.
    // Keep local bridges along these crossings even in low contrast ink.
    const intervals=new Uint8Array(length)
    for(let x=0;x<length;x++){
      if((lo>0&&p[index(x,lo-1)]>=bridge)||(hi+1<rows&&p[index(x,hi+1)]>=bridge)){
        intervals.fill(1,Math.max(0,x-6),Math.min(length,x+7))
      }
    }
    for(let x=0;x<length;x++){
      if(intervals[x])continue
      for(let y=lo;y<=hi;y++)if(p[index(x,y)]<band.level*1.42+5)p[index(x,y)]=0
    }
    removed++
  }
  return removed
}

function centerline(points:Point[],size:number) {
  const bounds=box(points),byX=bounds.width>bounds.height
  const long=Math.max(bounds.width,bounds.height)
  const end=(p:Point)=>byX?p.x:p.y
  const up=(p:Point)=>byX?p.y:p.x
  const pointsByCol=new Map<number,{min:number;max:number}>()
  for(const pt of points) {
    const k=end(pt),y=up(pt),col=pointsByCol.get(k)
    if(!col)pointsByCol.set(k,{min:y,max:y})
    else {col.min=Math.min(col.min,y);col.max=Math.max(col.max,y)}
  }
  const samples=[...pointsByCol.keys()].sort((a,b)=>a-b).map(k=>{
    const col=pointsByCol.get(k)!,y=(col.min+col.max)*.5
    return byX?{x:k,y}:{x:y,y:k}
  })
  const rail=thin(samples,Math.max(3,long*.02))
  if(rail.length<2||rail.length>20||distance(rail[0],rail.at(-1)!)<.6*long||long<.122*size)return
  return path('track',rail)
}
function shape(points:Point[],area:number,r:number,min:number) {
  const poly=hull(points),b=box(poly)
  const size=Math.max(b.width,b.height)
  if(size<min || Math.min(b.width,b.height)<.72*min||area/Math.abs(signedArea(poly))<.45)return
  const grow=2*r+3
  const stroke=poly.map(p=>({
    x:b.center.x+(p.x-b.center.x)*(1+grow/b.width),
    y:b.center.y+(p.y-b.center.y)*(1+grow/b.height)
  }))
  const result=loopShape(stroke)
  // A grid intersection can clip a corner, giving an otherwise rectangular
  // contour one or two extra vertices. Require a high fill ratio and real
  // support near all four corners before restoring the box.
  if (result?.type==='polygon' && result.points.length>=4 && result.points.length<=8 &&
      Math.abs(signedArea(poly))/(b.width*b.height)>.89 && [b.left,b.right].every(x=>[b.top,b.bottom].every(y=>
      poly.some(p=>Math.abs(p.x-x)<.15*b.width && Math.abs(p.y-y)<.15*b.height))))
    return {type:'box' as const,center:b.center,width:b.width+grow,height:b.height+grow,angle:0,points:[]}
  return result
}

export function contoursOf(cv:CV,binary:Mat,{own}:Pool) {
  const w=binary.cols,h=binary.rows, size=Math.max(w,h)
  const radius=Math.max(1,Math.round(size/300))
  const kernel=own(cv.getStructuringElement(cv.MORPH_ELLIPSE,new cv.Size(2*radius+1,2*radius+1)))
  const closed=own(new cv.Mat())
  cv.morphologyEx(binary,closed,cv.MORPH_CLOSE,kernel)
  cv.dilate(closed,closed,kernel)
  const contours=own(new cv.MatVector()),hierarchy=own(new cv.Mat()),approx=own(new cv.Mat())
  cv.findContours(closed,contours,hierarchy,cv.RETR_CCOMP,cv.CHAIN_APPROX_NONE)
  if(contours.size()>4500)return []
  const min=Math.max(12,size*.033),minArea=min*min*.3
  const sorted:{i:number;area:number;parent:number}[]=[]
  for(let i=0;i<contours.size();i++){
    const c=contours.get(i)
    try{
      const area=cv.contourArea(c)
      if(area>minArea&&area<w*h*.85)sorted.push({i,area,parent:hierarchy.data32S[4*i+3]})
    } finally {c.delete()}
  }
  sorted.sort((a,b)=>b.area-a.area)
  const data=binary.data
  const result:Outline[]=[]
  const enclosed=new Set<number>()
  for(const {i,area,parent} of sorted.filter(c=>c.parent>=0).slice(0,80)) {
    const c=contours.get(i)
    try {
      // Keep sub-pixel jitter out of the hull without prematurely turning
      // circles into regular polygons.
      cv.approxPolyDP(c,approx,Math.max(.9,cv.arcLength(c,true)*.0024),true)
      const outline=shape(coords(approx),area,radius,min)
      if(!outline)continue
      result.push(outline);enclosed.add(parent)
    } finally {c.delete()}
  }
  for(const {i,area} of sorted.filter(c=>c.parent<0&&!enclosed.has(c.i)).slice(0,80)){
    const c=contours.get(i)
    try{
      cv.approxPolyDP(c,approx,1.1,true)
      const p=coords(approx),b=box(p)
      const span=Math.hypot(b.width,b.height),long=Math.max(b.width,b.height)
      if(long<1.4*min||p.length<2)continue
      const outside=hull(p)
      const surface=Math.abs(signedArea(outside))
      if(!surface)continue
      if(area>.73*surface && surface>.065*span**2 && Math.min(b.width,b.height)>min) {
        let inside=0
        for(let y=b.top;y<=b.bottom;y++)
          for(let x=b.left;x<=b.right;x++)if(data[y*w+x])inside++
        if(inside>.45*surface){
          const o=loopShape(outside)
          if(o)result.push(o)
          continue
        }
      }
      if(long<size*.12 || area>span*size*.044)continue
      const rail=centerline(coords(c),size)
      if(rail && (rail.points.length<7 || long>size*.20))result.push(rail)
    } finally {c.delete()}
  }
  return finishOutlines(result,radius).slice(0,64)
}