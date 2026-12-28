import type { OpenCV } from '@opencvjs/types'
import { box } from './outline.ts'
import { distance, type Point } from './assembly.ts'

export type CV = typeof OpenCV
export type Mat = OpenCV.Mat
type Allocation = { delete: () => void }
// Emscripten objects do not participate in normal JS garbage collection.
// Release every image and kernel on success, early returns and exceptions.
export function scope() {
  const allocated: Allocation[] = []
  const own = <T extends Allocation>(resource:T) => { allocated.push(resource);return resource }
  const release = () => {
    while(allocated.length) allocated.pop()!.delete()
  }
  return { own, release }
}
export type Pool = ReturnType<typeof scope>
export function coords(mat: Mat) {
  const p:Point[]=[]
  for(let i=0;i<mat.data32S.length;i+=2)p.push({x:mat.data32S[i],y:mat.data32S[i+1]})
  return p
}
const midpoint=(p:Point[],key:'x'|'y')=>p.reduce((v,a)=>v+a[key],0)/p.length
function order(corners:Point[]) {
  const cx=midpoint(corners,'x'),cy=midpoint(corners,'y')
  corners.sort((a,b)=>Math.atan2(a.y-cy,a.x-cx)-Math.atan2(b.y-cy,b.x-cx))
  const score=corners.map(p=>p.x+p.y), i=score.indexOf(Math.min(...score))
  return corners.slice(i).concat(corners.slice(0,i))
}
// A sheet on a darker desk is only rectified when all four paper edges
// are visible. Never stretch a drawn ramp into a page.
export function sheetCorners(cv:CV, gray:Mat, {own}:Pool) {
  const w=gray.cols,h=gray.rows
  if(Math.min(w,h)<120)return
  const mask=own(new cv.Mat()), path=own(new cv.Mat()), hierarchy=own(new cv.Mat())
  const contours=own(new cv.MatVector())
  const kernel=own(cv.getStructuringElement(cv.MORPH_RECT,new cv.Size(7,7)))
  const count=w*h
  const pixels=gray.data
  let inner=0,outer=0
  for(let i=1;i<65;i++){
    const x=Math.floor(w*i/65),y=Math.floor(h*i/65)
    outer+=pixels[x]+pixels[count-w+x]+pixels[y*w]+pixels[y*w+w-1]
    inner+=pixels[Math.floor(h*.32)*w+x]+pixels[Math.floor(h*.64)*w+x]+pixels[y*w+Math.floor(w*.3)]+pixels[y*w+Math.floor(w*.7)]
  }
  outer/=256;inner/=256
  if(inner-outer<25)return
  for(const ratio of [0.38,0.2,0.6]){
    cv.threshold(gray,mask,outer+ratio*(inner-outer),255,cv.THRESH_BINARY)
    cv.morphologyEx(mask,mask,cv.MORPH_CLOSE,kernel)
    cv.findContours(mask,contours,hierarchy,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE)
    for(let i=0;i<Math.min(400,contours.size());i++){
      const c=contours.get(i)
      try {
        const area=cv.contourArea(c)
        if(area<count*.34||area>count*.98)continue
        cv.approxPolyDP(c,path,.021*cv.arcLength(c,true),true)
        if(path.rows!==4||!cv.isContourConvex(path))continue
        const q=order(coords(path))
        if(q.some(p=>p.x<2||p.y<2||p.x>w-3||p.y>h-3)) continue
        const bounds=box(q)
        if(bounds.width<.58*w||bounds.height<.58*h)continue
        const sides=q.map((p,i)=>distance(p,q[(i+1)%4]))
        if(sides.some((n,i)=>n<.45*sides[(i+2)%4]))continue
        return q
      } finally { c.delete() }
    }
  }
}

// Opposite edge averages approximate the undistorted aspect ratio. A narrow
// inset removes the page border. The transform is used on a working copy.
export function rectify(cv:CV,gray:Mat,q:Point[],{own}:Pool) {
  const [a,b,c,d]=q
  const w=Math.round((distance(a,b)+distance(d,c))*.5)
  const h=Math.round((distance(a,d)+distance(b,c))*.5)
  const cx=midpoint(q,'x'),cy=midpoint(q,'y')
  const src=own(cv.matFromArray(4,1,cv.CV_32FC2,q.flatMap(p=>[cx+(p.x-cx)*.974,cy+(p.y-cy)*.974])))
  const dest=own(cv.matFromArray(4,1,cv.CV_32FC2,[0,0,w-1,0,w-1,h-1,0,h-1]))
  const M=own(cv.getPerspectiveTransform(src,dest)), out=own(new cv.Mat())
  cv.warpPerspective(gray,out,M,new cv.Size(w,h),cv.INTER_LINEAR,cv.BORDER_REPLICATE)
  return out
}

