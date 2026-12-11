(function(){
 'use strict';
 const api=window.VatInvoices;if(!api)return;
 const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
 const format=value=>window.AuditUnit?.formatFromK(value)??Number(value).toLocaleString('zh-CN',{maximumFractionDigits:2});
 const unit=()=>window.AuditUnit?.label||'千元';
 const money=value=>`<span data-audit-unit-ignore data-audit-amount-k="${Number(value)}">${format(value)}</span>`;
 const number=value=>Number(value).toLocaleString('zh-CN');
 const sideLabel=value=>value==='sales'?'销项税':'进项税';
 const states={query:{side:'sales',search:'',begin:'',end:'',status:'',page:1,size:20,selected:new Set(),sort:'date',dir:-1},special:{routine:'1',step:'results',page:1,size:20,selected:new Set(),sort:'date',dir:-1},tax:{editing:false,rows:[],draft:null}};
 const parameters={},hidden=new Map();
 api.routines.forEach(routine=>parameters[routine.id]=Object.fromEntries(routine.filters.map(([key,,value])=>[key,value])));
 let workbook='default';try{workbook=localStorage.getItem('auditCompass.currentWorkbook')||workbook;}catch(error){}
 const scopeKey='auditCompass.vatRoutineParameters.v1:'+workbook,hiddenKey='auditCompass.vatHiddenRoutines.v1:'+workbook;
 try{const saved=JSON.parse(localStorage.getItem(scopeKey)||'null');if(saved)api.routines.forEach(row=>Object.assign(parameters[row.id],saved[row.id]));JSON.parse(localStorage.getItem(hiddenKey)||'[]').forEach(([id,reason])=>hidden.set(id,reason));}catch(error){}
 let hiddenColumns=[...hidden.keys()].join(',');
 function save(){const next=[...hidden.keys()].join(',');if(next!==hiddenColumns){states.special.columnFilters=new Map();if(states.counterparty)states.counterparty.columnFilters=new Map();hiddenColumns=next;}try{localStorage.setItem(scopeKey,JSON.stringify(parameters));localStorage.setItem(hiddenKey,JSON.stringify([...hidden]));}catch(error){}}
 const columns=[['company','被审计单位公司'],['taxNo','本方税号'],['side','发票类型'],['counterparty','购销方名称'],['cpTaxNo','购销方税号'],['invoiceCode','发票代码'],['invoiceNumber','发票号码'],['electronicNumber','数电票号码'],['date','开票日期'],['amount','金额'],['tax','税额'],['total','价税合计'],['status','发票状态'],['summary','备注摘要'],['related','关联关系']];
 const invoiceDefs=columns.map(([key,label])=>({key,label,money:['amount','tax','total'].includes(key),...(key==='side'?{get:row=>sideLabel(row.side)}:{})}));
 const overviewState={columnFilters:new Map(),sort:'id',dir:1};
 states.overview=overviewState;
 function getValue(row,def){return def.get?def.get(row):row[def.key];}
 function displayValue(row,def){const value=getValue(row,def);return value===null||value===undefined?'待导入':def.money?format(value):String(value);}
 function filterColumns(rows,state,defs){
  return rows.filter(row=>[...(state.columnFilters||[])].every(([index,rule])=>{
   const def=defs[index];if(!def)return true;const value=getValue(row,def),label=displayValue(row,def);
   if(rule.type==='range'){if(value===null||value===undefined)return false;const numeric=def.money?(window.AuditUnit?.convert(value,'k')??value):Number(value);return Number.isFinite(numeric)&&(rule.min===null||numeric>=rule.min)&&(rule.max===null||numeric<=rule.max);}
   if(rule.type==='values'){const matched=rule.selected.has(label);return rule.exclude?!matched:matched;}
   return !(rule instanceof Set)||!rule.size||rule.has(label);
  }));
 }
 function sortByDefs(rows,state,defs){const def=defs.find(column=>column?.key===state.sort);if(!def)return [...rows];return [...rows].sort((a,b)=>{const av=getValue(a,def),bv=getValue(b,def);if(av===null||av===undefined)return bv===null||bv===undefined?0:1;if(bv===null||bv===undefined)return -1;return (typeof av==='number'&&typeof bv==='number'?av-bv:String(av).localeCompare(String(bv),'zh-CN'))*state.dir;});}
 function enhanceModelTable(table,state,defs,allRows,render,guard=()=>true){
  if(!table)return;state.columnFilters||=new Map();
  table._auditTableAdapter={filters:state.columnFilters,values:index=>defs[index]?allRows().map(row=>displayValue(row,defs[index])):[],filter:filters=>{if(!guard())return;state.columnFilters=filters;state.page=1;render();},sort:(index,direction)=>{if(!defs[index]||!guard())return;state.sort=defs[index].key;state.dir=direction==='asc'?1:-1;state.page=1;render();}};
  const indexed=table.querySelectorAll('thead th[data-vw-index]');
  (indexed.length?indexed:table.querySelectorAll('thead th')).forEach((th,fallbackIndex)=>{
   const index=indexed.length?Number(th.dataset.vwIndex):fallbackIndex;
   const def=defs[index];if(!def||def.disabled){th.classList.add('no-sort','no-filter');if(th.querySelector('input[type=checkbox]'))th.dataset.fixedColumn='true';return;}
   th.dataset.baColumnGroup='vat-'+def.key;
   th.classList.remove('no-sort','no-filter');th.classList.toggle('ba-filtered',state.columnFilters.has(index));
   th.classList.toggle('no-filter',Boolean(def.noFilter));
   th.classList.toggle('no-sort-only',Boolean(def.sortDisabled));
   th.classList.toggle('ba-sort-asc',state.sort===def.key&&state.dir===1);th.classList.toggle('ba-sort-desc',state.sort===def.key&&state.dir===-1);
   th.setAttribute('aria-sort',state.sort===def.key?(state.dir===1?'ascending':'descending'):'none');
   if(def.label)th.textContent=def.label;
   if(!th.title)th.title=def.label||'';
  });
  delete table.dataset.baEnhanced;table.querySelectorAll('.ba-th-tools').forEach(node=>node.remove());
  window.BankTableTools?.enhance(table);requestAnimationFrame(()=>{if(table.isConnected)window.BankTableTools?.enhance(table);});
 }
 function toast(message){let node=document.getElementById('vwToast');if(!node){node=document.createElement('div');node.id='vwToast';node.className='vw-toast';node.setAttribute('role','status');document.body.append(node);}node.textContent=message;node.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>node.hidden=true,2500);}
 function download(name,head,rows){const csv=[head,...rows].map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');const link=document.createElement('a'),url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function exportInvoices(rows){if(!rows.length){toast('当前范围没有可生成的发票');return;}const sides=new Set(rows.map(row=>row.side)),prefix=sides.size===1?(rows[0].side==='sales'?'销项':'进项'):'';download('增值税_发票明细.csv',columns.map(([key,label])=>['amount','tax','total'].includes(key)?prefix+label+'（'+unit()+'）':label),rows.map(row=>columns.map(([key])=>['amount','tax','total'].includes(key)?format(row[key]):key==='side'?sideLabel(row.side):row[key])));}
 function currentScope(){
  const company=document.getElementById('vatCompanyFilter')?.value,tax=document.getElementById('vatTaxNoFilter')?.value,begin=document.getElementById('vatBeginDate')?.value,end=document.getElementById('vatEndDate')?.value;
  const companyExclude=document.getElementById('vatCompanyExclude')?.checked,taxExclude=document.getElementById('vatTaxNoExclude')?.checked;
  return api.rows.filter(row=>(!company||company==='all'||(companyExclude?row.company!==company:row.company===company))&&(!tax||tax==='all'||(taxExclude?row.taxNo!==tax:row.taxNo===tax))&&(!begin||row.date>=begin)&&(!end||row.date<=end));
 }
 function summary(rows){return {companies:new Set(rows.map(row=>row.company)).size,taxNos:new Set(rows.map(row=>row.taxNo)).size,count:rows.length,amount:rows.reduce((sum,row)=>sum+row.amount,0),tax:rows.reduce((sum,row)=>sum+row.tax,0),total:rows.reduce((sum,row)=>sum+row.total,0)};}
 function metrics(rows){const totals=summary(rows),sides=new Set(rows.map(row=>row.side)),side=sides.size===1?rows[0].side:'',prefix=side==='sales'?'销项':side==='purchase'?'进项':'';return '<div class="vw-metrics">'+[['被审计单位公司',number(totals.companies)],['税号',number(totals.taxNos)],['发票数量',number(totals.count)],['金额',money(totals.amount)],['税额',money(totals.tax)],['价税合计',money(totals.total)]].map(([label,value],index)=>`<div class="${index>2&&side?'vat-'+side:''}"><span>${index>2?prefix:''}${label}</span><b>${value}</b></div>`).join('')+'</div>';}
 function paginate(container,state,total,render){if(window.renderAuditPager)window.renderAuditPager(container,{total,page:state.page,pageSize:state.size,onPage:page=>{state.page=page;render();},onPageSize:size=>{state.size=size;state.page=1;render();}});else {const pages=Math.max(1,Math.ceil(total/state.size));container.innerHTML=`<button class="btn" data-page="${state.page-1}" ${state.page===1?'disabled':''}>上一页</button><span>${state.page}/${pages} · 共${total}条</span><button class="btn" data-page="${state.page+1}" ${state.page===pages?'disabled':''}>下一页</button>`;container.querySelectorAll('button').forEach(button=>button.onclick=()=>{state.page=Number(button.dataset.page);render();});}}
 function sorted(rows,state){return [...rows].sort((a,b)=>{const av=a[state.sort],bv=b[state.sort];return (typeof av==='number'?av-bv:String(av).localeCompare(String(bv),'zh-CN'))*state.dir;});}
 function selected(rows,state){const filtered=rows.filter(row=>state.selected.has(row.id));return filtered.length?filtered:rows;}
 function hitMatrix(){const scope=currentScope();return new Map(api.routines.map(row=>[row.id,api.identify(row.id,scope,parameters[row.id])]));}
 function matrixCount(matrix,row){return api.routines.filter(rule=>!hidden.has(rule.id)&&matrix.get(rule.id).has(row.id)).length;}
 function matrixDefs(matrix){return api.routines.filter(row=>!hidden.has(row.id)).map(row=>({key:'routine-'+row.id,label:row.id,sortDisabled:true,get:item=>matrix.get(row.id).has(item.id)?'已命中':'未命中'})).concat({key:'hitCount',label:'命中个数',get:row=>matrixCount(matrix,row)});}
 function invoiceTable(container,id,rows,state,onRender,hits,allRows=()=>rows){
  state.page=Math.min(state.page,Math.max(1,Math.ceil(rows.length/state.size)));
  const start=(state.page-1)*state.size,list=rows.slice(start,start+state.size);
  const leading=hits?matrixDefs(hits):[],offset=1+leading.length;
  container.innerHTML=`<div class="vw-table-scroll"><table class="table vw-invoice-table ${hits?'vw-matrix-table':''}" id="${id}" data-audit-source-unit="k"><thead><tr><th class="no-sort no-filter vw-select"><input type="checkbox" data-vw-all aria-label="全选当前结果"></th>${leading.map(def=>`<th data-vw-sort="${def.key}" class="${def.key==='routine-'+state.routine?'vw-active-routine':''}" title="${esc(api.routines.find(row=>'routine-'+row.id===def.key)?.name||'同时命中的程序数量')}">${def.label}</th>`).join('')}${columns.map(([key,label])=>`<th data-vw-sort="${key}">${label}</th>`).join('')}</tr></thead><tbody>${list.map(row=>`<tr><td class="vw-select"><input type="checkbox" data-vw-id="${row.id}" aria-label="选择发票${row.invoiceNumber}" ${state.selected.has(row.id)?'checked':''}></td>${leading.map(def=>`<td data-vw-key="${def.key}" class="vw-matrix-cell ${def.key==='routine-'+state.routine?'vw-active-routine':''}" data-audit-unit-ignore>${def.key==='hitCount'?def.get(row):`<span class="vw-hit ${def.get(row)==='已命中'?'is-hit':''}">${def.get(row)==='已命中'?'✓':'—'}</span>`}</td>`).join('')}${columns.map(([key])=>`<td class="${['amount','tax','total'].includes(key)?'vw-amount vat-'+row.side:''}" title="${esc(row[key])}">${['amount','tax','total'].includes(key)?money(row[key]):esc(row[key])}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${columns.length+offset}" class="vw-empty">暂无符合条件的发票</td></tr>`}</tbody></table></div><div class="pagination vw-pager"></div>`;
  const all=container.querySelector('[data-vw-all]'),count=rows.filter(row=>state.selected.has(row.id)).length;
  const widths={company:150,taxNo:158,side:100,counterparty:160,cpTaxNo:158,invoiceCode:110,invoiceNumber:110,electronicNumber:190,date:110,amount:110,tax:100,total:120,status:100,summary:140,related:100};
  const sizes=[32,...leading.map(def=>def.key==='hitCount'?108:46),...columns.map(([key])=>widths[key])],table=container.querySelector('table');
  const colgroup=document.createElement('colgroup');colgroup.innerHTML=sizes.map(width=>`<col data-ba-base-width="${width}" style="width:${width}px">`).join('');table.prepend(colgroup);table.dataset.baFixedColumnWidths='true';table.style.width=sizes.reduce((sum,value)=>sum+value,0)+'px';
  all.checked=!!rows.length&&count===rows.length;all.indeterminate=count>0&&count<rows.length;all.disabled=!rows.length;
  all.onchange=()=>{rows.forEach(row=>{if(all.checked)state.selected.add(row.id);else state.selected.delete(row.id);});onRender();};
  container.querySelectorAll('[data-vw-id]').forEach(input=>input.onchange=()=>{if(input.checked)state.selected.add(input.dataset.vwId);else state.selected.delete(input.dataset.vwId);onRender();});
  const prefix=state.side==='sales'?'销项':state.side==='purchase'?'进项':'';
  const defs=[null,...leading,...invoiceDefs.map(def=>({...def,label:def.money?prefix+def.label:def.label}))];
  enhanceModelTable(container.querySelector('table'),state,defs,allRows,onRender);
  container.querySelectorAll('tbody tr').forEach(tr=>Array.from(tr.cells).forEach((cell,index)=>{const key=columns[index-offset]?.[0];if(key)cell.dataset.vwKey=key;if(key==='side')cell.textContent=sideLabel(list[tr.sectionRowIndex].side);if(!['amount','tax','total'].includes(key))cell.setAttribute('data-audit-unit-ignore','');}));
  paginate(container.querySelector('.vw-pager'),state,rows.length,onRender);window.AuditUnit?.scan(container);
 }
 const queryPane=document.querySelector('#pane-invoice-query .tab-scroll');
 queryPane.innerHTML=`<div class="card vw-card"><div class="head"><div class="title">发票查询</div><div class="vw-tabs" role="tablist"><button class="is-active" data-invoice-side="sales" type="button">销项税</button><button data-invoice-side="purchase" type="button">进项税</button></div></div><div class="content"><form class="vw-query-form"><label>购销方<input name="search" placeholder="名称、税号或发票号码"></label><label>开票日期<input name="begin" type="date"></label><label>至<input name="end" type="date"></label><label>发票状态<select name="status"><option value="">全部</option><option>正常</option><option>作废</option><option>冲销</option></select></label><button class="btn primary" type="submit">查询</button><button class="btn" type="reset">重置筛选</button></form><div id="vwQueryMetrics"></div><div class="vw-table-toolbar"><span id="vwQueryCount"></span><button class="btn" type="button" id="vwQueryColumns">自定义表头</button><button class="btn primary" type="button" id="vwQueryExport">生成发票</button></div><div id="vwQueryTable"></div></div></div>`;
 function queryBaseRows(){const state=states.query;return currentScope().filter(row=>row.side===state.side&&(!state.search||[row.company,row.counterparty,row.taxNo,row.cpTaxNo,row.invoiceCode,row.invoiceNumber,row.electronicNumber].some(value=>value.includes(state.search)))&&(!state.begin||row.date>=state.begin)&&(!state.end||row.date<=state.end)&&(!state.status||row.status===state.status));}
 function queryRows(){return sortByDefs(filterColumns(queryBaseRows(),states.query,[null,...invoiceDefs]),states.query,invoiceDefs);}
 function renderQuery(){const rows=queryRows(),state=states.query;document.getElementById('vwQueryMetrics').innerHTML=metrics(rows);const count=rows.filter(row=>state.selected.has(row.id)).length;document.getElementById('vwQueryCount').textContent=(count?`当前已选 ${count} 张`:'不勾选即默认基于当前结果生成发票')+(state.columnFilters?.size?` · 已筛选 ${state.columnFilters.size} 列`:'');document.getElementById('vwQueryExport').disabled=!rows.length;invoiceTable(document.getElementById('vwQueryTable'),'vwInvoices',rows,state,renderQuery,undefined,queryBaseRows);window.AuditUnit?.scan(queryPane);}
 queryPane.querySelectorAll('[data-invoice-side]').forEach(button=>button.onclick=()=>{states.query.side=button.dataset.invoiceSide;states.query.page=1;queryPane.querySelectorAll('[data-invoice-side]').forEach(item=>item.classList.toggle('is-active',item===button));renderQuery();});
 queryPane.querySelector('form').onsubmit=event=>{event.preventDefault();const form=event.currentTarget;if(form.elements.begin.value&&form.elements.end.value&&form.elements.begin.value>form.elements.end.value){form.elements.end.setCustomValidity('结束日期不得早于开始日期');form.elements.end.reportValidity();return;}form.elements.end.setCustomValidity('');['search','begin','end','status'].forEach(key=>states.query[key]=form.elements[key].value.trim());states.query.page=1;renderQuery();};
 queryPane.querySelector('form').oninput=()=>queryPane.querySelector('[name=end]').setCustomValidity('');
 queryPane.querySelector('form').onreset=()=>{['search','begin','end','status'].forEach(key=>states.query[key]='');states.query.page=1;states.query.sort='date';states.query.dir=-1;states.query.columnFilters=new Map();states.query.selected.clear();renderQuery();};
 document.getElementById('vwQueryExport').onclick=()=>exportInvoices(selected(queryRows(),states.query));
 document.getElementById('vwQueryColumns').onclick=event=>window.openBankColumnChooser?.(event.currentTarget,document.getElementById('vwInvoices'));
 const specialPane=document.querySelector('#pane-special-invoice-query .tab-scroll');
 specialPane.innerHTML=`<div class="vw-steps"><button class="is-active" data-vw-step="results">1 识别结果</button><button data-vw-step="overview">2 识别概览</button></div><div class="vw-special-results"><aside class="vw-rule-sidebar"><div class="vw-sidebar-tabs"><button class="is-active" data-hidden-tab="false">正在查看</button><button data-hidden-tab="true">已隐藏</button></div><div id="vwRuleList"></div></aside><div class="card vw-result-card"><div class="head"><div class="title" id="vwResultTitle"></div><button class="btn primary" type="button" id="vwSpecialExport">生成分析结果</button></div><div class="content"><div class="vw-criteria" id="vwResultCriteria"></div><div id="vwResultMetrics"></div><div id="vwSpecialTable"></div></div></div></div><div class="card vw-special-overview" hidden><div class="head"><div class="title">特定开收票查询识别概览</div><button class="btn primary" type="button" id="vwOverviewExport">生成分析结果</button></div><div class="content"><div class="vw-table-scroll"><table class="table vw-rule-table"><thead><tr><th>序号</th><th>筛选条件</th><th>执行状态</th><th>发票类型</th><th>识别购销方数</th><th>识别购销方价税合计</th><th>识别发票数</th><th>操作</th></tr></thead><tbody id="vwOverviewBody"></tbody></table></div></div></div>`;
 let hiddenTab=false;
 const steps=specialPane.querySelector('.vw-steps');
 steps.innerHTML='<button class="is-active" data-vw-step="results" aria-current="step"><span class="vw-step-number">1</span>识别结果</button><span class="vw-step-connector" aria-hidden="true"></span><button data-vw-step="overview"><span class="vw-step-number">2</span>识别概览</button>';
 const resultHead=specialPane.querySelector('.vw-result-card>.head'),resultTitle=document.getElementById('vwResultTitle');
 const hitBadge=document.createElement('span');hitBadge.className='vw-hit-badge';resultTitle.after(hitBadge);
 resultHead.insertBefore(document.getElementById('vwResultCriteria'),document.getElementById('vwSpecialExport'));
 let resultView='counterparty';
 states.counterparty={page:1,size:20,selected:new Set(),sort:'hitCount',dir:-1,columnFilters:new Map()};
 const resultTabs=document.createElement('div');resultTabs.className='vw-result-tabs';resultTabs.setAttribute('role','tablist');
 resultTabs.innerHTML='<button type="button" role="tab" data-result-view="counterparty" aria-selected="true">对手方汇总</button><button type="button" role="tab" data-result-view="invoice" aria-selected="false">发票明细</button>';
 document.getElementById('vwSpecialTable').before(resultTabs);
 const resultSelection=document.createElement('span');resultSelection.className='vw-result-selection';resultSelection.setAttribute('role','status');resultTabs.append(resultSelection);
 resultTabs.querySelectorAll('button').forEach(button=>button.onclick=()=>{resultView=button.dataset.resultView;renderSpecial();});
 resultTabs.onkeydown=event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const buttons=[...resultTabs.querySelectorAll('button')],index=buttons.findIndex(button=>button.dataset.resultView===resultView),next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;buttons[next].click();buttons[next].focus();};
 function rate(row){const explicit=row.taxRate??row.rate;if(explicit!==undefined&&explicit!==null&&explicit!==''){if(String(explicit).includes('%'))return String(explicit);const value=Number(explicit);return Number.isFinite(value)?Number((value<=1?value*100:value).toFixed(2))+'%':'—';}return row.amount?Number((row.tax/row.amount*100).toFixed(2))+'%':'—';}
 function rates(rows){return [...new Set(rows.map(rate).filter(value=>value!=='—'))].join(' / ')||'—';}
 function financialDefs(extra=false){return ['sales','purchase'].flatMap(side=>{const prefix=side==='sales'?'销项':'进项';return [['amount',prefix+'金额',true],['tax',prefix+'税额',true],['rate',prefix+'税率',false],['total',prefix+'价税合计',true],...(extra?[['abnormalAmount','异常'+prefix+'金额',true],['abnormalCount','异常'+prefix+'发票数量',false],['count',prefix+'发票数量',false]]:[])].map(([field,label,isMoney])=>({key:side+'_'+field,label,group:side,money:isMoney,width:field==='rate'?100:124,get:row=>row[side]?.[field]??null}));});}
 const detailDefs=[{key:'invoiceNumber',label:'发票号码',width:112},{key:'invoiceCode',label:'发票代码',width:112},{key:'electronicNumber',label:'数电票号码',width:190},{key:'date',label:'发票日期',width:110},{key:'sellerName',label:'销方名称',width:160,get:row=>row.sellerName||(row.side==='sales'?row.company:row.counterparty)},{key:'sellerTaxNo',label:'销方识别号',width:164,get:row=>row.sellerTaxNo||(row.side==='sales'?row.taxNo:row.cpTaxNo)},{key:'buyerName',label:'购买方名称',width:160,get:row=>row.buyerName||(row.side==='sales'?row.counterparty:row.company)},{key:'buyerTaxNo',label:'购方识别号',width:164,get:row=>row.buyerTaxNo||(row.side==='sales'?row.cpTaxNo:row.taxNo)},...financialDefs()];
 const counterpartDefs=[{key:'counterparty',label:'对手方名称',width:180},...financialDefs(true),{key:'counterpartyType',label:'对手方类型',width:120},{key:'related',label:'关联关系',width:112},{key:'salesCategory',label:'销售类别',width:130},{key:'purchaseCategory',label:'采购类别',width:130}];
 function detailRows(){return currentScope().map(row=>({...row,[row.side]:{amount:row.amount,tax:row.tax,rate:rate(row),total:row.total}}));}
 function counterpartRows(matrix){
  const grouped=new Map(),active=matrix.get(routine().id);
  currentScope().forEach(row=>{const id=JSON.stringify([row.cpTaxNo||'',row.counterparty]);if(!grouped.has(id))grouped.set(id,{id,counterparty:row.counterparty,invoices:[],sales:{amount:0,tax:0,total:0,abnormalAmount:0,abnormalCount:0,count:0},purchase:{amount:0,tax:0,total:0,abnormalAmount:0,abnormalCount:0,count:0}});const entry=grouped.get(id),bucket=entry[row.side];entry.invoices.push(row);['amount','tax','total'].forEach(key=>bucket[key]+=row[key]);bucket.count++;if(active.has(row.id)){bucket.abnormalAmount+=row.amount;bucket.abnormalCount++;}});
  return [...grouped.values()].map(entry=>{const unique=key=>[...new Set(entry.invoices.map(row=>row[key]).filter(Boolean))].join(' / ');['sales','purchase'].forEach(side=>entry[side].rate=rates(entry.invoices.filter(row=>row.side===side)));return {...entry,counterpartyType:unique('counterpartyType')||[entry.sales.count?'客户':'',entry.purchase.count?'供应商':''].filter(Boolean).join(' / '),related:unique('related')||'未提供',salesCategory:unique('salesCategory')||'未提供',purchaseCategory:unique('purchaseCategory')||'未提供'};});
 }
 function resultModel(){const sourceMatrix=hitMatrix(),isCounterparty=resultView==='counterparty',base=isCounterparty?counterpartRows(sourceMatrix):detailRows(),matrix=isCounterparty?new Map(api.routines.map(rule=>[rule.id,new Set(base.filter(row=>row.invoices.some(invoice=>sourceMatrix.get(rule.id).has(invoice.id))).map(row=>row.id))])):sourceMatrix,defs=[null,...matrixDefs(matrix),...(isCounterparty?counterpartDefs:detailDefs)],state=isCounterparty?states.counterparty:states.special;const filtered=filterColumns(base,state,defs),active=matrix.get(routine().id),rows=sortByDefs(filtered,state,defs).sort((a,b)=>Number(active.has(b.id))-Number(active.has(a.id)));return {sourceMatrix,matrix,base,defs,state,rows};}
 function groupedHeader(defs){const first=[],second=[];for(let index=0;index<defs.length;){const def=defs[index];if(def?.group){let end=index+1;while(defs[end]?.group===def.group)end++;first.push(`<th colspan="${end-index}" class="no-sort no-filter vw-financial-group vat-${def.group}">${def.group==='sales'?'销项':'进项'}</th>`);for(;index<end;index++)second.push(`<th data-vw-index="${index}" data-vw-sort="${defs[index].key}" class="vat-${defs[index].group}">${defs[index].label}</th>`);}else{first.push(`<th rowspan="2" data-vw-index="${index}" ${def?`data-vw-sort="${def.key}" class="${def.key==='routine-'+states.special.routine?'vw-active-routine':''}"`:'class="no-sort no-filter vw-select"'}>${def?esc(def.label):'<input type="checkbox" data-vw-all aria-label="全选当前结果">'}</th>`);index++;}}return `<thead><tr>${first.join('')}</tr><tr>${second.join('')}</tr></thead>`;}
 function modelTable(container,id,model){
  const {defs,state,rows,base,matrix}=model;state.page=Math.min(state.page,Math.max(1,Math.ceil(rows.length/state.size)));const list=rows.slice((state.page-1)*state.size,state.page*state.size),sizes=defs.map(def=>def?(def.width|| (def.key==='hitCount'?108:46)):32);
  container.innerHTML=`<div class="vw-table-scroll"><table id="${id}" class="table vw-model-table vw-invoice-table" data-ba-fixed-column-widths="true" data-audit-source-unit="k" style="width:${sizes.reduce((sum,value)=>sum+value,0)}px"><colgroup>${sizes.map(width=>`<col data-ba-base-width="${width}" style="width:${width}px">`).join('')}</colgroup>${groupedHeader(defs)}<tbody>${list.map(row=>`<tr>${defs.map(def=>{if(!def)return `<td class="vw-select"><input type="checkbox" data-vw-id="${esc(row.id)}" aria-label="选择${esc(row.counterparty||row.invoiceNumber)}" ${state.selected.has(row.id)?'checked':''}></td>`;const value=getValue(row,def),isHit=def.key.startsWith('routine-'),label=value==null?'—':def.money?format(value):String(value);return `<td data-vw-key="${def.key}" title="${esc(label)}" class="${def.group?'vat-'+def.group:''} ${def.money?'vw-amount':''} ${isHit||def.key==='hitCount'?'vw-matrix-cell':''} ${def.key==='routine-'+states.special.routine?'vw-active-routine':''}" ${def.money?'':'data-audit-unit-ignore'}>${isHit?`<span class="vw-hit ${value==='已命中'?'is-hit':''}">${value==='已命中'?'✓':'—'}</span>`:def.money&&value!=null?money(value):esc(label)}</td>`;}).join('')}</tr>`).join('')||`<tr><td colspan="${defs.length}" class="vw-empty">暂无符合条件的记录</td></tr>`}</tbody></table></div><div class="pagination vw-pager"></div>`;
  const table=container.querySelector('table'),all=table.querySelector('[data-vw-all]'),selectedCount=rows.filter(row=>state.selected.has(row.id)).length;all.checked=rows.length>0&&selectedCount===rows.length;all.indeterminate=selectedCount>0&&selectedCount<rows.length;all.disabled=!rows.length;all.onchange=()=>{rows.forEach(row=>all.checked?state.selected.add(row.id):state.selected.delete(row.id));renderSpecial();};table.querySelectorAll('[data-vw-id]').forEach(input=>input.onchange=()=>{if(input.checked)state.selected.add(input.dataset.vwId);else state.selected.delete(input.dataset.vwId);renderSpecial();});
  enhanceModelTable(table,state,defs,()=>base,renderSpecial);table.querySelectorAll('th[data-vw-sort^="routine-"]').forEach(th=>th.title=api.routines.find(rule=>'routine-'+rule.id===th.dataset.vwSort)?.name||'');paginate(container.querySelector('.vw-pager'),state,rows.length,renderSpecial);window.AuditUnit?.scan(container);
 }
 function routine(){return api.routines.find(row=>row.id===states.special.routine)||api.routines[0];}
 function hitsFor(id){return api.identify(id,currentScope(),parameters[id]);}
 function visibleHitCount(id){return hitsFor(id).size;}
 function criteriaText(row){return row.filters.map(([key,label,,suffix])=>{const value=parameters[row.id][key];return label+'：'+(value===null||value===''?'未筛选':(['days','weekend','zeros'].includes(key)?'=':'>')+value+suffix);}).join('；');}
 function criteriaInputs(row){return row.filters.map(([key,label,,suffix])=>`<label><span>${label}</span><span>${['days','weekend','zeros'].includes(key)?'=':'>'}</span>${key==='weekend'?'<select data-vw-parameter="weekend" disabled><option>周末</option></select>':`<input data-vw-parameter="${key}" data-vw-routine="${row.id}" type="${key==='zeros'?'text':'number'}" ${key==='zeros'?'pattern="0{1,6}" maxlength="6"':'min="0" step="1"'} value="${esc(parameters[row.id][key])}" placeholder="未筛选" aria-label="${label}">`}<span>${suffix}</span></label>`).join('');}
 function bindParameters(container){container.querySelectorAll('input[data-vw-parameter]').forEach(input=>input.onchange=()=>{if(!input.checkValidity()){input.reportValidity();return;}const id=input.dataset.vwRoutine,key=input.dataset.vwParameter;parameters[id][key]=input.value===''?null:key==='zeros'?input.value:Number(input.value);save();renderSpecial();renderOverview();});}
 function renderRules(){const wrap=document.getElementById('vwRuleList');wrap.innerHTML=(hiddenTab?'<button type="button" class="vw-restore-all">全部恢复查看</button>':'')+api.routines.filter(row=>hidden.has(row.id)===hiddenTab).map(row=>`<div class="vw-rule ${states.special.routine===row.id?'is-active':''}"><input type="checkbox" data-vw-view="${row.id}" ${hiddenTab?'':'checked'} aria-label="${hiddenTab?'恢复查看':'隐藏'}${row.name}"><button type="button" class="vw-rule-name" data-vw-rule="${row.id}" ${hiddenTab?'disabled':''} title="${esc(row.name)}"><span><strong>${row.id}. ${esc(row.name)}</strong><small title="${esc(criteriaText(row))}">${esc(criteriaText(row))}</small></span><b>${visibleHitCount(row.id)} 张</b></button>${hiddenTab?`<small title="${esc(hidden.get(row.id))}">${esc(hidden.get(row.id))}</small>`:''}</div>`).join('');
  wrap.querySelectorAll('[data-vw-rule]').forEach(button=>button.onclick=()=>{states.special.routine=button.dataset.vwRule;states.special.page=1;states.counterparty.page=1;renderSpecial();});
  wrap.querySelectorAll('[data-vw-view]').forEach(input=>input.onchange=()=>{const id=input.dataset.vwView;if(input.checked){hidden.delete(id);hiddenTab=false;states.special.routine=id;save();renderSpecial();}else{input.checked=true;openHideDialog(id);}});
  wrap.querySelector('.vw-restore-all')?.addEventListener('click',()=>{hidden.clear();hiddenTab=false;save();renderSpecial();});
  specialPane.querySelectorAll('[data-hidden-tab]').forEach(button=>{const isHidden=button.dataset.hiddenTab==='true';button.classList.toggle('is-active',isHidden===hiddenTab);button.setAttribute('aria-selected',String(isHidden===hiddenTab));button.textContent=(isHidden?'已隐藏':'正在查看')+' '+(isHidden?hidden.size:api.routines.length-hidden.size);});
 }
 function openHideDialog(id){const dialog=document.createElement('dialog');dialog.className='vw-hide-dialog';dialog.innerHTML=`<form><h3>不查看原因</h3><p>${esc(api.routines.find(row=>row.id===id).name)}</p><textarea required maxlength="500" placeholder="请输入不查看该项结果的原因"></textarea><div><button type="button" class="btn">取消</button><button type="submit" class="btn primary">确认隐藏</button></div></form>`;document.body.append(dialog);dialog.querySelector('button').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.querySelector('form').onsubmit=event=>{event.preventDefault();const value=dialog.querySelector('textarea').value.trim();if(!value)return;hidden.set(id,value);if(states.special.routine===id)states.special.routine=api.routines.find(row=>!hidden.has(row.id))?.id||id;save();dialog.close();renderSpecial();};dialog.showModal();}
 function renderSpecial(){
  renderRules();const row=routine(),model=resultModel(),hits=model.sourceMatrix.get(row.id),scope=currentScope();
  document.getElementById('vwResultTitle').textContent=row.id+'. '+row.name;document.getElementById('vwResultTitle').title=row.name;
  hitBadge.textContent='已命中 '+model.rows.filter(item=>model.matrix.get(row.id).has(item.id)).length+(resultView==='counterparty'?' 家':' 张');
  const chosen=model.rows.filter(item=>model.state.selected.has(item.id)).length;resultSelection.textContent=chosen?'当前已选 '+chosen+(resultView==='counterparty'?' 家':' 张'):'不勾选即基于当前表全部记录生成';
  resultTabs.querySelectorAll('button').forEach(button=>{const active=button.dataset.resultView===resultView;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;});
  const controls=document.getElementById('vwResultCriteria');controls.innerHTML=criteriaInputs(row)+(row.id==='7'?'<span class="vw-formula" title="较小的进销项税额合计 / 较大的进销项税额合计 × 100%">重合比例口径 ⓘ</span>':'');bindParameters(controls);
  document.getElementById('vwResultMetrics').innerHTML=metrics(scope.filter(item=>hits.has(item.id)));
  document.getElementById('vwSpecialExport').disabled=hidden.size===api.routines.length||!model.rows.length;
  const table=document.getElementById('vwSpecialTable');if(hidden.size===api.routines.length){table.innerHTML='<div class="vw-empty">所有程序已隐藏，可在左侧恢复查看</div>';return;}
  modelTable(table,resultView==='counterparty'?'vwSpecialCounterparties':'vwSpecialInvoices',model);window.AuditUnit?.scan(specialPane);
 }
 const overviewDefs=[{key:'id',label:'序号',get:row=>Number(row.id),width:60,noFilter:true},{key:'name',label:'识别程序',width:220},{key:'criteria',label:'筛选条件',disabled:true,width:330},{key:'status',label:'执行状态',disabled:true,width:84},...['sales','purchase'].flatMap(side=>[['cpCount','对手方数',false,100],['total','价税合计',true,108],['count','发票数',false,94]].map(([field,label,isMoney,width])=>({key:side+'_'+field,label,group:side,money:isMoney,width,get:row=>row[side][field]})))];
 function overviewBaseRows(){return api.routines.map(row=>{const hits=hitsFor(row.id),source=currentScope().filter(item=>hits.has(item.id)),stats={};['sales','purchase'].forEach(side=>{const list=source.filter(item=>item.side===side);stats[side]={cpCount:new Set(list.map(item=>JSON.stringify([item.cpTaxNo||'',item.counterparty]))).size,total:list.reduce((sum,item)=>sum+item.total,0),count:list.length};});return {...row,...stats,source,status:'已完成',criteria:criteriaText(row),cpCount:new Set(source.map(item=>item.counterparty)).size,total:source.reduce((sum,item)=>sum+item.total,0),count:source.length};});}
 function overviewRows(){return sortByDefs(filterColumns(overviewBaseRows(),overviewState,overviewDefs),overviewState,overviewDefs);}
 function renderOverview(){
  const body=document.getElementById('vwOverviewBody'),table=body.closest('table');table.tHead?.remove();table.insertAdjacentHTML('afterbegin',groupedHeader(overviewDefs));
  document.getElementById('vwOverviewExport').disabled=!overviewRows().length;
  body.innerHTML=overviewRows().map(row=>`<tr>${overviewDefs.map(def=>`<td data-vw-key="${def.key}" class="${def.group?'vat-'+def.group:''} ${def.money?'vw-amount':''}" ${def.money?'':'data-audit-unit-ignore'}>${def.key==='criteria'?'<div class="vw-criteria">'+criteriaInputs(row)+'</div>':def.key==='status'?'<span class="vw-done">已完成</span>':def.money?money(getValue(row,def)):esc(getValue(row,def))}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${overviewDefs.length}" class="vw-empty">暂无符合表头筛选条件的程序</td></tr>`;
  bindParameters(body);
  const baseWidth=overviewDefs.reduce((sum,def)=>sum+def.width,0),extra=Math.max(0,table.parentElement.clientWidth-2-baseWidth),nameExtra=Math.floor(extra*.45),widths=overviewDefs.map(def=>def.width+(def.key==='name'?nameExtra:def.key==='criteria'?extra-nameExtra:0));
  table.querySelector('colgroup')?.remove();const colgroup=document.createElement('colgroup');colgroup.innerHTML=widths.map(width=>`<col data-ba-base-width="${width}" style="width:${width}px">`).join('');table.prepend(colgroup);table.dataset.baFixedColumnWidths='true';table.style.width=widths.reduce((sum,width)=>sum+width,0)+'px';delete table._baHeaderLayout;
  enhanceModelTable(body.closest('table'),overviewState,overviewDefs,overviewBaseRows,renderOverview);
  window.AuditUnit?.scan(body);
 }
 function setStep(step){states.special.step=step;specialPane.querySelector('.vw-special-results').hidden=step!=='results';specialPane.querySelector('.vw-special-overview').hidden=step!=='overview';specialPane.querySelectorAll('[data-vw-step]').forEach(button=>{button.classList.toggle('is-active',button.dataset.vwStep===step);if(button.dataset.vwStep===step)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current');});if(step==='overview')renderOverview();}
 let overviewResize;window.addEventListener('resize',()=>{cancelAnimationFrame(overviewResize);overviewResize=requestAnimationFrame(()=>{if(states.special.step==='overview')renderOverview();});});
 specialPane.querySelectorAll('[data-vw-step]').forEach(button=>button.onclick=()=>setStep(button.dataset.vwStep));
 specialPane.querySelectorAll('[data-hidden-tab]').forEach(button=>button.onclick=()=>{hiddenTab=button.dataset.hiddenTab==='true';renderRules();});
 document.getElementById('vwSpecialExport').onclick=()=>{const model=resultModel(),rows=selected(model.rows,model.state),defs=model.defs.filter(Boolean);download(resultView==='counterparty'?'特定开收票_对手方汇总.csv':'特定开收票_发票明细.csv',defs.map(def=>(def.group?(def.group==='sales'?'销项':'进项')+' · ':'')+def.label+(def.money?'（'+unit()+'）':'')),rows.map(row=>defs.map(def=>{const value=getValue(row,def);return value==null?'':def.money?format(value):value;})));};
 document.getElementById('vwOverviewExport').onclick=()=>download('特定开收票识别概览.csv',overviewDefs.map(def=>(def.group?(def.group==='sales'?'销项':'进项')+' · ':'')+def.label+(def.money?'（'+unit()+'）':'')),overviewRows().map(row=>overviewDefs.map(def=>def.money?format(getValue(row,def)):getValue(row,def))));
 const taxPane=document.querySelector('#pane-tax-return-check .tab-scroll');
 taxPane.innerHTML=`<div class="card vw-card"><div class="head"><div class="title">税表核对</div><div class="vw-head-actions"><button class="btn" id="vwTaxEdit" type="button">编辑</button><label class="btn vw-upload">导入增值税申报表<input id="vwTaxImport" type="file" accept=".csv" hidden></label><button class="btn primary" id="vwTaxExport" type="button">生成分析结果</button></div></div><div class="content"><div class="vw-table-toolbar"><span class="vw-status" role="status" id="vwTaxStatus"></span></div><div class="vw-table-scroll"><table class="table vw-tax-table" data-audit-source-unit="k"><thead><tr><th>被审计单位公司</th><th>核验期间</th><th>项目</th><th>增值税税控金额(A)</th><th>增值税申报表(C)</th><th>税控金额与申报表差额(A-C)</th><th>差异说明</th></tr></thead><tbody id="vwTaxBody"></tbody></table></div></div></div>`;
 const template=document.createElement('button');template.type='button';template.className='btn';template.textContent='下载模板';document.getElementById('vwTaxEdit').after(template);
 template.onclick=()=>download('增值税申报表导入模板.csv',['被审计单位公司','核验期间','项目','申报表金额（元）','差异说明'],taxRows().map(row=>[row.company,row.period,row.side==='sales'?'销项金额':'进项金额','','']));
 const taxStoredKey='auditCompass.vatTaxReturnRows.v1:'+workbook;let taxStored=[];
 try{taxStored=JSON.parse(localStorage.getItem(taxStoredKey)||'[]');}catch(error){}
 const taxKey=row=>row.company+'|'+row.period+'|'+row.side;
 const taxDefs=[{key:'company',label:'被审计单位公司'},{key:'period',label:'核验期间',get:row=>row.period+'年'},{key:'side',label:'项目',get:row=>row.side==='sales'?'销项金额':'进项金额'},{key:'amount',label:'增值税税控金额(A)',money:true},{key:'declared',label:'增值税申报表(C)',money:true},{key:'delta',label:'税控金额与申报表差额(A-C)',money:true,get:row=>row.declared===null?null:row.amount-row.declared},{key:'note',label:'差异说明',disabled:true}];
 function taxBaseRows(){const map=new Map();currentScope().forEach(row=>{const entry={company:row.company,period:row.date.slice(0,4),side:row.side},key=taxKey(entry);if(!map.has(key))map.set(key,{...entry,amount:0,declared:null,note:''});map.get(key).amount+=row.amount;});return [...map.values()].sort((a,b)=>a.company.localeCompare(b.company,'zh-CN')||b.period.localeCompare(a.period)||a.side.localeCompare(b.side)).map(row=>({...row,...taxStored.find(saved=>taxKey(saved)===taxKey(row)),amount:row.amount}));}
 function taxRows(){return sortByDefs(filterColumns(taxBaseRows(),states.tax,taxDefs),states.tax,taxDefs);}
 function renderTax(){
  const state=states.tax;state.rows=taxRows();const data=state.editing?state.draft:state.rows;
  document.getElementById('vwTaxEdit').textContent=state.editing?'保存':'编辑';
  document.getElementById('vwTaxExport').disabled=state.editing||!data.length;
  document.getElementById('vwTaxImport').disabled=state.editing;
  const body=document.getElementById('vwTaxBody');
  body.innerHTML=data.map((row,index)=>`<tr><td>${esc(row.company)}</td><td>${row.period}年</td><td>${row.side==='sales'?'销项金额':'进项金额'}</td><td>${money(row.amount)}</td><td>${state.editing?`<input type="number" step="any" data-tax-value="${index}" value="${row.declared===null?'':window.AuditUnit?.convert(row.declared,'k')??row.declared}" aria-label="${row.company}${row.period}申报表金额（${unit()}）">`:row.declared===null?'<span class="vw-muted">待导入</span>':money(row.declared)}</td><td>${row.declared===null?'—':money(row.amount-row.declared)}</td><td><input data-tax-note="${index}" value="${esc(row.note)}" aria-label="差异说明" ${state.editing?'':'readonly'}></td></tr>`).join('')||'<tr><td colspan="7" class="vw-empty">当前范围暂无税控数据</td></tr>';
  Array.from(body.rows).forEach((tr,index)=>{
   if(!data[index])return;
   [3,4,5].forEach(column=>tr.cells[column].classList.add('vw-amount'));
   const row=data[index],previous=data[index-1],[companyCell,periodCell]=tr.cells;
   let companySpan=1,periodSpan=1;
   while(data[index+companySpan]?.company===row.company)companySpan++;
   while(data[index+periodSpan]?.company===row.company&&data[index+periodSpan]?.period===row.period)periodSpan++;
   if(previous?.company===row.company)companyCell.remove();else companyCell.rowSpan=companySpan;
   if(previous?.company===row.company&&previous.period===row.period)periodCell.remove();else periodCell.rowSpan=periodSpan;
  });
  enhanceModelTable(body.closest('table'),state,taxDefs,taxBaseRows,renderTax,()=>{if(!state.editing)return true;toast('请先保存税表编辑，再调整筛选或排序');renderTax();return false;});
  body.closest('table').classList.toggle('vw-is-editing',state.editing);
  window.AuditUnit?.scan(taxPane);
 }
 document.getElementById('vwTaxEdit').onclick=()=>{const state=states.tax;if(!state.editing){state.draft=structuredClone(state.rows);state.editing=true;renderTax();return;}state.editing=false;const merged=new Map(taxStored.map(row=>[taxKey(row),row]));state.draft.forEach(({company,period,side,declared,note})=>{const row={company,period,side,declared,note};merged.set(taxKey(row),row);});taxStored=[...merged.values()];try{localStorage.setItem(taxStoredKey,JSON.stringify(taxStored));}catch(error){}document.getElementById('vwTaxStatus').textContent='已保存';renderTax();};
 taxPane.addEventListener('input',event=>{const input=event.target;if(input.hasAttribute('data-tax-value')){const index=Number(input.dataset.taxValue),factor=window.AuditUnit?.convert(1,'k')||1;states.tax.draft[index].declared=input.value===''?null:Number(input.value)/factor;}if(input.hasAttribute('data-tax-note')&&states.tax.editing)states.tax.draft[Number(input.dataset.taxNote)].note=input.value;});
 document.getElementById('vwTaxImport').onchange=async event=>{
  const file=event.target.files[0];if(!file)return;const status=document.getElementById('vwTaxStatus');
  try{
   const rows=parseCsv(await file.text()),head=rows.shift()||[],required=['被审计单位公司','核验期间','项目','申报表金额（元）'];
   if(required.some(label=>!head.includes(label)))throw new Error('模板需包含：'+required.join('、'));
   if(!rows.length)throw new Error('文件内没有可导入的申报数据');
   const loaded=rows.map(row=>{
    const get=label=>String(row[head.indexOf(label)]||'').trim(),label=get('项目'),raw=get('申报表金额（元）'),declared=Number(raw.replace(/,/g,''));
    if(!raw||!['销项金额','进项金额'].includes(label)||!Number.isFinite(declared)||!/^(20\d{2})(年)?$/.test(get('核验期间')))throw new Error('请检查项目、核验期间和申报表金额，空白金额不会自动当作零');
    return {company:get('被审计单位公司'),period:get('核验期间').slice(0,4),side:label==='销项金额'?'sales':'purchase',declared:declared/1000,note:get('差异说明')};
   });
   const known=new Set(taxBaseRows().map(taxKey));if(loaded.some(row=>!known.has(taxKey(row))))throw new Error('导入数据包含当前范围未匹配的公司或期间');
   const merged=new Map(taxStored.map(row=>[taxKey(row),row]));loaded.forEach(row=>merged.set(taxKey(row),row));taxStored=[...merged.values()];
   try{localStorage.setItem(taxStoredKey,JSON.stringify(taxStored));}catch(error){}
   states.tax.editing=false;status.textContent=`已导入 ${loaded.length} 条申报数据`;renderTax();
  }catch(error){status.textContent=error.message;}finally{event.target.value='';}
 };
 function parseCsv(text){const rows=[];let row=[],value='',quoted=false;for(let i=0;i<text.length;i++){const char=text[i];if(char==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(!quoted&&(char===','||char==='\n'||char==='\r')){row.push(value);value='';if(char!==','){if(row.some(Boolean))rows.push(row);row=[];if(char==='\r'&&text[i+1]==='\n')i++;}}else value+=char;}row.push(value);if(row.some(Boolean))rows.push(row);if(rows[0])rows[0][0]=rows[0][0].replace(/^\uFEFF/,'');return rows;}
 document.getElementById('vwTaxExport').onclick=()=>download('增值税_税表核对.csv',['被审计单位公司','核验期间','项目','增值税税控金额（'+unit()+'）','申报表金额（'+unit()+'）','差额（'+unit()+'）','差异说明'],states.tax.rows.map(row=>[row.company,row.period,row.side==='sales'?'销项金额':'进项金额',format(row.amount),row.declared===null?'待导入':format(row.declared),row.declared===null?'':format(row.amount-row.declared),row.note]));
 function addTableReset(before,state,render,defaultSort,defaultDir=-1){
  const button=document.createElement('button');button.type='button';button.className='btn';button.textContent='重置筛选';button.dataset.vwResetTable=before;
  document.getElementById(before).before(button);
  button.onclick=()=>{const target=before==='vwSpecialExport'&&resultView==='counterparty'?states.counterparty:state;if(target.editing){toast('请先保存当前编辑');return;}target.columnFilters=new Map();target.sort=target===states.counterparty?'hitCount':defaultSort;target.dir=defaultDir;target.page=1;target.selected?.clear();window.BankTableTools?.closeFilters();render();};
 }
 addTableReset('vwSpecialExport',states.special,renderSpecial,'date');
 addTableReset('vwOverviewExport',overviewState,renderOverview,'id',1);
 addTableReset('vwTaxEdit',states.tax,renderTax,'company',1);
 function renderAll(){renderQuery();renderSpecial();renderOverview();renderTax();}
 window.addEventListener('vat:scope-changed',renderAll);document.getElementById('vatResetBtn')?.addEventListener('click',()=>setTimeout(renderAll,0));
 window.addEventListener('audit-unit-ready',renderAll);
 window.VatWorkflows=Object.freeze({refresh:renderAll,states,parameters,currentScope});
 renderAll();
})();
