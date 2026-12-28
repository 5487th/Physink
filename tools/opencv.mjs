// One-time dependency preparation. Normal build, startup and runtime are offline.
// OpenCV official 4.13.0 JS distribution, Apache-2.0. Keep the authors' notices
// and describe our modifications alongside the unmodified WebAssembly bytes.
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const version = '4.13.0'
const out = 'public/vision'
const doc = 'https://docs.opencv.org/'+version+'/opencv.js'
const repo='https://raw.githubusercontent.com/opencv/opencv/'+version+'/'
const hash=data=>createHash('sha256').update(data).digest('hex')
async function dependency(file,source,pin) {
  let bytes
  if(existsSync('qa/'+file)) bytes=readFileSync('qa/'+file)
  else {
    const response=await fetch(source,{signal:AbortSignal.timeout(120000)})
    if(!response.ok) throw Error('Could not download '+file)
    bytes=Buffer.from(await response.arrayBuffer())
  }
  if(hash(bytes)!==pin) throw Error('Unexpected OpenCV source. Verify upstream before updating the pin.')
  return bytes
}
const js=await dependency('opencv-'+version+'.js',doc,'63366510248adf3a7eddf3e793dd825404efb7df3749f4d6f8557c7fa4ca8aa0')
const license=await dependency('opencv-LICENSE.txt',repo+'LICENSE','cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30')
const notice=await dependency('opencv-COPYRIGHT.txt',repo+'COPYRIGHT','854538f426422b0f989a5e5b7641e5943753d10ef29ea54901dcd36039e43f58')
const start='var cv = (function()', end="if (typeof exports === 'object' && typeof module ==="
const source=js.toString('utf8')
const prefix='var wasmBinaryFile="data:application/octet-stream;base64,'
const offset=source.indexOf(prefix)+prefix.length
const wasm=Buffer.from(source.slice(offset,source.indexOf('"',offset)),'base64')
if(!WebAssembly.validate(wasm)) throw Error('Missing Wasm payload')
let factory=source.slice(source.indexOf(start),source.lastIndexOf(end))
  .replace(/var wasmBinaryFile="data:application\/octet-stream;base64,[A-Za-z0-9+/=]+"/,'var wasmBinaryFile="opencv-'+version+'.wasm"')
  .replace(/function createNamedFunction\(name,body\).*?\(body\)\}/,'function createNamedFunction(name,body){return Object.defineProperty(function(){return body.apply(this,arguments)},"name",{value:makeLegalFunctionName(name)})}')
  .replace('return new Function("dynCall","rawFunction",body)(dynCall,rawFunction)','return function(){return dynCall(rawFunction,...arguments)}')
// Older embind also constructs two kinds of invokers indirectly. Fixed
// closures implement argument marshalling, cleanup and overload arity.
factory=factory.replace(/function craftInvokerFunction\([\s\S]+?(?=function heap32VectorToArray)/,`function craftInvokerFunction(name,types,cls,invoke,fn){
  const method=types[1]!=null && cls!=null, count=types.length-2, start=method?1:2
  const needs=types.slice(start).some(t=>t.destructorFunction===undefined)
  const call=function(...args){
    if(args.length!==count)throwBindingError(name+' expects '+count+' arguments')
    const stack=needs?[]:null, wired=[]
    let value
    try{
      if(method)wired.push(types[1].toWireType(stack,this))
      for(let i=0;i<count;i++)wired.push(types[i+2].toWireType(stack,args[i]))
      value=invoke(fn,...wired)
    }finally{
      if(stack)runDestructors(stack)
      else for(let i=0;i<wired.length;i++)types[start+i].destructorFunction?.(wired[i])
    }
    if(types[0].name!=='void')return types[0].fromWireType(value)
  }
  return Object.defineProperties(call,{name:{value:makeLegalFunctionName(name)},length:{value:count}})
}
`).replace(/function __emval_get_method_caller\([\s\S]+?(?=function __emval_get_property)/,`function __emval_get_method_caller(count,ptr){
  const types=__emval_lookupTypes(count,ptr)
  return __emval_addMethodCaller(function(handle,name,destructors,args){
    const values=[]
    let offset=0
    try{
      for(const type of types.slice(1)){
        values.push(type.readValueFromPointer(args+offset));offset+=type.argPackAdvance
      }
      const value=handle[name](...values)
      if(!types[0].isVoid)return types[0].toWireType(destructors,value)
    }finally{values.forEach((value,i)=>types[1+i].deleteObject?.(value))}
  })
}
`)
if(/new Function|new_\(Function|eval\(|;base64,AGFz/.test(factory)||!factory.startsWith(start))throw Error('Inspect updated Emscripten glue')
const built = '// OpenCV '+version+' (Apache-2.0), adapted by Physink. See OpenCV.txt.\n'+factory+
  '\nexport function init(wasmBinary){return new Promise((resolve,reject)=>{const module={wasmBinary,onRuntimeInitialized(){resolve({cv:module})},onAbort:()=>reject(Error("OpenCV initialization failed"))}; cv(module)})}\n'
mkdirSync(out,{recursive:true})
writeFileSync(out+'/opencv-'+version+'.wasm',wasm)
writeFileSync(out+'/opencv-'+version+'.js',built)
writeFileSync(out+'/OpenCV.txt',[
  'OpenCV '+version,doc,'Original archive SHA-256 '+hash(js),'WebAssembly SHA-256 '+hash(wasm),
  'Changes by Physink: extract unmodified WebAssembly, package Emscripten loader as an ES module and replace dynamic function construction with fixed closures.',
  notice,license,
].join('\n\n'))
console.log({wasm:wasm.length,js:built.length,sha256:[hash(wasm),hash(built)]})