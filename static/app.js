const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const app=$('#app'),DAY=864e5;
let games=[],profile={},conflicts=[],settings={},byId={};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const https=u=>/^(https:\/\/|\/covers\/)/i.test(u||'')?u:'';
const num=v=>Number.parseFloat(v)||0,fmt=v=>Math.round(v).toLocaleString('en-US');
const still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const store={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
async function api(path,body){const r=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Gallery-Request':'1'},body:JSON.stringify(body)});const v=await r.json().catch(()=>{throw new Error('后台程序还是旧版，请重新双击「启动游戏画廊」。')});if(!r.ok)throw new Error(v.error||'请求失败');return v}
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),3200)}
// 内容语言：没选过时跟随软件语言
const inEn=()=>(settings.lang||window.UI_LANG)==='en';
const name=g=>inEn()?(g.titleEn||g.title):(g.titleZh||g.title);
const PF={Playstation:'PlayStation'},KNOWN=['Playstation','Nintendo','Steam','Xbox'],pf=p=>PF[p]||(KNOWN.includes(p)?p:'其他'),plats=g=>[...new Set((g.platforms||[]).map(pf))].join('、')||'平台未定';
const MAIN=['Playstation','Nintendo','Steam','Xbox'];

/* 日期 */
function parseDay(v){const m=String(v||'').match(/(\d{4})\D+(\d{1,2})(?:\D+(\d{1,2}))?/);return m?new Date(+m[1],+m[2]-1,+(m[3]||1)):null}
const today=()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),d.getDate())};
const daysTo=d=>Math.round((d-today())/DAY);
const zhDay=d=>(d.getMonth()+1)+' 月 '+d.getDate()+' 日';
const activity=g=>{const a=g.lastPlayed?new Date(g.lastPlayed):null,b=parseDay(g.playedDate);return a&&b?(a>b?a:b):a||b};
// 归年用：手填的日期优先
const recordDay=g=>parseDay(g.playedDate)||(g.lastPlayed?new Date(g.lastPlayed):null);
function ago(d){if(!d)return'';const n=-daysTo(new Date(d.getFullYear(),d.getMonth(),d.getDate()));return n<=0?'今天玩过':n===1?'昨天玩过':n<7?n+' 天前玩过':(d.getFullYear()===new Date().getFullYear()?'':d.getFullYear()+' 年 ')+zhDay(d)+'玩过'}

/* 封面：依次尝试，失败就换下一张，最后显示名字 */
function sources(g,kind){
  const id=g.metadataSteamId,s=id?'https://cdn.cloudflare.steamstatic.com/steam/apps/'+encodeURIComponent(id)+'/':'',c=https(g.cover),t=https(g.coverTall),w=https(g.coverWide);
  const list={tall:[t,s&&s+'library_600x900.jpg',c],panel:[t.replace('t_cover_big_2x','t_1080p'),s&&s+'library_600x900_2x.jpg',w,c],hero:[g.wideManual&&w,s&&s+'library_hero.jpg',w,c],wide:[w,s&&s+'header.jpg',c,t]}[kind];
  return[...new Set(list)].filter(Boolean);
}
function img(g,kind,eager){const u=sources(g,kind);return u.length?'<img alt="" '+(eager?'':'loading="lazy" ')+'decoding="async" src="'+esc(u[0])+'" data-next="'+esc(u.slice(1).join('|'))+'">':''}
document.addEventListener('error',e=>{const i=e.target;if(i.tagName!=='IMG')return;const n=(i.dataset.next||'').split('|').filter(Boolean);if(n.length){i.dataset.next=n.slice(1).join('|');i.src=n[0]}else i.remove()},true);
// 折叠按钮：收起时露出几张藏着的封面，像一叠展开的卡片；展开后合拢。
const fold=(open,label,list,attr)=>'<button class="fold" '+attr+' aria-expanded="'+open+'"><span class="fan" aria-hidden="true">'+list.slice(0,3).map(g=>'<i>'+img(g,'tall')+'</i>').join('')+'</span><span>'+label+'</span><svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.2L6 8.2L10 4.2"/></svg></button>';
const art=(g,cls,kind)=>'<span class="art '+cls+'"><span class="name">'+esc(name(g))+'</span>'+img(g,kind||(cls==='tall'?'tall':'wide'))+'</span>';
const link=g=>'#/game/'+encodeURIComponent(g.id);

/* 评分圆环：不按线性，高分段的差距画得更开 */
const STOPS=[[0,.03],[60,.1],[70,.25],[80,.5],[90,.8],[100,1]];
function share(v){v=Math.min(100,Math.max(0,v));const k=Math.max(1,STOPS.findIndex(p=>v<=p[0])),a=STOPS[k-1],b=STOPS[k];return a[1]+(v-a[0])/(b[0]-a[0])*(b[1]-a[1])}
const tone=v=>v>=90?'#f5c451':v>=80?'#ffffff':'#ff7466';
const ring=(v,size)=>'<svg class="'+(size>80?'':'ring')+'" role="img" aria-label="'+esc(v)+' 分" width="'+size+'" height="'+size+'" viewBox="0 0 56 56"><circle cx="28" cy="28" r="27" fill="#101014"/><circle cx="28" cy="28" r="22" fill="none" stroke="#3a3a42" stroke-width="3"/><circle cx="28" cy="28" r="22" fill="none" stroke="'+tone(v)+'" stroke-width="3" stroke-linecap="round" stroke-dasharray="'+(share(v)*138.2).toFixed(1)+' 138.2" transform="rotate(-90 28 28)"/><text x="28" y="35" text-anchor="middle" font-size="20" font-weight="700" fill="'+tone(v)+'">'+esc(v)+'</text></svg>';
const CUP='M3 1.5 H9 V5 A3 3 0 0 1 3 5 Z M5.3 7.6 H6.7 V9 H8.5 V10.5 H3.5 V9 H5.3 Z';
const STATUS={'游玩中':['游玩中','#1fa463','#04180d','M3.5 2 L10 6 L3.5 10 Z'],'白金':['白金','#e3ecfb','#1b2a4a',CUP],'已通关':['通关','#101014','#fff','M1.8 6.2 L3.1 4.9 L5 6.8 L9 2.8 L10.3 4.1 L5 9.4 Z'],'仅体验':['仅体验','#6b6b74','#fff','M6 2 a4 4 0 0 0 0 8 Z']};
const glyph=(d,n)=>'<svg aria-hidden="true" width="'+n+'" height="'+n+'" viewBox="0 0 12 12"><path d="'+d+'" fill="currentColor"/></svg>';
const badge=(g,big)=>{const s=STATUS[g.status];if(!s)return'';return '<span class="'+(big?'badge':'st')+'" style="background:'+s[1]+';color:'+s[2]+'">'+glyph(s[3],big?20:12)+s[0]+(big&&g.platinums>1?' ×'+g.platinums:'')+'</span>'};

/* 数据分组 */
const isRecord=g=>g.status!=='计划游玩'&&g.status!=='待整理';
const records=()=>games.filter(isRecord);
function planned(){
  const out={dated:[],ready:[],next:[],someday:[]};
  for(const g of games.filter(g=>g.status==='计划游玩')){
    const d=parseDay(g.releaseDate),full=/\d{4}\D+\d{1,2}\D+\d{1,2}/.test(g.releaseDate||'');
    if(d&&full&&daysTo(d)>0)out.dated.push({g,d,n:daysTo(d)});
    else if(g.release==='已发售'||(d&&full))out.ready.push(g);
    else if(g.release==='仅画饼')out.someday.push(g);
    else out.next.push(g);
  }
  out.dated.sort((a,b)=>a.d-b.d);return out;
}
function monthName(list){const c={};list.forEach(g=>{const p=(g.platforms||[]).find(p=>MAIN.includes(p));if(p)c[p]=(c[p]||0)+1});const t=Object.entries(c).sort((a,b)=>b[1]-a[1]);return t.length&&(t.length===1||t[0][1]>t[1][1])?pf(t[0][0]):''}

