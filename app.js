'use strict';
const KEY='mymoney-v1';
const blank=()=>({name:'',theme:'warm',pay:{amount:0,next:''},incomes:[],bills:[],subs:[],
 budgets:['Groceries','Gas','Household','Haircuts','Other'].map((n,i)=>({id:'c'+i,name:n,limit:0})),
 purchases:[],months:{},invest:{total:0,updated:''}});
let S=blank();
try{S=Object.assign(S,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
let tab='home',after=true,view=new Date(new Date().getFullYear(),new Date().getMonth(),1);

// ESV text comes from Crossway's service (api.esv.org), using a key kept only on this device.
// Only today's verse is stored. The key is not part of backups.
const BOOKS='Genesis:50,Exodus:40,Leviticus:27,Numbers:36,Deuteronomy:34,Joshua:24,Judges:21,Ruth:4,1 Samuel:31,2 Samuel:24,1 Kings:22,2 Kings:25,1 Chronicles:29,2 Chronicles:36,Ezra:10,Nehemiah:13,Esther:10,Job:42,Psalm:150,Proverbs:31,Ecclesiastes:12,Song of Solomon:8,Isaiah:66,Jeremiah:52,Lamentations:5,Ezekiel:48,Daniel:12,Hosea:14,Joel:3,Amos:9,Obadiah:1,Jonah:4,Micah:7,Nahum:3,Habakkuk:3,Zephaniah:3,Haggai:2,Zechariah:14,Malachi:4,Matthew:28,Mark:16,Luke:24,John:21,Acts:28,Romans:16,1 Corinthians:16,2 Corinthians:13,Galatians:6,Ephesians:6,Philippians:4,Colossians:4,1 Thessalonians:5,2 Thessalonians:3,1 Timothy:6,2 Timothy:4,Titus:3,Philemon:1,Hebrews:13,James:5,1 Peter:5,2 Peter:3,1 John:5,2 John:1,3 John:1,Jude:1,Revelation:22'
 .split(',').map(s=>{const[n,c]=s.split(':');return[n,+c]});
const ESVKEY='mymoney-esvkey',VERSE='mymoney-verse';
let loading=false,verseError='';
const savedVerse=()=>{try{return JSON.parse(localStorage.getItem(VERSE))}catch(e){return null}};
// A random chapter from the whole Bible, then a random verse in it.
async function loadVerse(){
 const key=localStorage.getItem(ESVKEY);
 if(!key||loading||verseError||savedVerse()?.date===iso(today()))return;
 loading=true;
 try{
  let n=Math.floor(Math.random()*BOOKS.reduce((t,b)=>t+b[1],0)),i=0;
  while(n>=BOOKS[i][1])n-=BOOKS[i++][1];
  const[book,count]=BOOKS[i],chapter=count>1?book+' '+(n+1):book;
  const q=new URLSearchParams({q:chapter,'include-passage-references':false,'include-footnotes':false,'include-headings':false,'include-short-copyright':false});
  const r=await fetch('https://api.esv.org/v3/passage/text/?'+q,{headers:{Authorization:'Token '+key}});
  if(!r.ok)throw new Error(r.status===401||r.status===403?'The ESV key was not accepted. Check it in Settings.':'The verse could not be loaded.');
  const parts=(await r.json()).passages[0].split(/\[(\d+)\]/),verses=[];
  for(let p=1;p<parts.length;p+=2){const text=parts[p+1].replace(/\s+/g,' ').trim();if(text)verses.push([parts[p],text])}
  const[num,text]=verses[Math.floor(Math.random()*verses.length)];
  localStorage.setItem(VERSE,JSON.stringify({date:iso(today()),ref:chapter+(count>1?':':' ')+num,text}));
 }catch(e){verseError=e.message.startsWith('The ')?e.message:'The verse could not be loaded. Check your connection.'}
 loading=false;render();
}
function verse(){
 const v=savedVerse();
 if(v)return`<p class="verse">${esc(v.text)}</p><div class="mute">${esc(v.ref)} (ESV) · <a href="https://www.esv.org">www.esv.org</a></div>${verseError?`<div class="mute">${verseError}</div>`:''}`;
 const msg=!localStorage.getItem(ESVKEY)?'Add your free ESV key in Settings to see a daily verse.':verseError||'Loading today’s verse…';
 return`<p class="verse">${msg}</p>`;
}

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const fmt=n=>(n<0?'-$':'$')+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const sum=(a,f)=>a.reduce((t,x)=>t+(+f(x)||0),0);
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const today=()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),d.getDate())};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const ym=()=>iso(view).slice(0,7);
const dim=()=>new Date(view.getFullYear(),view.getMonth()+1,0).getDate();
const dateOf=day=>new Date(view.getFullYear(),view.getMonth(),Math.min(day,dim()));
const short=d=>d.toLocaleDateString('en-US',{month:'short',day:'numeric'});
const save=()=>{localStorage.setItem(KEY,JSON.stringify(S));render()};

