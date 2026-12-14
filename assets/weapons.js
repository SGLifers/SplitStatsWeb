import {number} from './model.js?v=20261213-portal-weapons';

export function renderWeaponTable(target, summary) {
  target.replaceChildren();
  const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const rows=Array.isArray(summary?.rows)?summary.rows:[];
  if(!rows.length){target.append(make('p','No weapon statistics recorded for this selection.','empty'));return;}
  const tools=make('div',undefined,'weapon-tools'),search=make('input'),found=make('span',undefined,'subtle');
  search.type='search';search.placeholder='Find a weapon';search.setAttribute('aria-label','Find a weapon');tools.append(search,found);
  const fields=[['name','Weapon'],['matches','Matches'],['kills','Kills'],['assists','Assists'],['headshotKills','Headshot kills'],['shotsFired','Shots fired'],['hits','Hits'],['precisionHits','Precision hits'],['reloads','Reloads'],['shotAccuracy','Shot accuracy'],['headshotAccuracy','Headshot accuracy']];
  const table=make('table',undefined,'weapon-table'),head=make('thead'),header=make('tr'),body=make('tbody'),headings={};
  table.append(make('caption','Per-weapon statistics','sr-only'));let order='name',descending=false;
  const ratio=(row,key)=>{const r=row.ratios?.[key];return r?.coveredMatches>0&&Number.isFinite(r.numerator)&&Number.isFinite(r.denominator)&&r.denominator>0?r.numerator/r.denominator*100:null;};
  const value=(row,key)=>key==='name'?row.name:key==='matches'?row.matches:key.endsWith('Accuracy')?ratio(row,key):row.counts?.[key];
  for(const[key,label]of fields){const th=make('th'),button=make('button',label,'table-sort');th.scope='col';button.type='button';button.addEventListener('click',()=>{descending=order===key?!descending:key!=='name';order=key;draw();});th.append(button);header.append(th);headings[key]=th;}
  head.append(header);table.append(head,body);const wrap=make('div',undefined,'table-wrap');wrap.append(table);
  const empty=make('p','No weapons match your search.','empty');empty.hidden=true;target.append(tools,wrap,empty);
  if(summary.omittedItems>0)target.append(make('p',`${number(summary.omittedItems)} additional weapon variants are available in individual match breakdowns.`,'subtle'));
  function draw(){
    const query=search.value.trim().normalize('NFKC').toLocaleLowerCase();
    const visible=rows.filter(row=>String(row.name||'Unidentified weapon').normalize('NFKC').toLocaleLowerCase().includes(query));
    visible.sort((a,b)=>{const x=value(a,order),y=value(b,order);if(x==null||y==null)return x==null&&y==null?String(a.name).localeCompare(String(b.name)):x==null?1:-1;return (descending?-1:1)*(order==='name'?String(x).localeCompare(String(y)):x-y)||String(a.name).localeCompare(String(b.name));});
    for(const[key,th]of Object.entries(headings))th.setAttribute('aria-sort',key===order?(descending?'descending':'ascending'):'none');
    body.replaceChildren();
    for(const row of visible){const tr=make('tr');for(const[key]of fields){const v=value(row,key),cell=make('td',key==='name'?String(row.name||'Unidentified weapon'):key.endsWith('Accuracy')?(v==null?'—':v.toFixed(1)+'%'):number(v));
      if(key.endsWith('Accuracy'))cell.title=(key==='shotAccuracy'?'Hits':'Precision hits')+` ÷ shots fired · ${number(row.ratios?.[key]?.coveredMatches||0)} matches with both counters`;
      else if(key==='kills')cell.title='Native weapon kills exclude assists. Reconciled against displayed kills or kills plus native assists; supported Gun Game layouts can use the native total when the kill column is absent.';
      else if(row.coverage?.[key]!=null)cell.title=`${number(row.coverage[key])} matches with this counter`;
      tr.append(cell);}body.append(tr);}
    found.textContent=`${number(visible.length)} ${visible.length===1?'weapon':'weapons'}`;empty.hidden=visible.length>0;wrap.hidden=!visible.length;
  }
  search.addEventListener('input',draw);draw();
}