/* 远方 */
let openMonths=new Set();
function pageFuture(){
  const p=planned(),soon=p.dated.filter(x=>x.n<=30);let title,trio;
  if(soon.length){title=soon.length+' 场冒险即将开始，你准备好了吗！';trio=soon.slice(0,3)}
  else{title='也许，现在正是看看这些的好时候';const seed=Math.floor(Date.now()/DAY),r=[...p.ready].sort((a,b)=>hash(a.id+seed)-hash(b.id+seed));trio=r.slice(0,3).map(g=>({g}))}
  const month=monthName(trio.map(x=>x.g));
  const hero='<section class="hero"><h1>'+esc(title)+'</h1><div class="hero-row">'+trio.map(x=>'<a href="'+link(x.g)+'">'+img(x.g,'panel',true)+'<div class="t">'+(x.n?'<span class="days">'+x.n+'</span> 天后':'')+'<h2>'+esc(name(x.g))+'</h2><p class="soft">'+(x.d?zhDay(x.d):'已发售')+'，'+esc(plats(x.g))+'</p></div></a>').join('')+'</div>'+(month?'<p class="month">看来这是一个 '+esc(month)+' 月</p>':'')+'</section>';
  const now=new Date(),mons=[];
  for(let i=0;i<13;i++){const d=new Date(now.getFullYear(),now.getMonth()+i,1);mons.push({d,list:p.dated.filter(x=>x.d.getFullYear()===d.getFullYear()&&x.d.getMonth()===d.getMonth())})}
  if(!mons[0].list.length)mons.shift();else mons.pop();
  const busy=mons.filter(m=>m.list.length).sort((a,b)=>b.list.length-a.list.length)[0];
  const cols=mons.map((m,i)=>{const k=m.d.getFullYear()+'-'+m.d.getMonth(),open=openMonths.has(k),show=open?m.list:m.list.slice(0,3),y=i===0||m.d.getMonth()===0?'<span class="soft" style="font-size:14px;font-weight:400"> '+m.d.getFullYear()+'</span>':'';
    return '<div class="mon'+(i===0?' first':'')+(m.list.length?'':' none')+'"><h3>'+(m.d.getMonth()+1)+' 月'+y+'</h3><div class="rail"><i></i></div>'+(m.list.length?show.map(x=>{return '<a class="card" href="'+link(x.g)+'">'+art(x.g,'wide')+'<span class="meta"><b>'+zhDay(x.d)+'</b><span>'+x.n+' 天后</span></span><h4>'+esc(name(x.g))+'</h4>'+'</a>'}).join('')+(m.list.length>3?fold(open,open?'收起':'还有 '+(m.list.length-3)+' 款',m.list.slice(3).map(x=>x.g),'data-month="'+k+'"'):''):'<p class="soft" style="font-size:14px">还没有定档</p>')+'</div>'}).join('');
  const small=(g,cls)=>'<a class="card" href="'+link(g)+'">'+art(g,'tall')+'<h4>'+esc(name(g))+'</h4><p>'+esc(plats(g))+'</p></a>';
  app.innerHTML=hero+
    '<section class="wrap" style="padding-top:80px"><h2 class="h">接下来这一年</h2><p class="soft" style="margin-top:12px;font-size:19px">'+(p.dated.length?p.dated.length+' 款已经定档'+(busy&&busy.list.length>1?'，最忙的是 '+(busy.d.getMonth()+1)+' 月。':'。'):'还没有定档的游戏。日期公布后会自动出现在这里。')+'</p><button class="btn main" id="add" style="margin-top:18px"><svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 1V13M1 7H13"/></svg>添加游戏</button><div class="quiet" id="year" tabindex="0" role="region" aria-label="发售时间轴，可左右滚动" style="margin-top:32px"><div class="year">'+cols+'</div></div></section>'+
    (p.ready.length?'<section class="wrap" style="padding-top:64px"><h2 class="h">随时可以出发</h2><p class="soft" style="margin-top:12px;font-size:19px">已经发售，还没开始的 '+p.ready.length+' 款。</p><div class="grid" style="margin-top:32px">'+p.ready.map(g=>small(g)).join('')+'</div></section>':'')+
    '<section style="margin-top:88px;padding:72px 0 88px;background:#0e1429"><div class="wrap">'+(p.next.length?'<h2 style="font-size:32px">明年，日期待定</h2><div class="grid s" style="margin:24px 0 64px">'+p.next.map(g=>small(g)).join('')+'</div>':'')+(p.someday.length?'<h2 style="font-size:24px">还在画饼</h2><div class="grid xs" style="margin-top:24px">'+p.someday.map(g=>small(g)).join('')+'</div>':'')+'</div></section>';
  $$('[data-month]').forEach(b=>b.onclick=()=>{const k=b.dataset.month,x=$('#year').scrollLeft,y=scrollY;openMonths.has(k)?openMonths.delete(k):openMonths.add(k);pageFuture();$('#year').scrollLeft=x;scrollTo(0,y)});
  $('#add').onclick=()=>openAdd(async r=>{await load();const y=scrollY;pageFuture();scrollTo(0,y);toast(r.label)});
  drag($('#year'));
}
function hash(s){let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
function drag(el){let x=0,s=0,on=false,moved=false;const y=$('.year',el);el.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'||e.button)return;on=true;moved=false;x=e.clientX;s=el.scrollLeft});addEventListener('pointermove',e=>{if(!on||!el.isConnected)return;if(Math.abs(e.clientX-x)>4){moved=true;y.classList.add('drag')}el.scrollLeft=s-(e.clientX-x)});addEventListener('pointerup',()=>{on=false;y.classList.remove('drag')});el.addEventListener('click',e=>{if(moved){e.preventDefault();e.stopPropagation();moved=false}},true);el.addEventListener('dragstart',e=>e.preventDefault())}

/* 旅途 */
const trip={cur:null,open:false};
const flt={q:'',type:'',platform:'',trait:'',status:'',year:'',score:'',sort:'date',more:false};
function travelling(){
  const week=Date.now()-7*DAY,on=games.filter(g=>g.status==='游玩中'||(isRecord(g)&&g.totalHours>=1&&g.lastPlayed&&new Date(g.lastPlayed)>=week)).sort((a,b)=>(activity(b)||0)-(activity(a)||0));
  const fresh=on.filter(g=>activity(g)&&Date.now()-activity(g)<90*DAY).slice(0,4);return{fresh,rest:on.filter(g=>!fresh.includes(g)),on};
}
// 点同步时更新哪些，由编辑模式里的开关决定
const SYNC_NAME={steam:'Steam',psn:'PlayStation',nintendo:'Nintendo',covers:'封面',releases:'发售日期'};
const syncKeys=()=>Object.keys(settings.connected||{}).filter(k=>settings.connected[k]&&!(settings.syncOff||[]).includes(k));
const syncLabel=()=>{const k=syncKeys();return k.length===1?'同步 '+(SYNC_NAME[k[0]]||k[0]):'立即同步'};
const lastSync=()=>{const t=Object.entries(settings.lastSync||{}).map(x=>x[1]).sort().at(-1);return t?'上次同步：'+zhDay(new Date(t)):'还没有同步过'};
function tripHTML(){
  const t=travelling();if(!t.on.length)return'';const g=t.on.find(x=>x.id===trip.cur)||t.on[0];trip.cur=g.id;
  const info=x=>(x.totalHours?'已玩 '+fmt(x.totalHours)+' 小时':'还没记时长')+(activity(x)?'，'+ago(activity(x)):''),n=(g.notes||[])[0];
  const row=(x,sm)=>'<button class="row'+(sm?' sm':'')+'" data-trip="'+esc(x.id)+'" aria-pressed="'+(x.id===g.id)+'">'+art(x,'')+'<span><b>'+esc(name(x))+'</b><span>'+info(x)+'</span></span></button>';
  return '<div class="head"><h2 class="h">旅途中</h2><div class="between"><span class="soft" id="syncText" role="status" style="font-size:14px">'+lastSync()+'</span><button class="btn" id="sync" title="'+(syncKeys().length?'会同步：'+syncKeys().map(k=>SYNC_NAME[k]||k).join('、'):'还没选要同步的内容')+'"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 6.5A5.8 5.8 0 0 0 3.2 4.6M2.5 9.5A5.8 5.8 0 0 0 12.8 11.4M3 1.8V4.8H6M13 14.2V11.2H10"/></svg>'+syncLabel()+'</button></div></div><div class="trip"><div class="trip-main"><a href="'+link(g)+'">'+art(g,'','hero')+'</a><div class="between" style="margin-top:18px;align-items:baseline"><h3 style="font-size:24px;line-height:1.3">'+esc(name(g))+'</h3><span class="soft">'+info(g)+'</span></div><div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-top:12px"><label class="soft">已玩 <input id="tripHours" type="number" min="0" step="0.5" value="'+(g.totalHours||'')+'" style="width:96px;text-align:right"> 小时</label><button class="btn" id="tripToday">今天玩了</button></div><form class="pill" id="tripNote"><input type="text" aria-label="写一条游玩笔记" placeholder="玩到哪了？记一笔" maxlength="5000"><button class="btn main" style="min-height:40px">保存</button></form><p style="margin-top:12px;min-height:26px;white-space:pre-wrap">'+(n?'<span class="soft">'+zhDay(new Date(n.at))+'</span>&nbsp; '+esc(n.text):'<span class="soft">还没有笔记</span>')+'</p></div><div class="trip-list">'+t.fresh.map(x=>row(x)).join('')+(t.rest.length?fold(trip.open,trip.open?'收起':'还有 '+t.rest.length+' 款也在旅途中',t.rest,'id="tripMore"')+(trip.open?t.rest.map(x=>row(x,true)).join(''):''):'')+'</div></div>';
}
function put(g){const i=games.findIndex(x=>x.id===g.id);if(i>=0)games[i]=g;byId[g.id]=g}
function drawTrip(){
  const el=$('#trip');if(!el)return;el.innerHTML=tripHTML();if(!el.innerHTML)return;
  $$('[data-trip]',el).forEach(b=>b.onclick=()=>{trip.cur=b.dataset.trip;drawTrip()});
  const m=$('#tripMore');if(m)m.onclick=()=>{trip.open=!trip.open;drawTrip()};
  const run=async(path,body,ok)=>{try{put(await api(path,{id:trip.cur,...body}));drawTrip();drawList();toast(ok)}catch(e){toast(e.message)}};
  $('#tripToday').onclick=()=>run('/api/progress',{hours:$('#tripHours').value},'已记下今天玩过');
  $('#tripHours').onkeydown=e=>{if(e.key==='Enter')$('#tripToday').click()};
  $('#tripNote').onsubmit=e=>{e.preventDefault();run('/api/note',{text:$('input',e.target).value},'笔记已保存')};
  $('#sync').onclick=syncNow;
}
async function syncNow(){
  try{
    await refresh();const s=syncKeys();if(!s.length)return toast('还没选要同步的内容，请到编辑模式的「同步与语言」里打开');await api('/api/sync',{sources:s});toast('开始同步');const b=$('#sync');if(b)b.disabled=true;
    const names={steam:'Steam',psn:'PlayStation',nintendo:'Nintendo',xbox:'Xbox',covers:'封面',releases:'发售日期'};let n=0;
    const t=setInterval(async()=>{try{await refresh();const run=Object.keys(settings.state).find(k=>settings.state[k].running),x=$('#syncText');if(x&&run)x.textContent='正在同步 '+(names[run]||run)+'…';if(++n>1&&!run){clearInterval(t);const bad=Object.entries(settings.state).filter(([,v])=>v.ok===false);await load();drawTrip();drawList();toast(bad.length?names[bad[0][0]]+'：'+bad[0][1].error:'同步完成')}}catch{clearInterval(t)}},1500);
  }catch(e){toast(e.message)}
}
const TIERS=[['95 分以上',95,101],['90 到 94 分',90,95],['80 到 89 分',80,90],['80 分以下',0,80]];
const score=g=>g.score===''||g.score==null?null:num(g.score);
function card(g){const v=score(g);return '<a class="card'+(v>=90?' gold':'')+'" href="'+link(g)+'"><span class="art tall"><span class="name">'+esc(name(g))+'</span>'+img(g,'tall')+badge(g)+'</span>'+(v!=null?ring(v,56):'')+'<h4>'+esc(name(g))+'</h4><p>'+esc(g.mainType||'未分类')+(g.totalHours?'，'+fmt(g.totalHours)+' 小时':'')+'</p></a>'}
// 搜索时忽略大小写、空格和标点，中英文名和别名都能搜到
const plain=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const found=(g,q)=>!q||[g.title,g.titleZh,g.titleEn,...(g.aliases||[])].some(t=>plain(t).includes(q));
function drawList(){
  const el=$('#list');if(!el)return;const all=records(),yr=g=>recordDay(g)?.getFullYear()||'',q=plain(flt.q);
  let l=all.filter(g=>found(g,q)&&(!flt.type||g.mainType===flt.type)&&(!flt.platform||(g.platforms||[]).includes(flt.platform))&&(!flt.trait||(g.traits||[]).includes(flt.trait))&&(!flt.status||g.status===flt.status)&&(!flt.year||String(yr(g))===flt.year)&&(!flt.score||(score(g)!=null&&score(g)>=TIERS[flt.score][1]&&score(g)<TIERS[flt.score][2])));
  const by={date:g=>+(recordDay(g)||0),score:g=>score(g)??-1,hours:g=>g.totalHours||0,first:g=>g.firstPlayed?+new Date(g.firstPlayed):0}[flt.sort];
  l=[...l].sort((a,b)=>by(b)-by(a)||(score(b)??-1)-(score(a)??-1));
  let groups;
  if(flt.sort==='score')groups=[...TIERS.map(([n,a,b])=>[n,l.filter(g=>score(g)!=null&&score(g)>=a&&score(g)<b)]),['还没打分',l.filter(g=>score(g)==null)]];
  else if(flt.sort==='hours')groups=[['时长从长到短',l]];
  else{const f=flt.sort==='first'?g=>g.firstPlayed?new Date(g.firstPlayed).getFullYear():'':yr,ys=[...new Set(l.map(f))].sort((a,b)=>(b||0)-(a||0));groups=ys.map(y=>[y?y+' 年'+(flt.sort==='first'?'开始':''):flt.sort==='first'?'开始日期未知':'年份未知',l.filter(g=>f(g)===y)])}
  groups=groups.filter(x=>x[1].length);
  const active=Object.entries({type:flt.type,platform:flt.platform&&pf(flt.platform),trait:flt.trait,status:flt.status,year:flt.year&&flt.year+' 年',score:flt.score!==''?TIERS[flt.score][0]:''}).filter(x=>x[1]);
  $('#count').textContent=active.length||q?l.length+' 款符合条件':all.length+' 款';
  const cnt=(k)=>{const c={};all.forEach(g=>[].concat(k==='year'?String(yr(g)):g[k]||[]).forEach(v=>v&&(c[v]=(c[v]||0)+1)));return Object.entries(c).sort((a,b)=>k==='year'?b[0]-a[0]:b[1]-a[1]).map(x=>x[0])};
  const chip=(k,v,t)=>'<button class="chip" data-f="'+k+'" data-v="'+esc(v)+'" aria-pressed="'+(String(flt[k])===String(v))+'">'+esc(t??v)+'</button>';
  $('#filters').innerHTML='<div class="filters">'+chip('type','','全部')+cnt('mainType').map(v=>chip('type',v)).join('')+'</div><div class="between" style="margin-top:12px;justify-content:flex-start"><button class="btn" id="moreBtn" aria-expanded="'+flt.more+'"><svg class="knobs" aria-hidden="true" width="20" height="16" viewBox="0 0 20 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M1.5 4H18.5M1.5 12H18.5"/><circle cx="6" cy="4" r="2.6"/><circle cx="14" cy="12" r="2.6"/></svg>'+(flt.more?'收起筛选':'更多筛选')+'</button>'+active.filter(x=>x[0]!=='type').map(x=>'<button class="btn" data-clear="'+x[0]+'">'+esc(x[1])+' ✕</button>').join('')+'</div>'+(flt.more?'<div class="more"><div><span class="k">平台</span>'+cnt('platforms').map(v=>chip('platform',v,pf(v))).join('')+'</div><div><span class="k">要素</span>'+cnt('traits').slice(0,16).map(v=>chip('trait',v)).join('')+'</div><div><span class="k">状态</span>'+['白金','已通关','仅体验','游玩中'].map(v=>chip('status',v,STATUS[v][0])).join('')+'</div><div><span class="k">年份</span>'+cnt('year').map(v=>chip('year',v)).join('')+'</div><div><span class="k">评分</span>'+TIERS.map((t,i)=>chip('score',i,t[0])).join('')+'</div></div>':'');
  $$('[data-f]').forEach(b=>b.onclick=()=>{const k=b.dataset.f,v=b.dataset.v;flt[k]=k!=='type'&&String(flt[k])===v?'':v;drawList()});
  $$('[data-clear]').forEach(b=>b.onclick=()=>{flt[b.dataset.clear]='';drawList()});
  $('#moreBtn').onclick=()=>{flt.more=!flt.more;drawList()};
  el.innerHTML=groups.map(([n,x])=>'<section style="margin-top:48px"><h3 style="margin-bottom:20px;font-size:28px">'+n+' <span class="soft" style="font-size:17px;font-weight:400">'+x.length+'</span></h3><div class="grid">'+x.map(card).join('')+'</div></section>').join('')||(q?'<div class="none"><p class="soft">没有找到「'+esc(flt.q.trim())+'」'+(active.length?'，可能是被别的筛选挡住了':'')+'。</p><button class="btn" id="clearAll">清除搜索'+(active.length?'和筛选':'')+'</button></div>':'<p class="soft" style="margin:64px 0;text-align:center">这个组合里还没有游戏，换个条件看看。</p>');
  if($('#clearAll'))$('#clearAll').onclick=()=>{Object.assign(flt,{q:'',type:'',platform:'',trait:'',status:'',year:'',score:''});$('#jq').value='';drawList();$('#jq').focus()};
}
// 一款玩过的游戏都没有时，告诉人从哪里开始
function welcome(){const n=games.filter(g=>g.status==='待整理').length;return '<section class="wrap none" style="margin:0 auto;padding-top:22vh"><h1 class="h">'+(n?'有 '+n+' 款游戏等你整理':'还没有游戏')+'</h1><p class="soft" style="max-width:34em;font-size:19px">'+(n?'归类之后，它们就会出现在这里。':'连接 Steam、PlayStation 或 Nintendo，把玩过的游戏读进来；也可以先手动添加一款。')+'</p><div class="tools"><a class="btn main" href="/edit.html'+(n?'':'?tab=settings')+'">'+(n?'去整理':'连接平台')+'</a>'+(n?'':'<button class="btn" id="firstAdd">添加游戏</button>')+'</div></section>'}
function showWelcome(){app.innerHTML=welcome();const b=$('#firstAdd');if(b)b.onclick=()=>openAdd(async r=>{await load();location.hash='#/';route();toast(r.label)})}
function pageJourney(){
  if(!records().length)return showWelcome();
  app.innerHTML='<section class="wrap" id="trip" style="padding-top:40px"></section><section class="wrap" style="padding-top:88px;padding-bottom:96px"><div class="head"><div><h2 class="h">冒险记录</h2><p class="soft" id="count" role="status" style="margin-top:12px;font-size:19px"></p></div><div class="seek"><label class="jq"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="7.8" cy="7.8" r="5.3"/><path d="M11.8 11.8L16 16"/></svg><input type="search" id="jq" placeholder="搜索游戏" aria-label="搜索冒险记录" autocomplete="off" spellcheck="false"></label><label class="soft">排序 <select id="sort"><option value="date">最近游玩</option><option value="score">评分</option><option value="hours">时长</option><option value="first">首次游玩</option></select></label></div></div><div id="filters"></div><div id="list"></div></section>';
  $('#jq').value=flt.q;$('#jq').oninput=e=>{flt.q=e.target.value;drawList()};$('#jq').onkeydown=e=>{if(e.key==='Escape'&&!e.isComposing){flt.q=e.target.value='';drawList()}};
  $('#sort').value=flt.sort;$('#sort').onchange=e=>{flt.sort=e.target.value;drawList()};drawTrip();drawList();
}

/* 详情 */
function pageGame(id){
  const g=byId[id];if(!g){app.innerHTML='<p class="loading">没有找到这个游戏。</p>';return}
  const v=score(g),d=recordDay(g),plan=g.status==='计划游玩',rel=parseDay(g.releaseDate);
  const gen=k=>/^psn:PPSA/.test(k)?'PS5':/^psn:CUSA/.test(k)?'PS4':'PS3 / Vita',cups=Object.values(g.records||{}).filter(r=>r.trophies?.platinum).map(r=>gen(r.key)).sort().reverse();
  const cup='<svg aria-hidden="true" width="44" height="44" viewBox="0 0 12 12"><path d="'+CUP+'" fill="#e3ecfb"/><path d="M3 2.4H1.6V3.4A1.8 1.8 0 0 0 3.2 5.2M9 2.4H10.4V3.4A1.8 1.8 0 0 1 8.8 5.2" fill="none" stroke="#e3ecfb" stroke-width=".7"/></svg>';
  const f=(t,x)=>'<div><dt>'+t+'</dt><dd>'+x+'</dd></div>';
  const facts=(v!=null?'<div><dt class="sr">评分</dt><dd>'+ring(v,104)+'</dd></div>':'')+(g.totalHours?'<div><dt>游玩时长</dt><dd class="big">'+fmt(g.totalHours)+'<span class="unit">小时</span></dd></div>':'')+(STATUS[g.status]?'<div><dt class="sr">状态</dt><dd>'+badge(g,true)+'</dd></div>':'')+(plan?f('发售日期',rel?esc(g.releaseDate)+(daysTo(rel)>0?'<br><span class="soft" style="font-weight:400">还有 '+daysTo(rel)+' 天</span>':''):esc(g.release||'未公布')):'')+f('平台',esc(plats(g)))+(d?f('游玩日期',d.getFullYear()+' 年 '+zhDay(d)):'')+(g.firstPlayed?f('第一次玩',new Date(g.firstPlayed).getFullYear()+' 年 '+zhDay(new Date(g.firstPlayed))):'');
  app.innerHTML='<a class="back" href="'+(plan?'#/':'#/journey')+'"><svg aria-hidden="true" width="10" height="16" viewBox="0 0 10 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2L2 8L8 14"/></svg>'+(plan?'远方':'旅途')+'</a><article><header class="dhead">'+img(g,'hero',true)+'<div class="in"><h1>'+esc(name(g))+'</h1>'+(g.titleEn&&g.titleEn!==name(g)?'<p class="soft" style="margin-top:8px;font-size:19px">'+esc(g.titleEn)+'</p>':'')+(g.mainType?'<div class="tags">'+[g.mainType,...(g.traits||[])].slice(0,5).map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>':'')+'</div></header><div class="dbody"><dl class="facts">'+facts+'</dl>'+(cups.length?'<section class="cups" aria-label="白金奖杯">'+cups.map(c=>'<div>'+cup+'<span>'+c+'<span class="soft" style="display:block;font-size:15px;font-weight:400">白金奖杯</span></span></div>').join('')+'</section>':'')+'<div class="read">'+(g.review?'<h2>我的评价</h2><p class="review" data-raw>'+esc(g.review)+'</p><div style="height:64px"></div>':'')+'<h2>游玩笔记</h2><form class="notebox" id="noteForm"><textarea rows="3" aria-label="写一条笔记" placeholder="玩到哪了？此刻有什么感受？" maxlength="5000"></textarea><div class="between" style="margin-top:8px"><span class="soft" style="font-size:14px">会记下今天的日期和当前时长</span><span><button type="button" class="link" id="noteCancel" hidden>取消</button><button class="btn main">保存</button></span></div></form><div id="notes" style="margin-top:16px"></div><p style="margin-top:40px"><a class="link" style="padding:0" href="/edit.html?id='+encodeURIComponent(g.id)+'">编辑这个游戏</a></p></div></div></article>';
  let editing=null;const form=$('#noteForm'),ta=$('textarea',form),btn=$('.main',form),cancel=$('#noteCancel');
  const reset=()=>{editing=null;ta.value='';btn.textContent='保存';cancel.hidden=true};cancel.onclick=reset;
  const draw=()=>{const n=byId[id].notes||[];$('#notes').innerHTML=n.map(x=>'<article class="note"><div class="between"><span class="soft" style="font-size:14px">'+new Date(x.at).getFullYear()+' 年 '+zhDay(new Date(x.at))+(x.hours?'，玩到 '+fmt(x.hours)+' 小时':'')+'</span><span><button data-e="'+esc(x.id)+'">修改</button><button data-d="'+esc(x.id)+'" style="color:#ff9a90">删除</button></span></div><p data-raw>'+esc(x.text)+'</p></article>').join('');
    $$('[data-e]').forEach(b=>b.onclick=()=>{editing=b.dataset.e;ta.value=n.find(x=>x.id===editing).text;btn.textContent='保存修改';cancel.hidden=false;ta.focus()});
    $$('[data-d]').forEach(b=>b.onclick=async()=>{if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='确定删除？';setTimeout(()=>{b.dataset.sure='';b.textContent='删除'},3000);return}try{put(await api('/api/note',{id,note:b.dataset.d,remove:true}));if(editing===b.dataset.d)reset();draw();toast('已删除')}catch(e){toast(e.message)}})};
  form.onsubmit=async e=>{e.preventDefault();try{const was=byId[id].status;put(await api('/api/note',{id,text:ta.value,note:editing}));reset();toast('笔记已保存');if(was!==byId[id].status)pageGame(id);else draw()}catch(x){toast(x.message)}};draw();
}

/* 我 */
const PIECES=['#e8694a','#2fa58f','#c9941f','#5f82ee','#cf5584','#7ba23a','#9b76e0','#8f96b0'];
const WORLD=[['#ff8a68','#f0694a','M-5 30Q30 18 60 34T108 26V44Q70 54 40 44T-5 48ZM-5 70Q40 60 108 74V84Q50 76 -5 82Z'],['#58b8a6','#3f9f8e','M-5 60L30 36L52 56L78 26L108 52V108H-5Z'],['#f5c451','#e3a92c','M18 14a13 13 0 1 0 26 0a13 13 0 1 0-26 0M66 72a17 17 0 1 0 34 0a17 17 0 1 0-34 0M6 70a7 7 0 1 0 14 0a7 7 0 1 0-14 0'],['#b49af0','#9a7ddd','M50-5A55 55 0 0 0 50 105A70 70 0 0 1 50-5Z'],['#8aa4ff','#6c88ea','M-5 20H108V28H-5ZM-5 70H108V84H-5Z'],['#efe6d6','#d9cbb2','M20 84a16 16 0 1 0 32 0a16 16 0 1 0-32 0M64 14a12 12 0 1 0 24 0a12 12 0 1 0-24 0']];
function favourites(){
  const l=records().filter(g=>score(g)!=null),n=l.length||1,S=l.map(score).sort((a,b)=>a-b),H=l.map(g=>g.totalHours||0).sort((a,b)=>a-b);
  const rank=(a,v)=>{let lo=0,hi=0;for(const x of a){if(x<v)lo++;if(x<=v)hi++}return(lo+hi)/2/n};
  return l.map(g=>({g,k:.6*rank(S,score(g))+.4*rank(H,g.totalHours||0)})).sort((a,b)=>b.k-a.k).slice(0,100).map(x=>x.g);
}
const COLS=22,ROWS=9,SMALL=.62,sizeOf=i=>i<4?3:i<20?2:1;
function pack(ids,cols,rows){
  const used=new Set(),out={};
  for(const id of ids){let best=null;for(let n=sizeOf(id);n>0&&!best;n--){for(let y=0;y+n<=rows;y++)for(let x=0;x+n<=cols;x++){let ok=true;for(let a=0;a<n&&ok;a++)for(let b=0;b<n;b++)if(used.has((x+b)+','+(y+a))){ok=false;break}if(!ok)continue;const dx=(x+n/2-cols/2)/cols,dy=(y+n/2-rows/2)/rows,d=dx*dx+dy*dy;if(!best||d<best.d-1e-9)best={x,y,n,d}}}
    if(!best)continue;for(let a=0;a<best.n;a++)for(let b=0;b<best.n;b++)used.add((best.x+b)+','+(best.y+a));out[id]=best}
  return out;
}
function setupWall(){
  const L=favourites(),wall=$('#wall');if(!L.length){wall.remove();return}
  const ids=L.map((_,i)=>i),ALL=pack(ids,COLS,ROWS),count={};L.forEach(g=>count[g.mainType]=(count[g.mainType]||0)+1);
  const top=Object.entries(count).sort((a,b)=>b[1]-a[1]).slice(0,5).map(x=>x[0]),names=[...top,'其他'],TYPED={},labels=[];
  names.forEach((n,k)=>{const m=ids.filter(i=>n==='其他'?!top.includes(L[i].mainType):L[i].mainType===n);if(!m.length)return;const p=pack(m,11,6),v=m.filter(i=>p[i]).map(i=>p[i]),x0=Math.min(...v.map(a=>a.x)),x1=Math.max(...v.map(a=>a.x+a.n)),y0=Math.min(...v.map(a=>a.y)),y1=Math.max(...v.map(a=>a.y+a.n)),cx=(k%3)*COLS/3+COLS/6,t=Math.floor(k/3)*4.5+.7+(3.75-(y1-y0)*SMALL)/2;
    m.forEach(i=>{if(p[i])TYPED[i]={x:cx-(x1-x0)*SMALL/2+(p[i].x-x0)*SMALL,y:t+(p[i].y-y0)*SMALL,n:p[i].n}});labels.push('<div class="lab" style="left:'+k%3*33.33+'%;top:'+(t-.42)/ROWS*100+'%;width:33.3%"><b>'+esc(n)+'</b>&nbsp; '+m.length+' 款，'+fmt(m.reduce((s,i)=>s+(L[i].totalHours||0),0))+' 小时</div>')});
  const rnd=i=>{const v=Math.sin(i*127.1+933)*43758.5453;return v-Math.floor(v)};
  wall.innerHTML='<div id="labs" hidden>'+labels.join('')+'</div>'+L.map((g,i)=>'<a class="tile" href="'+link(g)+'" data-i="'+i+'" aria-label="'+esc(name(g))+'，'+score(g)+' 分" style="transition-delay:'+i*.008+'s;z-index:'+(200-i)+'">'+art(g,'','tall').replace('class="art "','class="art" style="animation-delay:-'+(rnd(i)*14).toFixed(1)+'s"')+'</a>').join('');
  $$('img',wall).forEach(i=>i.loading='eager');
  const tiles=$$('.tile',wall),total='最喜欢的 '+L.length+' 款，'+fmt(L.reduce((s,g)=>s+(g.totalHours||0),0))+' 小时';
  const place=mode=>{tiles.forEach((t,i)=>{let x,y,w,turn='none';if(mode==='circle'){const r=46*Math.sqrt((i+.6)/L.length),a=i*2.39996,R=66/36;w=[0,3.5,4.3,5][sizeOf(i)];x=50+r*Math.cos(a)/R-w/2;y=50+r*Math.sin(a)-w*4/3*R/2;turn='rotate('+(rnd(i)*16-8).toFixed(1)+'deg)'}else{const p=mode==='type'?TYPED[i]:ALL[i],k=mode==='type'?SMALL:1;if(!p){t.hidden=true;return}x=p.x/COLS*100;y=p.y/ROWS*100;w=p.n*k/COLS*100}t.hidden=false;t.style.left=x+'%';t.style.top=y+'%';t.style.width=w+'%';t.style.transform=turn});$('#labs').hidden=mode!=='type';$$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))};
  const key=new Date().toDateString();
  if(still()||store.get('wall')===key)place('all');else{store.set('wall',key);place('circle');setTimeout(()=>{if(wall.isConnected)place('all')},2600)}
  $$('[data-mode]').forEach(b=>b.onclick=()=>place(b.dataset.mode));
  const say=$('#wallText');say.textContent=total;tiles.forEach((t,i)=>{const s=()=>say.textContent=name(L[i])+'，'+score(L[i])+' 分'+(L[i].totalHours?'，'+fmt(L[i].totalHours)+' 小时':'');t.onmouseenter=s;t.onfocus=s;t.onmouseleave=()=>say.textContent=total});
}
const u=t=>'<span class="unit">'+t+'</span>';
function placePlanets(R){ // 从大到小，在画布里找离中心最近的空位
  const out=[];for(const r of R){let best=null;for(let x=r+4;x<=1196-r;x+=8)for(let y=r+4;y<=496-r;y+=8){if(out.some(o=>Math.hypot(o.x-x,o.y-y)<o.r+r+8))continue;const d=Math.hypot((x-600)/2.4,y-250);if(!best||d<best.d)best={x,y,r,d}}out.push(best||{x:-999,y:-999,r})}return out;
}
function pageMe(){
  if(!records().length)return showWelcome();
  const L=records(),hours=L.reduce((s,g)=>s+(g.totalHours||0),0),cups=profile.psnTrophies?.platinum??null,scored=L.filter(g=>score(g)!=null),avg=scored.reduce((s,g)=>s+score(g),0)/(scored.length||1);
  const T={};L.forEach(g=>{if(!g.mainType)return;const t=T[g.mainType]??={name:g.mainType,n:0,h:0,s:[],g:[]};t.n++;t.h+=g.totalHours||0;if(score(g)!=null){t.s.push(score(g));t.g.push(g)}});
  const types=Object.values(T).sort((a,b)=>b.h-a.h),top=types.filter(t=>t.n>=5)[0]||types[0],six=types.slice(0,6);
  const k=six.length?Math.min(170/Math.sqrt(six[0].h||1),1e9):1;let R=six.map(t=>Math.max(30,Math.sqrt(t.h)*k)),pos=placePlanets(R);while(pos.some(p=>p.x<0)&&R[0]>40){R=R.map(r=>r*.94);pos=placePlanets(R)}
  const C={};L.forEach(g=>(g.traits||[]).forEach(t=>C[t]=(C[t]||0)+1));let parts=Object.entries(C).sort((a,b)=>b[1]-a[1]);if(parts.length>8)parts=[...parts.slice(0,7),['其他',parts.slice(7).reduce((s,p)=>s+p[1],0)]];
  const Q={};L.forEach(g=>{const d=recordDay(g);if(!d)return;const q=Q[d.getFullYear()+'-'+Math.floor(d.getMonth()/3)]??={h:0,g:null};q.h+=g.totalHours||0;if(!q.g||(g.totalHours||0)>(q.g.totalHours||0))q.g=g});
  const Y=new Date().getFullYear(),y0=Y-3,quarters=[];for(let y=y0;y<=Y;y++)for(let i=0;i<4;i++)quarters.push({y,i,...(Q[y+'-'+i]||{h:0,g:null})});
  const before=L.filter(g=>recordDay(g)&&recordDay(g).getFullYear()<y0).reduce((s,g)=>s+(g.totalHours||0),0),yh=y=>quarters.filter(q=>q.y===y).reduce((s,q)=>s+q.h,0);
  const M=Array(12).fill(0);L.forEach(g=>{const d=recordDay(g);if(d&&d.getFullYear()===Y)M[d.getMonth()]+=g.totalHours||0});const mt=M.indexOf(Math.max(...M));
  const P={};L.forEach(g=>Object.entries(g.platformHours||{}).forEach(([p,h])=>{if(p!=='未填'&&h){const k=KNOWN.includes(p)?p:'其他';P[k]=(P[k]||0)+h}}));const pl=Object.entries(P).sort((a,b)=>b[1]-a[1]);
  const face=t=>{const b=t.g.sort((a,b)=>score(b)-score(a))[0];return '<b style="color:var(--ink);font-weight:600">'+esc(t.name)+'</b>，'+t.n+' 款'+(t.s.length?'，平均 '+(t.s.reduce((a,b)=>a+b,0)/t.s.length).toFixed(1)+' 分':'')+'。'+(b?'最高分是《'+esc(name(b))+'》，'+score(b)+' 分。':'')};
  const tw=1280/quarters.length,mx=Math.max(1,...quarters.map(q=>q.h)),pt=quarters.map((q,i)=>[(i+.5)*tw,440-q.h/mx*340]);let line='M0 '+pt[0][1]+' L'+pt[0].join(' ');for(let i=1;i<pt.length;i++){const[a,b]=pt[i-1],[x,y]=pt[i],m=(a+x)/2;line+=' C'+m+' '+b+' '+m+' '+y+' '+x+' '+y}line+=' L1280 '+pt.at(-1)[1];
  const cn='一二三四',qt=q=>q.y+' 年第'+cn[q.i]+'季度，'+fmt(q.h)+' 小时'+(q.g?'，玩得最久的是《'+name(q.g)+'》':''),peaks=[];quarters.map((q,i)=>({q,i})).filter(o=>o.q.g).sort((a,b)=>b.q.h-a.q.h).forEach(o=>{if(peaks.length<5&&peaks.every(p=>Math.abs(p.i-o.i)>=3))peaks.push(o)});const best=quarters.reduce((a,b)=>b.h>a.h?b:a);
  const bucket={};scored.forEach(g=>{const v=Math.max(70,Math.round(score(g)));bucket[v]=(bucket[v]||0)+1});const hi=Math.max(98,...Object.keys(bucket).map(Number)),tall=Math.max(1,...Object.values(bucket)),step=Math.min(15,430/tall),X=v=>v===70?34:88+(v-71)/(hi-71)*1090;
  const total=parts.reduce((s,p)=>s+p[1],0);let from=-Math.PI/2;const slices=parts.map(([n,c],i)=>{const to=from+c/total*Math.PI*2,A=a=>(Math.cos(a)*236).toFixed(1)+' '+(Math.sin(a)*236).toFixed(1),d='M0 0L'+A(from)+'A236 236 0 '+(to-from>Math.PI?1:0)+' 1 '+A(to)+'Z',mid=(from+to)/2,sh=c/total,fs=(sh>.25?40:sh>.1?23:17)*(window.UI_LANG==='en'?Math.min(1,9/tr(n).length+.1):1),far=sh>.25?130:sh>.1?160:184,o={n,c,d,fs,x:(Math.cos(mid)*far).toFixed(1),y:(Math.sin(mid)*far+fs*.35).toFixed(1),col:n==='其他'?PIECES[7]:PIECES[i]};from=to;return o});
  const K='stroke="#0b0f20" stroke-opacity=".3" fill="none"',pat=(i,w,h,b,t)=>'<pattern id="tx'+i+'" width="'+w+'" height="'+h+'" patternUnits="userSpaceOnUse"'+(t?' patternTransform="rotate('+t+')"':'')+'>'+b+'</pattern>';
  const KIND={'剧情':0,'射击':1,'开放世界':2,'动作':3,'回合制':4,'解谜':5,'潜行':6},texOf=(n,i)=>KIND[n]??(n==='其他'?7:[8,9,7,8][i%4]);
  const defs='<defs>'+pat(0,36,16,'<path d="M0 8Q9 1 18 8T36 8" '+K+' stroke-width="2.4"/>',-18)+pat(1,16,16,'<circle cx="4" cy="4" r="2.3" fill="#0b0f20" fill-opacity=".32"/><circle cx="12" cy="12" r="2.3" fill="#0b0f20" fill-opacity=".32"/>')+pat(2,44,22,'<path d="M0 22L11 8L20 17L31 3L44 22" '+K+' stroke-width="2.2"/>')+pat(3,14,14,'<path d="M3 0V14" '+K+' stroke-width="4"/>',38)+pat(4,22,22,'<path d="M0 0H11V11H0ZM11 11H22V22H11Z" fill="#0b0f20" fill-opacity=".2"/>',12)+pat(5,20,20,'<path d="M10 5V15M5 10H15" '+K+' stroke-width="2.2"/>')+pat(6,26,12,'<path d="M0 3H14M13 9H26" '+K+' stroke-width="2.2"/>')+pat(7,18,18,'<circle cx="9" cy="9" r="4" '+K+' stroke-width="1.8"/>')+pat(8,20,20,'<path d="M10 3L17 10L10 17L3 10Z" '+K+' stroke-width="1.8"/>')+pat(9,24,14,'<path d="M0 12L6 3L12 12L18 3L24 12" '+K+' stroke-width="2"/>')+'</defs>';
  const partText='<b style="color:var(--ink);font-weight:600">'+parts.filter(p=>p[0]!=='其他').slice(0,3).map(p=>esc(p[0])).join('、')+'</b>，看来你最爱这些。';
  const mode=(m,t,s,w)=>'<button class="btn" data-mode="'+m+'" aria-pressed="false"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+s+'"/></svg>'+t+'</button>';
  // 同一款游戏只算一次
const once=new Set(),price=new Map(L.map(g=>{const k=g.titleEn||g.title,v=once.has(k)?0:num(g.launchPrice);once.add(k);return[g,v]})),worth=[...price.values()].reduce((a,b)=>a+b,0),grow=growth(L,price,worth,hours);
  app.innerHTML='<section style="padding:48px var(--pad) 0;max-width:1600px;margin:0 auto"><h1 class="h" style="text-align:center">你看，就是这些汇成了我</h1><div class="wall" id="wall"></div><div class="between" style="margin-top:28px"><p id="wallText" role="status" style="font-size:19px;min-height:30px"></p><div class="tools modes">'+mode('circle','分散','M9 2.2v.01M14.2 4.6v.01M15.8 10v.01M12.6 14.8v.01M6.6 15.4v.01M2.6 11.4v.01M3.4 5.4v.01M9 9v.01',2.6)+mode('all','汇聚','M2.5 2.5h7v7h-7ZM12.5 2.5h3v3h-3ZM12.5 8.5h3v7h-3ZM2.5 12.5h7v3h-7Z',1.6)+mode('type','类型','M2.5 5.5a3 3 0 1 0 6 0a3 3 0 1 0-6 0M11 4.5a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0M7.5 12.8a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0-5.4 0',1.6)+'</div></div></section>'+
  '<section class="wrap mid worth"><div class="pair"><div><p class="soft">您的生涯游玩时间</p><div class="num"><span id="hourNum">'+fmt(hours)+'</span>'+u('小时')+'</div></div>'+(worth?'<div><p class="soft">您的生涯游戏价值达到</p><div class="num gold"><span id="worthNum">'+fmt(worth)+'</span>'+u('元')+'</div></div>':'')+'</div><p class="say">等于 <b>'+fmt(hours/24)+' 个昼夜</b>，走过 <b>'+L.length+' 个世界</b>，带回 '+(cups!=null?'<i>'+cups+' 座白金奖杯</i>和':'')+'无数难忘的瞬间。</p>'+(worth?grow.html:'')+'</section>'+
  (top?'<section class="wrap mid sec"><h2 class="h">你最喜欢'+(/^[A-Z]/i.test(top.name)?' ':'')+esc(top.name)+'</h2><div class="sky">'+six.map((t,i)=>{const p=pos[i],w=WORLD[i];return '<button class="planet" data-t="'+i+'" aria-pressed="'+(t===top)+'" style="left:'+(p.x-p.r)/12+'%;top:'+(p.y-p.r)/5+'%;width:'+p.r/6+'%;background:'+w[0]+'"><svg aria-hidden="true" viewBox="0 0 100 100"><path d="'+w[2]+'" fill="'+w[1]+'"/></svg><b style="font-size:'+p.r/1200*(window.UI_LANG==='en'?Math.min(40,250/tr(t.name).length):t.name.length>3?34:42)+'cqw">'+esc(t.name)+'</b><span style="font-size:max(10px,'+p.r/1200*24+'cqw);font-weight:700">'+fmt(t.h)+u('小时')+'</span></button>'}).join('')+'</div><p class="soft" id="typeText" role="status" style="margin-top:28px;min-height:60px;font-size:20px">'+face(top)+'</p></section>':'')+
  (parts.length?'<section class="wrap mid sec pie"><svg role="img" aria-label="要素饼图：'+esc(parts.map(p=>tr(p[0])+' '+p[1]+(window.UI_LANG==='en'?'':' 款')).join('，'))+'" viewBox="-250 -250 500 500">'+defs+slices.map((s,i)=>'<g data-s="'+i+'"><path d="'+s.d+'" fill="'+s.col+'" stroke="#070b18" stroke-width="4" stroke-linejoin="round"/><path d="'+s.d+'" fill="url(#tx'+texOf(s.n,i)+')"/></g>').join('')+slices.map(s=>'<text pointer-events="none" x="'+s.x+'" y="'+s.y+'" text-anchor="middle" font-size="'+s.fs+'" font-weight="700" fill="#0b0f20" stroke="'+s.col+'" stroke-width="'+(s.fs>30?14:8)+'" stroke-linejoin="round" paint-order="stroke">'+esc(s.n)+'</text>').join('')+'</svg><div><h2 class="h">让你着迷的要素</h2><p class="soft" id="partText" role="status" style="margin-top:24px;min-height:68px;font-size:24px;line-height:1.4">'+partText+'</p></div></section>':'')+
  '<section class="sec"><div class="wrap mid"><h2 class="h">这些年有好好打游戏吗？</h2><p class="soft" id="ridgeText" role="status" style="margin-top:16px;min-height:33px;font-size:22px">'+esc(qt(best))+'</p></div><div class="quiet" tabindex="0" role="region" aria-label="每个季度的时长起伏，可左右滚动"><div class="ridge"><svg aria-hidden="true" viewBox="0 0 1280 440"><path d="'+line+' V440H0Z" fill="#ff7a59"/><path d="'+line+'" fill="none" stroke="#ffd9c7" stroke-width="3" stroke-linejoin="round"/>'+peaks.map(({q,i})=>{const[x,y]=pt[i],e=i<2?'start':i>quarters.length-3?'end':'middle';return '<line x1="'+x+'" x2="'+x+'" y1="'+y+'" y2="'+(y-34)+'" stroke="#f6f1e7" stroke-width="1.5"/><circle cx="'+x+'" cy="'+(y-34)+'" r="4.5" fill="#f6f1e7"/><text x="'+(e==='end'?Math.min(1264,x+24):x)+'" y="'+(y-48)+'" text-anchor="'+e+'" font-size="17" font-weight="600" fill="#f6f1e7">'+esc(name(q.g))+'</text>'}).join('')+'<circle id="ridgeDot" r="9" fill="#f5c451" stroke="#070b18" stroke-width="3" visibility="hidden"/></svg><div class="hits" style="grid-template-columns:repeat('+quarters.length+',1fr)">'+quarters.map((q,i)=>'<button data-q="'+i+'" aria-label="'+esc(qt(q))+'"></button>').join('')+'</div></div><div class="years" style="grid-template-columns:repeat(4,1fr)">'+[0,1,2,3].map(i=>'<div>'+(y0+i)+'<b>'+fmt(yh(y0+i))+'<span class="unit" style="font-size:.36em">小时</span></b></div>').join('')+'</div></div>'+(before?'<p class="wrap mid soft" style="margin-top:20px;font-size:15px">'+y0+' 年以前，还有 '+fmt(before)+' 小时。</p>':'')+'</section>'+
  '<section class="wrap mid sec"><div class="between" style="align-items:baseline"><h2 class="h">'+Y+' 年的每个月</h2>'+(M[mt]?'<p style="font-size:22px;color:var(--gold)">'+(mt+1)+' 月最投入</p>':'')+'</div><div class="moons">'+M.map((h,i)=>{const d=h?Math.max(6,Math.sqrt(h/(M[mt]||1))*88):0;return '<div class="'+(i===mt&&h?'top':'')+'"><i><span style="width:'+d+'px;height:'+d+'px"></span></i><b>'+fmt(h)+u('小时')+'</b><small>'+(i+1)+' 月</small></div>'}).join('')+'</div></section>'+
  '<section class="wrap mid sec"><h2 class="h">最爱的平台</h2><div style="margin-top:28px">'+pl.map(([p,h],i)=>{const q=Math.sqrt(h/pl[0][1]);return '<div class="plat"><b style="font-size:clamp('+Math.max(17,q*38)+'px,'+(q*7).toFixed(2)+'vw,'+Math.max(20,q*96)+'px);color:'+['#f6f1e7','#c9cee0','#a5acc6','#8f97b3'][Math.min(i,3)]+'">'+esc(pf(p))+'</b><span>'+fmt(h)+u('小时')+'</span></div>'}).join('')+'</div></section>'+
  '<section class="wrap mid sec" style="padding-bottom:120px"><div class="between" style="align-items:baseline"><h2 class="h">分数分布</h2><p class="soft" style="font-size:22px">一颗星是一款游戏，平均 '+avg.toFixed(1)+' 分</p></div><svg role="img" aria-label="'+scored.length+' 款打过分的游戏的分数分布" viewBox="0 0 1200 500" style="display:block;width:100%;margin-top:24px">'+Object.entries(bucket).flatMap(([v,c])=>Array.from({length:c},(_,i)=>'<circle cx="'+X(+v).toFixed(1)+'" cy="'+(452-i*step).toFixed(1)+'" r="'+Math.min(6.4,step*.44).toFixed(1)+'" fill="'+tone(+v===70?70:+v)+'"/>')).join('')+[70,75,80,85,90,95,hi].filter((v,i,a)=>a.indexOf(v)===i).map(v=>'<text x="'+(v===70?44:X(v))+'" y="490" text-anchor="middle" font-size="20" fill="#b9bfd6">'+(v===70?'≤ 70':v)+'</text>').join('')+'</svg></section>';
  setupWall();if(worth)grow.run();
  $$('.planet').forEach(b=>b.onclick=()=>{$$('.planet').forEach(x=>x.setAttribute('aria-pressed',x===b));$('#typeText').innerHTML=face(six[b.dataset.t])});
  $$('[data-s]').forEach(e=>{e.onmouseenter=()=>{const s=slices[e.dataset.s];$$('[data-s]').forEach(x=>x.style.opacity=x===e?1:.45);$('#partText').innerHTML='<b style="color:var(--ink);font-weight:600">'+esc(s.n)+'</b>，出现在 '+s.c+' 款游戏里。'};e.onmouseleave=()=>{$$('[data-s]').forEach(x=>x.style.opacity=1);$('#partText').innerHTML=partText}});
  const dot=$('#ridgeDot');$$('[data-q]').forEach(b=>{const i=+b.dataset.q,on=()=>{dot.setAttribute('cx',pt[i][0]);dot.setAttribute('cy',pt[i][1]);dot.setAttribute('visibility','visible');$('#ridgeText').textContent=qt(quarters[i])},off=()=>{dot.setAttribute('visibility','hidden');$('#ridgeText').textContent=qt(best)};b.onmouseenter=b.onfocus=on;b.onmouseleave=b.onblur=off});
}

