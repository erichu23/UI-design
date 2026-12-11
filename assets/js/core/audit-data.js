(function(){
 'use strict';
 if(window.AuditData)return;
 const scriptURL=document.currentScript.src,engineURL=new URL('../../vendor/audit-engine/',scriptURL),pending=new Map();
 const topLevel=window.parent===window,namespace='auditCompass.realData.v1';
 const debug={received:0,sent:0,last:null};
 function context(){
  const stored=key=>{try{return localStorage.getItem(key)||'';}catch(error){return '';}};
  const project=document.getElementById('crumbProject')?.textContent.trim()||new URLSearchParams(location.search).get('project')||stored('auditCompass.currentProject')||'默认项目';
  const book=document.getElementById('crumbBook')?.textContent.trim()||new URLSearchParams(location.search).get('book')||stored('auditCompass.currentWorkbook')||'默认工作簿';
  return {project,book,key:JSON.stringify([project,book])};
 }
 let database;
 function db(){return database||=(new Promise((resolve,reject)=>{const request=indexedDB.open(namespace,1);request.onupgradeneeded=()=>request.result.createObjectStore('workbooks',{keyPath:'key'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(Error('无法打开本地数据存储：'+request.error?.message));request.onblocked=()=>reject(Error('本地数据存储被其他窗口占用，请关闭旧窗口后重试'));}));}
 async function local(action,payload={}){
  const c=context();if(action==='context')return c;
  if(payload.key&&payload.key!==c.key)throw Error('工作簿已切换，请重新打开导入或分析页面');
  if(action==='report-settings'||action==='flush-settings')return reportSettings(action,payload,c);
  if(['ensure','analyze','reset-demo','clear','delete-document'].includes(action))return lifecycle(action,payload,c);
  const database=await db();
  return new Promise((resolve,reject)=>{
   const tx=database.transaction('workbooks',action==='save'?'readwrite':'readonly'),store=tx.objectStore('workbooks');let output;
   const request=store.get(c.key);
   request.onsuccess=()=>{const previous=request.result||null;
    if(action==='get'){output=previous;return;}
    if(action!=='save'){tx.abort();return;}
    if((previous?.revision||0)!==payload.revision){tx.abort();reject(Error('数据已被其他操作更新，请重新读取后导入'));return;}
    const value=payload.value;if(!value?.data||typeof value.data!=='object'){tx.abort();reject(Error('导入数据结构无效'));return;}
    const sameData=['analysis','metadata','settings'].includes(payload.kind);
    output={...value,...c,mode:'real',revision:(previous?.revision||0)+1,dataVersion:sameData?(previous?.dataVersion||1):(previous?.dataVersion||0)+1,analysis:sameData?value.analysis:null,dataUpdatedAt:sameData?(previous?.dataUpdatedAt||previous?.updatedAt):new Date().toISOString(),updatedAt:new Date().toISOString()};store.put(output);
   };
   tx.oncomplete=()=>{resolve(output);if(action==='save')setTimeout(()=>broadcast({key:c.key,revision:output.revision,dataVersion:output.dataVersion,analyzed:isAnalyzed(output),settingsOnly:payload.kind==='settings',...(payload.kind==='settings'?{settings:output.settings}:{})}),100);};tx.onerror=()=>reject(Error('保存失败，原数据未变更：'+tx.error?.message));tx.onabort=()=>reject(Error('数据事务未完成，原数据未变更'));
  });
 }
 function rpc(action,payload){if(topLevel)return local(action,payload);return new Promise((resolve,reject)=>{const id=crypto.randomUUID?.()||Date.now()+'-'+Math.random(),message={namespace,id,action,payload};let retry;const send=()=>{debug.sent++;parent.postMessage(message,'*');};const timer=setTimeout(()=>{pending.delete(id);clearInterval(retry);reject(Error('工作簿数据服务未响应，请刷新主页面'));},180000);if(['get','context','ensure'].includes(action))retry=setInterval(send,1500);pending.set(id,{resolve,reject,timer,retry});send();});}
 function broadcast(detail){window.dispatchEvent(new CustomEvent('audit-data-updated',{detail}));document.querySelectorAll('iframe').forEach(frame=>frame.contentWindow?.postMessage({namespace,event:'updated',detail},'*'));}
 function trustedChild(source,origin){return [...document.querySelectorAll('iframe')].some(frame=>{if(frame.contentWindow!==source)return false;const url=new URL(frame.src||'about:blank',location.href);return url.origin===origin&&origin!=='null'||location.protocol==='file:'&&url.protocol==='file:'&&origin==='null';});}
 window.addEventListener('message',async event=>{
  const message=event.data;if(message?.namespace!==namespace)return;
  if(message.event==='updated'&&event.source===parent){broadcast(message.detail);return;}
  debug.received++;debug.last={action:message.action,reply:message.reply,origin:event.origin,trusted:trustedChild(event.source,event.origin)};
  if(message.reply&&event.source===parent){const task=pending.get(message.id);if(!task)return;pending.delete(message.id);clearTimeout(task.timer);clearInterval(task.retry);message.error?task.reject(Error(message.error)):task.resolve(message.value);return;}
  if(!['context','get','save','ensure','analyze','reset-demo','clear','delete-document','report-settings','flush-settings'].includes(message.action)||!trustedChild(event.source,event.origin))return;
  const source=event.source;
  try{const value=await rpc(message.action,message.payload);source?.postMessage({namespace,id:message.id,reply:true,value},'*');}catch(error){try{source?.postMessage({namespace,id:message.id,reply:true,error:error.message},'*');}catch(ignored){}}
 });
 let engineTask,wordTask;
 const load=name=>new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL(name+'.js',engineURL);(debug.modules||={})[name]='loading';script.onload=()=>{debug.modules[name]='ready';resolve();};script.onerror=()=>{debug.modules[name]='error';reject(Error('无法载入分析模块：'+name));};document.head.append(script);});
 function engine(){return engineTask||=(async()=>{await Promise.all(['schema','jszip.min','daily-fx','engine','excel','registry','importer'].map(load));await Promise.all([load('report'),load('report-v2-runtime'),new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL('../config/report-filter-settings.js',scriptURL);script.onload=resolve;script.onerror=reject;document.head.append(script);})]);})();}
 async function word(){await engine();return wordTask||=(async()=>{await load('docx');await load('word');})();}
 const empty=()=>Object.fromEntries(Object.entries(window.AuditBaseline).map(([key,table])=>[key,{headers:[...table.headers],rows:[]}]));
 const isAnalyzed=record=>Boolean(record?.analysis&&record.analysis.dataVersion===(record.dataVersion||1));
 const uid=()=>crypto.randomUUID?.()||Date.now()+'-'+Math.random();
 function documents(record){if(Array.isArray(record?.documents))return structuredClone(record.documents);return Object.entries(record?.data||{}).filter(([,table])=>table.rows.length).map(([target,table])=>({id:uid(),name:target+'.xlsx',source:'历史资料',at:record.updatedAt,targets:{[target]:structuredClone(table)}})).concat(record?.registry?.length?[{id:uid(),name:'工商档案.xlsx',at:record.updatedAt,source:'历史资料',targets:{},registry:record.registry}]:[]);}
 function rebuild(docs){const data=empty(),registry=new Map();docs.forEach(doc=>{for(const [target,table]of Object.entries(doc.targets||{})){if(data[target])data[target].rows.push(...table.rows);}for(const row of doc.registry||[])registry.set(row.name,row);});return {data,registry:[...registry.values()]};}
 let testFactory;
 async function sample(){await engine();await(testFactory||=(async()=>{await load('test-baseline');await load('test-project');})());const built=AuditTestProject.create(),at=new Date().toISOString(),docs=Object.entries(built.data).map(([target,table])=>({id:uid(),name:target+'_测试数据.xlsx',at,source:'测试平台内置数据',targets:{[target]:table}}));if(built.config.registryRecords?.length)docs.push({id:uid(),name:'工商档案_测试数据.xlsx',at,source:'测试平台内置数据',targets:{},registry:built.config.registryRecords});return {data:built.data,settings:built.config,registry:built.config.registryRecords||[],documents:docs,origin:'workshop-demo',history:[{at,files:['测试平台内置数据'],summaries:Object.entries(built.data).map(([target,table])=>({target,count:table.rows.length,file:target+'_测试数据.xlsx'}))}]};}
 const ensuring=new Map();
 const settingsTasks=new Map();
 async function reportSettings(action,payload,c){
  if(action==='flush-settings'){await settingsTasks.get(c.key)?.catch(()=>{});return local('get',{key:c.key});}
  const task=(settingsTasks.get(c.key)||Promise.resolve()).catch(()=>{}).then(async()=>{
   await engine();const record=await local('get',{key:c.key});if(!record)throw Error('当前工作簿没有资料');const settings={...record.settings};
   if(payload.filters)settings.reportFilters=ReportFilterSettings.validate({...ReportFilterSettings.read(record),...payload.filters});
   if(payload.period){const {start,end}=payload.period,valid=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;if(!valid(start)||!valid(end)||start>end)throw Error('请选择有效的报告期间');settings.reportPeriod={start,end};}
   return local('save',{key:c.key,revision:record.revision,kind:'settings',value:{...record,settings}});
  });settingsTasks.set(c.key,task);return task;
 }
 async function lifecycle(action,payload,c){
  if(action==='ensure'){if(ensuring.has(c.key))return ensuring.get(c.key);const task=(async()=>{const found=await local('get',{key:c.key});if(found){if(Array.isArray(found.documents))return found;await engine();return local('save',{key:c.key,revision:found.revision,kind:'metadata',value:{...found,documents:documents(found)}});}return local('save',{key:c.key,revision:0,value:await sample()});})();ensuring.set(c.key,task);try{return await task;}finally{ensuring.delete(c.key);}}
  await engine();const current=await local('get',{key:c.key});if(payload.revision!==undefined&&payload.revision!==(current?.revision||0))throw Error('数据已更新，请刷新后重试');
  if(action==='analyze'){
   if(!current)throw Error('请先准备主档和流水');const validation=AuditEngine.validate(current.data);if(validation.errors.length)throw Error(validation.errors.slice(0,12).join('\n'));if(!current.data[AuditEngine.KEYS.company].rows.length)throw Error('请先导入被审计单位主档');
   const model=await compute(current);const checks=AuditEngine.analysis({...current.data,[AuditEngine.KEYS.flow]:{...current.data[AuditEngine.KEYS.flow],rows:current.data[AuditEngine.KEYS.flow].rows}},{cut:current.settings.cut||'12-31',first:Number(model.from.slice(0,4)),last:Number(model.to.slice(0,4)),rates:rates(current),threshold:model.threshold});
   return local('save',{key:c.key,revision:current.revision,kind:'analysis',value:{...current,analysis:{dataVersion:current.dataVersion||1,at:new Date().toISOString(),from:model.from,to:model.to,validation,summary:{transactions:checks.count,inflow:checks.in,outflow:checks.out,accounts:checks.accounts,balanceErrors:checks.exceptions.length}}}});
  }
  let value;if(action==='reset-demo')value=await sample();else if(action==='clear')value={data:empty(),registry:[],documents:[],settings:{cut:current?.settings?.cut||'12-31'},origin:'empty',history:[]};else{
   if(!current)throw Error('当前没有可删除的资料');const docs=documents(current),doc=docs.find(doc=>doc.id===payload.id);if(!doc)throw Error('该导入记录已被替换或删除，请刷新列表');
   if(payload.target==='__registry__')delete doc.registry;else if(payload.target)delete doc.targets[payload.target];else{doc.targets={};delete doc.registry;}
   const remaining=docs.filter(doc=>Object.keys(doc.targets||{}).length||doc.registry?.length);value={...current,...rebuild(remaining),documents:remaining,origin:'imported',history:[...(current.history||[]),{at:new Date().toISOString(),files:['删除 '+doc.name],summaries:[]}]};
  }
  return local('save',{key:c.key,revision:current?.revision||0,value});
 }
 async function prepare(files,current,target){
  await engine();const entries=[],ignored=[];let project=null;
  const readProject=(text,name)=>{const value=JSON.parse(text);if(!value.data||typeof value.data!=='object')throw Error(name+' 不是可识别的项目 JSON');if(project||entries.length)throw Error('项目 JSON 请单独导入，不要与 Excel 混选');project=value;};
  for(const file of files){
   if(file.size>100*1024*1024)throw Error('单个文件不得超过 100MB');
   if(/\.json$/i.test(file.name)){readProject(await file.text(),file.name);continue;}
   if(project)throw Error('项目 JSON 请单独导入');
   if(/\.xlsx$/i.test(file.name)){for(const [name,table]of Object.entries(await AuditExcel.read(await file.arrayBuffer())))entries.push({file:file.name,name,table});}
   else if(/\.zip$/i.test(file.name)){
    const zip=await JSZip.loadAsync(await file.arrayBuffer()),members=Object.values(zip.files).filter(item=>!item.dir&&!item.name.startsWith('__MACOSX/'));
    const candidates=members.filter(item=>/\.json$/i.test(item.name));
    for(const item of candidates){if(item._data?.uncompressedSize>100*1024*1024)throw Error('ZIP 解压数据过大');let value;try{value=JSON.parse(await item.async('string'));}catch(error){continue;}if(value?.data){readProject(JSON.stringify(value),item.name);break;}}
    if(!project){let bytes=0;for(const item of members.filter(item=>/\.xlsx$/i.test(item.name))){bytes+=item._data?.uncompressedSize||0;if(bytes>200*1024*1024)throw Error('ZIP 解压数据不得超过 200MB');for(const [name,table]of Object.entries(await AuditExcel.read(await item.async('arraybuffer'))))entries.push({file:item.name,name,table});}}
   }else throw Error('请上传 .xlsx、.zip 或项目 .json 文件；旧版 .xls 请先另存为 .xlsx');
  }
  if(project){if(files.length!==1)throw Error('项目 JSON 或包含项目 JSON 的 ZIP 请单独导入');for(const [name,table]of Object.entries(project.data))if(Array.isArray(table?.headers)&&Array.isArray(table?.rows))entries.push({file:name+'.xlsx',name,table});}
  const result=AuditTemplateImport.prepare(entries,project?empty():current?.data||empty(),project?'new':current?'replace':'new');
  if(target&&result.summaries.some(row=>row.target!==target))throw Error('此入口仅导入“'+target+'”，多类资料请使用“批量导入主档与流水”');
  if(result.errors.length)throw Error(result.errors.slice(0,12).join('\n'));
  const config=project?.config||current?.settings||{};
  const at=new Date().toISOString(),incoming=[],affected=new Set(result.summaries.map(row=>row.target));
  if(project){for(const [target,table]of Object.entries(result.data))incoming.push({id:uid(),name:files[0].name,at,source:'项目 JSON',targets:{[target]:table}});if(config.registryRecords?.length)incoming.push({id:uid(),name:files[0].name,at,source:'项目 JSON',targets:{},registry:config.registryRecords});}
  else for(const file of [...new Set(entries.map(entry=>entry.file))]){const subset=AuditTemplateImport.prepare(entries.filter(entry=>entry.file===file),empty(),'new');if(subset.errors.length)throw Error(subset.errors.slice(0,12).join('\n'));const targets=Object.fromEntries(subset.summaries.filter(row=>AuditBaseline[row.target]).map(row=>[row.target,subset.data[row.target]]));incoming.push({id:uid(),name:file,at,source:'Excel 导入',targets,...(subset.registry!==null?{registry:subset.registry}:{})});}
  const retained=project?[]:documents(current).map(doc=>{for(const target of affected)delete doc.targets[target];if(result.registry!==null)delete doc.registry;return doc;}).filter(doc=>Object.keys(doc.targets||{}).length||doc.registry?.length);
  return {...result,project:Boolean(project),ignored:[...result.ignored,...ignored],value:{data:result.data,registry:project?(result.registry??config.registryRecords??[]):(result.registry??current?.registry??[]),settings:config,...(project?.source?{source:project.source}:{}),documents:[...retained,...incoming],origin:'imported',history:[...(project?[]:current?.history||[]).slice(-49),{at,files:files.map(file=>file.name),summaries:result.summaries}]}};
 }
 function rates(record){const settings=record.settings||{},rows=record.data[AuditEngine.KEYS.flow].rows;
  if(settings.fxMode==='daily'){return AuditDailyFx.attach({...settings.rates},settings.dailyFx||[],{units:settings.dailyFxUnits||{},match:settings.dailyFxRule||'exact'});}
  if(settings.fxMode==='imported'||!settings.fxMode&&rows.length&&rows.every(row=>[9,11,13].every(index=>row[index]!==null&&row[index]!==undefined&&row[index]!==''&&Number.isFinite(Number(row[index]))))){const result={};Object.defineProperty(result,'importedRmb',{value:true});return result;}
  return {...(typeof settings.fx==='number'?{USD:settings.fx}:settings.fx||{}),...settings.rates};
 }
 async function compute(record,options={}){
  await engine();if(!record?.data)throw Error('请先导入主档与流水');const settings=record.settings||{},rows=record.data[AuditEngine.KEYS.flow]?.rows||[];if(!rows.length)throw Error('当前工作簿没有可分析的流水');
  const dates=rows.map(row=>String(row[5]).slice(0,10)).sort(),from=options.from||settings.reportPeriod?.start||settings.analysisFrom||dates[0],to=options.to||settings.reportPeriod?.end||settings.analysisTo||dates.at(-1),registryAsOf=options.to||settings.reportPeriod?.end||to;
  const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
  if(!validDate(from)||!validDate(to)||from>to||Number(to.slice(0,4))-Number(from.slice(0,4))>11)throw Error('分析期间必须是有效日期，且跨度不超过 12 年');
  const exchange=rates(record),selected=rows.filter(row=>String(row[5]).slice(0,10)>=from&&String(row[5]).slice(0,10)<=to);
  if(settings.originalCurrency)Object.defineProperty(exchange,'original',{value:true});
  if(!settings.originalCurrency&&!exchange.dailyFx&&!exchange.importedRmb){const missing=[...new Set(selected.map(row=>AuditEngine.currencyCode(row[7])).filter(code=>!['CNY','RMB'].includes(code)&&!(Number.isFinite(exchange[code])&&exchange[code]>0)))];if(missing.length)throw Error('以下币种尚未设置有效汇率：'+missing.join('、')+'。请设置汇率、使用等值人民币列，或选择单一原币分析。');}
  const registry=AuditRegistry.automaticDates(record.registry||[],registryAsOf).records;
  const filters=ReportFilterSettings.engine(ReportFilterSettings.read(record));
  const model=AuditReportV2.compute(record.data,{registry,registryOriginal:record.registry||[],registryAsOf,registryBounds:settings.registryBounds||{},...filters,cut:settings.cut||'12-31',from,to,rates:exchange,originalCurrency:settings.originalCurrency||''});
  const cover=model.sections.find(section=>section.id==='cover');if(cover)cover.note=cover.note.replace('本页为模拟数据的核验预期值。','本报告基于当前工作簿导入资料计算。').replace('（模拟）','');
  const sources=cover?.tables.find(table=>table.name==='分析数据范围');if(sources)sources.rows.forEach(row=>row[3]=new Date(record.updatedAt||Date.now()).toLocaleString('zh-CN',{hour12:false}));
  const compliance=model.sections.find(section=>section.id==='compliance-checks');if(compliance)compliance.note+=' 黑名单匹配沿用测试平台内置规则清单，并非实时工商查询或对企业违规事实的认定。';
  return model;
 }
 window.AuditData=Object.freeze({debug,context:()=>rpc('context'),get:()=>rpc('get'),ensure:()=>rpc('ensure'),updateReportSettings:(value,key)=>rpc('report-settings',{...value,key}),flushReportSettings:()=>rpc('flush-settings'),analyze:(key,revision)=>rpc('analyze',{key,revision}),resetDemo:(key,revision)=>rpc('reset-demo',{key,revision}),clear:(key,revision)=>rpc('clear',{key,revision}),deleteDocument:(id,target,key,revision)=>rpc('delete-document',{id,target,key,revision}),isAnalyzed,documents,save:(value,key,revision)=>rpc('save',{value,key,revision}),engine,word,prepare,empty,rates,compute});
})();
