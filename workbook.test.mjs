import assert from 'node:assert/strict'
import {deflateRawSync} from 'node:zlib'
import {Window} from 'happy-dom'
import {workbookToCsv} from './workbook.js'
import {statementRows} from './upgrade.js'
globalThis.DOMParser=new Window().DOMParser
const wrap=body=>'<worksheet><sheetData>'+body+'</sheetData></worksheet>'
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;')
const row=(n,cells)=>'<row>'+cells.map((v,i)=>v==null?'':typeof v==='number'?'<c r="'+String.fromCharCode(65+i)+n+'"><v>'+v+'</v></c>':'<c r="'+String.fromCharCode(65+i)+n+'" t="inlineStr"><is><t>'+escape(v)+'</t></is></c>').join('')+'</row>'
function archive(entries){
 const chunks=[],directory=[];let offset=0,size=0
 for(const [name,value] of Object.entries(entries)){
  const n=Buffer.from(name),raw=Buffer.from(value),compressed=deflateRawSync(raw),local=Buffer.alloc(30),central=Buffer.alloc(46)
  local.writeUInt32LE(0x04034b50);local.writeUInt16LE(8,8);local.writeUInt32LE(compressed.length,18);local.writeUInt32LE(raw.length,22);local.writeUInt16LE(n.length,26)
  central.writeUInt32LE(0x02014b50);central.writeUInt16LE(8,10);central.writeUInt32LE(compressed.length,20);central.writeUInt32LE(raw.length,24);central.writeUInt16LE(n.length,28);central.writeUInt32LE(offset,42)
  chunks.push(local,n,compressed);directory.push(central,n);offset+=local.length+n.length+compressed.length;size+=central.length+n.length
 }
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(Object.keys(entries).length,8);end.writeUInt16LE(Object.keys(entries).length,10);end.writeUInt32LE(size,12);end.writeUInt32LE(offset,16)
 return Buffer.concat([...chunks,...directory,end])
}
function book(sheets){
 const names=Object.keys(sheets),entries={'xl/workbook.xml':'<workbook xmlns:r="urn:relationships"><sheets>'+names.map((n,i)=>'<sheet name="'+n+'" r:id="rId'+i+'"/>').join('')+'</sheets></workbook>','xl/_rels/workbook.xml.rels':'<Relationships>'+names.map((n,i)=>'<Relationship Id="rId'+i+'" Target="worksheets/sheet'+i+'.xml"/>').join('')+'</Relationships>'}
 names.forEach((n,i)=>entries['xl/worksheets/sheet'+i+'.xml']=wrap(sheets[n]));return archive(entries)
}
let result=await workbookToCsv(book({Details:row(1,['Account Statement']),Transactions:row(1,['Date','Details',null,'GEL','USD','EUR','GBP'])+row(2,['18/12/2026','Payment - Amount: GEL5.00; Merchant: Example store, Georgia',null,-5])+row(3,['18/12/2026','Payment - Amount GEL2.00; Funds transfer from electronic till to the deposit',null,-2])+row(4,['Balance',null,null,93])}))
assert.equal(result.bank,'BOG');assert.equal(result.count,1);assert.equal(result.excluded,1);assert.equal(result.total,2)
assert.equal(statementRows(result.csv,'BOG','2000-01-01','2026-12-21')[0].x.a,500)
result=await workbookToCsv(book({Summary:row(1,['','Currency:','GEL'])+row(2,['','Starting Balance:',100]),Other:row(1,['თარიღი'])+row(2,['Date','Description','Additional Information','Paid Out','Paid In','Balance','Type'])+row(3,[46374,'POS - Example store',null,10,null,90,'Expense'])+row(4,[46374,'Currency exchange',null,null,5,95,'კონვერტაცია'])+row(5,[46374,'Private transfer',null,null,2,97,'Income'])}))
assert.equal(result.bank,'TBC');assert.equal(result.count,2);assert.equal(result.excluded,1);assert.equal(result.issues.length,0)
const tbc=statementRows(result.csv,'TBC','2000-01-01','2026-12-21');assert.equal(tbc[0].x.a,1000);assert.equal(tbc[1].x.kind,'income');assert.ok(tbc[1].review)
result=await workbookToCsv(book({Sheet:row(1,['Date','Amount','Currency','Merchant','Type'])+row(2,[46374,7,'GEL','Test','expense'])}))
assert.equal(statementRows(result.csv,'BOG','2000-01-01','2026-12-21')[0].x.a,700)
await assert.rejects(workbookToCsv(book({Sheet:row(1,['Date','Amount','Currency','Merchant'])+'<row><c r="A2"><f>1+1</f><v>2</v></c></row>'})),/Formula cells/)
await assert.rejects(workbookToCsv(new Uint8Array([1,2,3])),/workbook/)
console.log('Excel ZIP extraction, BOG and TBC worksheet recognition, transaction reconciliation and formula rejection passed')