/* 生涯时间轴：滚到这里时，价值线从左往右长，时长和价值两个数字一起涨 */
const GROW_FROM=2023;
function growth(list,price,total,hours){
  const now=Date.now(),dated=list.filter(g=>recordDay(g)).map(g=>({t:Math.min(now,+recordDay(g)),g})).sort((a,b)=>a.t-b.t);
  if(dated.length<2)return{html:'',run(){}};
  // 从 GROW_FROM 年画起；更早的和没有日期的，一开始就算在里面，这样终点和总数一致
  const y0=Math.min(new Date().getFullYear(),Math.max(GROW_FROM,new Date(dated[0].t).getFullYear())),t0=+new Date(y0,0,1),span=now-t0,late=dated.filter(x=>x.t>=t0);
  let sum=total-late.reduce((a,x)=>a+price.get(x.g),0),hrs=hours-late.reduce((a,x)=>a+(x.g.totalHours||0),0);const P=[{x:0,v:sum,h:hrs,g:null}];
  late.forEach(x=>{sum+=price.get(x.g);hrs+=x.g.totalHours||0;P.push({x:(x.t-t0)/span,v:sum,h:hrs,g:x.g})});P.push({x:1,v:sum,h:hrs,g:P.at(-1).g});
  const X=p=>(p.x*1000).toFixed(1),Y=p=>(300-p.v/total*284).toFixed(1),line='M'+P.map(p=>X(p)+' '+Y(p)).join('L'),years=[];for(let y=y0;y<=new Date().getFullYear();y++)years.push([y,(+new Date(y,0,1)-t0)/span]);
  const at=x=>{let lo=0,hi=P.length-1;while(lo<hi){const m=(lo+hi+1)>>1;P[m].x<=x?lo=m:hi=m-1}return P[lo]},mid=(x,k='v')=>{const p=at(x),q=P[P.indexOf(p)+1];return q&&q.x>p.x?p[k]+(q[k]-p[k])*(x-p.x)/(q.x-p.x):p[k]};
  const say='从 '+y0+' 年，一点点攒到今天。';
  const html='<div class="grow" id="grow"><svg aria-hidden="true" viewBox="0 0 1000 300" preserveAspectRatio="none"><defs><linearGradient id="gg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f5c451" stop-opacity=".38"/><stop offset="1" stop-color="#f5c451" stop-opacity="0"/></linearGradient><clipPath id="gc"><rect id="gr" x="0" y="-20" width="1000" height="340"/></clipPath></defs>'+years.map(([,x])=>'<line x1="'+x*1000+'" x2="'+x*1000+'" y1="0" y2="300" stroke="#262e4f" vector-effect="non-scaling-stroke"/>').join('')+'<g clip-path="url(#gc)"><path d="'+line+'V300H0Z" fill="url(#gg)"/><path d="'+line+'" fill="none" stroke="#f5c451" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></g></svg><i id="gd"></i></div><div class="grow-y">'+years.map(([y,x])=>'<span style="left:'+(x*100).toFixed(2)+'%">'+y+'</span>').join('')+'</div><p class="soft" id="growText" role="status">'+say+'</p>';
  function run(){
    const box=$('#grow'),n=$('#worthNum'),hn=$('#hourNum'),dot=$('#gd'),rect=$('#gr');let raf=0;
    const show=x=>{const v=mid(x);n.textContent=fmt(v);hn.textContent=fmt(mid(x,'h'));rect.setAttribute('width',x*1000);dot.style.left=x*100+'%';dot.style.top=(300-v/total*284)/3+'%'};
    // 数字从小涨到大时先占好位置，旁边的内容不会跟着晃
    const lock=on=>[n,hn].forEach(e=>e.style.cssText=on?'display:inline-block;min-width:'+e.offsetWidth+'px':'');
    const rest=()=>{lock(false);show(1);n.textContent=fmt(total);hn.textContent=fmt(hours)};
    if(matchMedia('(prefers-reduced-motion:reduce)').matches||!window.IntersectionObserver)rest();
    else{lock(true);show(0);const io=new IntersectionObserver(e=>{if(!e[0].isIntersecting)return;io.disconnect();const s=performance.now(),D=4500,step=t=>{if(!box.isConnected)return;const k=Math.min(1,Math.max(0,(t-s)/D)),e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;k<1?(show(e),raf=requestAnimationFrame(step)):(rest(),raf=0)};raf=requestAnimationFrame(step)},{threshold:.35});io.observe(box)}
    // 滑过时停在那一天，看当时攒到多少
    box.onpointermove=e=>{if(raf){cancelAnimationFrame(raf);raf=0}const b=box.getBoundingClientRect(),x=Math.min(1,Math.max(0,(e.clientX-b.left)/b.width)),p=at(x),d=new Date(t0+x*span);if(!n.style.minWidth)lock(true);show(x);n.textContent=fmt(p.v);hn.textContent=fmt(p.h);dot.style.top=(300-mid(x)/total*284)/3+'%';$('#growText').textContent=d.getFullYear()+' 年 '+(d.getMonth()+1)+' 月'+(p.g?'，最近一款是《'+name(p.g)+'》':'')+'。'};
    box.onpointerleave=()=>{rest();$('#growText').textContent=say};
  }
  return{html,run};
}

