(function(){
  'use strict';
  const overview=document.getElementById('vatTaxOverviewTable');
  if(overview){
    const order=[0,1,2,3,5,4,12,14,6,7,9,8,13,15,16];
    const labels=['销项金额','销项税额','销项价税合计','销项税率','销项价税合计占比','销项发票数量','进项金额','进项税额','进项价税合计','进项税率','进项价税合计占比','进项发票数量'];
    const rows=overview.tHead.rows;
    rows[0].cells[2].colSpan=6;rows[0].cells[3].colSpan=6;
    rows[0].cells[4].remove();rows[0].cells[4].remove();
    const fileHead=document.createElement('th');fileHead.rowSpan=2;fileHead.textContent='发票文件';fileHead.className='no-sort';rows[0].append(fileHead);
    rows[1].replaceChildren(...labels.map(label=>{const th=document.createElement('th');th.textContent=label;return th;}));
    overview.dataset.keepSummary='true';
    overview.querySelectorAll('th').forEach(th=>{th.classList.add('no-filter');if(th!==fileHead)th.classList.remove('no-sort');});
    Array.from(overview.tBodies[0].rows).forEach(row=>{
      const cells=Array.from(row.cells);row.replaceChildren(...order.map(index=>cells[index]));
      row.cells[14].setAttribute('data-audit-unit-ignore','');
      if(row.classList.contains('sum-row'))[6,12].forEach(index=>{row.cells[index].textContent='100.0%';});
      if(!row.classList.contains('sum-row')){
        const cell=row.cells[14],count=cell.textContent.trim();cell.replaceChildren();
        const amount=document.createElement('span');amount.textContent=count;
        const button=document.createElement('button');button.type='button';button.className='vat-invoice-files';button.title='查看上传的发票文件';button.setAttribute('aria-label',button.title);button.dataset.vatFileTax=row.cells[1].textContent.trim();button.dataset.vatFileCompany=row.cells[0].textContent.trim();
        const icon=document.createElement('img');icon.src='../assets/icons/lucide/search.svg';icon.width=16;icon.height=16;icon.alt='';button.append(icon);cell.append(amount,button);
      }
    });
  }
  const missing=document.getElementById('vatMissingBuyerSellerTable');
  if(missing){
    const body=missing.tBodies[0];
    body.querySelectorAll('.group-row').forEach(row=>{
      const detail=body.querySelector('.group-'+row.dataset.group);
      row.cells[1].textContent=detail?.cells[1]?.textContent||'—';
      row.cells[0].textContent=row.cells[0].querySelector('strong').textContent;
      row.classList.remove('group-row');row.removeAttribute('data-group');
    });
    body.querySelectorAll('.detail-row').forEach(row=>row.remove());
    const metric=document.querySelector('.vat-missing-kpis .top-item:last-child .num');
    function updateMissingCount(){if(metric)metric.textContent=Array.from(body.rows).filter(row=>row.querySelector('input')?.value.trim()).length+' / '+body.rows.length;}
    body.addEventListener('input',updateMissingCount);updateMissingCount();
  }
  const names=new Map([['销项发票金额','销项金额'],['销项发票税额','销项税额'],['进项发票金额','进项金额'],['进项发票税额','进项税额'],['销项税税率','销项税率'],['进项税税率','进项税率']]);
  document.querySelectorAll('.vat-page th').forEach(th=>{const replacement=names.get(th.textContent.trim());if(replacement)th.textContent=replacement;});
  document.querySelectorAll('.vat-kpi-strip .kpi-box,.vat-missing-kpis .top-item').forEach(card=>{if(/数量|家|税号|总数/.test(card.querySelector('.kpi-label,.lbl')?.textContent||''))card.setAttribute('data-audit-unit-ignore','');});
  const dialog=document.createElement('div');dialog.className='account-file-popover vat-file-popover';dialog.hidden=true;dialog.setAttribute('role','dialog');dialog.setAttribute('aria-label','上传的发票文件');dialog.setAttribute('data-audit-unit-ignore','');
  document.body.append(dialog);let anchor=null,request=0;
  function close(){dialog.hidden=true;anchor?.setAttribute('aria-expanded','false');request++;}
  function position(){if(!anchor)return;const rect=anchor.getBoundingClientRect();dialog.style.left=Math.max(8,rect.left-dialog.offsetWidth-10)+'px';dialog.style.top=Math.max(8,Math.min(innerHeight-dialog.offsetHeight-8,rect.top+(rect.height-dialog.offsetHeight)/2))+'px';}
  document.addEventListener('pointerdown',event=>{if(!dialog.hidden&&!dialog.contains(event.target)&&!anchor?.contains(event.target))close();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!dialog.hidden){close();anchor?.focus();}});
  addEventListener('scroll',event=>{if(!dialog.contains(event.target))close();},true);addEventListener('resize',close);
  document.addEventListener('click',async event=>{
    const button=event.target.closest('[data-vat-file-tax]');if(!button)return;
    if(anchor===button&&!dialog.hidden){close();return;}
    close();anchor=button;const token=++request;button.setAttribute('aria-expanded','true');
    dialog.replaceChildren();const status=document.createElement('p');status.className='vat-file-empty';status.textContent='正在读取文件清单…';dialog.append(status);dialog.hidden=false;position();
    try{
      const files=typeof window.VatInvoiceFiles?.list==='function'?await window.VatInvoiceFiles.list(button.dataset.vatFileTax):[];
      if(token!==request)return;
      files.forEach(file=>{const section=document.createElement('section');section.className='vat-file-entry';[['文件名称',file.name],['上传人',file.uploadedBy||'—'],['上传时间',file.uploadedAt||'—']].forEach(([label,value])=>{const line=document.createElement('div'),name=document.createElement('span'),text=document.createElement('b');name.textContent=label;text.textContent=value;text.title=value;line.append(name,text);section.append(line);});
        if(file.url||file.blob){const link=document.createElement('a');link.textContent='下载';link.href=file.blob?URL.createObjectURL(file.blob):file.url;if(!/^(https?:|blob:)/.test(new URL(link.href,location.href).protocol))link.removeAttribute('href');link.download=file.name;section.append(link);}dialog.append(section);});
      status.textContent=files.length?'':'当前数据源尚未提供已上传发票的文件清单';
      position();
    }catch(error){if(token===request)status.textContent='文件清单加载失败，请稍后重试';}
  });
})();
