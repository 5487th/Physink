import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, copyFileSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
mkdirSync('qa', {recursive: true})
const root = join(mkdtempSync('qa/website-'), 'physink')
const pub = join(root, 'public')
const save = (name, value) => writeFileSync(join(root, name), JSON.stringify(value, null, 2) + '\n')
mkdirSync(join(pub, 'downloads'), {recursive: true})
mkdirSync(join(root, 'api'))
// Stage only the browser release and the verified, lightweight Windows download.
for (const dir of ['', 'assets', 'vision']) {
  mkdirSync(join(pub, dir), {recursive:true})
  for (const file of readdirSync(join('dist',dir), {withFileTypes: true})) {
    if (!file.isFile() || !/^[\w.-]+\.(?:css|woff2?|ttf|js|wasm|svg|txt|html|pdf)$/.test(file.name)) continue
    if (!dir && !['mark.svg','sw.js','index.html','lobe-icons-LICENSE.txt'].includes(file.name)) continue
    copyFileSync(join('dist',dir,file.name), join(pub,dir,file.name))
  }
}
const html = readFileSync('dist/index.html', 'utf8').replace('<head>', '<head>\n    <meta name="physink-web" content="1" />')
writeFileSync(join(pub,'index.html'), html)
const lite = readFileSync('Physink Lite.zip')
if (lite.length > 20_000_000 || lite.length < 1_000_000) throw Error('Unexpected Windows release size')
writeFileSync(join(pub, 'downloads/physink-lite.zip'), lite)
writeFileSync(join(pub, 'downloads/physink-lite.zip.sha256'), createHash('sha256').update(lite).digest('hex') + '  physink-lite.zip\n')
const bundle = await build({
  entryPoints: ['server/web.ts'], outfile: join(root, 'api/[op].js'),
  platform: 'node', target: 'node24', format: 'esm', bundle: true, minify: true, metafile: true,
  banner: { js: "import {createRequire} from 'node:module';const require=createRequire(import.meta.url);" }
})
if (Object.keys(bundle.metafile.inputs).some(file => /^server\/(engine|installer|school|onDevice|modelIO|modelPins|managed)\.ts$/.test(file))) throw Error('Unexpected backend in hosted build')
save('package.json', {name:'physink', private:true, type:'module', engines:{node:'24.x'}})
save('vercel.json', {
  framework: null,
  outputDirectory:'public',
  installCommand:'',
  buildCommand:'',
  functions: { 'api/*.js': {maxDuration:90} },
  headers: [
    {source:'/(.*)', headers:[
      {key:'X-Content-Type-Options',value:'nosniff'}, {key:'Referrer-Policy',value:'no-referrer'},
      {key:'X-Frame-Options',value:'DENY'},
      {key:'Content-Security-Policy',value:"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}
    ]},
    {source:'/sw.js',headers:[{key:'Cache-Control',value:'no-cache'}]},
    {source:'/downloads/physink-lite.zip', headers:[{key:'Content-Disposition',value:'attachment; filename="Physink Lite.zip"'}]}
  ]
})
writeFileSync('qa/web-path.txt',root)
console.log('Ready to publish',root)
