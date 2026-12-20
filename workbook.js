// Read a small, first-sheet XLSX transaction table locally. No formulas or external links.
const decoder=new TextDecoder('utf-8',{fatal:true});
const xml=(str)=>{if(/<!DOCTYPE|<!ENTITY/i.test(str))throw Error('Unsupported workbook XML.');const doc=new DOMParser().parseFromString(str,'application/xml');if(doc.getElementsByTagName('parsererror').length)throw Error('Invalid workbook XML.');return doc};
const all=(node,name)=>[...node.querySelectorAll('*')].filter(n=>n.localName?.split(':').at(-1)===name);
const first=(node,name)=>all(node,name)[0];
const csv=v=>'"'+String(v??'').replaceAll('"','""')+'"';
async function unzip(bytes){
 if(bytes.length>5000000||bytes.length<22)throw Error('Choose an Excel workbook under 5 MB.');
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=i=>dv.getUint16(i,true),u32=i=>dv.getUint32(i,true);
 let end=bytes.length-22;while(end>=Math.max(0,bytes.length-65557)&&u32(end)!==0x06054b50)end--;
 if(end<0||u32(end)!==0x06054b50||u16(end+4)||u16(end+6)||end+22+u16(end+20)!==bytes.length)throw Error('Invalid or unsupported Excel archive.');
 const count=u16(end+10),size=u32(end+12),offset=u32(end+16);if(count>250||offset+size>end)throw Error('Workbook archive too complex.');
 const files=new Map();let p=offset;
 for(let i=0;i<count;i++){
  if(p+46>offset+size||u32(p)!==0x02014b50)throw Error('Invalid Excel archive directory.');
  const flags=u16(p+8),method=u16(p+10),compressed=u32(p+20),length=u32(p+24),nameLen=u16(p+28),extra=u16(p+30),comment=u16(p+32),local=u32(p+42);
  if(p+46+nameLen+extra+comment>offset+size)throw Error('Invalid workbook archive.');
  const name=decoder.decode(bytes.subarray(p+46,p+46+nameLen));p+=46+nameLen+extra+comment;
  if(flags&1||files.has(name))throw Error('Encrypted or duplicate workbook entries are unsupported.');
  files.set(name,{method,compressed,length,local});
 }
 let total=0;
 return async name=>{
  const f=files.get(name);if(!f)return null;
  const {method,compressed,length,local}=f;total+=length;
  if(length>4000000||total>8000000||local+30>offset||u32(local)!==0x04034b50)throw Error('Workbook data exceeds safe limits.');
  const start=local+30+u16(local+26)+u16(local+28);if(start+compressed>offset)throw Error('Invalid workbook entry.');
  const raw=bytes.subarray(start,start+compressed);
  if(method===0&&raw.length===length)return decoder.decode(raw);
  if(method!==8||typeof DecompressionStream!=='function')throw Error('Workbook compression unsupported. Export as CSV instead.');
  const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();let received=0;const chunks=[];
  try{while(true){const {value,done}=await reader.read();if(done)break;received+=value.length;if(received>length||received>4000000)throw Error('Workbook entry exceeds safe limits.');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
  if(received!==length)throw Error('Invalid workbook entry size.');
  const data=new Uint8Array(received);let at=0;for(const c of chunks){data.set(c,at);at+=c.length}return decoder.decode(data);
 };
}
const currencies=['GEL','USD','EUR','GBP'];
const heading=['Date','Amount','Currency','Merchant','Type','Wallet','Review'];
function amount(v){const n=Number(v);if(!Number.isFinite(n)||Math.abs(n)>99999999||Math.abs(n*100-Math.round(n*100))>0.0001)throw Error('Invalid amount');return Math.round(n*100)}
function dateValue(v,is1904){
 if(/^\d{4}-\d{2}-\d{2}/.test(v))return v.slice(0,10);
 if(/^\d{2}\/\d{2}\/\d{4}$/.test(v))return v;
 if(/^\d+(?:\.\d+)?$/.test(v)){const serial=Math.floor(Number(v)),epoch=Date.UTC(is1904?1904:1899,is1904?0:11,is1904?1:30),date=new Date(epoch+serial*86400000);if(!Number.isFinite(date.getTime())||serial>3000000)throw Error('Invalid Excel date.');return date.toISOString().slice(0,10)}
 throw Error('Invalid transaction date.');
}
const safeName=s=>s.replace(/\b\d{5,}\b/g,'').trim().slice(0,100)||'Bank transaction';
const report=(bank,rows,total,excluded,issues)=>({bank,sheet:bank+' statement',total,excluded,issues,count:rows.length,csv:[heading,...rows].map(r=>r.map(csv).join(',')).join('\n')});
function bogTable(table,is1904){
 const rows=[],issues=[];let total=0,excluded=0;
 for(const [i,r] of table.slice(1).entries()){
  if(r[0]==='Balance')continue;total++;
  try{
   const date=dateValue(r[0],is1904),detail=r[1],m=/^(Payment|Incoming Transfer|Outgoing Transfer|Credit Funds|Income)\s*-\s*Amount:?\s*(GEL|USD|EUR|GBP)\s*([\d.]+)/i.exec(detail.trim());
   const posted=currencies.map((c,k)=>[c,amount(r[k+3]||0)]).filter(([,n])=>n);
   if(!m||posted.length!==1||posted[0][0]!==m[2].toUpperCase())throw Error('Unclear posted amount');
   const [cur,n]=posted[0],type=m[1].toLowerCase(),out=n<0;
   if(/Foreign Exchange|Funds transfer from electronic till to the deposit/i.test(detail)){excluded++;continue}
   if(out!==['payment','outgoing transfer'].includes(type))throw Error('Unexpected transaction direction');
   let name=type==='payment'?(/Merchant:\s*([^,;]+)/i.exec(detail)?.[1]?.trim()||'Card payment'):type==='incoming transfer'?'Incoming transfer':type==='outgoing transfer'?'Outgoing transfer':type==='credit funds'?'Card credit':'Bank deposit';
   let review=type!=='payment'||/P2P|6012/.test(detail)?'Check whether this is a transfer or refund':'';
   if(Math.round(Number(m[3])*100)!==Math.abs(n)){name='Card adjustment';review='Posted amount differs from original transaction amount; verify adjustment'}
   rows.push([date,(Math.abs(n)/100).toFixed(2),cur,safeName(name),out?'expense':'income','BOG',review]);
  }catch(e){issues.push('Row '+(i+2)+': '+e.message)}
 }
 return report('BOG',rows,total,excluded,issues);
}
function tbcTable(table,summary,is1904){
 const rows=[],issues=[];let total=0,excluded=0;
 const cur=summary.find(r=>r[1]==='Currency:')?.[2],opening=summary.find(r=>r[1]==='Starting Balance:')?.[2];
 if(!currencies.includes(cur)||opening==null||opening==='')throw Error('TBC account currency or opening balance is missing.');
 let previous=amount(opening);
 for(const [i,r] of table.slice(2).entries()){
  total++;
  try{
   const d=dateValue(r[0],is1904),debit=amount(r[3]||0),credit=amount(r[4]||0),bal=amount(r[5]),out=debit>0;
   const reconciles=previous===null||previous+credit-debit===bal;previous=bal;
   if(!r[5]||debit<0||credit<0||Boolean(debit)===Boolean(credit)||!reconciles)throw Error('Unclear movement or running balance mismatch');
   const detail=r[1]||'',more=detail+' '+(r[2]||'')+' '+(r[6]||'');
   if(/Currency exchange|Transfer to own account|Transfer between your accounts|დეპოზიტზე თანხის ჩარიცხვა|საკუთარ ანგარიშებს შორის გადარიცხვა|კონვერტაცია/i.test(more)){excluded++;continue}
   const pos=/^POS(?: wallet)?\s*-\s*([^,;]+)/i.exec(detail);
   const name=pos?pos[1].trim():/Private transfer|პირადი გადარიცხვა/i.test(detail)?(out?'Outgoing transfer':'Incoming transfer'):'Bank movement';
   const review=!pos||!out||/P2P|6012|თანხის განაღდება/i.test(more)?'Check whether this is a transfer, cash movement or refund':'';
   rows.push([d,((debit||credit)/100).toFixed(2),cur,safeName(name),out?'expense':'income','TBC',review]);
  }catch(e){previous=null;issues.push('Row '+(i+3)+': '+e.message)}
 }
 return report('TBC',rows,total,excluded,issues);
}
export async function workbookToCsv(bytes){
 const read=await unzip(bytes),bookText=await read('xl/workbook.xml'),relText=await read('xl/_rels/workbook.xml.rels');
 if(!bookText||!relText)throw Error('Choose a standard .xlsx workbook.');
 const book=xml(bookText),sheets=all(book,'sheet'),rels=xml(relText);if(!sheets.length||sheets.length>8)throw Error('Use a workbook with 1–8 worksheets.');
 const sharedText=await read('xl/sharedStrings.xml'),shared=sharedText?all(xml(sharedText),'si').map(si=>all(si,'t').map(t=>t.textContent).join('')):[];
 const is1904=['1','true'].includes(first(book,'workbookPr')?.getAttribute('date1904'));
 const tables=[];
 for(const sheet of sheets){
  const id=sheet.getAttribute('r:id'),rel=all(rels,'Relationship').find(r=>r.getAttribute('Id')===id);
  if(!rel||rel.getAttribute('TargetMode')==='External')throw Error('Worksheet is unavailable.');
  const target=rel.getAttribute('Target')||'',path=target.startsWith('/')?target.slice(1):'xl/'+target;
  if(!/^xl\/worksheets\/[^/]+\.xml$/.test(path))throw Error('Unsupported worksheet path.');
  const sheetText=await read(path);if(!sheetText)throw Error('Worksheet is missing.');
  const rows=all(xml(sheetText),'row'),table=[];if(rows.length>1000)throw Error('Split large statements into sheets of at most 1000 rows.');
  for(const row of rows){
   const cells=[];for(const cell of all(row,'c')){
    const address=/^([A-Z]{1,3})\d+$/.exec(cell.getAttribute('r')||'');if(!address)throw Error('Invalid worksheet cell.');
    const col=[...address[1]].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1;if(col>=32)throw Error('Use at most 32 transaction columns.');
    if(first(cell,'f'))throw Error('Formula cells are not supported. Paste values or export as CSV.');
    const t=cell.getAttribute('t'),raw=first(cell,'v')?.textContent||'',value=t==='s'?shared[Number(raw)]:t==='inlineStr'?all(cell,'t').map(n=>n.textContent).join(''):raw;
    if(value===undefined||t==='e')throw Error('Invalid spreadsheet cell.');
    cells[col]=value;
   }
   if(cells.some(v=>String(v??'').trim()))table.push(Array.from({length:cells.length},(_,i)=>String(cells[i]??'')));
  }
  tables.push(table);
 }
 const bog=tables.find(t=>t[0]?.[0]==='Date'&&t[0][1]==='Details'&&currencies.every((c,i)=>t[0][i+3]===c));
 if(bog)return bogTable(bog,is1904);
 const tbc=tables.find(t=>t[1]?.[0]==='Date'&&t[1][3]==='Paid Out'&&t[1][4]==='Paid In'&&t[1][5]==='Balance');
 if(tbc){const summary=tables.find(t=>t.some(r=>r[1]==='Currency:'));if(!summary)throw Error('TBC Summary worksheet is missing.');return tbcTable(tbc,summary,is1904)}
 const table=tables[0],width=table[0]?.length||0,dateIndex=table[0]?.findIndex(v=>v.trim().toLowerCase()==='date');
 if(table.length<2||table.length>501||dateIndex<0)throw Error('Use the first worksheet with a transaction header and 1–500 rows.');
 const result=table.map((r,i)=>{if(r.length>width&&r.slice(width).some(Boolean))throw Error('Worksheet has data outside the header.');return Array.from({length:width},(_,j)=>csv(i&&j===dateIndex?dateValue(r[j]||'',is1904):r[j])).join(',')}).join('\n');
 if(result.length>200000)throw Error('Workbook text exceeds 200 KB.');
 return {csv:result,count:table.length-1,sheet:'Transaction worksheet'};
}
