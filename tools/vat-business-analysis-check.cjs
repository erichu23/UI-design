const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome',timeout:20000});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   window.testRecord={registry:[{name:'华东制造集团有限公司',tax:'SELLER',scope:'设备制造与销售',industry:'制造业'},{name:'上海星河科技有限公司',tax:'SUPPLIER',scope:'电子元件生产',industry:'电子业'}],data:{
    客户主档信息:{headers:['被审计单位公司名称*','客户名称*','客户税号','销售类别'],rows:[['华东制造集团有限公司','上海星河科技有限公司','SUPPLIER','设备销售']]},
    供应商主档信息:{headers:['被审计单位公司名称*','供应商名称*','供应商税号','采购类别*'],rows:[['华东制造集团有限公司','上海星河科技有限公司','SUPPLIER','电子材料']]}
   }};
   window.AuditData={get:async()=>window.testRecord};
   window.VatInvoiceData={rows:['sales','purchase'].map((side,index)=>({id:'V'+index,company:'华东制造集团有限公司',taxNo:'SELLER',counterparty:'上海星河科技有限公司',cpTaxNo:'SUPPLIER',side,date:'2025-05-01',invoiceNumber:'000'+index,invoiceCode:'123',electronicNumber:'',amount:100,tax:13,total:113,status:'正常',inMaster:true,related:'非关联方',summary:'不能作为商品名称',items:index?[{'货物或应税劳务名称':'电子元件'}]:[],...(index?{}:{'货物或应税劳务名称*':'*设备*工业自动化设备及相关配件与安装服务'})}))};
  });
  await page.route('**/*',route=>{
   const url=new URL(route.request().url()),file=path.resolve(root,url.pathname.slice(1));
   if(url.hostname!=='vat.test'||!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
   let body=fs.readFileSync(file);if(file.endsWith('.html'))body=body.toString().replace(/<script[^>]*src="[^"]*(?:core\/shared\.js|vendor\/echarts\/echarts\.min\.js)[^"]*"[^>]*><\/script>/g,'');
   return route.fulfill({contentType:({'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream',body});
  });
  await page.goto('https://vat.test/fragments/vat-analysis.html',{waitUntil:'domcontentloaded'});
  console.log('Loaded VAT page');
  await page.waitForFunction(()=>window.VatBusinessAnalysis?.model('上海星河科技有限公司','compare').rows[0]?.category.length);
  console.log('Loaded uploaded evidence');
  const shared=fs.readFileSync(path.join(root,'assets/js/core/shared.js'),'utf8');
  await page.addScriptTag({content:shared.slice(shared.indexOf('// 资金流水分析通用表格表头增强'))});
  console.log('Loaded shared table controls');
  await page.evaluate(()=>document.querySelectorAll('.tab-pane').forEach(pane=>{pane.classList.toggle('hide',pane.id!=='pane-business-substance');pane.classList.toggle('active',pane.id==='pane-business-substance');}));
  const row=page.locator('#vatBusinessStructureBody tr').filter({has:page.locator('td.vat-structure-sticky-1',{hasText:'上海星河科技有限公司'})});
  assert.equal(await row.count(),1);
  assert((await row.locator('.vba-cell').nth(0).textContent()).includes('电子元件'));
  assert(!(await row.locator('.vba-cell').nth(0).textContent()).includes('不能作为商品名称'));
  assert.equal(await row.locator('.vba-status').textContent(),'待分析');
  assert((await row.locator('.vba-cell').nth(2).textContent()).includes('设备制造与销售'));
  assert((await row.locator('.vba-cell').nth(2).textContent()).includes('电子元件生产'));
  const groups=()=>page.locator('#vatBusinessStructureHead tr').first().locator('th').allTextContents();
  assert.equal((await groups()).at(-1),'经营分析');assert.equal((await groups()).length,5);
  await page.locator('#vatBusinessYearToggle').dispatchEvent('click');
  assert.equal((await groups()).at(-1),'经营分析');assert.equal((await groups()).length,8);
  assert.equal(await page.locator('#vatBusinessStructureHead .vba-group').count(),1);
  await page.locator('#vatBusinessYearToggle').dispatchEvent('click');
  for(const mode of ['sales','purchase','compare']){
   await page.locator('#vatBusinessStructureModes [data-mode='+mode+']').dispatchEvent('click');
   const headers=await page.locator('#vatBusinessStructureHead .vba-header').allTextContents();
   assert.equal(headers[1],mode==='sales'?'销售类别':mode==='purchase'?'采购类别':'销售 / 采购类别');
   const cell=await row.locator('.vba-cell').nth(2).textContent();
   if(mode==='sales')assert(!cell.includes('电子元件生产'));if(mode==='purchase')assert(!cell.includes('设备制造与销售'));
  }
  await row.locator('.vba-status').click();
  assert.equal(await page.locator('.vba-dialog').isVisible(),true);
  assert.equal(await page.locator('.vba-dialog tbody tr').count(),2);
  await page.keyboard.press('Escape');
  await page.locator('[data-vba-analyze]').first().click();
  assert((await page.locator('#vbaMessage').textContent()).includes('尚未接入'));
  await page.evaluate(()=>{window.VatBusinessSemanticProvider={analyze:async({items})=>items.map(item=>({id:item.id,status:'attention',reason:'测试服务：需复核商品与范围'}))};});
  await page.locator('[data-vba-analyze]').first().click();
  await page.waitForFunction(()=>[...document.querySelectorAll('#vatBusinessStructureBody .vba-status')].some(node=>node.textContent==='需关注'));
  assert.equal(await row.locator('.vba-status').textContent(),'需关注');
  await page.evaluate(()=>{window.VatBusinessSemanticProvider={analyze:async()=>[{id:'999',status:'attention',reason:'无效结果'}]};});
  await page.locator('[data-vba-analyze]').first().click();
  await page.waitForFunction(()=>document.getElementById('vbaMessage')?.textContent.includes('无效'));
  assert.equal(await row.locator('.vba-status').textContent(),'需关注','invalid responses do not overwrite previous results');
  await page.locator('#vatBusinessYearToggle').dispatchEvent('click');
  assert.equal(await row.locator('.vba-status').textContent(),'需关注');
  await page.locator('#vatBusinessYearToggle').dispatchEvent('click');
  for(const width of [1440,390]){
   await page.setViewportSize({width,height:1000});
   await page.locator('#vatBusinessStructureTable').evaluate(table=>table.parentElement.scrollLeft=table.scrollWidth);
   await page.screenshot({path:'/private/tmp/vat-business-analysis-'+width+'.png',animations:'disabled'});
   const geometry=await row.locator('.vba-cell').evaluateAll(nodes=>nodes.map(node=>({width:node.getBoundingClientRect().width,height:node.getBoundingClientRect().height})));
   assert(geometry.every(cell=>cell.height<65));assert(geometry[0].width>=175);
  }
  await page.evaluate(async()=>{
   delete window.VatInvoiceData.rows[0]['货物或应税劳务名称*'];
   window.testRecord.registry=[];await window.VatBusinessAnalysis.reload();
  });
  assert.equal(await row.locator('.vba-status').textContent(),'资料不足');
  const missing=await page.evaluate(()=>window.VatBusinessAnalysis.model('上海星河科技有限公司','compare').missing);
  assert(missing.includes('货物或应税劳务名称'));assert(missing.includes('销方工商经营范围'));
  await page.evaluate(async()=>{window.VatInvoiceData.rows[0]['货物或应税劳务名称']='<img src=x onerror="window.vbaUnsafe=true">';await window.VatBusinessAnalysis.reload();});
  assert.equal(await row.locator('.vba-cell img').count(),0);assert.equal(await page.evaluate(()=>!!window.vbaUnsafe),false);
  assert.equal((await page.locator('#vatRelatedStructureHead tr').first().locator('th').allTextContents()).at(-1),'经营分析');
  assert.deepEqual(errors,[]);
  console.log('PASS: trailing business group after totals/all years, uploaded goods and line items, side-specific categories/seller scope, details, missing data, explicit AI provider and compact desktop/mobile layout.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
