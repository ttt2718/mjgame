import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,rmSync} from 'node:fs'
import {createHash} from 'node:crypto'
rmSync('dist',{recursive:true,force:true})
mkdirSync('dist')
for(const file of ['assets','manifest.webmanifest','index.html','LICENSE-majiang.txt'])cpSync(file,'dist/'+file,{recursive:true})
cpSync('encoder/riichi.wasm','dist/riichi.wasm')
cpSync('network/s42.wasm','dist/s42.wasm')
cpSync('network/LICENSE.AGPL','dist/LICENSE.AGPL.txt')
cpSync('network/model-identity.json','dist/model-identity.json')
writeFileSync('dist/NOTICE.txt',[
  '雀研 2.0 · Mortal v4 · haor/Mortal-S42 · xzhe121/Mortal-S42-onnx',
  'Source (including changes, build scripts & licenses): https://github.com/ttt2718/mjgame',
  '2026-12-27: ported libriichi and inference to browser WASM. FP32 weights repacked for SIMD.',
  '2026-12-28: integrated Epsilon-Prism v760 from mahjong-practice 85376dd and EpsilonJAX 171b5a3; weights and shape table unchanged.',
  'Original release notice follows.',
  ...['network/NOTICE','network/LICENSE','encoder/THIRD-PARTY.txt','epsilon/NOTICE-EpsilonJAX.txt','epsilon/LICENSE-weights.txt','epsilon/LICENSE-Nyanten.md'].map(path=>readFileSync(path,'utf8'))
].join('\n\n'))
await build({entryPoints:['src/app.js','src/worker.js','src/style.css'],outdir:'dist',bundle:true,external:['./assets/*'],target:'safari15.4',format:'iife',minify:true,charset:'utf8',legalComments:'inline'})
const files=readdirSync('dist',{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>f.parentPath.slice(4).replaceAll('\\','/').slice(1)+(f.parentPath==='dist'?'':'/')+f.name).sort()
const hash=createHash('sha256')
const src=readFileSync('src/sw.js','utf8')
hash.update(src)
for (const name of files) hash.update(name).update(readFileSync('dist/'+name))
const version=hash.digest('hex').slice(0,12)
writeFileSync('dist/sw.js',src.replace('__VERSION__',JSON.stringify(version)).replace('__FILES__',JSON.stringify(files)))
console.log('Release',version,files)

// The worker checks integrity and manages these immutable chunks separately.
mkdirSync('dist/model')
for(const p of JSON.parse(readFileSync('network/model/parts.json'))){
  const path='network/model/'+p.name
  const data=readFileSync(path)
  if(data.length!==p.size || createHash('sha256').update(data).digest('hex')!==p.hash)
    throw Error('Missing or corrupt model part '+p.name)
  cpSync(path,'dist/model/'+p.name)
}
cpSync('epsilon','dist/epsilon',{recursive:true})
