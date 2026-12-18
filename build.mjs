import { build } from 'esbuild'
import { mkdirSync,copyFileSync } from 'node:fs'
mkdirSync('dist',{recursive:true})
for (const file of ['index.html','styles.css','manifest.webmanifest','icon.svg']) copyFileSync('public/'+file,'dist/'+file)
await build({entryPoints:['app.js'],bundle:true,minify:true,outfile:'dist/app.js',target:'es2022',format:'iife'})
