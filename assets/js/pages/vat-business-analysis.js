(function(){
 'use strict';
 const widths=[180,140,210,104],results=new Map(),visible=new Map();
 const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
 const clean=value=>String(value??'').trim(),key=value=>clean(value).replace(/\s+/g,'');
 const unique=values=>[...new Set(values.flat().map(clean).filter(Boolean))];
 const read=(row,names)=>{for(const name of names){const field=Object.keys(row||{}).find(label=>label.replace(/\*/g,'').trim()===name);if(field!==undefined&&row[field]!==undefined&&row[field]!==null&&row[field]!=='')return row[field];}return '';};
 const goodsKeys=['货物或应税劳务名称','货物或应税劳务、服务名称','货物或应税劳务、服务名称（商品名称）','goodsName','itemName','productName'];
 const labels={pending:'待分析',consistent:'未见明显不一致',attention:'需关注',insufficient:'资料不足'};
 let record=null,revision=0,loading=0,busy=false,dialog,trigger;
 function tableRows(table){
  if(Array.isArray(table))return table;
  return (table?.rows||[]).map(row=>Array.isArray(row)?Object.fromEntries((table.headers||[]).map((label,index)=>[label.replace(/\*/g,'').trim(),row[index]])):row);
 }
 function invoices(){
  const tables=['增值税销项税发票清单','增值税进项税发票清单'];
  const imported=tables.some(name=>record?.data?.[name]);
  const source=imported?tables.flatMap((name,index)=>tableRows(record?.data?.[name]).map(row=>({...row,side:index?'purchase':'sales'}))):window.VatInvoiceData?.rows||window.VatInvoices?.rows||[];
  return source.map((raw,index)=>{
   const side=read(raw,['side','发票类型']);
   const purchase=['purchase','进项','进项税'].includes(side);
   const items=Array.isArray(raw.items)?raw.items:Array.isArray(raw.lineItems)?raw.lineItems:[];
   const goods=unique([read(raw,goodsKeys),...items.map(item=>read(item,goodsKeys))]);
   return {raw,goods,id:clean(read(raw,['id','发票号码','invoiceNumber']))||String(index),
    side:purchase?'purchase':'sales',
    company:clean(read(raw,['company','被审计单位公司名称','被审计单位公司名称*'])),
    taxNo:clean(read(raw,['taxNo','本方税号'])),
    counterparty:clean(read(raw,['counterparty','购销方名称','对手方名称',...(purchase?['销方名称','销售方名称']:['购方名称','购买方名称'])])),
    cpTaxNo:clean(read(raw,['cpTaxNo','购销方税号','对手方税号',...(purchase?['销方识别号','销售方纳税人识别号']:['购方识别号','购买方纳税人识别号'])])),
    date:clean(read(raw,['date','发票日期','开票日期'])),
    number:clean(read(raw,['invoiceNumber','发票号码','electronicNumber','数电票号码']))};
  });
 }
 function masterCategory(invoice){
  const sales=invoice.side==='sales',name=sales?'客户主档信息':'供应商主档信息';
  const rows=tableRows(record?.data?.[name]);
  const label=sales?'销售类别':'采购类别',type=sales?'客户':'供应商';
  return unique(rows.filter(row=>{
   const company=read(row,['被审计单位公司名称']);
   if(company&&key(company)!==key(invoice.company))return false;
   const tax=read(row,[type+'税号']);
   return tax&&invoice.cpTaxNo?key(tax)===key(invoice.cpTaxNo):key(read(row,[type+'名称']))===key(invoice.counterparty);
  }).map(row=>read(row,[label])));
 }
 function sellerInfo(invoice){
  const sales=invoice.side==='sales',raw=invoice.raw;
  const name=clean(read(raw,['sellerName','销方名称']))||(sales?invoice.company:invoice.counterparty);
  const tax=clean(read(raw,['sellerTaxNo','销方识别号']))||(sales?invoice.taxNo:invoice.cpTaxNo);
  const registry=record?.registry||window.VatInvoiceData?.registry||[];
  const matches=registry.filter(row=>{
   const ownTax=read(row,['tax','credit','税号','统一社会信用代码']);
   return tax&&ownTax?key(tax)===key(ownTax):Boolean(name)&&key(read(row,['name','企业名称','公司名称']))===key(name);
  });
  const scope=unique([read(raw,['sellerBusinessScope','销方经营范围']),...matches.map(row=>read(row,['scope','经营范围']))]);
  const industry=unique(matches.map(row=>read(row,['industry','行业'])));
  return {name,tax,scope,industry};
 }
 function evidence(name,mode){
  const company=document.getElementById('vatCompanyFilter')?.value,tax=document.getElementById('vatTaxNoFilter')?.value;
  const begin=document.getElementById('vatBeginDate')?.value,end=document.getElementById('vatEndDate')?.value;
  const companyExclude=document.getElementById('vatCompanyExclude')?.checked,taxExclude=document.getElementById('vatTaxNoExclude')?.checked;
  const list=invoices().filter(row=>key(row.counterparty)===key(name)&&
   (mode==='compare'||mode===row.side)&&(!company||company==='all'||(companyExclude?row.company!==company:row.company===company))&&
   (!tax||tax==='all'||(taxExclude?row.taxNo!==tax:row.taxNo===tax))&&(!begin||row.date>=begin)&&(!end||row.date<=end));
  return list.map(invoice=>{
   const sales=invoice.side==='sales',seller=sellerInfo(invoice);
   const category=unique([read(invoice.raw,sales?['salesCategory','销售类别']:['purchaseCategory','采购类别']),...masterCategory(invoice)]);
   return {...invoice,category,seller};
  });
 }
 function model(name,mode){
  const rows=evidence(name,mode),missing=[];
  if(!rows.length)missing.push('当前范围内的发票数据');
  if(rows.some(row=>!row.goods.length))missing.push('货物或应税劳务名称');
  if(rows.some(row=>!row.category.length))missing.push('销售/采购类别');
  if(rows.some(row=>!row.seller.scope.length))missing.push('销方工商经营范围');
  // Exact evidence snapshots prevent results being reused after uploads or master-data changes.
  const signature=JSON.stringify({name,mode,rows:rows.map(row=>({id:row.id,date:row.date,goods:row.goods,category:row.category,seller:row.seller}))});
  const result=results.get(signature);
  return {name,mode,rows,signature,status:missing.length?'insufficient':result?.status||'pending',reason:missing.length?'缺少：'+missing.join('、'):result?.reason||'尚未进行语义分析',missing};
 }
 function lines(data,get){
  const sides=data.mode==='compare'?['sales','purchase']:[data.mode];
  return sides.map(side=>{
   const values=unique(data.rows.filter(row=>row.side===side).flatMap(get));
   const text=values.join('；')||'—';
   return '<span class="vba-line" title="'+esc(text)+'">'+(data.mode==='compare'?'<i class="'+side+'">'+(side==='sales'?'销':'进')+'</i>':'')+'<span>'+esc(text)+'</span></span>';
  }).join('');
 }
 function cells(row,mode){
  const data=model(row.name,mode),id=JSON.stringify([row.name,mode]);visible.set(id,data);
  return '<td class="vba-cell" data-audit-unit-ignore>'+lines(data,item=>item.goods)+'</td>'+
   '<td class="vba-cell" data-audit-unit-ignore>'+lines(data,item=>item.category)+'</td>'+
   '<td class="vba-cell" data-audit-unit-ignore>'+lines(data,item=>item.seller.scope.map(scope=>item.seller.name+'：'+scope))+'</td>'+
   '<td class="vba-cell" data-audit-unit-ignore><button type="button" class="vba-status is-'+data.status+'" data-vba-detail="'+esc(id)+'" title="'+esc(data.reason)+'">'+labels[data.status]+'</button></td>';
 }
 function refresh(){visible.clear();window.dispatchEvent(new CustomEvent('vat-business-data-ready'));}
 async function load(){
  const task=++loading;
  try{const next=await window.AuditData?.get();if(task!==loading)return;record=next||null;revision++;results.clear();refresh();}
  catch(error){if(task===loading){record=null;revision++;results.clear();refresh();}}
 }
 function message(text){
  let node=document.getElementById('vbaMessage');
  if(!node){node=document.createElement('div');node.id='vbaMessage';node.className='vba-message';node.setAttribute('role','status');document.body.append(node);}
  node.textContent=text;node.hidden=false;clearTimeout(message.timer);message.timer=setTimeout(()=>node.hidden=true,4000);
 }
 function openDetail(data,button){
  trigger=button;
  if(!dialog){dialog=document.createElement('dialog');dialog.className='vba-dialog';dialog.setAttribute('data-audit-unit-ignore','');document.body.append(dialog);dialog.addEventListener('close',()=>{if(trigger?.isConnected)trigger.focus();});}
  dialog.innerHTML='<header><div><h2>经营分析明细</h2><p>'+esc(data.name)+'</p></div><button type="button" class="vba-close" aria-label="关闭">×</button></header>'+
   '<div class="vba-detail-body"><p class="vba-conclusion"><b class="vba-status is-'+data.status+'">'+labels[data.status]+'</b> '+esc(data.reason)+'</p>'+
   '<p class="vba-basis">以发票销方经营范围为主要比对依据，行业为辅助信息；进项交易不以购买方经营范围判断异常。</p>'+
   (data.rows.length?'<div class="vba-detail-scroll"><table><thead><tr><th>方向 / 发票</th><th>货物或应税劳务名称</th><th>销售 / 采购类别</th><th>销方及工商经营范围</th></tr></thead><tbody>'+data.rows.map(row=>'<tr><td>'+(row.side==='sales'?'销项':'进项')+'<br>'+esc(row.number||row.id)+'<br>'+esc(row.date)+'</td><td>'+esc(row.goods.join('；')||'未提供')+'</td><td>'+esc(row.category.join('；')||'未提供')+'</td><td><b>'+esc(row.seller.name||'销方缺失')+'</b><br>'+esc(row.seller.scope.join('；')||'未提供经营范围')+'<small>行业：'+esc(row.seller.industry.join('；')||'未提供')+'</small></td></tr>').join('')+'</tbody></table></div>':'<p class="vba-empty">当前筛选范围内暂无匹配发票</p>')+'</div>'+
   '<footer><button class="btn" type="button" data-vba-close>关闭</button></footer>';
  dialog.querySelectorAll('.vba-close,[data-vba-close]').forEach(node=>node.addEventListener('click',()=>dialog.close()));
  if(!dialog.open)dialog.showModal();
 }
 async function analyze(button){
  if(busy)return;
  const provider=window.VatBusinessSemanticProvider;
  if(typeof provider?.analyze!=='function'){message('尚未接入经营一致性语义分析服务；已展示上传数据，未生成 AI 预警。');return;}
  const table=button.closest('.vat-structure-card')?.querySelector('.vat-structure-table');
  const ids=[...table.querySelectorAll('[data-vba-detail]')].map(node=>node.dataset.vbaDetail);
  const batch=ids.map(id=>visible.get(id)).filter(data=>data&&!data.missing.length);
  if(!batch.length){message('当前页资料不足，请先补齐商品名称、业务类别和销方工商经营范围。');return;}
  const version=revision;
  busy=true;button.disabled=true;button.querySelector('span').textContent='分析中…';
  try{
   const items=batch.map((data,index)=>({id:String(index),counterparty:data.name,mode:data.mode,evidence:data.rows.map(row=>({goods:row.goods,category:row.category,seller:row.seller,invoiceNumber:row.number,date:row.date}))}));
   const output=await provider.analyze({items});
   if(version!==revision){message('数据已变化，请重新分析。');return;}
   if(!Array.isArray(output)||output.length!==batch.length)throw Error('语义分析返回结果不完整');
   const checked=new Map();
   output.forEach(result=>{
    if(!/^(0|[1-9]\d*)$/.test(String(result.id))||!batch[Number(result.id)]||checked.has(String(result.id))||!['consistent','attention','insufficient'].includes(result.status)||typeof result.reason!=='string'||!result.reason.trim())throw Error('语义分析返回结果无效');
    checked.set(String(result.id),{status:result.status,reason:result.reason});
   });
   batch.forEach((data,index)=>results.set(data.signature,checked.get(String(index))));refresh();message('当前页经营一致性分析完成');
  }catch(error){message(error.message||'分析失败，未改动已有结果');}
  finally{busy=false;button.disabled=false;button.querySelector('span').textContent='经营一致性分析';}
 }
 window.VatBusinessAnalysis=Object.freeze({width:widths.reduce((sum,value)=>sum+value,0),
  colgroup:()=>widths.map(width=>'<col data-ba-base-width="'+width+'" style="width:'+width+'px">').join(''),
  groupHead:()=>'<th colspan="4" class="vba-group no-sort no-filter">经营分析</th>',
  subHeads:mode=>['货物或应税劳务名称',mode==='sales'?'销售类别':mode==='purchase'?'采购类别':'销售 / 采购类别','工商经营范围','预警'].map(label=>'<th class="vba-header no-sort no-filter" data-audit-unit-ignore'+(label==='工商经营范围'?' title="销项比对被审计单位经营范围；进项比对供应商经营范围，行业仅作辅助"':'')+'>'+label+'</th>').join(''),
  cells,model,reload:load});
 document.addEventListener('DOMContentLoaded',()=>{
  document.querySelectorAll('.vat-structure-card .vat-head-actions').forEach(wrap=>{
   const button=document.createElement('button');button.type='button';button.className='btn';button.innerHTML='<img src="../assets/icons/lucide/file-check-2.svg" width="14" height="14" alt=""><span>经营一致性分析</span>';button.title='分析当前页的商品名称、业务类别与销方经营范围';button.dataset.vbaAnalyze='';wrap.prepend(button);
  });
  document.addEventListener('click',event=>{
   const button=event.target.closest('[data-vba-detail]');
   if(button){const data=visible.get(button.dataset.vbaDetail);if(data)openDetail(data,button);}
   const action=event.target.closest('[data-vba-analyze]');if(action)analyze(action);
  });
  window.addEventListener('audit-data-updated',event=>{if(!event.detail?.settingsOnly)load();});
  document.querySelectorAll('#vatCompanyFilter,#vatTaxNoFilter,#vatBeginDate,#vatEndDate,#vatCompanyExclude,#vatTaxNoExclude').forEach(node=>node.addEventListener('change',refresh));
  load();
 });
})();
