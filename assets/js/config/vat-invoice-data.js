(function(){
 'use strict';
 const routines=[
  {id:'1',name:'月末集中大量开票',side:'sales',filters:[['days','月末前天数',5,'天'],['amount','单笔销项金额',50000,'元']]},
  {id:'2',name:'频繁作废或冲销发票',side:'sales',filters:[['count','作废及冲销次数',5,'次'],['amount','累计销项金额',50000,'元']]},
  {id:'3',name:'频繁在非工作时间开票',side:'sales',filters:[['weekend','开票时间','周末',''],['count','开票次数',5,'次'],['amount','累计销项金额',50000,'元']]},
  {id:'4',name:'与不在供应商清单或客户清单中的开收票',filters:[['count','开票次数',null,'次'],['amount','累计进/销项金额',null,'元']]},
  {id:'5',name:'与同一交易对方的小额频繁交易',filters:[['count','开票次数',12,'次'],['amount','累计进/销项金额',50000,'元']]},
  {id:'6',name:'大额整数开收票',filters:[['zeros','整数位数','0000',''],['amount','单笔进/销项金额',50000,'元']]},
  {id:'7',name:'购销税额重合比例较大的对手方',filters:[['ratio','重合比例',20,'%'],['amount','进/销项汇总金额',50000,'元']]}
 ];
 function demo(){
  const names=['上海星河科技有限公司','深圳启明电子有限公司','苏州精密制造有限公司','杭州云启材料有限公司','南京海川电子有限公司','成都天衡供应链有限公司','青岛远景装备有限公司','武汉瑞诚科技有限公司','厦门海联贸易有限公司','天津北辰物流有限公司','重庆嘉源实业有限公司','北京中科服务有限公司'];
  return Array.from({length:432},(_,index)=>{
   const cp=index%names.length,company=Math.floor(index/12)%3,side=Math.floor(index/12)%2?'purchase':'sales',year=2023+Math.floor(index/144),month=Math.floor(index/12)%12+1,day=[28,29,30,15,18,6][Math.floor(index/24)%6];
   const max=new Date(Date.UTC(year,month,0)).getUTCDate(),date=[year,String(month).padStart(2,'0'),String(Math.min(day,max)).padStart(2,'0')].join('-');
   const amount=[100000,250000,68000,30000,120000,88000][(cp+Math.floor(index/12))%6]/1000,tax=+(amount*.13).toFixed(2);
   return {id:'VAT'+String(index+1).padStart(6,'0'),company:['华东制造集团有限公司','上海星河科技有限公司','深圳启明电子有限公司'][company],taxNo:['91310000MA1K202501','91310115MA1H202502','91440300MA5G202503'][company],counterparty:names[cp],cpTaxNo:'91310000'+String(1000000000+cp),side,date,amount,tax,total:+(amount+tax).toFixed(2),status:index%7===0?'作废':index%11===0?'冲销':'正常',inMaster:cp%4!==0,invoiceCode:'031002500'+company,invoiceNumber:String(10000000+index),electronicNumber:'25'+String(1000000000000000000n+BigInt(index)),summary:side==='sales'?'设备销售及服务':'材料采购及服务',note:'',related:cp%5===0?'已知关联方':'非关联方'};
  });
 }
 function identify(id,rows,parameters){
  const routine=routines.find(row=>row.id===id),p=Object.fromEntries(routine.filters.map(([key,,value])=>[key,value]));Object.assign(p,parameters);
  const above=(value,key)=>p[key]===null||p[key]===''||value>Number(p[key]);
  const relevant=routine.side?rows.filter(row=>row.side===routine.side):rows;
  if(id==='1')return new Set(relevant.filter(row=>{const [y,m,d]=row.date.split('-').map(Number);return new Date(Date.UTC(y,m,0)).getUTCDate()-d<Number(p.days)&&above(row.amount*1000,'amount');}).map(row=>row.id));
  if(id==='6')return new Set(relevant.filter(row=>above(row.amount*1000,'amount')&&Math.round(row.amount*1000)%10**String(p.zeros).length===0).map(row=>row.id));
  const candidates=id==='2'?relevant.filter(row=>row.status==='作废'||row.status==='冲销'):id==='3'?relevant.filter(row=>[0,6].includes(new Date(row.date+'T00:00:00Z').getUTCDay())):id==='4'?relevant.filter(row=>!row.inMaster):relevant;
  const groups=new Map();candidates.forEach(row=>{const key=row.company+'|'+row.counterparty+'|'+(id==='7'?'both':row.side);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);});
  const hit=new Set();groups.forEach(list=>{
   if(id==='7'){
    const sales=list.filter(row=>row.side==='sales').reduce((sum,row)=>sum+row.tax,0),purchase=list.filter(row=>row.side==='purchase').reduce((sum,row)=>sum+row.tax,0);
    const ratio=Math.max(sales,purchase)>0?Math.min(sales,purchase)/Math.max(sales,purchase)*100:0;
    if(!above(ratio,'ratio'))return;
    list.filter(row=>above(list.filter(item=>item.side===row.side).reduce((sum,item)=>sum+item.amount*1000,0),'amount')).forEach(row=>hit.add(row.id));
   }else if(above(list.length,'count')&&above(list.reduce((sum,row)=>sum+row.amount*1000,0),'amount'))list.forEach(row=>hit.add(row.id));
  });return hit;
 }
 const source=Array.isArray(window.VatInvoiceData?.rows)?window.VatInvoiceData.rows:demo();
 window.VatInvoices=Object.freeze({rows:source,routines,identify});
})();
