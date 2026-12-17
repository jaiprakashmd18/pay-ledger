import { build } from 'esbuild'
import { mkdirSync,copyFileSync } from 'node:fs'
mkdirSync('dist',{recursive:true})
copyFileSync('public/index.html','dist/index.html')
await build({entryPoints:['app.js'],bundle:true,minify:true,outfile:'dist/app.js',target:'es2022',format:'iife'})