// ⌘K：在旅途页直接跳到搜索框
document.addEventListener('keydown',e=>{const q=$('#jq');if(q&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();q.scrollIntoView({block:'center'});q.focus({preventScroll:true});q.select()}});

/* 路由 */
const seen={};let here=null;
function route(){
  if(here!==null)seen[here]=scrollY;const h=location.hash||'#/',m=h.match(/^#\/game\/(.+)$/);here=h;
  const page=m?(byId[decodeURIComponent(m[1])]?.status==='计划游玩'?'future':'past'):h.startsWith('#/journey')?'past':h.startsWith('#/me')?'me':'future';
  $('#nav').classList.toggle('over',!!m||page==='future');$$('[data-page]').forEach(a=>a.dataset.page===page?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  // 在游戏详情页点编辑，直接编辑这个游戏；其他页面进编辑模式首页。应用菜单的 ⌘2 不带编号，靠 fromGame 认出来
  const gid=m&&byId[decodeURIComponent(m[1])]?decodeURIComponent(m[1]):'';$('#edit').href='/edit.html'+(gid?'?id='+encodeURIComponent(gid):'');
  try{gid?sessionStorage.setItem('fromGame',gid):sessionStorage.removeItem('fromGame')}catch{}
  if(m)pageGame(decodeURIComponent(m[1]));else if(page==='past')pageJourney();else if(page==='me')pageMe();else pageFuture();
  document.title=(m&&byId[decodeURIComponent(m[1])]?name(byId[decodeURIComponent(m[1])]):tr({future:'远方',past:'旅途',me:'我'}[page]))+' · '+window.BRAND;scrollTo(0,m?0:seen[h]||0);
}
async function refresh(){settings=await api('/api/settings')}
async function load(){
  [games,profile,conflicts]=await Promise.all([api('/api/games'),api('/api/profile'),api('/api/conflicts')]);await refresh();byId=Object.fromEntries(games.map(g=>[g.id,g]));
  const done=records().length,todo=games.filter(g=>g.status==='待整理').length,p=done/(done+todo||1),t='编辑，已整理 '+Math.round(p*100)+'%'+(conflicts.length?'，有 '+conflicts.length+' 条冲突':'');
  $('#editArc').setAttribute('stroke-dasharray',(p*125.7).toFixed(1)+' 125.7');$('#editDot').toggleAttribute('hidden',!conflicts.length);$('#edit').title=t;$('#edit').setAttribute('aria-label',t);
}
history.scrollRestoration='manual';addEventListener('hashchange',route);
load().then(route).catch(e=>{app.innerHTML='<p class="loading">打不开数据：'+esc(e.message)+'<br>请确认「启动游戏画廊」的终端窗口还开着。</p>'});
