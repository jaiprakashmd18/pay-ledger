import { build } from 'esbuild'
import { mkdirSync,copyFileSync,cpSync } from 'node:fs'
mkdirSync('dist',{recursive:true})
for (const file of ['index.html','styles.css','manifest.webmanifest','icon.svg','icon-gel.png','icon-letter.png','icon-diamond.png']) copyFileSync('public/'+file,'dist/'+file)
for (const file of ['pdf.mjs','pdf.worker.mjs']) copyFileSync('node_modules/pdfjs-dist/legacy/build/'+file,'dist/'+file)
for(const dir of ['standard_fonts','cmaps']) cpSync('node_modules/pdfjs-dist/'+dir,'dist/pdf-'+dir,{recursive:true})
await build({entryPoints:['app.js'],bundle:true,minify:true,outfile:'dist/app.js',target:'es2022',format:'iife'})
