
(function(){
  'use strict';
  var VAULT_KEY='bfq.vault',PREFS_KEY='bfq.prefs',ITERS=600000;
  var SYNC_RE=/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
  var MIN_SECRET=4;
  var CFG_URL=(window.BFQ_CONFIG&&SYNC_RE.test(String(window.BFQ_CONFIG.sheetUrl||'')))?window.BFQ_CONFIG.sheetUrl:'';
  var HTYPES=['Bank / free cash','Foreign cash','Fixed deposit','Recurring deposit','PPF','Mutual funds','Stocks','Gold','Other'];
  var DAY=864e5,START=new Date(2026,11,1),FIRST_MK='2026-12',LAST_MK='2028-12';
  var VARCATS=['Grocery','Cigarettes','Alcohol','Going Out','Eating Out','Transport','Petrol','Snacks','Weed','Movie Tickets','Gig Tickets','Health','Clothes & Shopping','Music Gear','Gifts','Grooming','Family','House Maintenance','Fees & Fines','Other (Variable)'];
  var FIXCATS=['Rent','Electricity','Water','WiFi','Phone Bills','Drum Classes','Cook','Cleaning','Subscriptions','Gym','Insurance','Other (Fixed)'];
  var INVCATS=['Investments'];
  var CATMAP={'Groceries':'Grocery','Travel & petrol':'Petrol','Social':'Going Out','Eating out':'Eating Out','Other':'Other (Variable)'};
  function clone(o){return JSON.parse(JSON.stringify(o))}
  function applyStart(mk){FIRST_MK=mk;START=new Date(+mk.slice(0,4),+mk.slice(5,7)-1,1)}
  function mk1(id,name,cat,amt){var h={};h[FIRST_MK]=amt;return {id:id,name:name,cat:cat,from:FIRST_MK,until:'',hist:h}}
  var DEF={
    v:3,
    settings:{bikePrice:345000,gear:25000,goalDate:'2027-06-30',eatOut:1,weekCap:800,carryStart:0,startMonth:'2026-12'},
    salary:{'2026-12':0},
    goals:[
      {id:'bike',name:'Bike fund',start:0,target:0,plan:{'2026-12':0}},
      {id:'tattoo',name:'Tattoo fund',start:0,target:0,plan:{'2026-12':0}},
      {id:'liquid',name:'Retirement / liquid cash',start:0,target:0,plan:{'2026-12':0}}
    ],
    fixed:FIXCATS.map(function(c,i){return mk1('f'+i,c,c,0)}),
    invest:[mk1('i_sip','SIPs','Investments',0),mk1('i_ppf','PPF','Investments',0),mk1('i_stk','Stocks','Investments',0)],
    income:[],spends:[],sets:[],holdings:[],paid:{},skip:{},lastCat:'Grocery',
    sync:{url:'',secret:'',enabled:false},syncBase:''
  };

  var $=function(s){return document.querySelector(s)};
  function pad(n){return String(n).padStart(2,'0')}
  function ds(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
  function pd(s){var p=s.split('-').map(Number);return new Date(p[0],p[1]-1,p[2])}
  function today(){var n=new Date();return new Date(n.getFullYear(),n.getMonth(),n.getDate())}
  function vd(){var t=today();return t<START?START:t}
  function mkOf(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)}
  function mkDate(mk){var p=mk.split('-');return new Date(+p[0],+p[1]-1,1)}
  function daysIn(mk){var d=mkDate(mk);return new Date(d.getFullYear(),d.getMonth()+1,0).getDate()}
  function addMonths(mk,n){var d=mkDate(mk);d.setMonth(d.getMonth()+n);return mkOf(d)}
  function monthName(mk){return mkDate(mk).toLocaleDateString('en-IN',{month:'long',year:'numeric'})}
  function monthShort(mk){return mkDate(mk).toLocaleDateString('en-IN',{month:'short'})}
  function weekStart(d){var x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()-((x.getDay()+6)%7));return x}
  function inr(n){var x=Math.round(n*100)/100,w=Math.abs(x),f=Math.abs(w-Math.round(w))>0.004;return (x<0?'−':'')+'₹'+w.toLocaleString('en-IN',f?{minimumFractionDigits:2,maximumFractionDigits:2}:{maximumFractionDigits:0})}
  function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function short(s){return pd(s).toLocaleDateString('en-IN',{day:'numeric',month:'short'})}
  function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
  function num(v,fb){var n=Number(v);return isFinite(n)&&n>=0?n:fb}
  function sum(arr){return Math.round(arr.reduce(function(a,x){return a+x.amount},0)*100)/100}
  function byDateDesc(a,b){return a.date<b.date?1:(a.date>b.date?-1:(a.id<b.id?1:(a.id>b.id?-1:0)))}
  function getAmt(hist,mk){
    var keys=Object.keys(hist).sort(),best=null,i;
    for(i=0;i<keys.length;i++){if(keys[i]<=mk)best=keys[i]}
    if(best===null)return keys.length?hist[keys[0]]:0;
    return hist[best];
  }

  /* ---------- state ---------- */
  var DATE_RE=/^\d{4}-\d{2}-\d{2}$/,MK_RE=/^\d{4}-\d{2}$/;
  function cleanHist(h){var o={};if(h&&typeof h==='object')Object.keys(h).forEach(function(k){if(MK_RE.test(k)&&isFinite(h[k])&&h[k]>=0)o[k]=+h[k]});return o}
  function validEntry(d){return d&&isFinite(d.amount)&&d.amount>0&&typeof d.date==='string'&&DATE_RE.test(d.date)}
  function cleanItems(arr,cats){
    return arr.filter(function(f){return f&&typeof f.id==='string'&&typeof f.name==='string'&&MK_RE.test(f.from)}).map(function(f){
      return {id:f.id,name:f.name.slice(0,40),cat:cats.indexOf(f.cat)>=0?f.cat:cats[cats.length-1],from:f.from,until:MK_RE.test(f.until)?f.until:'',hist:cleanHist(f.hist)};
    });
  }
  function normalize(p){
    var st=clone(DEF);
    if(!p||typeof p!=='object')return st;
    if(p.settings&&typeof p.settings==='object')Object.keys(st.settings).forEach(function(k){if(p.settings[k]!==undefined)st.settings[k]=p.settings[k]});
    var sal=cleanHist(p.salary);if(Object.keys(sal).length)st.salary=sal;
    if(Array.isArray(p.goals))st.goals.forEach(function(g){
      var q=p.goals.filter(function(x){return x&&x.id===g.id})[0];if(!q)return;
      if(typeof q.name==='string'&&q.name)g.name=q.name.slice(0,40);
      if(isFinite(q.start)&&q.start>=0)g.start=+q.start;
      if(isFinite(q.target)&&q.target>=0)g.target=+q.target;
      var h=cleanHist(q.plan);if(Object.keys(h).length)g.plan=h;
    });
    if(p.v===3){
      if(Array.isArray(p.fixed))st.fixed=cleanItems(p.fixed,FIXCATS);
      if(Array.isArray(p.invest))st.invest=cleanItems(p.invest,INVCATS);
      if(p.paid&&typeof p.paid==='object')Object.keys(p.paid).forEach(function(k){if(p.paid[k]===true)st.paid[k]=true});
      if(p.skip&&typeof p.skip==='object')Object.keys(p.skip).forEach(function(k){if(p.skip[k]===true)st.skip[k]=true});
      if(VARCATS.indexOf(p.lastCat)>=0)st.lastCat=p.lastCat;
    }
    if(p.sync&&typeof p.sync==='object')st.sync={url:(typeof p.sync.url==='string'&&SYNC_RE.test(p.sync.url))?p.sync.url:'',secret:String(p.sync.secret||'').slice(0,200),enabled:p.sync.enabled===true};
    st.syncBase=(typeof p.syncBase==='string'&&p.syncBase.length<3e6)?p.syncBase:'';
    if(Array.isArray(p.holdings))st.holdings=p.holdings.filter(function(x){return x&&typeof x.name==='string'&&isFinite(x.amount)&&x.amount>=0}).map(function(x){return {id:String(x.id||uid()),name:x.name.slice(0,40),type:HTYPES.indexOf(x.type)>=0?x.type:'Other',amount:Math.round(+x.amount)}});
    if(!MK_RE.test(st.settings.startMonth)||st.settings.startMonth<'2026-12'||st.settings.startMonth>LAST_MK)st.settings.startMonth='2026-12';
    applyStart(st.settings.startMonth);
    if(Array.isArray(p.income))st.income=p.income.filter(validEntry).map(function(x){return {id:String(x.id||uid()),amount:x.amount,date:x.date,kind:(x.kind==='salary'||x.kind==='extra')?x.kind:'other',note:String(x.note||'').slice(0,60)}});
    if(Array.isArray(p.spends))st.spends=p.spends.filter(validEntry).map(function(x){
      var c=VARCATS.indexOf(x.cat)>=0?x.cat:(CATMAP[x.cat]||'Other (Variable)');
      return {id:String(x.id||uid()),amount:x.amount,date:x.date,cat:c,note:String(x.note||'').slice(0,60)};
    });
    if(Array.isArray(p.sets))st.sets=p.sets.filter(function(x){return validEntry(x)&&st.goals.some(function(g){return g.id===x.goal})}).map(function(x){return {id:String(x.id||uid()),goal:x.goal,amount:x.amount,date:x.date,note:String(x.note||'').slice(0,60)}});
    return st;
  }
  var canSave=true,state=null,vaultKey=null,vault=null;
  var enc=new TextEncoder(),dec=new TextDecoder();
  function b64e(buf){var b=new Uint8Array(buf),s='',i;for(i=0;i<b.length;i++)s+=String.fromCharCode(b[i]);return btoa(s)}
  function b64d(s){var r=atob(s),b=new Uint8Array(r.length),i;for(i=0;i<r.length;i++)b[i]=r.charCodeAt(i);return b}
  function deriveKey(pass,salt,iters){
    return crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']).then(function(base){
      return crypto.subtle.deriveKey({name:'PBKDF2',salt:salt,iterations:iters,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    });
  }
  function decryptBlob(key,blob){
    return crypto.subtle.decrypt({name:'AES-GCM',iv:b64d(blob.iv)},key,b64d(blob.ct)).then(function(buf){return JSON.parse(dec.decode(buf))});
  }
  var saveChain=Promise.resolve();
  function save(quiet){
    if(!vaultKey||!state)return saveChain;
    saveChain=saveChain.then(function(){
      var iv=crypto.getRandomValues(new Uint8Array(12));
      return crypto.subtle.encrypt({name:'AES-GCM',iv:iv},vaultKey,enc.encode(JSON.stringify(state))).then(function(ct){
        vault.iv=b64e(iv);vault.ct=b64e(ct);
        try{localStorage.setItem(VAULT_KEY,JSON.stringify(vault));canSave=true}catch(err){canSave=false}
        $('#saveWarn').hidden=canSave;
        if(quiet!==true)scheduleSync();
      });
    }).catch(function(){canSave=false;$('#saveWarn').hidden=false});
    return saveChain;
  }
  function createVault(pass){
    var salt=crypto.getRandomValues(new Uint8Array(16));
    return deriveKey(pass,salt,ITERS).then(function(k){
      vaultKey=k;vault={v:1,salt:b64e(salt),iters:ITERS,iv:'',ct:''};
      state=clone(DEF);
      return save();
    });
  }
  function unlockVault(pass){
    var v=JSON.parse(localStorage.getItem(VAULT_KEY));
    return deriveKey(pass,b64d(v.salt),v.iters).then(function(k){
      return decryptBlob(k,v).then(function(obj){vaultKey=k;vault=v;state=normalize(obj)});
    });
  }
  function changePass(pass){
    var salt=crypto.getRandomValues(new Uint8Array(16));
    return deriveKey(pass,salt,ITERS).then(function(k){vaultKey=k;vault.salt=b64e(salt);vault.iters=ITERS;return save()});
  }
  function notePin(p){var q=getPrefs();q.pin=/^\d+$/.test(p);setPrefs(q)}
  function getPrefs(){try{return JSON.parse(localStorage.getItem(PREFS_KEY))||{}}catch(e){return {}}}
  function setPrefs(p){try{localStorage.setItem(PREFS_KEY,JSON.stringify(p))}catch(e){}}

  var ui={mk:mkOf(vd()),cat:'Grocery',tab:'home'};
  if(ui.mk>LAST_MK)ui.mk=LAST_MK;
  function goal(id){return state.goals.filter(function(g){return g.id===id})[0]}

  /* ---------- maths ---------- */
  var mc={};
  function activeItems(list,mk){return list.filter(function(f){return f.from<=mk&&(!f.until||mk<=f.until)})}
  function isSkip(mk,f){return !!(state.skip&&state.skip[mk+'|'+f.id])}
  function totalOf(items,mk){return items.reduce(function(a,f){return a+(isSkip(mk,f)?0:getAmt(f.hist,mk))},0)}
  function unpaidOf(items,mk){return items.reduce(function(a,f){return a+((isSkip(mk,f)||state.paid[mk+'|'+f.id])?0:getAmt(f.hist,mk))},0)}
  function M(mk){return mc[mk]||(mc[mk]=monthCalc(mk))}
  function monthCalc(mk){
    var inc=state.income.filter(function(x){return x.date.slice(0,7)===mk});
    var salLogged=sum(inc.filter(function(x){return x.kind==='salary'}));
    var sal=salLogged>0?salLogged:getAmt(state.salary,mk);
    var other=sum(inc.filter(function(x){return x.kind==='other'})),extra=sum(inc.filter(function(x){return x.kind==='extra'}));
    var fxItems=activeItems(state.fixed,mk),ivItems=activeItems(state.invest,mk);
    var fixed=totalOf(fxItems,mk),invest=totalOf(ivItems,mk);
    var rows=state.goals.map(function(g){
      var plan=getAmt(g.plan,mk);
      var done=sum(state.sets.filter(function(x){return x.goal===g.id&&x.date.slice(0,7)===mk}));
      return {g:g,plan:plan,done:done,reserved:Math.max(plan,done)};
    });
    var reserved=rows.reduce(function(a,r){return a+r.reserved},0),goalToSet=rows.reduce(function(a,r){return a+Math.max(0,r.plan-r.done)},0);
    var toPay=unpaidOf(fxItems,mk)+unpaidOf(ivItems,mk)+goalToSet;
    var income=sal+other,pool=income-fixed-invest-reserved;
    var spent=sum(state.spends.filter(function(x){return x.date.slice(0,7)===mk}));
    var carry=state.settings.carryStart,k;
    for(k=FIRST_MK;k<mk;k=addMonths(k,1)){var pm=M(k);carry+=pm.pool-pm.spent}
    return {sal:sal,salLogged:salLogged,other:other,extra:extra,toPay:toPay,income:income,fxItems:fxItems,ivItems:ivItems,fixed:fixed,invest:invest,rows:rows,reserved:reserved,pool:pool,spent:spent,left:pool-spent,carry:carry,days:daysIn(mk)};
  }
  function remDays(mk){var cm=mkOf(vd());if(mk>cm)return daysIn(mk);if(mk<cm)return 0;return daysIn(mk)-vd().getDate()+1}
  function weeksOf(mk){
    var first=mkDate(mk),last=new Date(first.getFullYear(),first.getMonth(),daysIn(mk)),w=weekStart(first),out=[];
    while(w<=last){out.push(w);w=new Date(w);w.setDate(w.getDate()+7)}
    return out;
  }
  function weekStats(ws,mk){
    var allow=0,days=0,i,d,dm,we=new Date(ws);we.setDate(we.getDate()+6);
    for(i=0;i<7;i++){
      d=new Date(ws);d.setDate(d.getDate()+i);
      if(d<START)continue;
      dm=mkOf(d);if(mk&&dm!==mk)continue;
      days++;
    }
    allow=state.settings.weekCap*days/7;
    var spent=0,eat=0,n=0;
    state.spends.forEach(function(x){
      var d2=pd(x.date);
      if(d2<ws||d2>we||d2<START)return;
      if(mk&&mkOf(d2)!==mk)return;
      spent+=x.amount;n++;if(x.cat==='Eating Out')eat++;
    });
    return {allow:allow,days:days,spent:spent,eat:eat,n:n,ok:n>0&&spent<=allow+0.5&&eat<=state.settings.eatOut};
  }
  function streakInfo(){
    var cur=weekStart(vd()),seen={},clean=0,zero=false,streak=0,i,d;
    state.spends.forEach(function(x){var dd=pd(x.date);if(dd<START)return;seen[ds(weekStart(dd))]=1});
    Object.keys(seen).forEach(function(k){
      if(pd(k)<cur){var st=weekStats(pd(k),null);if(st.ok){clean++;if(st.eat===0)zero=true}}
    });
    d=new Date(cur);d.setDate(d.getDate()-7);
    for(i=0;i<200;i++){
      if(!seen[ds(d)])break;
      if(!weekStats(d,null).ok)break;
      streak++;d.setDate(d.getDate()-7);
    }
    return {streak:streak,clean:clean,zero:zero};
  }
  function goalBal(g){return g.start+sum(state.sets.filter(function(x){return x.goal===g.id}))}
  function goalTarget(g){return g.id==='bike'?state.settings.bikePrice+state.settings.gear:g.target}

  /* ---------- render: header and logger ---------- */
  function renderHeader(){
    $('#monthTitle').textContent=monthName(ui.mk);
    $('#prevM').disabled=ui.mk<=FIRST_MK;
    $('#nextM').disabled=ui.mk>=LAST_MK;
    var pn=$('#previewNote');
    if(today()<START){pn.hidden=false;pn.textContent='Tracking starts on '+START.toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'})+'. Until then this is a preview, and new entries are dated from that day.'}
    else pn.hidden=true;
  }
  var ICON={
    'Grocery':'<path d="M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.2a1 1 0 0 0 1-.76L19.5 8H6"/><circle cx="9" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/>',
    'Cigarettes':'<path d="M3 15h13v3H3z"/><path d="M16 15h5v3h-5z"/><path d="M18 12c0-1.6 2-1.6 2-3.2"/>',
    'Alcohol':'<path d="M8 3.5h8l-.5 6a3.5 3.5 0 0 1-7 0z"/><path d="M12 13v7.5M8.5 20.5h7"/>',
    'Going Out':'<path d="M12 3.5l2.2 5.6 5.8.4-4.4 3.8 1.4 5.7-5-3-5 3 1.4-5.7L4 9.5l5.8-.4z"/>',
    'Eating Out':'<path d="M6 3.5v7.5M4 3.5v4.5a2 2 0 0 0 4 0V3.5M6 11v9.5M17 3.5c-2 1.4-3 3.8-3 6.5h3v10.5"/>',
    'Transport':'<path d="M5 16l1.5-5a2 2 0 0 1 1.9-1.4h7.2a2 2 0 0 1 1.9 1.4L19 16"/><path d="M4 16h16v3.5H4z"/><path d="M7.5 19.5V21M16.5 19.5V21"/>',
    'Petrol':'<path d="M5 20.5V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15.5"/><path d="M4 20.5h11M7 8.5h5M14 9h2.5a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V9l-2-2"/>',
    'Snacks':'<circle cx="12" cy="12" r="8.5"/><circle cx="9" cy="10" r="0.9"/><circle cx="14.5" cy="9" r="0.9"/><circle cx="13" cy="14.5" r="0.9"/><circle cx="8.5" cy="14.5" r="0.9"/>',
    'Weed':'<path d="M12 21v-8M12 13c-3-.5-6-3-6.5-7 4 .3 6.5 2.5 6.5 7zM12 13c3-.5 6-3 6.5-7-4 .3-6.5 2.5-6.5 7z"/>',
    'Movie Tickets':'<path d="M3 9a2 2 0 0 0 0 6v3h18v-3a2 2 0 0 1 0-6V6H3z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
    'Gig Tickets':'<path d="M12 3.5a3 3 0 0 0-3 3V12a3 3 0 0 0 6 0V6.5a3 3 0 0 0-3-3z"/><path d="M6 11.5a6 6 0 0 0 12 0M12 17.5V21M9 21h6"/>',
    'Health':'<path d="M9 3.5h6v5.5h5.5v6H15v5.5H9V15H3.5V9H9z"/>',
    'Clothes & Shopping':'<path d="M6 8h12l1 12.5H5z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    'Music Gear':'<path d="M9 17.5V5.5l10-2v12"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>',
    'Gifts':'<path d="M4 9h16v3H4zM5.5 12v8.5h13V12M12 9v11.5"/><path d="M12 9c-2.5 0-4-1-4-2.5S10 4 12 9c2-5 4-3.5 4-2.5S14.500 9 12 9z"/>',
    'Grooming':'<path d="M6 4l8.500 8.500M6 20l8.500-8.500M14.500 12.500L20 7.500M14.500 12.500L20 17"/><circle cx="6" cy="6" r="2"/><circle cx="6" cy="18" r="2"/>',
    'Family':'<circle cx="9" cy="8" r="3"/><path d="M3.500 20v-1.500a5.500 5.500 0 0 1 11 0V20"/><circle cx="17" cy="9" r="2.200"/><path d="M16.500 14a4.500 4.500 0 0 1 4 4.500V20"/>',
    'House Maintenance':'<path d="M3.500 11.500L12 4l8.500 7.500M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>',
    'Fees & Fines':'<path d="M6 3.500h9l3 3V20.500H6z"/><path d="M9 10.500h6M9 14h6M9 17.500h3"/>',
    'Other (Variable)':'<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>'
  };
  function ic(cat){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+(ICON[cat]||ICON['Other (Variable)'])+'</svg>'}
  function catLabel(c){return c==='Other (Variable)'?'Other':c}
  function renderChips(){
    $('#catChips').innerHTML=VARCATS.map(function(c){
      return '<button type="button" class="tile" data-cat="'+esc(c)+'" aria-pressed="'+(c===ui.cat?'true':'false')+'">'+ic(c)+'<span>'+esc(catLabel(c))+'</span></button>';
    }).join('');
  }
  function ringSvg(frac,cls){
    var r=84,c=2*Math.PI*r,off=c*(1-Math.min(1,Math.max(0,frac)));
    return '<svg class="ring" viewBox="0 0 200 200" aria-hidden="true"><circle class="rt" cx="100" cy="100" r="'+r+'"/><circle class="rf '+cls+'" cx="100" cy="100" r="'+r+'" stroke-dasharray="'+c.toFixed(1)+'" stroke-dashoffset="'+off.toFixed(1)+'" transform="rotate(-90 100 100)"/></svg>';
  }
  function renderHome(){
    var m=M(ui.mk),mk=ui.mk,first=monthName(mk).split(' ')[0];
    var left=m.left,neg=left<0,pool=m.pool,ratio=pool>0?m.spent/pool:(m.spent>0?1:0);
    var cls=ratio>=1?'bad':(ratio>=.75?'warn':'good');
    var html='<div class="ringwrap">'+ringSvg(pool>0?Math.max(0,left)/pool:0,cls)+'<div class="ringc"><div class="rn'+(neg?' bad':'')+'">'+inr(neg?-left:left)+'</div><div class="rl">'+(neg?'over your salary':'of salary left')+'</div></div></div>'+
      '<p class="ringsub">'+esc(first)+' salary, after bills, investments and savings.</p>'+
      '<dl class="trio"><div><dt>Salary</dt><dd>'+inr(m.income)+'</dd></div><div><dt>Bills &amp; goals</dt><dd>'+inr(m.income-m.pool)+'</dd></div><div><dt>Spent in '+esc(first)+'</dt><dd>'+inr(m.spent)+'</dd></div></dl>';
    if(m.income-m.pool>0)html+='<p class="ringsub"><b>Still to pay or set aside: '+inr(m.toPay)+'</b><br>Bills '+inr(m.fixed)+' · Monthly investments '+inr(m.invest)+' · Savings planned '+inr(m.reserved)+'<br>Already counted above, so it is not spendable.</p>';
    if(m.income<=0)html+='<p class="msg-bad">No salary for this month yet. Add it in More, under Money in, or fill in your expected salary.</p>';
    else if(m.pool<0)html+='<p class="msg-bad">Bills, investments and savings add up to '+inr(-m.pool)+' more than your income this month. Lower an amount or add income.</p>';
    else if(m.left<0)html+='<p class="msg-bad">You have spent '+inr(-m.left)+' more than your salary leaves for this month.</p>';
    $('#homeHero').innerHTML=html;
  }
  function renderWeekCard(){
    var card=$('#weekCard'),cur=weekStart(vd());
    if(ui.mk!==mkOf(vd())){card.hidden=true;return}
    card.hidden=false;
    var st=weekStats(cur,null),we=new Date(cur);we.setDate(we.getDate()+6);
    var fmt=function(d){return d.toLocaleDateString('en-IN',{day:'numeric',month:'short'})};
    var ratio=st.allow>0?st.spent/st.allow:(st.spent>0?1:0),cls=ratio>=1?'bad':(ratio>=.75?'warn':'');
    var lim=state.settings.eatOut,ec=st.eat>lim?'bad':(st.eat===lim&&lim>0?'ok':'');
    var sInfo=streakInfo();
    card.innerHTML='<h3>This week · '+fmt(cur)+' to '+fmt(we)+'</h3>'+
      '<div class="bar"><i class="'+cls+'" style="width:'+Math.min(100,ratio*100)+'%"></i></div>'+
      '<div class="sub num">'+inr(st.spent)+' spent of '+inr(st.allow)+(st.allow-st.spent>=0?' · '+inr(st.allow-st.spent)+' left':' · '+inr(st.spent-st.allow)+' over')+'</div>'+
      '<div class="chips"><span class="chip '+ec+'">Eating Out: '+st.eat+' of '+lim+'</span><span class="chip">Clean-week streak: '+sInfo.streak+'</span></div>'+
      '<div class="capedit"><label for="capIn">Weekly limit (₹)</label><input id="capIn" type="number" inputmode="numeric" min="0" step="50" value="'+state.settings.weekCap+'" data-set="weekCap"></div>';
  }
  function renderLatest(){
    var items=state.spends.filter(function(x){return x.date.slice(0,7)===ui.mk}).sort(byDateDesc).slice(0,5);
    $('#latestList').innerHTML=items.length?items.map(function(x){
      return '<li class="lr"><span class="ic">'+ic(x.cat)+'</span><span><b>'+esc(catLabel(x.cat))+'</b><small>'+short(x.date)+(x.note?' · '+esc(x.note):'')+'</small></span><span class="a">'+inr(x.amount)+'</span>'+
        '<button type="button" class="mini" data-del="sp" data-id="'+esc(x.id)+'" aria-label="Remove this expense">Remove</button></li>';
    }).join(''):'<li class="empty" style="display:block">Nothing logged yet in '+esc(monthName(ui.mk))+'. Your first expense goes in the box above.</li>';
  }

  /* ---------- render: overview ---------- */
  function renderOverview(){
    var m=M(ui.mk);
    var denom=Math.max(m.income,m.fixed+m.invest+m.reserved+m.spent,1);
    var leftPos=Math.max(0,m.pool-m.spent),w=function(v){return (v/denom*100)+'%'};
    var html='<div class="seg" role="img" aria-label="How income is split this month">'+
      '<i style="width:'+w(m.fixed)+';background:var(--c-fixed)"></i>'+
      '<i style="width:'+w(m.invest)+';background:var(--c-inv)"></i>'+
      '<i style="width:'+w(m.reserved)+';background:var(--accent)"></i>'+
      '<i style="width:'+w(m.spent)+';background:var(--warn)"></i>'+
      '<i style="width:'+w(leftPos)+';background:var(--good)"></i></div>';
    html+='<ul class="legend">'+
      '<li class="tot"><span></span><span>Income</span><span class="v">'+inr(m.income)+'</span></li>'+
      '<li><span class="sw" style="background:var(--c-fixed)"></span><span>Fixed bills</span><span class="v">'+inr(m.fixed)+'</span></li>'+
      '<li><span class="sw" style="background:var(--c-inv)"></span><span>Investments</span><span class="v">'+inr(m.invest)+'</span></li>'+
      '<li><span class="sw" style="background:var(--accent)"></span><span>Savings goals</span><span class="v">'+inr(m.reserved)+'</span></li>'+
      '<li class="tot"><span></span><span>Free this month, after bills and goals</span><span class="v">'+inr(m.pool)+'</span></li>'+
      '<li><span class="sw" style="background:var(--warn)"></span><span>Spent so far</span><span class="v">'+inr(m.spent)+'</span></li>'+
      '<li><span class="sw" style="background:var(--good)"></span><span>Still free this month</span><span class="v">'+inr(leftPos)+'</span></li></ul>';
    $('#mmap').innerHTML=html;
  }

  /* ---------- render: expenses ---------- */
  function renderExpenses(){
    var m=M(ui.mk),mk=ui.mk;
    $('#expTot').textContent='Spent '+inr(m.spent)+' · Bills '+inr(m.fixed);
    var tot={},rows=[],mx=0;
    state.spends.forEach(function(x){if(x.date.slice(0,7)===mk){tot[x.cat]=(tot[x.cat]||0)+x.amount}});
    Object.keys(tot).forEach(function(c){rows.push([c,tot[c]]);if(tot[c]>mx)mx=tot[c]});
    rows.sort(function(a,b){return b[1]-a[1]});
    $('#cats').innerHTML=rows.length?rows.map(function(r){
      return '<li><span>'+esc(r[0])+'</span><span class="b"><i style="width:'+(mx>0?r[1]/mx*100:0)+'%"></i></span><span class="v">'+inr(r[1])+'</span></li>';
    }).join(''):'<li class="empty" style="display:block">Nothing logged yet in '+esc(monthName(mk))+'. Your first expense goes in the box at the top.</li>';

    var cur=weekStart(vd()),first=mkDate(mk),lastD=new Date(first.getFullYear(),first.getMonth(),daysIn(mk));
    var fmt=function(d){return d.toLocaleDateString('en-IN',{day:'numeric',month:'short'})};
    $('#weeks').innerHTML=weeksOf(mk).map(function(ws){
      var we=new Date(ws);we.setDate(we.getDate()+6);
      var a=ws<first?first:ws,b=we>lastD?lastD:we;
      var st=weekStats(ws,mk),isCur=ds(ws)===ds(cur),future=ws>cur;
      var ratio=st.allow>0?st.spent/st.allow:(st.spent>0?1:0);
      var cls=ratio>=1?'bad':(ratio>=.75?'warn':'');
      var chip=future?'<span class="chip">Upcoming</span>':(isCur?'<span class="chip cur">This week</span>':(st.spent<=st.allow+0.5?'<span class="chip ok">Under</span>':'<span class="chip bad">Over</span>'));
      return '<li'+(isCur?' class="cur"':'')+'><div class="wk-h"><b>'+fmt(a)+' to '+fmt(b)+'</b>'+chip+'</div>'+
        '<div class="bar"><i class="'+cls+'" style="width:'+Math.min(100,ratio*100)+'%"></i></div>'+
        '<div class="sub num">'+inr(st.spent)+' spent of '+inr(st.allow)+(st.allow-st.spent>=0?' · '+inr(st.allow-st.spent)+' left':' · '+inr(st.spent-st.allow)+' over')+'</div></li>';
    }).join('');
    var sInfo=streakInfo(),chips='';
    if(mk===mkOf(vd())){
      var cs=weekStats(cur,null),lim=state.settings.eatOut;
      var ec=cs.eat>lim?'bad':(cs.eat===lim&&lim>0?'ok':'');
      chips+='<span class="chip '+ec+'">Eating Out this week: '+cs.eat+' of '+lim+'</span>';
    }
    chips+='<span class="chip">Clean-week streak: '+sInfo.streak+'</span>';
    $('#weekChips').innerHTML=chips;

    var items=state.spends.filter(function(x){return x.date.slice(0,7)===mk}).sort(byDateDesc),more=items.length>30;
    $('#spList').innerHTML=items.length?items.slice(0,30).map(function(x){return rowHtml('sp',x,esc(x.cat)+(x.note?' · '+esc(x.note):''))}).join('')+(more?'<li class="empty" style="display:block">Showing the latest 30 of '+items.length+'.</li>':''):'<li class="empty" style="display:block">Nothing logged yet.</li>';

    $('#fixedHint').textContent='Rent, electricity, subscriptions and the rest. They come off your income before the spending money is worked out. Tick each one when you pay it. Changing an amount applies from '+monthName(mk)+' onward, which is handy when rent changes after your move.';
    renderChecklist('fx');
  }
  function kindName(k){return k==='salary'?'Salary':(k==='extra'?'Extra (not in budget)':'Other')}
  function rowHtml(kind,x,label){
    return '<li><span class="d">'+short(x.date)+'</span><span class="t">'+label+'</span><span class="a">'+inr(x.amount)+'</span>'+
      '<button type="button" class="mini" data-del="'+kind+'" data-id="'+esc(x.id)+'" aria-label="Remove this entry">Remove</button></li>';
  }
  function renderChecklist(kind){
    var m=M(ui.mk),mk=ui.mk,fx=kind==='fx',items=fx?m.fxItems:m.ivItems,paidSum=0;
    $(fx?'#fixedList':'#investList').innerHTML=items.length?items.map(function(f){
      var amt=getAmt(f.hist,mk),sk=isSkip(mk,f),paid=!sk&&!!state.paid[mk+'|'+f.id];
      if(paid)paidSum+=amt;
      var sub=(fx&&f.name!==f.cat)?'<small>'+esc(f.cat)+'</small>':'';
      return '<li class="fx'+(paid?' paid':'')+(sk?' skipped':'')+'"><label class="nm"><input type="checkbox" data-paid="'+esc(f.id)+'" data-kind="'+kind+'"'+(paid?' checked':'')+(sk?' disabled':'')+' aria-label="Mark '+esc(f.name)+(fx?' as paid':' as done')+'"><span>'+esc(f.name)+(sk?'<small>Skipped this month</small>':sub)+'</span></label>'+
        '<input type="number" inputmode="numeric" min="0" step="1" value="'+amt+'" data-amt="'+esc(f.id)+'" data-kind="'+kind+'" aria-label="Amount for '+esc(f.name)+'">'+
        '<button type="button" class="mini" data-skip="'+esc(f.id)+'" aria-label="'+(sk?'Count':'Skip')+' '+esc(f.name)+' this month">'+(sk?'Undo skip':'Skip')+'</button>'+
        '<button type="button" class="mini" data-rm="'+esc(f.id)+'" data-kind="'+kind+'" aria-label="Remove '+esc(f.name)+' from this month onward">Remove</button></li>';
    }).join(''):'<li class="empty" style="display:block">Nothing here for this month.</li>';
    var total=fx?m.fixed:m.invest;
    $(fx?'#fixedSum':'#investSum').innerHTML='<span>Total '+inr(total)+'</span><span>'+(fx?'Paid':'Done')+' '+inr(paidSum)+'</span><span>Still to '+(fx?'pay ':'invest ')+inr(total-paidSum)+'</span>';
  }

  /* ---------- render: investments ---------- */
  function renderInvest(){
    var m=M(ui.mk);
    $('#invTot').textContent=inr(m.invest)+' this month';
    renderChecklist('inv');
  }

  /* ---------- render: savings ---------- */
  var BIKE='<svg viewBox="0 0 34 22" width="34" height="22" aria-hidden="true"><circle cx="6" cy="16" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="28" cy="16" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 16 12 7h8l8 9M12 7 10 3H7M17 7l-2 9H6M20 7l2-4h3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function renderGoals(){
    var m=M(ui.mk),mk=ui.mk,inGoals=state.goals.reduce(function(a,g){return a+goalBal(g)},0);
    $('#savTot').textContent=inr(inGoals)+' in goals';
    var free='<div class="gcard free"><h3>Carried forward</h3><div class="gbig">'+inr(m.carry)+'</div>'+
      '<div class="sub">Salary left unspent in earlier months'+(state.settings.carryStart?', plus your starting amount':'')+'. It is saved, not spendable: expenses only come out of the month\u2019s salary.</div></div>';
    $('#goalCards').innerHTML=free+m.rows.map(function(r){
      var g=r.g,bal=goalBal(g),target=goalTarget(g),pct=target>0?Math.min(100,bal/target*100):0;
      return '<div class="gcard"><h3>'+esc(g.name)+'</h3><div class="gbig">'+inr(bal)+(target>0?'<span>of '+inr(target)+'</span>':'')+'</div>'+
        (target>0?'<div class="bar"><i class="acc" style="width:'+pct+'%"></i></div>':'')+
        '<div class="sub num">'+inr(r.done)+' set aside in '+esc(monthShort(mk))+' of '+inr(r.plan)+' planned</div>'+
        '<label for="plan_'+g.id+'">Planned each month (₹)</label>'+
        '<input id="plan_'+g.id+'" type="number" inputmode="numeric" min="0" step="500" value="'+r.plan+'" data-plan="'+g.id+'"></div>';
    }).join('');
    var items=state.sets.filter(function(x){return x.date.slice(0,7)===mk}).sort(byDateDesc);
    $('#setList').innerHTML=items.length?items.map(function(x){return rowHtml('set',x,esc(goal(x.goal).name)+(x.note?' · '+esc(x.note):''))}).join(''):'<li class="empty" style="display:block">Nothing set aside yet in '+esc(monthName(mk))+'.</li>';
  }

  /* ---------- render: where my money is ---------- */
  function renderHoldings(){
    var tot=sum(state.holdings),by={};
    state.holdings.forEach(function(x){by[x.type]=(by[x.type]||0)+x.amount});
    $('#holdTot').textContent=inr(tot)+' in total';
    var types=Object.keys(by).sort(function(a,b){return by[b]-by[a]});
    $('#holdSummary').innerHTML=types.length?'<ul class="legend">'+types.map(function(t){
      var pct=tot>0?by[t]/tot*100:0;
      return '<li class="hs"><span>'+esc(t)+'</span><span class="v">'+inr(by[t])+'</span><span class="hbar"><i style="width:'+pct+'%"></i></span></li>';
    }).join('')+'</ul>':'<p class="empty" style="display:block">Nothing added yet. Add each place your money sits below.</p>';
    $('#holdList').innerHTML=state.holdings.map(function(x){
      return '<li class="hrow"><span class="hn"><b>'+esc(x.name)+'</b><small>'+esc(x.type)+'</small></span>'+
        '<input type="number" inputmode="numeric" min="0" step="1" value="'+x.amount+'" data-hold="'+esc(x.id)+'" aria-label="Amount in '+esc(x.name)+'">'+
        '<button type="button" class="mini" data-del="hold" data-id="'+esc(x.id)+'" aria-label="Remove '+esc(x.name)+'">Remove</button></li>';
    }).join('');
  }
  $('#holdType').innerHTML=HTYPES.map(function(t){return '<option>'+esc(t)+'</option>'}).join('');
  $('#holdForm').addEventListener('submit',function(e){
    e.preventDefault();
    var n=$('#holdName').value.trim(),a=Number($('#holdAmt').value);
    if(!n||!(a>=0)||$('#holdAmt').value===''){toast('Add a name and an amount.');return}
    state.holdings.push({id:uid(),name:n.slice(0,40),type:$('#holdType').value,amount:Math.round(a)});
    save();renderAll();$('#holdName').value='';$('#holdAmt').value='';
    toast('Added '+n+'.');
  });

  /* ---------- render: money in ---------- */
  function renderIncome(){
    var m=M(ui.mk),el=$('#salary');
    if(document.activeElement!==el)el.value=m.sal;
    $('#salaryHint').textContent=m.salLogged>0?'You have logged your real salary for '+monthName(ui.mk)+', so this figure is not used this month.':'Used until you log the real salary below. Changing it applies from '+monthName(ui.mk)+' onward.';
    $('#incTot').textContent='Salary '+inr(m.sal)+(m.salLogged>0?' (received)':' (expected)')+' + other '+inr(m.other)+' = '+inr(m.income)+(m.extra>0?'. Extra money (not in budget): '+inr(m.extra):'');
    var items=state.income.filter(function(x){return x.date.slice(0,7)===ui.mk}).sort(byDateDesc);
    $('#incList').innerHTML=items.length?items.map(function(x){return rowHtml('inc',x,x.kind==='salary'?'Salary'+(x.note?' · '+esc(x.note):''):(x.kind==='extra'?'Extra, not in budget'+(x.note?' · '+esc(x.note):''):esc(x.note||'Other income')))}).join(''):'<li class="empty" style="display:block">Nothing logged this month. Log your salary when it arrives.</li>';
  }

  /* ---------- render: badges ---------- */
  function renderBadges(){
    var g=goal('bike'),target=goalTarget(g),saved=goalBal(g),pct=target>0?saved/target:0,st=streakInfo();
    var bikeAdded=sum(state.sets.filter(function(x){return x.goal==='bike'}));
    var monthHit=false,budgetKept=false,cm=mkOf(vd()),mk;
    for(mk=FIRST_MK;mk<=LAST_MK;mk=addMonths(mk,1)){
      var plan=getAmt(g.plan,mk),done=sum(state.sets.filter(function(x){return x.goal==='bike'&&x.date.slice(0,7)===mk}));
      if(plan>0&&done>=plan)monthHit=true;
      if(mk<cm){var mm=M(mk);if(mm.income>0&&mm.spent>0&&mm.spent<=Math.max(0,mm.pool))budgetKept=true}
    }
    var list=[
      ['First deposit','Set money aside for the bike for the first time.',bikeAdded>0],
      ['Month target hit','Set aside the planned bike amount within one month.',monthHit],
      ['₹25,000 added','Add ₹25,000 to the bike fund on top of your starting cash.',bikeAdded>=25000],
      ['₹50,000 added','Add ₹50,000 to the bike fund on top of your starting cash.',bikeAdded>=50000],
      ['Halfway','Reach 50% of bike and gear.',pct>=.5],
      ['Three quarters','Reach 75% of bike and gear.',pct>=.75],
      ['Clean week','Finish a week inside its allowance and the Eating Out limit.',st.clean>=1],
      ['Zero-order week','Finish a logged week with no Eating Out.',st.zero],
      ['Four clean weeks running','Keep a four-week clean streak.',st.streak>=4],
      ['Budget kept','Finish a month without spending more than its spending money.',budgetKept],
      ['Fully funded','Save the full amount for bike and gear.',saved>=target&&target>0]
    ];
    var done=list.filter(function(b){return b[2]}).length;
    $('#streakLine').innerHTML='<span class="streak">'+st.streak+'</span> clean weeks in a row · '+done+' of '+list.length+' badges';
    $('#badges').innerHTML=list.map(function(b){return '<div class="badge'+(b[2]?' on':'')+'"><b>'+esc(b[0])+'</b><span>'+esc(b[1])+'</span></div>'}).join('');
  }

  function renderAll(){
    mc={};
    if(ui.mk<FIRST_MK)ui.mk=FIRST_MK;
    Array.prototype.forEach.call(document.querySelectorAll('input[type=date]'),function(e){e.min=ds(START)});
    renderHeader();renderHome();renderWeekCard();renderLatest();renderOverview();renderExpenses();renderInvest();renderHoldings();renderGoals();renderIncome();renderBadges();renderOnboard();
  }
  var TABS=['home','exp','inv','sav','more'];
  function showTab(t){
    ui.tab=t;
    TABS.forEach(function(x){var v=$('#v-'+x);if(v)v.hidden=(x!==t)});
    Array.prototype.forEach.call(document.querySelectorAll('.tab'),function(b){
      if(b.getAttribute('data-tab')===t)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    });
    window.scrollTo(0,0);
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-tab]');
    if(b)showTab(b.getAttribute('data-tab'));
  });

  /* ---------- toast ---------- */
  var last=null,tTimer=null;
  function toast(msg,undo){
    last=undo||null;
    $('#toastText').textContent=msg;
    $('#undoBtn').hidden=!undo;
    $('#toast').hidden=false;
    clearTimeout(tTimer);
    tTimer=setTimeout(function(){$('#toast').hidden=true;last=null},6000);
  }
  $('#undoBtn').addEventListener('click',function(){
    if(last){last();last=null;save();renderAll()}
    $('#toast').hidden=true;
  });

  /* ---------- dates ---------- */
  function defaultDate(){return ds(ui.mk===mkOf(vd())?vd():mkDate(ui.mk))}
  function setDates(){var d=defaultDate();['#spDate','#incDate','#setDate'].forEach(function(s){$(s).value=d})}
  function dateOk(v){
    if(!v)return false;
    if(pd(v)<START){toast('Tracking starts on '+START.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})+'. Pick a date from then.');return false}
    return true;
  }

  /* ---------- navigation and clicks ---------- */
  function changeMonth(n){var t=addMonths(ui.mk,n);if(t<FIRST_MK||t>LAST_MK)return;ui.mk=t;setDates();renderAll()}
  $('#prevM').addEventListener('click',function(){changeMonth(-1)});
  $('#nextM').addEventListener('click',function(){changeMonth(1)});
  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function listOf(kind){return kind==='fx'?state.fixed:state.invest}
  document.addEventListener('click',function(e){
    var t=e.target,c=t.closest&&t.closest('[data-cat]');
    if(c){ui.cat=c.getAttribute('data-cat');state.lastCat=ui.cat;save();renderChips();return}
    var j=t.closest&&t.closest('[data-jump]');
    if(j){var el=document.getElementById(j.getAttribute('data-jump'));if(el)el.scrollIntoView({behavior:reduce?'auto':'smooth',block:'start'});return}
    var b=t.closest&&t.closest('[data-del]');
    if(b){
      var kind=b.getAttribute('data-del'),arr=kind==='sp'?state.spends:(kind==='inc'?state.income:(kind==='hold'?state.holdings:state.sets));
      var id=b.getAttribute('data-id'),i=arr.findIndex(function(x){return x.id===id});
      if(i<0)return;
      var item=arr.splice(i,1)[0];
      var isX=(kind==='inc'&&item.kind==='extra');
      if(isX)bumpFree(-item.amount);
      save();renderAll();
      toast('Entry removed.',function(){arr.push(item);if(isX)bumpFree(item.amount)});
      return;
    }
    var sk0=t.closest&&t.closest('[data-skip]');
    if(sk0){var k2=ui.mk+'|'+sk0.getAttribute('data-skip');if(state.skip[k2])delete state.skip[k2];else{state.skip[k2]=true;delete state.paid[k2]}save();renderAll();return}
    var rm=t.closest&&t.closest('[data-rm]');
    if(rm){
      var k=rm.getAttribute('data-kind'),fid=rm.getAttribute('data-rm'),list=listOf(k),snap=JSON.stringify(list);
      var f=list.filter(function(x){return x.id===fid})[0];
      if(!f)return;
      if(f.from>=ui.mk){var ix=list.indexOf(f);list.splice(ix,1)}else f.until=addMonths(ui.mk,-1);
      save();renderAll();
      toast('Removed from '+monthName(ui.mk)+' onward.',function(){var back=JSON.parse(snap);list.length=0;back.forEach(function(x){list.push(x)})});
      return;
    }
    var ex=t.closest&&t.closest('[data-export]');
    if(ex)doExport(ex.getAttribute('data-export'));
  });
  document.addEventListener('change',function(e){
    var t=e.target;if(!t.getAttribute)return;
    var pid=t.getAttribute('data-paid');
    if(pid){var k=ui.mk+'|'+pid;if(t.checked)state.paid[k]=true;else delete state.paid[k];save();renderAll();return}
    var fa=t.getAttribute('data-amt');
    if(fa){
      var f=listOf(t.getAttribute('data-kind')).filter(function(x){return x.id===fa})[0];
      if(f){f.hist[ui.mk]=t.value===''?0:num(t.value,getAmt(f.hist,ui.mk));save();renderAll()}
      return;
    }
    var hd=t.getAttribute('data-hold');
    if(hd){var hh=state.holdings.filter(function(x){return x.id===hd})[0];if(hh){hh.amount=t.value===''?0:Math.round(num(t.value,hh.amount));save();renderAll()}return}
    var ds0=t.getAttribute('data-set');
    if(ds0==='weekCap'){state.settings.weekCap=t.value===''?0:num(t.value,state.settings.weekCap);save();renderAll();return}
    var pl=t.getAttribute('data-plan');
    if(pl){var g=goal(pl);if(g){g.plan[ui.mk]=t.value===''?0:num(t.value,getAmt(g.plan,ui.mk));save();renderAll()}}
  });

  /* ---------- forms ---------- */
  $('#spAmt').addEventListener('input',function(){var v=this.value.replace(/[^\d.]/g,'');var i=v.indexOf('.');if(i>=0)v=v.slice(0,i+1)+v.slice(i+1).replace(/\./g,'').slice(0,2);v=v.replace(/^0+(?=\d)/,'').slice(0,10);if(v!==this.value)this.value=v});
  $('#spClear').addEventListener('click',function(){$('#spAmt').value='';$('#spNote').value='';$('#spAmt').focus()});
  $('#spForm').addEventListener('submit',function(e){
    e.preventDefault();
    var a=Number($('#spAmt').value),d=$('#spDate').value,cat=ui.cat;
    if(!(a>0)){toast('Enter an amount first.');return}
    if(!dateOk(d))return;
    state.spends.push({id:uid(),amount:Math.round(a*100)/100,date:d,cat:cat,note:$('#spNote').value.trim()});
    save();renderAll();
    $('#spAmt').value='';$('#spNote').value='';$('#spDate').value=defaultDate();
    var msg=inr(a)+' logged under '+cat+'.';
    if(cat==='Eating Out'){
      var c=weekStats(weekStart(pd(d)),null).eat,lim=state.settings.eatOut;
      if(c>lim)msg='Eating Out: '+c+' this week, over your limit of '+lim+'.';
    }
    toast(msg);
  });
  function bumpFree(a){
    var h=state.holdings.filter(function(x){return x.type==='Bank / free cash'})[0];
    if(h)h.amount=Math.max(0,Math.round((h.amount+a)*100)/100);
    else if(a>0)state.holdings.push({id:uid(),name:'Bank / free cash',type:'Bank / free cash',amount:Math.round(a)});
  }
  $('#incForm').addEventListener('submit',function(e){
    e.preventDefault();
    var kv=$('#incKind').value,kind=(kv==='other'||kv==='extra')?kv:'salary',d=$('#incDate').value;
    var a=Number($('#incAmt').value)||(kind==='salary'?getAmt(state.salary,String(d).slice(0,7)):0);
    if(!(a>0)){toast('Enter an amount.');return}
    if(!dateOk(d))return;
    state.income.push({id:uid(),amount:Math.round(a),date:d,kind:kind,note:$('#incNote').value.trim()});
    if(kind==='extra')bumpFree(a);
    save();renderAll();
    $('#incAmt').value='';$('#incNote').value='';
    toast(kind==='extra'?inr(a)+' added to Bank / free cash. Not in your budget.':(kind==='salary'?'Salary':'Income')+' of '+inr(a)+' added.');
  });
  $('#setForm').addEventListener('submit',function(e){
    e.preventDefault();
    var a=Number($('#setAmt').value),d=$('#setDate').value,gid=$('#setGoal').value;
    if(!(a>0)||!dateOk(d)||!goal(gid))return;
    state.sets.push({id:uid(),goal:gid,amount:Math.round(a),date:d,note:$('#setNote').value.trim()});
    save();renderAll();
    $('#setAmt').value='';$('#setNote').value='';
    toast('Set aside '+inr(a)+' for '+goal(gid).name+'.');
  });
  $('#fxForm').addEventListener('submit',function(e){
    e.preventDefault();
    var a=Number($('#fxAmt').value),cat=$('#fxCat').value,n=$('#fxName').value.trim()||cat;
    if(!(a>0))return;
    var h={};h[ui.mk]=Math.round(a);
    state.fixed.push({id:uid(),name:n,cat:cat,from:ui.mk,until:'',hist:h});
    save();renderAll();
    $('#fxName').value='';$('#fxAmt').value='';
    toast('Added '+n+' from '+monthName(ui.mk)+' onward.');
  });
  $('#invForm').addEventListener('submit',function(e){
    e.preventDefault();
    var a=Number($('#invAmt').value),n=$('#invName').value.trim();
    if(!(a>0)||!n)return;
    var h={};h[ui.mk]=Math.round(a);
    state.invest.push({id:uid(),name:n,cat:'Investments',from:ui.mk,until:'',hist:h});
    save();renderAll();
    $('#invName').value='';$('#invAmt').value='';
    toast('Added '+n+' from '+monthName(ui.mk)+' onward.');
  });
  $('#salary').addEventListener('input',function(){
    var el=$('#salary');
    state.salary[ui.mk]=el.value===''?0:num(el.value,getAmt(state.salary,ui.mk));
    save();renderAll();
  });
  function fillSelects(){
    $('#setGoal').innerHTML=state.goals.map(function(g){return '<option value="'+g.id+'">'+esc(g.name)+'</option>'}).join('');
    $('#fxCat').innerHTML=FIXCATS.map(function(c){return '<option>'+esc(c)+'</option>'}).join('');
  }

  /* ---------- google sheets export ---------- */
  function tsv(rows){return rows.map(function(r){return r.map(function(c){return String(c==null?'':c).replace(/[\t\r\n]+/g,' ')}).join('\t')}).join('\n')}
  function exMonths(){
    if($('#exScope').value==='month')return [ui.mk];
    var end=mkOf(vd());if(ui.mk>end)end=ui.mk;
    var out=[],mk=FIRST_MK;
    while(mk<=end&&out.length<60){out.push(mk);mk=addMonths(mk,1)}
    return out;
  }
  function buildExport(kind){
    var months=exMonths(),inScope=function(date){return months.indexOf(date.slice(0,7))>=0},rows;
    if(kind==='expenses'){
      rows=[['Date','Month','Category','Amount','Note']];
      state.spends.filter(function(x){return inScope(x.date)}).sort(function(a,b){return a.date<b.date?-1:(a.date>b.date?1:0)}).forEach(function(x){rows.push([x.date,x.date.slice(0,7),x.cat,x.amount,x.note])});
    }else if(kind==='income'){
      rows=[['Date','Source','Amount']];
      months.forEach(function(mk){var s=getAmt(state.salary,mk);if(s>0)rows.push([mk+'-01','Salary',s])});
      state.income.filter(function(x){return inScope(x.date)}).sort(function(a,b){return a.date<b.date?-1:(a.date>b.date?1:0)}).forEach(function(x){rows.push([x.date,kindName(x.kind),x.note,x.amount])});
    }else if(kind==='savings'){
      rows=[['Date','Goal','Amount','Note']];
      state.sets.filter(function(x){return inScope(x.date)}).sort(function(a,b){return a.date<b.date?-1:(a.date>b.date?1:0)}).forEach(function(x){rows.push([x.date,goal(x.goal).name,x.amount,x.note])});
    }else if(kind==='plan'){
      rows=[['Month','Section','Item','Category','Planned amount','Done','Set aside']];
      months.forEach(function(mk){
        activeItems(state.fixed,mk).forEach(function(f){rows.push([mk,'Fixed bill',f.name,f.cat,getAmt(f.hist,mk),isSkip(mk,f)?'Skipped':(state.paid[mk+'|'+f.id]?'Yes':'No'),''])});
        activeItems(state.invest,mk).forEach(function(f){rows.push([mk,'Investment',f.name,'Investments',getAmt(f.hist,mk),isSkip(mk,f)?'Skipped':(state.paid[mk+'|'+f.id]?'Yes':'No'),''])});
        M(mk).rows.forEach(function(r){rows.push([mk,'Savings',r.g.name,'Savings',r.plan,'',r.done])});
      });
    }else{
      rows=[['Month','Income','Fixed bills','Investments','Savings plan','Free this month','Spent','Left this month','Carried forward (saved)']];
      months.forEach(function(mk){var m=M(mk);rows.push([mk,m.income,m.fixed,m.invest,m.reserved,m.pool,m.spent,m.left,m.carry])});
    }
    return {rows:rows,text:tsv(rows)};
  }
  function doExport(kind){
    var r=buildExport(kind),box=$('#exportBox'),n=r.rows.length-1;
    box.value=r.text;box.focus();box.select();
    var names={expenses:'expenses',plan:'bills, investments and savings plan',income:'income',savings:'money set aside',summary:'monthly summary'};
    var ok=function(){$('#exportMsg').textContent='Copied '+n+' row'+(n===1?'':'s')+' of '+names[kind]+'. Paste into cell A1 of a blank Google Sheets tab.'};
    var fail=function(){$('#exportMsg').textContent='Could not copy automatically. The text is selected above, so copy it by hand and paste into Google Sheets.'};
    try{navigator.clipboard.writeText(r.text).then(ok,fail)}catch(e){fail()}
  }

  /* ---------- settings ---------- */
  var binds=[
    ['#sBike',function(){return state.settings.bikePrice},function(v){state.settings.bikePrice=v}],
    ['#sGear',function(){return state.settings.gear},function(v){state.settings.gear=v}],
    ['#sWeek',function(){return state.settings.weekCap},function(v){state.settings.weekCap=v}],
    ['#sCarry',function(){return state.settings.carryStart},function(v){state.settings.carryStart=v}],
    ['#sEat',function(){return state.settings.eatOut},function(v){state.settings.eatOut=v}],
    ['#sBikeStart',function(){return goal('bike').start},function(v){goal('bike').start=v}],
    ['#sTatTarget',function(){return goal('tattoo').target},function(v){goal('tattoo').target=v}],
    ['#sTatStart',function(){return goal('tattoo').start},function(v){goal('tattoo').start=v}],
    ['#sLiqTarget',function(){return goal('liquid').target},function(v){goal('liquid').target=v}],
    ['#sLiqStart',function(){return goal('liquid').start},function(v){goal('liquid').start=v}]
  ];
  binds.forEach(function(b){
    var el=$(b[0]);
    el.addEventListener('input',function(){b[2](el.value===''?0:num(el.value,b[1]()));save();renderAll()});
  });
  $('#sGoal').addEventListener('change',function(){if($('#sGoal').value){state.settings.goalDate=$('#sGoal').value;save();renderAll()}});
  function syncInputs(){
    binds.forEach(function(b){$(b[0]).value=b[1]()});
    $('#sGoal').value=state.settings.goalDate;
    $('#syUrl').value=state.sync.url;$('#syKey').value=state.sync.secret;$('#syOn').checked=state.sync.enabled;
    if(!state.sync.url&&CFG_URL)$('#syUrl').value=CFG_URL;
    renderSyncStatus();
    fillSelects();
  }

  /* ---------- backup and restore ---------- */
  function say(t){$('#backupMsg').textContent=t}
  function copyText(text,okMsg){
    var box=$('#backup');box.value=text;box.focus();box.select();
    var fail=function(){say('Could not copy automatically. The text is selected, so copy it by hand.')};
    try{navigator.clipboard.writeText(text).then(function(){say(okMsg)},fail)}catch(e){fail()}
  }
  function adopt(obj,msg,sayFn,sync){
    var keep=state.sync;
    state=normalize(obj);ui.cat=state.lastCat;
    state.sync=sync||(keep&&keep.url?keep:state.sync);
    state.syncBase=JSON.stringify(dataOf(state));
    return save().then(function(){syncInputs();renderChips();renderAll();(sayFn||say)(msg)});
  }
  $('#copyEncBtn').addEventListener('click',function(){
    saveChain.then(function(){copyText('BFQ1.'+btoa(JSON.stringify(vault)),'Encrypted backup copied. It opens only with your passcode.')});
  });
  $('#copyPlainBtn').addEventListener('click',function(){
    var plain=clone(state);delete plain.sync;delete plain.syncBase;
    copyText(JSON.stringify(plain),'Readable backup copied. Anyone who has it can read your numbers, so keep it private.');
  });
  $('#restoreFile').addEventListener('change',function(){
    var f=this.files&&this.files[0];if(!f)return;
    var r=new FileReader();
    r.onload=function(){$('#backup').value=String(r.result||'');say('File loaded. Press Restore from text.')};
    r.readAsText(f);
  });
  $('#restoreBtn').addEventListener('click',function(){
    var text=$('#backup').value.trim();
    if(!text){say('Paste a backup into the box first.');return}
    if(text.indexOf('BFQ1.')===0){
      var v;
      try{v=JSON.parse(atob(text.slice(5)))}catch(e){say('That text is not a valid backup. Nothing was changed.');return}
      var pw=$('#restorePass').value;
      if(!pw){say('Type the passcode that backup was made with.');return}
      deriveKey(pw,b64d(v.salt),v.iters).then(function(k){return decryptBlob(k,v)}).then(function(obj){return adopt(obj,'Backup restored.')}).catch(function(){say('Could not open that backup. Check the passcode and the text.')});
    }else{
      var p;
      try{p=JSON.parse(text);if(!p||typeof p!=='object'||!p.settings||!Array.isArray(p.spends))throw new Error('bad')}catch(e){say('That text is not a valid backup. Nothing was changed.');return}
      adopt(p,'Backup restored.');
    }
  });
  var rTimer=null,armed=false;
  (function(){
    var sel=$('#freshMonth'),mks=[],k;
    for(k='2026-12';k<='2027-12';k=addMonths(k,1))mks.push(k);
    sel.innerHTML=mks.map(function(m){return '<option value="'+m+'"'+(m==='2027-01'?' selected':'')+'>'+esc(monthName(m))+'</option>'}).join('');
    var armed=false,t=null,b=$('#freshBtn'),msg=$('#freshMsg');
    b.addEventListener('click',function(){
      if(!armed){armed=true;b.textContent='Tap again to clear all entries';msg.textContent='This removes every expense, income and set-aside entry. Bills, goals and where-my-money-is stay.';t=setTimeout(function(){armed=false;b.textContent='Clear entries and start fresh'},5000);return}
      clearTimeout(t);armed=false;b.textContent='Clear entries and start fresh';
      state.spends=[];state.income=[];state.sets=[];state.paid={};state.skip={};
      state.settings.startMonth=sel.value;applyStart(sel.value);
      ui.mk=mkOf(vd());setDates();
      save().then(function(){renderAll();msg.textContent='Done. Tracking now starts in '+monthName(sel.value)+'. Delete the old month tabs in your Google Sheet.'});
    });
  })();
  $('#resetBtn').addEventListener('click',function(){
    var b=$('#resetBtn');
    if(!armed){armed=true;b.textContent='Tap again to erase';rTimer=setTimeout(function(){armed=false;b.textContent='Erase everything'},4000);return}
    try{localStorage.removeItem(VAULT_KEY)}catch(e){}
    location.reload();
  });
  $('#passForm').addEventListener('submit',function(e){
    e.preventDefault();
    var a=$('#newPass').value,b=$('#newPass2').value,msg=$('#passMsg');
    if(a.length<4){msg.textContent='Use at least 4 characters.';return}
    if(a!==b){msg.textContent='The two passcodes do not match.';return}
    msg.textContent='Changing passcode…';
    notePin(a);changePass(a).then(function(){$('#newPass').value='';$('#newPass2').value='';msg.textContent='Passcode changed. Older encrypted backups still need the passcode they were made with.'});
  });
  $('#autolock').addEventListener('change',function(){var p=getPrefs();p.autolock=$('#autolock').value;setPrefs(p);bump()});

  var APP_VERSION='21';
  var vt=$('#verTxt');if(vt)vt.textContent='App version '+APP_VERSION;
  window.addEventListener('error',function(e){try{toast('Something went wrong: '+(e.message||'unknown error'))}catch(x){}});
  /* ---------- google sheet backup ---------- */
  var MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function tabName(mk){var p=mk.split('-');return MON[+p[1]-1]+' '+p[0]}
  function byDateAsc(a,b){return a.date<b.date?-1:(a.date>b.date?1:(a.id<b.id?-1:(a.id>b.id?1:0)))}
  function sum_(a){return Math.round(a.reduce(function(t,x){return t+x.amount},0)*100)/100}
  function syncOn(){return !!(state&&state.sync&&state.sync.enabled&&SYNC_RE.test(state.sync.url)&&state.sync.secret.length>=MIN_SECRET)}
  function monthTab(mk){
    var m=M(mk),rows=[],bold=[],n;
    function head(t){bold.push(rows.length);rows.push([t])}
    function cols(a){bold.push(rows.length);rows.push(a)}
    function gap(){rows.push([])}
    head(tabName(mk));
    rows.push(['Salary',m.sal]);rows.push(['Other income',m.other]);rows.push(['Fixed bills',m.fixed]);
    rows.push(['Investments',m.invest]);rows.push(['Savings plan (set aside)',m.reserved]);
    rows.push(['Monthly budget, after bills and goals',m.pool]);rows.push(['Spent so far',m.spent]);rows.push(['Left this month',m.left]);rows.push(['Carried forward (saved, not spendable)',m.carry]);
    gap();head('EXPENSES');cols(['Date','Category','Amount','Note']);
    state.spends.filter(function(x){return x.date.slice(0,7)===mk}).sort(byDateAsc).forEach(function(x){rows.push([x.date,x.cat,x.amount,x.note])});
    gap();head('MONEY IN (LOGGED)');cols(['Date','Type','Note','Amount']);
    state.income.filter(function(x){return x.date.slice(0,7)===mk}).sort(byDateAsc).forEach(function(x){rows.push([x.date,kindName(x.kind),x.note,x.amount])});
    gap();head('FIXED BILLS');cols(['Bill','Category','Planned','Done']);
    m.fxItems.forEach(function(f){rows.push([f.name,f.cat,getAmt(f.hist,mk),isSkip(mk,f)?'Skipped':(state.paid[mk+'|'+f.id]?'Yes':'No')])});
    gap();head('INVESTMENTS');cols(['Item','Planned','Done']);
    m.ivItems.forEach(function(f){rows.push([f.name,getAmt(f.hist,mk),isSkip(mk,f)?'Skipped':(state.paid[mk+'|'+f.id]?'Yes':'No')])});
    gap();head('SAVINGS GOALS');cols(['Goal','Planned this month','Set aside this month']);
    m.rows.forEach(function(r){rows.push([r.g.name,r.plan,r.done])});
    gap();head('MONEY SET ASIDE');cols(['Date','Goal','Amount','Note']);
    state.sets.filter(function(x){return x.date.slice(0,7)===mk}).sort(byDateAsc).forEach(function(x){rows.push([x.date,goal(x.goal).name,x.amount,x.note])});
    return {tab:tabName(mk),rows:rows,bold:bold};
  }
  function syncMonths(){
    var end=mkOf(vd()),mk;
    state.spends.concat(state.income,state.sets).forEach(function(x){var k=x.date.slice(0,7);if(k>end)end=k});
    if(end>LAST_MK)end=LAST_MK;
    var out=[];mk=FIRST_MK;
    while(mk<=end&&out.length<60){out.push(mk);mk=addMonths(mk,1)}
    return out;
  }
  function buildSyncBody(){
    mc={};
    var months=syncMonths(),sum=[['Month','Income','Fixed bills','Investments','Savings plan','Monthly budget','Spent','Left this month','Carried forward (saved)']];
    months.forEach(function(mk){var m=M(mk);sum.push([tabName(mk),m.income,m.fixed,m.invest,m.reserved,m.pool,m.spent,m.left,m.carry])});
    var copy=dataOf(state);
    var sb=[0];
    if(state.holdings.length){
      sum.push([]);sb.push(sum.length);sum.push(['WHERE MY MONEY IS']);sb.push(sum.length);sum.push(['Place','Type','Amount']);
      state.holdings.forEach(function(x){sum.push([x.name,x.type,x.amount])});
      sum.push(['Total','',sum_(state.holdings)]);
    }
    return {secret:state.sync.secret,action:'sync',months:months.map(monthTab),summary:{tab:'Summary',rows:sum,bold:sb},backup:JSON.stringify(copy)};
  }
  function callSheet(url,body){
    var ctl=typeof AbortController==='function'?new AbortController():null,t=ctl?setTimeout(function(){ctl.abort()},60000):0;
    return fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},credentials:'omit',redirect:'follow',body:JSON.stringify(body),signal:ctl?ctl.signal:undefined})
      .then(function(r){clearTimeout(t);return r.text()})
      .then(function(txt){try{return JSON.parse(txt)}catch(e){throw new Error('unreadable:'+String(txt).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,140))}});
  }
  function parseCode(c){
    if(c.indexOf('BFQS.')!==0)return null;
    try{var o=JSON.parse(decodeURIComponent(escape(atob(c.slice(5)))));return(SYNC_RE.test(o.u)&&String(o.s).length>=MIN_SECRET)?{url:o.u,secret:String(o.s)}:null}catch(e){return null}
  }
  function whenStr(ts){try{return new Date(ts).toLocaleString([], {day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}catch(e){return ''}}
  function renderSyncStatus(){
    var el=$('#syStatus');if(!el||!state)return;
    if(!syncOn()){el.textContent=(state.sync&&state.sync.url)?'Paused. Tick the box and press Save to turn it on.':'Not turned on yet.';return}
    var p=getPrefs(),l=p.lastSync,s='';
    if(p.syncHalt){el.textContent='Paused. The sheet did not accept the secret code, or it is locked. Check the code here matches the script, then press Save. If the sheet says it is locked, run resetLock in the script.';return}
    if(l)s=(l.ok?'Last backed up ':'Last attempt ')+whenStr(l.t)+'. '+(l.ok?'':l.msg+' ');
    if(p.syncDirty&&!(l&&!l.ok))s+='Changes waiting to be backed up.';
    else if(l&&l.ok)s+='Everything is backed up.';
    el.textContent=s||'Turned on. Waiting for the first backup.';
  }
  function setLast(ok,msg){var p=getPrefs();p.lastSync={t:Date.now(),ok:ok,msg:msg};if(ok)p.syncDirty=false;setPrefs(p);renderSyncStatus()}
  var syncing=false,syncAgain=false,syncTimer=null;
  function scheduleSync(){
    if(!syncOn())return;
    var p=getPrefs();p.syncDirty=true;setPrefs(p);renderSyncStatus();
    clearTimeout(syncTimer);syncTimer=setTimeout(function(){runSync()},8000);
  }
  /* Three-way merge: what this device has, what it had at the last sync, and what the sheet has now. */
  function dataOf(st){var c=clone(st);delete c.sync;delete c.syncBase;return c}
  function eqJ(a,b){return JSON.stringify(a)===JSON.stringify(b)}
  function mergeMap(L,B,R){
    var keys={},out={};
    [L,B,R].forEach(function(o){Object.keys(o||{}).forEach(function(k){keys[k]=1})});
    Object.keys(keys).forEach(function(k){
      var l=(L||{})[k],b=(B||{})[k],r=(R||{})[k],v;
      if(eqJ(l,r))v=l;else if(eqJ(l,b))v=r;else if(eqJ(r,b))v=l;else v=(l===undefined?r:l);
      if(v!==undefined)out[k]=v;
    });
    return out;
  }
  function byId(a){var o={};(a||[]).forEach(function(x){o[x.id]=x});return o}
  function mergeList(L,B,R){
    var m=mergeMap(byId(L),byId(B),byId(R)),seen={},out=[];
    (L||[]).concat(R||[]).forEach(function(x){if(m[x.id]&&!seen[x.id]){seen[x.id]=1;out.push(m[x.id])}});
    return out;
  }
  function mergeState(L,B,R){
    var out=clone(L);
    ['spends','income','sets','holdings','fixed','invest','goals'].forEach(function(f){out[f]=mergeList(L[f],B&&B[f],R[f])});
    out.settings=mergeMap(L.settings,B&&B.settings,R.settings);
    out.salary=mergeMap(L.salary,B&&B.salary,R.salary);
    out.paid=mergeMap(L.paid,B&&B.paid,R.paid);
    out.skip=mergeMap(L.skip,B&&B.skip,R.skip);
    return out;
  }
  var lastRun=0;
  function runSync(){
    if(!syncOn())return Promise.resolve();
    clearTimeout(syncTimer);
    if(navigator.onLine===false){renderSyncStatus();return Promise.resolve()}
    if(syncing){syncAgain=true;return Promise.resolve()}
    if(getPrefs().syncHalt){renderSyncStatus();return Promise.resolve()}
    syncing=true;lastRun=Date.now();
    var url=state.sync.url,secret=state.sync.secret,snap;
    return saveChain.then(function(){
      snap=JSON.stringify(dataOf(state));
      return callSheet(url,{secret:secret,action:'restore'});
    }).then(function(j){
      var R=null;
      if(j&&j.ok&&j.backup){
        var parsed;try{parsed=JSON.parse(j.backup);if(!parsed||!Array.isArray(parsed.spends))throw 0}catch(x){throw new Error('unreadable:the sheet backup could not be read')}
        var keepStart=state.settings.startMonth;R=dataOf(normalize(parsed));applyStart(keepStart);
      }else if(!(j&&(j.ok||/no backup/.test(String(j.error||''))))){
        throw {sheet:(j&&j.error)||'no reason given'};
      }
      if(JSON.stringify(dataOf(state))!==snap){syncAgain=true;return null}
      var L=JSON.parse(snap),B=state.syncBase?JSON.parse(state.syncBase):null;
      var merged=R?mergeState(L,B,R):L;
      var pulled=!eqJ(merged,L);
      if(pulled){var s0=state.sync,b0=state.syncBase;state=normalize(merged);state.sync=s0;state.syncBase=b0;ui.cat=state.lastCat;if(ui.mk<FIRST_MK)ui.mk=FIRST_MK}
      var data=dataOf(state);
      var push=(!R||!eqJ(data,R))?callSheet(url,Object.assign(buildSyncBody(),{secret:secret})):Promise.resolve({ok:true});
      return push.then(function(r){
        if(!(r&&r.ok))throw {sheet:(r&&r.error)||'no reason given'};
        state.syncBase=JSON.stringify(data);
        save(true);
        if(pulled){syncInputs();renderChips();renderAll()}
        setLast(true,'');
      });
    }).catch(function(err){
      if(err&&err.sheet){if(/wrong secret|locked/.test(err.sheet)){var ph=getPrefs();ph.syncHalt=true;setPrefs(ph)}setLast(false,'The sheet said: '+err.sheet+'. Check that the secret phrase matches the one in the script.');return}
      var m=String(err&&err.message||''),why=err&&err.name==='AbortError'?'it took too long':(m.indexOf('unreadable:')===0?'Google sent back: "'+(m.slice(11)||'an empty page')+'"':'the browser could not reach or read the reply ('+(m||'network error')+')');
      setLast(false,'Could not confirm: '+why+'. Open your sheet to check. The app will try again.');
    }).then(function(){syncing=false;if(syncAgain){syncAgain=false;scheduleSync()}});
  }
  $('#syForm').addEventListener('submit',function(e){
    e.preventDefault();
    var url=$('#syUrl').value.trim(),key=$('#syKey').value,on=$('#syOn').checked,msg=$('#syMsg');
    if(!url&&!on){state.sync={url:'',secret:'',enabled:false};save();renderSyncStatus();msg.textContent='Saved. Backup is off.';return}
    if(!SYNC_RE.test(url)){msg.textContent='That address does not look right. It should start with https://script.google.com/macros/s/ and end with /exec.';return}
    if(key.length<MIN_SECRET){msg.textContent='The secret code must be at least 4 characters, the same one you put in the script.';return}
    state.sync={url:url,secret:key,enabled:on};
    var pq=getPrefs();pq.syncHalt=false;setPrefs(pq);
    save().then(function(){
      if(on){msg.textContent='Saved. Backing up now…';return runSync().then(function(){var l=getPrefs().lastSync;msg.textContent=l&&l.ok?'Done. Open your Google Sheet to see the tabs.':'Saved, but the first backup could not be confirmed. Open your sheet to check.'})}
      msg.textContent='Saved. Backup is paused.';renderSyncStatus();
    });
  });
  $('#syNow').addEventListener('click',function(){
    var msg=$('#syMsg');
    if(!syncOn()){msg.textContent='Fill in the address and secret phrase, tick the box and press Save first.';return}
    msg.textContent='Backing up…';
    runSync().then(function(){var l=getPrefs().lastSync;msg.textContent=l&&l.ok?'Done. Everything is backed up.':'Could not confirm. Open your sheet to check.'});
  });
  $('#syCode').addEventListener('click',function(){
    var msg=$('#syMsg');
    if(!state.sync.url||!state.sync.secret){msg.textContent='Save the address and secret phrase first.';return}
    var code='BFQS.'+btoa(unescape(encodeURIComponent(JSON.stringify({u:state.sync.url,s:state.sync.secret}))));
    var ok=function(){msg.textContent='Setup code copied. Paste it into a note to yourself or message it to your phone. It contains your secret phrase, so do not share it.'};
    try{navigator.clipboard.writeText(code).then(ok,function(){msg.textContent='Could not copy automatically.'})}catch(e){msg.textContent='Could not copy automatically.'}
  });
  var syArmed=false,syT=null;
  $('#syRestore').addEventListener('click',function(){
    var b=$('#syRestore'),msg=$('#syMsg'),url=$('#syUrl').value.trim(),key=$('#syKey').value;
    if(!SYNC_RE.test(url)||key.length<MIN_SECRET){msg.textContent='Enter the web app address and the secret phrase above first.';return}
    if(!syArmed){syArmed=true;b.textContent='Tap again to replace this app\u2019s data';msg.textContent='This replaces what is in the app now with the copy in your Google Sheet.';syT=setTimeout(function(){syArmed=false;b.textContent='Restore from Google Sheet'},5000);return}
    clearTimeout(syT);syArmed=false;b.textContent='Restore from Google Sheet';
    msg.textContent='Fetching your backup…';
    callSheet(url,{secret:key,action:'restore'}).then(function(j){
      if(!j||!j.ok){msg.textContent='The sheet said: '+(j&&j.error?j.error:'no reason given')+'.';return}
      var obj;
      try{obj=JSON.parse(j.backup);if(!obj||typeof obj!=='object'||!obj.settings||!Array.isArray(obj.spends))throw new Error('bad')}catch(err){msg.textContent='The sheet has no usable backup yet. Nothing was changed.';return}
      return adopt(obj,'Restored the copy saved '+(j.at?whenStr(j.at):'earlier')+'. Backup is turned on.',function(t){msg.textContent=t},{url:url,secret:key,enabled:true});
    }).catch(function(){msg.textContent='Could not reach your sheet. Check the address and your internet. Nothing was changed.'});
  });
  document.addEventListener('visibilitychange',function(){
    if(!state||!syncOn())return;
    if(document.hidden){if(getPrefs().syncDirty)runSync()}
    else if(getPrefs().syncDirty)scheduleSync();
    else if(Date.now()-lastRun>60000)runSync();
  });
  window.addEventListener('online',function(){if(state&&syncOn()&&getPrefs().syncDirty)runSync()});

  /* ---------- onboarding ---------- */
  function renderOnboard(){
    var fresh=getAmt(state.salary,FIRST_MK)===0&&!state.spends.length&&!state.income.length&&!state.sets.length&&goalBal(goal('bike'))===0;
    $('#onboard').hidden=!fresh;
  }
  $('#openImport').addEventListener('click',function(){
    showTab('more');var d=document.querySelector('details.panel');d.open=true;
    var t=$('#backup');t.scrollIntoView({behavior:reduce?'auto':'smooth',block:'center'});t.focus();
    say('Paste your starting data here, or choose the file below, then press Restore from text.');
  });

  /* ---------- lock, vault and auto-lock ---------- */
  var setupMode=false,lockMode='new',idleT=null,hiddenAt=0;
  function lockMs(){var m=Number(getPrefs().autolock);return (m>0?m:5)*60000}
  function bump(){if(!state)return;clearTimeout(idleT);idleT=setTimeout(lockNow,lockMs())}
  function lockNow(){saveChain.then(function(){location.reload()})}
  $('#lockNow').addEventListener('click',lockNow);
  ['pointerdown','keydown','scroll'].forEach(function(ev){document.addEventListener(ev,bump,{passive:true})});
  document.addEventListener('visibilitychange',function(){
    if(!state)return;
    if(document.hidden){hiddenAt=Date.now()}
    else{if(hiddenAt&&Date.now()-hiddenAt>=lockMs())lockNow();hiddenAt=0}
  });
  function lockMsg(t){var el=$('#lockMsg');el.textContent=t;el.hidden=!t}
  function lockBusy(on,label){var b=$('#lockGo');b.disabled=on;b.textContent=on?'Working…':label}
  function startApp(){
    ui.cat=state.lastCat;
    $('#autolock').value=String(getPrefs().autolock||5);
    syncInputs();setDates();renderChips();renderAll();
    $('#lock').hidden=true;$('#app').hidden=false;showTab('home');
    bump();
    if(syncOn())setTimeout(function(){runSync()},1500);
    try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist()}catch(e){}
  }
  $('#lockForm').addEventListener('submit',function(e){
    e.preventDefault();
    var p=$('#lockPass').value;lockMsg('');
    if(setupMode){
      if(p.length<4){lockMsg('Use at least 4 digits.');return}
      var oneCode=(lockMode==='restore'&&!!CFG_URL);
      if(!oneCode&&p!==$('#lockPass2').value){lockMsg('The two passcodes do not match.');return}
      var code=$('#lockCode').value.trim(),url=$('#lockUrl').value.trim(),key=$('#lockKey').value,cfg=null;
      if(oneCode){cfg={url:CFG_URL,secret:p}}
      else if(lockMode==='restore'){
        if(code){cfg=parseCode(code);if(!cfg){lockMsg('That setup code is not valid. Copy it again from the other device.');return}}
        else if(url||key){if(!SYNC_RE.test(url)||key.length<MIN_SECRET){lockMsg('Check the web app address and the secret code (at least 4 characters).');return}cfg={url:url,secret:key}}
        else{lockMsg('Paste your setup code first.');return}
      }
      lockBusy(true);
      if(cfg){
        callSheet(cfg.url,{secret:cfg.secret,action:'restore'}).then(function(r){
          if(!r||!r.ok)throw new Error('The sheet said: '+(r&&r.error?r.error:'no reason given')+'.');
          var obj;try{obj=JSON.parse(r.backup);if(!obj||!obj.settings||!Array.isArray(obj.spends))throw 0}catch(x){throw new Error('The sheet has no usable backup yet.')}
          notePin(p);return createVault(p).then(function(){return adopt(obj,'',function(){},{url:cfg.url,secret:cfg.secret,enabled:true})});
        }).then(function(){$('#lockPass').value='';$('#lockPass2').value='';startApp()},function(err){
          lockBusy(false,lockMode==='restore'?'Restore my data':'Create PIN');
          lockMsg((err&&err.message&&/^The sheet/.test(err.message))?err.message+' Nothing was changed.':'Could not reach your sheet. Check the address, the secret phrase and your internet. Nothing was changed.');
        });
        return;
      }
      notePin(p);createVault(p).then(function(){$('#lockPass').value='';$('#lockPass2').value='';startApp()},function(){lockBusy(false,'Create PIN');lockMsg('Could not set up encryption on this browser.')});
    }else{
      lockBusy(true);
      unlockVault(p).then(function(){$('#lockPass').value='';startApp()},function(){lockBusy(false,'Unlock');lockMsg('Wrong PIN. Try again.')});
    }
  });
  var eraseArmed=false,eraseT=null;
  $('#lockErase').addEventListener('click',function(){
    var b=$('#lockErase');
    if(!eraseArmed){eraseArmed=true;b.textContent='Tap again to erase all data on this device';eraseT=setTimeout(function(){eraseArmed=false;b.textContent='Forgot the PIN? Erase this device and restore from your Google Sheet'},4000);return}
    try{localStorage.removeItem(VAULT_KEY)}catch(e){}
    location.reload();
  });
  function setLockMode(m){
    lockMode=m;lockMsg('');
    Array.prototype.forEach.call(document.querySelectorAll('#lockTabs .lt'),function(b){var on=b.getAttribute('data-mode')===m;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
    var one=(m==='restore'&&!!CFG_URL);
    $('#lockRestore').hidden=(m!=='restore')||one;
    $('#lockPass2Wrap').hidden=one;$('#lockPass2').required=!one;
    if(one){
      $('#lockTitle').textContent='Enter your code';
      $('#lockText').textContent='Use the same code as on your other device. Your data comes back from your Google Sheet, and the same code unlocks this device.';
      $('#lockPassLabel').textContent='Your code';
      $('#lockGo').textContent='Restore my data';
    }else if(m==='restore'){
      $('#lockTitle').textContent='Restore your data';
      $('#lockText').textContent='Paste the setup code, then choose a new PIN for this device. Your data comes back from your Google Sheet.';
      $('#lockPassLabel').textContent='New PIN for this device (4 digits or more)';
      $('#lockGo').textContent='Restore my data';
    }else{
      $('#lockTitle').textContent='Create a PIN';
      $('#lockText').textContent='Your data is encrypted on this device with this PIN. Choose 4 digits or more.';
      $('#lockPassLabel').textContent='New PIN (4 digits or more)';
      $('#lockGo').textContent='Create PIN';
    }
  }
  $('#lockTabs').addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-mode]');if(b&&setupMode)setLockMode(b.getAttribute('data-mode'))});
  (function init(){
    if(!(window.crypto&&crypto.subtle)){
      $('#lockTitle').textContent='Cannot start';
      $('#lockText').textContent='This browser cannot encrypt your data here. Open the app from its https address, or from the file on your computer.';
      $('#lockForm').hidden=true;return;
    }
    var has=false;
    try{has=!!localStorage.getItem(VAULT_KEY)}catch(e){canSave=false}
    setupMode=!has;
    if(setupMode){
      $('#lockTabs').hidden=false;
      $('#lockPass').setAttribute('autocomplete','new-password');
      $('#lockPass2Wrap').hidden=false;$('#lockPass2').required=true;
      $('#lockPass').setAttribute('inputmode','numeric');$('#lockPass2').setAttribute('inputmode','numeric');
      setLockMode('new');
    }else{
      $('#lockTitle').textContent='Unlock';
      $('#lockText').textContent='Enter your PIN to open your tracker.';
      $('#lockPassLabel').textContent='PIN';
      if(getPrefs().pin===true)$('#lockPass').setAttribute('inputmode','numeric');
      $('#lockErase').hidden=false;
    }
    if(!canSave)lockMsg('This browser is blocking storage, so nothing can be saved here.');
    try{$('#lockPass').focus()}catch(e){}
    if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){navigator.serviceWorker.register('sw.js').catch(function(){})}
  })();
})();