// Paydays every 14 days, counted from the next payday entered. null if unknown.
function paydays(){
 if(!S.pay.next)return null;
 const a=parse(S.pay.next),out=[];
 for(let d=1;d<=dim();d++){const x=dateOf(d);if(Math.round((x-a)/864e5)%14===0)out.push(d)}
 return out;
}
const state=(kind,i)=>(S.months[ym()]||{})[kind+i.id]||{};
const amt=(kind,i)=>state(kind,i).amount??i.amount;
function totals(){
 const p=paydays(),checks=p?p.length:2;
 const income=checks*S.pay.amount+sum(S.incomes,i=>i.amount);
 const buys=S.purchases.filter(x=>x.date.startsWith(ym())).sort((a,b)=>b.date.localeCompare(a.date));
 const spent=sum(buys,x=>x.amount);
 const bills=sum(S.bills,i=>amt('b',i)),subs=sum(S.subs,i=>amt('s',i));
 return{checks,income,buys,spent,bills,subs,before:income-spent,after:income-spent-bills-subs};
}
function status(kind,i){
 if(state(kind,i).paid)return'paid';
 return i.day&&dateOf(i.day)<today()?'overdue':'due';
}

const ICONS={home:'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',spend:'M3 6h18v12H3zM3 10h18',bills:'M6 3h8l4 4v14H6zM14 3v4h4',subs:'M4 9a8 8 0 0114-3l2 2M20 4v4h-4M20 15a8 8 0 01-14 3l-2-2M4 20v-4h4',inv:'M3 17l6-6 4 4 8-8M15 7h6v6',set:'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4'};
const icon=k=>'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="'+ICONS[k]+'"/></svg>';
const monthName=d=>d.toLocaleDateString('en-US',{month:'long',year:'numeric'});
const nextDue=day=>{const t=today();for(let o=0;o<2;o++){const y=t.getFullYear(),m=t.getMonth()+o,d=new Date(y,m,Math.min(day,new Date(y,m+1,0).getDate()));if(d>=t)return d}};
// Unpaid items due today or in the next six days.
function week(kind){
 return S[kind==='b'?'bills':'subs'].filter(i=>{if(!i.day)return false;const d=nextDue(i.day);
  return (d-today())/864e5<7&&!((S.months[iso(d).slice(0,7)]||{})[kind+i.id]||{}).paid}).length;
}
const plural=(n,w)=>n+' '+w+(n===1?'':'s');