export function rotateInk(cv:CV,src:Mat,degrees:number,{own}:Pool) {
  const w=src.cols,h=src.rows,c=new cv.Point(w/2,h/2)
  const angle=degrees*Math.PI/180
  const W=Math.ceil(w*Math.cos(angle)+Math.abs(h*Math.sin(angle)))
  const H=Math.ceil(h*Math.cos(angle)+Math.abs(w*Math.sin(angle)))
  const M=own(cv.getRotationMatrix2D(c,degrees,1)),out=own(new cv.Mat())
  M.data64F[2]+=(W-w)/2;M.data64F[5]+=(H-h)/2
  cv.warpAffine(src,out,M,new cv.Size(W,H),cv.INTER_LINEAR,cv.BORDER_CONSTANT,new cv.Scalar(0))
  return out
}
export function level(ink:Mat) {
  const bins=new Uint32Array(256),data=ink.data
  for(const b of data) bins[b]++
  const q=(frac:number)=>{
    let n=0
    for(let i=0;i<256;i++){n+=bins[i];if(n>=frac*data.length)return i}
    return 255
  }
  const median=q(.5),low=q(.8),high=q(.997)
  const floor=median+Math.max(4,2.2*(low-median))
  // Preserve pencil strokes weaker than the old fixed 36-level threshold.
  const threshold=Math.round(Math.min(94,Math.max(floor,median+(high-median)*.24)))
  return {threshold,weak:Math.max(5,Math.round(Math.max(floor*.86,Math.min(13,threshold*.44))))}
}

export function skew(cv:CV, ink:Mat,weak:number,{own}:Pool) {
  const binary=own(new cv.Mat()),lines=own(new cv.Mat())
  // The Hough accumulator only estimates orientation. Bound its cost, and
  // skip it for ruled pages that already align with the camera axes.
  const data=ink.data
  let rowsAligned=0
  for(let y=0;y<ink.rows;y++){
    let width=0
    for(let x=0;x<ink.cols;x+=5)if(data[y*ink.cols+x]>=weak)width+=5
    if(width>ink.cols*.77 && ++rowsAligned>=13)return 0
  }
  const ratio=Math.min(1,480/Math.max(ink.cols,ink.rows))
  const w=Math.round(ink.cols*ratio),h=Math.round(ink.rows*ratio),scale=Math.min(w,h)
  cv.resize(ink,binary,new cv.Size(w,h),0,0,cv.INTER_AREA)
  cv.threshold(binary,binary,weak,255,cv.THRESH_BINARY)
  if(cv.countNonZero(binary)>w*h*.25)return 0
  cv.HoughLinesP(binary,lines,1,Math.PI/360,Math.max(28,Math.round(scale*.12)),scale*.25,Math.max(5,scale*.013))
  const votes:{angle:number;len:number;vertical:boolean;pos:number}[]=[]
  const rows=lines.data32S
  for(let i=0;i<Math.min(rows.length,2800);i+=4){
    const x=rows[i], y=rows[i+1],dx=rows[i+2]-x,dy=rows[i+3]-y
    const vertical=Math.abs(dx)<Math.abs(dy)
    const angle=Math.atan(vertical ? -dx/dy : dy/dx)*180/Math.PI
    const len=Math.hypot(dx,dy)
    if(Math.abs(angle)>24||len<(vertical?h:w)*.24)continue
    const pos=vertical? x+(h*.5-y)*dx/dy : y+(w*.5-x)*dy/dx
    votes.push({angle,len,vertical,pos})
  }
  // Prefer families of parallel page rules. Two perpendicular sides can
  // also establish the page axes, but an isolated incline is never leveled.
  let total=0,degrees=0
  for(const vote of votes){
    const near=votes.filter(v=>Math.abs(v.angle-vote.angle)<1.3)
    const distinct:typeof votes=[]
    for(const l of near){
      if(!distinct.some(v=>v.vertical===l.vertical&&Math.abs(v.pos-l.pos)<scale*.022))distinct.push(l)
    }
    const orthogonal=distinct.some(v=>v.vertical!==vote.vertical)
    if(distinct.length<4&&!orthogonal)continue
    const score=near.reduce((n,v)=>n+v.len,0)
    if(score<=total)continue
    total=score
    degrees=near.reduce((n,v)=>n+v.angle*v.len,0)/score
  }
  return Math.abs(degrees)>.45 ? degrees : 0
}