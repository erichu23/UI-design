const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome',timeout:20000});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
  page.setDefaultTimeout(30000);
  page.on('pageerror',error=>{errors.push(error.message);console.error(error.stack);});
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());if(url.hostname!=='vat.test')return route.abort();
   const file=path.resolve(root,url.pathname.slice(1));if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.fulfill({status:404,body:''});
   let body=fs.readFileSync(file);
   // Isolate VAT rendering from the shared shell's navigation and table observers.
   if(path.extname(file)==='.html')body=body.toString().replace(/<script[^>]*src="[^\"]*(?:core\/shared\.js|vendor\/echarts\/echarts\.min\.js)[^\"]*"[^>]*><\/script>/g,'');
   return route.fulfill({contentType:({'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream',body});
  });
  await page.goto('https://vat.test/fragments/vat-analysis.html',{waitUntil:'domcontentloaded',timeout:20000});
  console.log('Loaded VAT page');
  assert.equal(await page.locator('#vatTaxOverviewTable thead tr').first().locator('th').allTextContents().then(text=>text.includes('价税合计与占比')),false);
  assert.equal(await page.locator('#vatTaxOverviewTable tbody tr').first().locator('td').count(),15);
  assert.equal(await page.locator('#vatTaxOverviewTable thead tr').first().locator('th').nth(2).getAttribute('colspan'),'6');
  assert.equal(await page.locator('#vatMissingBuyerSellerTable tbody tr').count(),3);
  assert.equal(await page.locator('#vatMissingBuyerSellerTable .expand-btn').count(),0);
  await page.locator('[data-vat-file-tax]').first().dispatchEvent('click');
  assert.equal(await page.locator('.vat-file-popover').isVisible(),true);
  await page.keyboard.press('Escape');
  await page.evaluate(()=>window.VatInvoiceFiles={list:async()=>[{name:'已上传发票.csv',uploadedAt:'2026-12-10'}]});
  await page.locator('[data-vat-file-tax]').first().dispatchEvent('click');
  await page.waitForFunction(()=>document.querySelector('.vat-file-popover').textContent.includes('已上传发票.csv'));
  await page.keyboard.press('Escape');
  console.log('Overview and file checks passed');
  await page.screenshot({path:'/private/tmp/vat-overview-refined.png',animations:'disabled',timeout:5000});
  await page.locator('[data-top="business-substance"]').dispatchEvent('click');
  await page.evaluate(()=>{document.querySelectorAll('.tab-pane').forEach(pane=>{const active=pane.id==='pane-business-substance';pane.classList.toggle('hide',!active);pane.classList.toggle('active',active);});});
  assert.equal(await page.locator('#vatBusinessMasterChart').count(),0);
  await page.locator('#vatBusinessStructureModes [data-mode=sales]').dispatchEvent('click');
  assert((await page.locator('#vatBusinessTopTitle').textContent()).includes('Top20销项税额汇总'));
  assert.equal(await page.locator('#vatBusinessTop20 .vat-top-summary').count(),0);
  assert.equal(await page.locator('#vatBusinessTop20 .vat-rank-1').textContent(),'1');
  await page.screenshot({path:'/private/tmp/vat-business-refined.png',animations:'disabled',timeout:5000});
  assert.deepEqual(errors,[]);
  console.log('PASS: 15-column overview, grouped metrics, single-row missing companies, file dialog/provider, Top20 totals/shares and mode switching.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