function welcome(){
 const n=new Date(),h=n.getHours(),b=week('b'),s=week('s');
 const art='<svg viewBox="0 0 770 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".85"/></linearGradient></defs><rect width="770" height="180" fill="#333"/><path d="M0 0H190L330 180H120Z" fill="#111" opacity=".6"/><path d="M40 180L215 0L150 180Z" fill="url(#g)"/><path d="M150 0L275 180L200 180Z" fill="url(#g)" opacity=".45"/><path d="M470 180L640 0H700L560 180Z" fill="url(#g)" opacity=".5"/><path d="M590 0L720 180L640 180Z" fill="url(#g)"/><path d="M620 180L770 40V110Z" fill="url(#g)" opacity=".6"/><path d="M360 0H520L430 180Z" fill="#000" opacity=".35"/></svg>';
 return '<section class="hero wide">'+art+'<div><h1>Good '+(h<12?'morning':h<17?'afternoon':'evening')+', '+esc(S.name||'Benjamin')+'</h1>'
 +'<p class="sub">'+n.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})+' · You have '+plural(b,'bill')+' due and '+plural(s,'subscription')+' renewing this week</p>'
 +verse()+'<p class="adds"><button data-act="buy">+ Expense</button><button data-act="edit" data-k="bills">+ Bill</button><button data-act="edit" data-k="subs">+ Subscription</button><button data-act="invest">+ Investment</button></p></div></section>';
}
function money(){
 const t=totals(),cat=name=>S.budgets.find(c=>c.name.toLowerCase().startsWith(name))?.id;
 const home=sum(S.bills.filter(i=>/mortgage|rent/i.test(i.name)),i=>amt('b',i));
 const g=cat('groceries'),gas=cat('gas'),spentIn=id=>sum(t.buys.filter(x=>x.cat===id),x=>x.amount);
 const bars=[['Housing',home],['Bills',t.bills-home],['Subscriptions',t.subs],['Groceries',spentIn(g)],['Gas',spentIn(gas)],['Other',t.spent-spentIn(g)-spentIn(gas)]];
 const max=Math.max(...bars.map(x=>x[1]),1);
 const prev=iso(new Date(view.getFullYear(),view.getMonth()-1,1));
 const before=sum(S.purchases.filter(x=>x.date.startsWith(prev.slice(0,7))),x=>x.amount);
 const change=before?Math.round((t.spent-before)/before*100):null;
 const year=sum(S.purchases.filter(x=>x.date.startsWith(ym().slice(0,4))),x=>x.amount);
 return '<section class="card two"><div class="head"><span class="eyebrow">Expenses · '+monthName(view)+'</span><button data-act="tab" data-v="spend">View all</button></div>'
 +'<div class="big">'+fmt(t.spent+t.bills+t.subs)+'</div><div class="mute">'+(change===null?'':(change<0?'↓ ':'↑ ')+Math.abs(change)+'% purchases vs. last month · ')+'<b>'+fmt(year)+'</b> purchases this year</div>'
 +'<div class="chart">'+bars.map(([n,v],i)=>'<div title="'+n+': '+fmt(v)+'"><i class="c'+i+'" style="height:'+Math.max(2,v/max*96)+'px"></i><span>'+n+'</span></div>').join('')+'</div>'
 +'<div class="avail"><div><span class="eyebrow">Available to spend</span><div class="big">'+fmt(after?t.after:t.before)+'</div></div>'
 +'<div class="toggle"><button data-act="after" data-v="1" class="'+(after?'sel':'')+'">After bills</button><button data-act="after" data-v="0" class="'+(after?'':'sel')+'">Before bills</button></div></div>'
 +'<div class="mute">'+fmt(t.income)+' income ('+t.checks+' paychecks) − '+fmt(t.spent)+' purchases'+(after?' − '+fmt(t.bills+t.subs)+' bills and subscriptions':'')+'</div></section>';
}
function calendar(){
 const t=today(),p=paydays()||[],y=view.getFullYear(),m=view.getMonth(),first=view.getDay();
 let cells=['S','M','T','W','T','F','S'].map(d=>'<em>'+d+'</em>').join('');
 for(let n=0;n<Math.ceil((first+dim())/7)*7;n++){
  const date=new Date(y,m,n-first+1),d=date.getDate(),inside=date.getMonth()===m;
  const due=inside?[...S.bills,...S.subs].filter(i=>i.day&&+dateOf(i.day)===+date):[];
  const pay=inside&&(p.includes(d)||S.incomes.some(i=>i.day&&+dateOf(i.day)===+date));
  cells+='<span class="'+(+date===+t?'today':!inside?'out':due.length||pay?'ev':'')+'" title="'+esc(due.map(i=>i.name).concat(pay?['Money in']:[]).join(', '))+'">'+d+(pay?'<small>$</small>':'')+'</span>';
 }
 const soon=week('b')+week('s');
 return '<section class="card"><div class="head"><span class="eyebrow">'+monthName(view)+'</span><span><button class="round" data-act="month" data-v="-1" aria-label="Previous month">‹</button> <button class="round" data-act="month" data-v="1" aria-label="Next month">›</button></span></div>'
 +'<div class="cal">'+cells+'</div><div class="foot mute">'+plural(soon,'payment')+' due this week</div></section>';
}
function list(kind,title){
 const key=kind==='b'?'bills':'subs';
 const items=[...S[key]].sort((x,y)=>(x.day||99)-(y.day||99));
 const rows=items.map(i=>{const s=status(kind,i);
  const when=i.day?(kind==='s'?'Renews ':'Due ')+short(dateOf(i.day)):'No date yet';
  return '<div class="row">'+(kind==='s'?'<span class="av">'+esc(i.name.replace(/[^A-Za-z0-9]/g,'').slice(0,2).toUpperCase())+'</span>':'')
  +'<button class="name grow" data-act="edit" data-k="'+key+'" data-id="'+esc(i.id)+'" title="Edit">'+esc(i.name)+'<span>'+when+'</span></button>'
  +'<b>'+fmt(+amt(kind,i))+'</b><button class="tag '+s+'" data-act="paid" data-k="'+kind+'" data-id="'+esc(i.id)+'">'+s.toUpperCase()+'</button></div>'}).join('');
 return '<section class="card"><div class="head"><span class="eyebrow">'+title+'</span><button class="round" data-act="edit" data-k="'+key+'" aria-label="Add">+</button></div>'
 +'<div class="total"><b>'+fmt(sum(items,i=>amt(kind,i)))+'</b>/mo · '+items.length+' '+(kind==='s'?'active':'bills')+'</div>'+(rows||'<p class="mute">Nothing added yet.</p>')+'</section>';
}
function budgets(){
 const t=totals();
 const rows=S.budgets.map(c=>{
  const used=sum(t.buys.filter(x=>x.cat===c.id),x=>x.amount),left=c.limit-used;
  return`<div class="row"><div class="grow"><div class="line"><span>${esc(c.name)}</span><span>${fmt(used)}${c.limit?' of '+fmt(+c.limit):''}</span></div>
  ${c.limit?`<div class="bar"><i class="${left<0?'over':''}" style="width:${Math.min(100,used/c.limit*100)}%"></i></div><div class="mute">${left<0?fmt(-left)+' over':fmt(left)+' left'}</div>`:''}</div>
  <button data-act="edit" data-k="budgets" data-id="${esc(c.id)}">Edit</button></div>`}).join('');
 return`<section class="card two"><div class="head"><h2>Budgets</h2><button data-act="edit" data-k="budgets">+ Add</button></div>${rows}</section>`;
}
function purchases(){
 const rows=totals().buys.map(x=>`<div class="row"><div class="grow">${esc(S.budgets.find(c=>c.id===x.cat)?.name||'Other')}
 <div class="mute">${short(parse(x.date))}${x.note?' · '+esc(x.note):''}</div></div><b>${fmt(+x.amount)}</b>
 <button data-act="buy" data-id="${esc(x.id)}">Edit</button></div>`).join('');
 return`<section class="card wide"><div class="head"><h2>Purchases</h2><button class="solid" data-act="buy">+ Add purchase</button></div>${rows||'<p class="mute">No purchases logged this month.</p>'}</section>`;
}
function invest(){
 const h=S.invest.history||[];
 let chart='',change='';
 if(h.length>1){
  const v=h.map(x=>x.total),lo=Math.min(...v),span=Math.max(...v)-lo||1;
  chart='<svg class="spark" viewBox="0 0 200 70" preserveAspectRatio="none"><polyline points="'+v.map((x,i)=>(i/(v.length-1)*200)+','+(65-(x-lo)/span*60)).join(' ')+'"/></svg>';
  const a0=v[v.length-2];if(a0)change='<b>'+((v.at(-1)-a0)/a0*100).toFixed(1)+'%</b>';
 }
 return '<section class="card"><div class="head"><span class="eyebrow">Investments</span>'+change+'</div><div class="total big2">'+fmt(+S.invest.total)+'</div>'+chart
 +'<p class="mute">'+(h.length>1?'Since '+short(parse(h[0].date)):'Update the total now and then to build the chart.')+'</p><button data-act="invest">Update total</button></section>';
}
function settings(){
 return`<section class="card wide"><h2>Income</h2>
 <div class="row"><div class="grow">Paycheck, every 2 weeks<div class="mute">${S.pay.next?'Counted from '+short(parse(S.pay.next)):'Add your next payday'}</div></div><b>${fmt(+S.pay.amount)}</b><button data-act="pay">Edit</button></div>
 ${S.incomes.map(i=>`<div class="row"><div class="grow">${esc(i.name)}<div class="mute">${i.day?'Monthly on day '+i.day:'Monthly, no date yet'}</div></div><b>${fmt(+i.amount)}</b><button data-act="edit" data-k="incomes" data-id="${esc(i.id)}">Edit</button></div>`).join('')}
 <p><button data-act="edit" data-k="incomes">+ Add income</button></p></section>
 <section class="card wide"><h2>App</h2>
 <p><button data-act="name">Your name</button></p>
 <p><button data-act="export">Download backup</button> <button data-act="import">Load a file</button></p>
 <h2>Daily verse</h2>
 <p><button data-act="esv">${localStorage.getItem(ESVKEY)?'Change':'Add'} ESV key</button></p>
 <p class="mute">Get a free key at <a href="https://api.esv.org">api.esv.org</a>. Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved. The ESV text may not be quoted in any publication made available to the public by a Creative Commons license. The ESV may not be translated into any other language. Users may not copy or download more than 500 verses of the ESV Bible or more than one half of any book of the ESV Bible. <a href="https://www.esv.org">www.esv.org</a></p>
 <p class="mute">Your figures are stored only in this browser on this device. Download a backup now and then.</p></section>`;
}
function render(){
 const item=([k,n])=>'<button data-act="tab" data-v="'+k+'" class="'+(tab===k?'sel':'')+'">'+icon(k)+'<span>'+n+'</span></button>';
 const who=S.name||'Benjamin';
 $('#nav').innerHTML='<div class="logo"><i>'+icon('inv')+'</i>My Money</div>'
  +[['home','Home'],['spend','Expenses'],['bills','Bills'],['subs','Subscriptions'],['inv','Investments'],['set','Settings']].map(item).join('')
  +'<div class="who"><i>'+esc(who.slice(0,1).toUpperCase())+'</i><div>'+esc(who)+'<span>Personal</span></div></div>';
 $('#main').innerHTML={
  home:()=>welcome()+money()+calendar()+list('s','Subscriptions')+list('b','Upcoming bills')+invest(),
  spend:()=>money()+calendar()+budgets()+purchases(),
  bills:()=>list('b','Upcoming bills')+calendar(),
  subs:()=>list('s','Subscriptions')+calendar(),
  inv:invest,
  set:settings}[tab]();
}

