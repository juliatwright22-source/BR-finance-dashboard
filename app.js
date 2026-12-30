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

function hero(){
 const art=S.theme==='mono'
 ?'<rect width="600" height="150" fill="#2b2b2b"/><path d="M80 150L250 0H300L190 150Z" fill="#fff" opacity=".25"/><path d="M330 0L470 150H380Z" fill="#fff" opacity=".4"/><path d="M420 150L560 0H600V40Z" fill="#fff" opacity=".18"/>'
 :'<rect width="600" height="150" fill="#f3dfb5"/><circle cx="455" cy="48" r="24" fill="#f6b64d"/><path d="M0 95Q110 40 240 88T600 70V150H0Z" fill="#9aa77a"/><path d="M0 120Q150 75 330 115T600 100V150H0Z" fill="#5d7342"/><path d="M0 140Q220 108 600 140V150H0Z" fill="#34492c"/><path d="M110 118v-22l20-15 20 15v22Z" fill="#9c3f17"/>';
 return`<svg viewBox="0 0 600 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${art}</svg>`;
}
function welcome(){
 const n=new Date(),h=n.getHours(),t=today();
 const all=[...S.bills.map(i=>['b',i]),...S.subs.map(i=>['s',i])];
 let next=null;
 for(const[k,i]of all){
  if(!i.day)continue;
  for(let o=0;o<2;o++){
   const y=t.getFullYear(),m=t.getMonth()+o;
   const d=new Date(y,m,Math.min(i.day,new Date(y,m+1,0).getDate()));
   const st=(S.months[iso(d).slice(0,7)]||{})[k+i.id]||{};
   if(d>=t&&!st.paid){if(!next||d<next.d)next={d,i,a:st.amount??i.amount};break}
  }
 }
 const msg=!next?'Add due dates to see your next payment here'
  :`${+next.d===+t?'Due today':'Next up '+short(next.d)}: ${esc(next.i.name)} ${fmt(+next.a)}`;
 return`<section class="card hero wide">${hero()}<div>
 <div class="mute">${n.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'})}</div>
 <h1>Good ${h<12?'morning':h<17?'afternoon':'evening'}${', '+esc(S.name||'Benjamin')}</h1>
 ${verse()}
 <span class="pill">${msg}</span></div></section>`;
}
function money(){
 const t=totals(),month=view.toLocaleDateString('en-US',{month:'long',year:'numeric'});
 return`<section class="card money two"><div class="head"><h2>Available to spend</h2><span class="mute">${month}</span></div>
 <button data-act="after" data-v="1" class="${after?'sel':''}">After bills</button>
 <button data-act="after" data-v="0" class="${after?'':'sel'}">Before bills</button>
 <div class="big">${fmt(after?t.after:t.before)}</div>
 <div class="line"><span>Income (${t.checks} paychecks)</span><b>${fmt(t.income)}</b></div>
 <div class="line"><span>Purchases so far</span><b>-${fmt(t.spent)}</b></div>
 ${after?`<div class="line"><span>Bills</span><b>-${fmt(t.bills)}</b></div><div class="line"><span>Subscriptions</span><b>-${fmt(t.subs)}</b></div>`:''}
 <p><button data-act="buy">+ Add purchase</button></p></section>`;
}
function calendar(){
 const first=view.getDay(),t=today(),p=paydays()||[];
 let cells=['S','M','T','W','T','F','S'].map(d=>`<span class="mute">${d}</span>`).join('')+'<span></span>'.repeat(first);
 for(let d=1;d<=dim();d++){
  const due=[...S.bills,...S.subs].filter(i=>i.day&&+dateOf(i.day)===+dateOf(d));
  const pay=p.includes(d)||S.incomes.some(i=>i.day&&+dateOf(i.day)===+dateOf(d));
  const is=+dateOf(d)===+t;
  cells+=`<span class="${is?'today':due.length||pay?'ev':''}" title="${esc(due.map(i=>i.name).join(', '))}">${d}<small>${due.length?'●':''}${pay?'$':''}</small></span>`;
 }
 return`<section class="card"><div class="head"><button data-act="month" data-v="-1" aria-label="Previous month">‹</button>
 <h2>${view.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</h2>
 <button data-act="month" data-v="1" aria-label="Next month">›</button></div>
 <div class="cal">${cells}</div><div class="mute">● payment due &nbsp; $ money in</div></section>`;
}
function list(kind,title){
 const key=kind==='b'?'bills':'subs';
 const items=[...S[key]].sort((a,b)=>(a.day||99)-(b.day||99));
 const rows=items.map(i=>{const s=status(kind,i);return`<div class="row ${s==='paid'?'paid':''}">
  <div class="grow">${esc(i.name)}<div class="mute">${i.day?'Due '+short(dateOf(i.day)):'No due date yet'}</div></div>
  <b>${fmt(+amt(kind,i))}</b>
  <button class="tag ${s}" data-act="paid" data-k="${kind}" data-id="${esc(i.id)}">${s.toUpperCase()}</button>
  <button data-act="edit" data-k="${key}" data-id="${esc(i.id)}" aria-label="Edit ${esc(i.name)}">Edit</button></div>`}).join('');
 return`<section class="card"><div class="head"><h2>${title}</h2><button data-act="edit" data-k="${key}">+ Add</button></div>
 <div class="mute">${fmt(sum(items,i=>amt(kind,i)))} this month</div>${rows||'<p class="mute">Nothing added yet.</p>'}</section>`;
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
 return`<section class="card invest"><div class="head"><h2>Investments</h2><button data-act="invest">Update</button></div>
 <div class="big">${fmt(+S.invest.total)}</div><div class="mute">${S.invest.updated?'Entered by hand, '+short(parse(S.invest.updated)):'Coming later. You can enter a total for now.'}</div></section>`;
}
function settings(){
 return`<section class="card wide"><h2>Income</h2>
 <div class="row"><div class="grow">Paycheck, every 2 weeks<div class="mute">${S.pay.next?'Counted from '+short(parse(S.pay.next)):'Add your next payday'}</div></div><b>${fmt(+S.pay.amount)}</b><button data-act="pay">Edit</button></div>
 ${S.incomes.map(i=>`<div class="row"><div class="grow">${esc(i.name)}<div class="mute">${i.day?'Monthly on day '+i.day:'Monthly, no date yet'}</div></div><b>${fmt(+i.amount)}</b><button data-act="edit" data-k="incomes" data-id="${esc(i.id)}">Edit</button></div>`).join('')}
 <p><button data-act="edit" data-k="incomes">+ Add income</button></p></section>
 <section class="card wide"><h2>App</h2>
 <p><button data-act="name">Your name</button> <button data-act="theme">Switch colors</button></p>
 <p><button data-act="export">Download backup</button> <button data-act="import">Load a file</button></p>
 <h2>Daily verse</h2>
 <p><button data-act="esv">${localStorage.getItem(ESVKEY)?'Change':'Add'} ESV key</button></p>
 <p class="mute">Get a free key at <a href="https://api.esv.org">api.esv.org</a>. Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved. The ESV text may not be quoted in any publication made available to the public by a Creative Commons license. The ESV may not be translated into any other language. Users may not copy or download more than 500 verses of the ESV Bible or more than one half of any book of the ESV Bible. <a href="https://www.esv.org">www.esv.org</a></p>
 <p class="mute">Your figures are stored only in this browser on this device. Download a backup now and then.</p></section>`;
}
function render(){
 document.documentElement.dataset.theme=S.theme;
 $('#nav').innerHTML=[['home','Home'],['spend','Spending'],['bills','Bills'],['set','Settings']]
  .map(([k,n])=>`<button data-act="tab" data-v="${k}" class="${tab===k?'sel':''}">${n}</button>`).join('');
 $('#main').innerHTML={
  home:()=>welcome()+money()+calendar()+list('s','Subscriptions')+list('b','Monthly bills')+invest(),
  spend:()=>money()+calendar()+budgets()+purchases(),
  bills:()=>list('b','Monthly bills')+list('s','Subscriptions')+calendar(),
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
 invest:()=>ask('Investments',[['total','Total value','number',S.invest.total]],v=>S.invest={total:+v.total,updated:iso(today())}),
 esv:()=>ask('ESV key',[['key','Paste your key','password',localStorage.getItem(ESVKEY)||'']],v=>{localStorage.setItem(ESVKEY,v.key.trim());verseError=''}),
 theme:()=>{S.theme=S.theme==='mono'?'warm':'mono';save()},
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
