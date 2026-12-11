const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome',timeout:20000});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  await page.route('**/*',route=>{
   const url=new URL(route.request().url()),file=path.resolve(root,url.pathname.slice(1));
   if(url.hostname!=='vat.test'||!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
   let body=fs.readFileSync(file);if(file.endsWith('.html'))body=body.toString().replace(/<script[^>]*src="[^"]*(?:core\/shared\.js|vendor\/echarts\/echarts\.min\.js)[^"]*"[^>]*><\/script>/g,'');
   return route.fulfill({contentType:({'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream',body});
  });
  await page.goto('https://vat.test/fragments/vat-analysis.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!!window.VatWorkflows);
  const shared=fs.readFileSync(path.join(root,'assets/js/core/shared.js'),'utf8');
  await page.addScriptTag({content:shared.slice(shared.indexOf('// 资金流水分析通用表格表头增强'))});
  await page.evaluate(()=>document.querySelectorAll('.tab-pane').forEach(pane=>{pane.classList.toggle('hide',pane.id!=='pane-special-invoice-query');pane.classList.toggle('active',pane.id==='pane-special-invoice-query');}));
  await page.locator('[data-result-view=invoice]').click();
  for(const width of [1440,2774,390]){
   await page.setViewportSize({width,height:1000});
   const geometry=await page.locator('#vwSpecialInvoices').evaluate(table=>({headerHeight:table.tHead.getBoundingClientRect().height,overlaps:[...table.querySelectorAll('.vat-th-content')].filter(node=>node.querySelector('.vat-th-label').getBoundingClientRect().right>node.querySelector('.ba-th-tools').getBoundingClientRect().left+1).length,width:table.querySelector('col[data-ba-base-width="108"]').getBoundingClientRect().width,clippedRoutineLabels:[...table.querySelectorAll('th[data-vw-sort^="routine-"] .vat-th-label')].filter(node=>node.scrollWidth>node.clientWidth).length}));
   assert.equal(geometry.overlaps,0);assert(geometry.headerHeight<75);assert(geometry.width>=108);
   assert.equal(geometry.clippedRoutineLabels,0,'all seven routine numbers remain visible');
   await page.screenshot({path:`/private/tmp/vat-matrix-${width}.png`,animations:'disabled'});
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.locator('[data-result-view=counterparty]').click();
  await page.screenshot({path:'/private/tmp/vat-counterparty-results.png',animations:'disabled'});
  await page.locator('[data-vw-step=overview]').click();
  const overview=await page.locator('.vw-rule-table').evaluate(table=>({width:table.getBoundingClientRect().width,scroll:table.parentElement.scrollWidth-table.parentElement.clientWidth,headers:[...table.querySelectorAll('th[data-vw-index]')].map(th=>th.textContent.trim()),overlaps:[...table.querySelectorAll('.vat-th-content')].filter(node=>node.querySelector('.vat-th-label').getBoundingClientRect().right>node.querySelector('.ba-th-tools').getBoundingClientRect().left+1).length}));
  await page.screenshot({path:'/private/tmp/vat-recognition-overview.png',animations:'disabled'});
  console.log('Overview geometry:',JSON.stringify(overview));
  assert.equal(overview.overlaps,0);assert(overview.headers.includes('价税合计'));assert(!overview.headers.includes('识别价税合计'));assert(overview.scroll<2,'overview fits a normal desktop without horizontal scrolling');
  for(const width of [1440,2774]){await page.setViewportSize({width,height:1000});await page.waitForTimeout(100);const totals=await page.locator('.vw-rule-table th[data-vw-sort$="_total"]').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().width));assert(totals.every(value=>value<=110),'monetary columns do not stretch on wide screens');}
  console.log('PASS: separate header tracks, preserved column widths and compact headers at 1440/2774/390px.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