// One dialog for every form. fields: [key,label,type,value,options]
function ask(title,fields,done,remove){
 const f=$('#form');
 f.innerHTML=`<h2>${title}</h2>`+fields.map(([k,l,type,v,opts])=>`<label>${l}${type==='select'
  ?`<select name="${k}">${opts.map(([id,n])=>`<option value="${esc(id)}" ${id===v?'selected':''}>${esc(n)}</option>`).join('')}</select>`
  :`<input name="${k}" type="${type}" value="${esc(v)}" ${type==='number'?'step="0.01" min="0" inputmode="decimal"':''} ${k==='day'?'max="31"':''} ${['name','amount','date','total'].includes(k)?'required':''}>`}</label>`).join('')
  +`<div class="actions">${remove?'<button type="button" id="del">Delete</button>':''}<button type="button" id="no">Cancel</button><button class="solid">Save</button></div>`;
 f.onsubmit=()=>{done(Object.fromEntries(new FormData(f)));save();loadVerse()};
 $('#no').onclick=()=>$('#dlg').close();
 if(remove)$('#del').onclick=()=>{if(confirm('Delete this?')){remove();$('#dlg').close();save()}};
 $('#dlg').showModal();
}
const upsert=(key,old,v)=>{old?Object.assign(old,v):S[key].push({id:uid(),...v})};
function editItem(key,id){
 const old=S[key].find(i=>i.id===id),o=old||{};
 const remove=old&&(()=>S[key]=S[key].filter(i=>i!==old));
 if(key==='budgets')return ask('Budget',[['name','Category','text',o.name??''],['limit','Monthly limit (0 for none)','number',o.limit??'']],
  v=>upsert(key,old,{name:v.name,limit:+v.limit}),remove);
 const kind={bills:'b',subs:'s'}[key];
 const fields=[['name','Name','text',o.name??''],['amount',kind?'Usual amount':'Amount','number',o.amount??''],['day','Day of month (1-31)','number',o.day||'']];
 if(kind&&old)fields.push(['actual','Amount for '+view.toLocaleDateString('en-US',{month:'long'})+' only, if different','number',state(kind,old).amount??'']);
 ask(key==='bills'?'Bill':key==='subs'?'Subscription':'Monthly income',fields,v=>{
  upsert(key,old,{name:v.name,amount:+v.amount,day:Math.min(31,parseInt(v.day)||0)});
  if(kind&&old){const m=S.months[ym()]??={},s=m[kind+old.id]??={};v.actual===''?delete s.amount:s.amount=+v.actual}
 },remove);
}
function buy(id){
 const old=S.purchases.find(x=>x.id===id),o=old||{};
 const d=ym()===iso(today()).slice(0,7)?iso(today()):ym()+'-01';
 ask('Purchase',[['amount','Amount','number',o.amount??''],['cat','Category','select',o.cat??S.budgets[0]?.id,S.budgets.map(c=>[c.id,c.name])],
  ['date','Date','date',o.date??d],['note','Note (store, who it was for)','text',o.note??'']],
  v=>upsert('purchases',old,{...v,amount:+v.amount}),old&&(()=>S.purchases=S.purchases.filter(x=>x!==old)));
}
const acts={
 tab:e=>{tab=e.v;render();scrollTo(0,0)},
 after:e=>{after=e.v==='1';render()},
 month:e=>{view=new Date(view.getFullYear(),view.getMonth()+ +e.v,1);render()},
 paid:e=>{const m=S.months[ym()]??={},s=m[e.k+e.id]??={};s.paid=!s.paid;save()},
 edit:e=>editItem(e.k,e.id),
 buy:e=>buy(e.id),
 pay:()=>ask('Paycheck',[['amount','Take-home amount','number',S.pay.amount],['next','Next payday','date',S.pay.next]],v=>S.pay={amount:+v.amount,next:v.next}),
 name:()=>ask('Your name',[['who','What should the app call you?','text',S.name]],v=>S.name=v.who.trim()),
 invest:()=>ask('Investments',[['total','Total value','number',S.invest.total]],v=>{const date=iso(today()),total=+v.total;
  S.invest={total,updated:date,history:[...(S.invest.history||[]).filter(x=>x.date!==date),{date,total}]}}),
 esv:()=>ask('ESV key',[['key','Paste your key','password',localStorage.getItem(ESVKEY)||'']],v=>{localStorage.setItem(ESVKEY,v.key.trim());verseError=''}),
 export:()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(S,null,1)],{type:'application/json'}));a.download='my-money-backup-'+iso(today())+'.json';a.click();URL.revokeObjectURL(a.href)},
 import:()=>$('#file').click()
};
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-act]');if(b)acts[b.dataset.act](b.dataset)});
$('#file').onchange=async ev=>{
 const file=ev.target.files[0];ev.target.value='';if(!file)return;
 try{
  const d=JSON.parse(await file.text());
  if(!d.pay||!['bills','subs','budgets','incomes','purchases'].every(k=>Array.isArray(d[k])))throw 0;
  if(confirm('Replace everything in the app with this file?')){S=Object.assign(blank(),d);save()}
 }catch(e){alert('That file is not a setup or backup file for this app.')}
};
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js');
render();
loadVerse();
document.addEventListener('visibilitychange',()=>{if(!document.hidden){verseError='';render();loadVerse()}});
