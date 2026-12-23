const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number.parseFloat(v)||0,cjk=s=>/[\u4e00-\u9fff]/.test(s||'');
const PF={Playstation:'PlayStation'},pf=p=>PF[p]||(['Nintendo','Steam','Xbox','未填'].includes(p)?p:'其他'),img=u=>/^(https:\/\/|\/covers\/)/.test(u||'')?u:'';
const DOT={'待整理':'#a1a1a8','已通关':'#0071e3','白金':'#6b4fc8','仅体验':'#c98a00','游玩中':'#1c8a5a','计划游玩':'#3d4258'},LABEL={'已通关':'通关','待整理':'待整理'},KEYS=['已通关','白金','仅体验','游玩中'];
let games=[],by={},excluded=[],conflicts=[],types={main:[],traits:[]},settings={},tab='pending',group='all',cur=null,sel=new Set(),last=null,picks={},rows=[],opened=false;
const oldViews=()=>{try{return JSON.parse(localStorage.getItem('views')||'[]')}catch{return[]}},views=()=>settings.views||oldViews();
async function saveViews(v){settings.views=v;try{await api('/api/views',{views:v});try{localStorage.removeItem('views')}catch{}}catch(e){toast(e.message)}}
async function api(path,body){const r=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Gallery-Request':'1'},body:JSON.stringify(body)});const v=await r.json().catch(()=>({error:'后台程序还是旧版，请重新双击「启动游戏画廊」。'}));if(!r.ok)throw new Error(v.error||'请求失败');return v}
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),3000)}
async function load(){[games,excluded,conflicts,types,settings]=await Promise.all(['games','excluded','conflicts','types','settings'].map(x=>api('/api/'+x)));if((settings.lang||window.UI_LANG)==='en')games.forEach(g=>g.title=g.titleEn||g.title);by=Object.fromEntries(games.map(g=>[g.id,g]));if(settings.views===null&&oldViews().length)await saveViews(oldViews());for(const i of[...sel])if(!by[i]&&!excluded.some(e=>e.id===i))sel.delete(i)}
async function run(body,after){const y=$('#main').scrollTop;try{const r=await api('/api/edit',body);await load();if(after)after(r);draw();$('#main').scrollTop=y;toast(r.label);return r}catch(e){toast(e.message);draw();$('#main').scrollTop=y}}
async function undo(){try{const r=await api('/api/undo',{});await load();draw();toast(r.label)}catch(e){toast(e.message)}}
const name=g=>g.title,score=g=>g.score===''||g.score==null?null:num(g.score);
// 缺哪些资料：[名字, 是否缺, 右侧对应的位置]
const NEEDS=[['平台',g=>!g.platforms?.length,'[data-ap]'],['时长',g=>!g.totalHours,'[data-h],[data-ap]'],['日期',g=>!played(g),'[data-k=playedDate]'],['主类型',g=>!g.mainType,'[data-mt]'],['首发价',g=>g.launchPrice==null,'[data-k=launchPrice]'],['封面',g=>!g.coverTall&&!g.cover,'#cv']];
const needs=g=>g.status==='待整理'||g.status==='计划游玩'?[]:NEEDS.filter(n=>n[1](g)),lacks=g=>needs(g).length>0;
const unrated=g=>score(g)==null&&g.status!=='待整理'&&g.status!=='计划游玩',todo=g=>g.status==='待整理'||unrated(g);
const TABS={pending:['待整理',todo],past:['旅途',g=>g.status!=='待整理'&&g.status!=='计划游玩'],future:['远方',g=>g.status==='计划游玩'],all:['全部游戏',g=>!todo(g)]};
const GROUPS=[['all','全部',()=>true],['score','玩过，还没打分',unrated],['short','没归类，不到 30 分钟',g=>!unrated(g)&&g.totalHours<.5],['long','没归类，30 分钟以上',g=>!unrated(g)&&g.totalHours>=.5]];
const played=g=>(g.playedDate||'').replace(/-/g,'/')||(g.lastPlayed||'').slice(0,10).replace(/-/g,'/');
function pool(){
  if(tab==='lack')return games.filter(lacks);if(tab==='names')return games.filter(g=>g.nameCheck);
  if(tab.startsWith('v:')){const v=views()[+tab.slice(2)];return v?games.filter(g=>(!v.type||g.mainType===v.type)&&(!v.trait||(g.traits||[]).includes(v.trait))&&(!v.status||g.status===v.status)&&(!v.min||(score(g)??-1)>=v.min)):[]}
  return games.filter(TABS[tab]?TABS[tab][1]:()=>false);
}
function visible(){let l=pool();if(tab==='pending')l=l.filter(GROUPS.find(x=>x[0]===group)[2]);if(tab==='lack'&&group!=='all')l=l.filter(g=>needs(g).some(n=>n[0]===group));const q=$('#q').value.trim().toLowerCase();if(q)l=l.filter(g=>[g.title,g.titleEn,g.titleZh,...(g.aliases||[])].join(' ').toLowerCase().includes(q));return order(l)}
// 点表头排序：再点一次反过来；没填的永远排最后。每个标签记住自己的排序。
const day=v=>{const m=String(v||'').match(/\d+/g);return m?m.slice(0,3).map((n,i)=>n.padStart(i?2:4,'0')).join('')+(m.length<3?'99':''):null};
const COLS={name:[g=>g.title,1],status:[g=>['游玩中','白金','已通关','仅体验','计划游玩','待整理'].indexOf(g.status),1],type:[g=>g.mainType||null,1],score:[score,-1],hours:[g=>g.totalHours||null,-1],date:[g=>day(tab==='future'?g.releaseDate:played(g)),-1]};
const sorts={},sortOf=()=>sorts[tab]||(tab==='future'?{k:'date',d:1}:{k:'date',d:-1});
function order(l){const{k,d}=sortOf(),f=COLS[k][0];return l.map(g=>[f(g),g]).sort(([a,x],[b,y])=>a==null||b==null?(a==null)-(b==null)||x.title.localeCompare(y.title,'zh'):(typeof a==='number'?a-b:a.localeCompare(b,'zh'))*d||x.title.localeCompare(y.title,'zh')).map(x=>x[1])}
const head=(k,t,c,w)=>{const s=sortOf(),on=s.k===k;return '<th scope="col" class="'+c+'"'+(w?' style="width:'+w+'"':'')+' aria-sort="'+(on?(s.d>0?'ascending':'descending'):'none')+'"><button data-sort="'+k+'" title="'+(on?(s.d>0?'现在是升序，点一下改成降序':'现在是降序，点一下改成升序'):'按'+t+'排序')+'">'+t+'<svg aria-hidden="true" width="8" height="12" viewBox="0 0 8 12"><path d="M4 .8L7.2 4.8H.8Z"/><path d="M4 11.2L.8 7.2H7.2Z"/></svg></button></th>'};

function drawTabs(){
  const b=(id,t,n,c='')=>'<button class="'+c+'" data-tab="'+id+'" aria-pressed="'+(tab===id)+'"><span>'+esc(t)+'</span><span>'+(n??'')+'</span></button>',nc=games.filter(g=>g.nameCheck).length;
  $('#tabs').innerHTML=(conflicts.length?b('conflict','冲突',conflicts.length,'warn'):'')+Object.entries(TABS).map(([k,v])=>b(k,v[0],games.filter(v[1]).length)).join('')+b('deleted','已删除',excluded.length)+'<h2>待补充</h2>'+b('lack','缺资料',games.filter(lacks).length)+(nc?b('names','中文名待核对',nc):'')+'<h2>保存的筛选</h2>'+views().map((v,i)=>b('v:'+i,v.name,'')).join('')+b('newview','＋ 新筛选')+'<h2>设置</h2>'+b('types','类型和要素')+b('backup','备份与恢复')+b('settings','同步与语言');
  $$('[data-tab]').forEach(x=>x.onclick=()=>{tab=x.dataset.tab;sel.clear();last=null;group='all';$('#q').value='';cur=null;draw();$('#main').scrollTop=0});
  $('#undo').disabled=!settings.undo;$('#undo').title=settings.undo?'撤销：'+settings.undo:'';
}
function draw(){
  drawTabs();const side=$('#side');side.hidden=['conflict','deleted','types','settings','backup','newview'].includes(tab);
  if(tab==='conflict')return drawConflicts();if(tab==='deleted')return drawDeleted();if(tab==='types')return drawTypes();if(tab==='settings')return drawSettings();if(tab==='backup')return drawBackup();if(tab==='newview')return drawView();
  rows=visible();if(!rows.some(g=>g.id===cur))cur=rows[0]?.id||null;drawRows();drawSide();
}
function drawRows(){
  const n=sel.size,title=tab==='lack'?'缺资料':tab==='names'?'中文名待核对':tab.startsWith('v:')?views()[+tab.slice(2)]?.name:TABS[tab][0],all=rows.length&&rows.every(g=>sel.has(g.id));
  $('#main').innerHTML='<div class="bar"><h1>'+esc(title)+'</h1><span class="soft">'+rows.length+' 个</span>'+(n?'<div class="r"><b>已选 '+n+' 个</b>'+KEYS.map(s=>'<button data-bulk="'+s+'">'+(LABEL[s]||s)+'</button>').join('')+'<select id="bulkType" aria-label="批量设主类型" style="width:auto"><option value="">设主类型…</option>'+types.main.map(t=>'<option>'+esc(t)+'</option>').join('')+'</select>'+(n>1?'<button id="bulkMerge">合并</button>':'')+'<button class="red" id="bulkDel">删除</button></div>':tab==='pending'?'<span class="r soft">选中一个后，按 1 到 4 归类，按 Delete 删除</span>':tab.startsWith('v:')?'<div class="r"><button id="dropView">删除这个筛选</button></div>':'')+'</div>'+(tab==='pending'?'<div class="pills">'+GROUPS.map(([k,t,f])=>'<button data-g="'+k+'" aria-pressed="'+(group===k)+'">'+t+'，'+pool().filter(f).length+' 个</button>').join('')+'</div>':tab==='lack'?'<div class="pills">'+[['all','全部',pool().length],...NEEDS.map(n=>[n[0],'缺'+n[0],pool().filter(n[1]).length])].filter(x=>x[2]||x[0]===group).map(([k,t,c])=>'<button data-g="'+k+'" aria-pressed="'+(group===k)+'">'+t+'，'+c+' 个</button>').join('')+'</div>':'')+
  (rows.length?'<table><thead><tr><th scope="col" style="width:44px"><input type="checkbox" id="all" aria-label="全选"'+(all?' checked':'')+'></th>'+head('name','游戏','',tab==='lack'?'24%':'31%')+head('status','状态','','92px')+(tab==='lack'?'<th scope="col">缺什么</th>':head('type','主类型和要素','',''))+head('score','评分','n','68px')+head('hours','时长','n','84px')+head('date',tab==='future'?'发售日期':'最近游玩','n','124px')+'</tr></thead><tbody>'+rows.map(g=>'<tr data-id="'+esc(g.id)+'" class="'+(g.id===cur?'cur':sel.has(g.id)?'sel':'')+'"><td><input type="checkbox" aria-label="选择 '+esc(g.title)+'"'+(sel.has(g.id)?' checked':'')+'></td><th scope="row" title="'+esc(g.title)+'">'+esc(g.title)+'</th><td><span class="dot" style="background:'+DOT[g.status]+'"></span>'+(LABEL[g.status]||g.status)+'</td><td>'+(tab==='lack'?needs(g).map(n=>'<span class="miss">'+n[0]+'</span>').join(''):'<b style="font-weight:600">'+esc(g.mainType||'未分类')+'</b> <span class="soft">'+esc((g.traits||[]).join('、'))+'</span>')+'</td><td class="n">'+(score(g)??'–')+'</td><td class="n">'+(g.totalHours?g.totalHours+' h':'–')+'</td><td class="n soft">'+esc(tab==='future'?(g.releaseDate||g.release||'–'):played(g)||'–')+'</td></tr>').join('')+'</tbody></table>':'<p class="empty">'+($('#q').value?'没有找到，换个名字试试。':tab==='pending'?'都整理完了。':tab==='lack'?'资料都齐了。':'这里是空的。')+'</p>');
  $$('[data-sort]').forEach(b=>b.onclick=()=>{const s=sortOf(),k=b.dataset.sort;sorts[tab]={k,d:s.k===k?-s.d:COLS[k][1]*(tab==='future'&&k==='date'?-1:1)};last=null;rows=visible();drawRows();$('[data-sort='+k+']').focus()});
  $$('[data-g]').forEach(b=>b.onclick=()=>{group=b.dataset.g;sel.clear();cur=null;draw()});
  const a=$('#all');if(a)a.onchange=()=>{rows.forEach(g=>a.checked?sel.add(g.id):sel.delete(g.id));drawRows()};
  const tb=$('tbody');if(tb)tb.onclick=e=>{const tr=e.target.closest('tr'),id=tr.dataset.id;if(e.target.type==='checkbox'){const i=rows.findIndex(g=>g.id===id);if(e.shiftKey&&last!=null){const[x,y]=[Math.min(i,last),Math.max(i,last)];for(let k=x;k<=y;k++)e.target.checked?sel.add(rows[k].id):sel.delete(rows[k].id)}else e.target.checked?sel.add(id):sel.delete(id);last=i;keep(drawRows);return}focusRow(id)};
  const ids=()=>[...sel];
  $$('[data-bulk]').forEach(b=>b.onclick=()=>run({action:'save',ids:ids(),set:{status:b.dataset.bulk}},()=>sel.clear()));
  const bt=$('#bulkType');if(bt)bt.onchange=()=>bt.value&&run({action:'save',ids:ids(),set:{mainType:bt.value}},()=>sel.clear());
  const bd=$('#bulkDel');if(bd)bd.onclick=()=>run({action:'delete',ids:ids()},()=>sel.clear());
  const bm=$('#bulkMerge');if(bm)bm.onclick=()=>{const l=ids().map(i=>by[i]).sort((x,y)=>(score(y)??-1)-(score(x)??-1)||y.totalHours-x.totalHours);if(confirm('把 '+l.length+' 个合并成《'+l[0].title+'》？评分用这一个的，时长按平台合并，评价都保留。'))run({action:'merge',target:l[0].id,ids:l.map(g=>g.id)},()=>{sel.clear();cur=l[0].id})};
  const dv=$('#dropView');if(dv)dv.onclick=()=>{const v=views();v.splice(+tab.slice(2),1);saveViews(v);tab='all';draw()};
}
const keep=f=>{const y=$('#main').scrollTop;f();$('#main').scrollTop=y};
function focusRow(id){cur=id;$$('tbody tr').forEach(t=>{t.className=t.dataset.id===cur?'cur':sel.has(t.dataset.id)?'sel':''});$('tbody tr.cur')?.scrollIntoView({block:'nearest'});drawSide()}
function step(d){const i=rows.findIndex(g=>g.id===cur),n=rows[Math.min(rows.length-1,Math.max(0,i+d))];if(n)focusRow(n.id)}

/* 右侧：单个游戏，改完一项就保存 */
function drawSide(){
  const s=$('#side'),g=by[cur];if(!g){s.innerHTML='<p class="empty">选一个游戏来编辑。</p>';return}
  const set=(v,after)=>run({action:'save',id:g.id,set:v},after),next=()=>{const i=rows.findIndex(x=>x.id===g.id);return rows[i+1]?.id||rows[i-1]?.id};
  const hours={...Object.fromEntries((g.platforms||[]).map(p=>[p,0])),...g.platformHours},tall=img(g.coverTall||g.cover),wide=[g.wideManual&&g.coverWide,g.metadataSteamId&&'https://cdn.cloudflare.steamstatic.com/steam/apps/'+g.metadataSteamId+'/library_hero.jpg',g.coverWide,g.cover].map(u=>img(u||'')).filter(Boolean),plan=g.status==='计划游玩',need=needs(g);
  s.innerHTML='<div class="who"><button class="cv" id="cv" aria-label="换卡片封面"'+(tall?' style="background-image:url(&quot;'+esc(tall)+'&quot;)"':'')+'><span>换卡片封面</span></button><div><h2>'+esc(g.title)+'</h2><p class="soft">'+esc((g.platforms||[]).map(pf).join('、')||'平台未填')+(g.totalHours?'，共 '+g.totalHours+' 小时':'')+'</p><p style="margin-top:6px"><a href="/#/game/'+encodeURIComponent(g.id)+'">查看展示页</a></p></div></div><button class="cw" id="cw" aria-label="换展示页大图"'+(wide.length?' style="background-image:'+wide.map(u=>'url(&quot;'+esc(u)+'&quot;)').join(',')+'"':'')+'><span>换展示页大图</span></button>'+
  (g.nameCheck?'<div class="hint">中文名没有把握'+(g.nameCheck!=='?'?'，可能是「'+esc(g.nameCheck)+'」。':'，请在下面填写，或者确认保留英文。')+'<div class="ops" style="margin-top:8px">'+(g.nameCheck!=='?'?'<button id="nmYes">用这个</button>':'')+'<button id="nmNo">保留英文</button></div></div>':'')+
  (need.length?'<div class="hint">还缺 '+need.length+' 项，点一下跳到要填的地方<div class="ops" style="margin-top:8px">'+need.map(n=>'<button data-need="'+n[0]+'">'+n[0]+'</button>').join('')+'</div></div>':'')+
  '<section><h3>状态</h3><div class="ops">'+KEYS.map((k,i)=>'<button class="on" data-st="'+k+'" aria-pressed="'+(g.status===k)+'">'+(LABEL[k]||k)+' <kbd>'+(i+1)+'</kbd></button>').join('')+['计划游玩','待整理'].map(k=>'<button class="on" data-st="'+k+'" aria-pressed="'+(g.status===k)+'">'+k+'</button>').join('')+'</div></section>'+
  '<section><h3>主类型，选一个</h3><div class="ops">'+types.main.map(t=>'<button class="on" data-mt="'+esc(t)+'" aria-pressed="'+(g.mainType===t)+'">'+esc(t)+'</button>').join('')+'</div></section>'+
  '<section><h3>要素，选 2 到 4 个（已选 '+(g.traits||[]).length+' 个）</h3><div class="ops">'+types.traits.map(t=>'<button class="on opt" data-tr="'+esc(t)+'" aria-pressed="'+(g.traits||[]).includes(t)+'">'+esc(t)+'</button>').join('')+'</div></section>'+
  '<section><div class="two"><label class="f"><span>评分</span><input type="number" min="0" max="100" data-k="score" value="'+esc(g.score)+'"></label>'+(plan?'<label class="f"><span>发售日期</span><input type="text" data-k="releaseDate" placeholder="2027年1月14日" value="'+esc(g.releaseDate)+'">'+(g.igdbDate&&g.igdbDate!==((g.releaseDate||'').match(/\d+/g)||[]).map(n=>n.padStart(2,'0')).join('-')?'<small class="soft">IGDB 写的是 '+g.igdbDate.replace(/-/g,'/')+'</small>':'')+'</label><label class="f"><span>没有日期时放在</span><select data-k="release">'+[['已发售','随时可以出发'],['明年能玩','明年，日期待定'],['仅画饼','还在画饼']].map(([v,t])=>'<option value="'+v+'"'+(g.release===v?' selected':'')+'>'+t+'</option>').join('')+'</select></label>':'<label class="f"><span>游玩日期</span><input type="text" data-k="playedDate" placeholder="2026/12/22" value="'+esc(g.playedDate)+'"></label><label class="f"><span>首发价（元）</span><input type="number" min="0" step="1" data-k="launchPrice" value="'+(g.launchPrice??'')+'">'+(g.launchPriceFrom?'<small class="soft">'+(g.launchPriceFrom.usd?'$'+g.launchPriceFrom.usd+'，'+g.launchPriceFrom.year+' 年汇率':'免费游戏')+'</small>':'')+'</label>')+'</div></section>'+
  '<section><h3>各平台时长，自动相加</h3>'+Object.entries(hours).map(([p,h])=>'<div class="hr"><span>'+esc(pf(p))+'</span><input type="number" min="0" step="0.5" aria-label="'+esc(pf(p))+' 时长" data-h="'+esc(p)+'" value="'+(h||'')+'"><span style="flex:none" class="soft">小时</span><button class="txt" data-dp="'+esc(p)+'" aria-label="移除 '+esc(pf(p))+'">✕</button></div>').join('')+'<div class="ops">'+['Playstation','Nintendo','Steam','Xbox','其他'].filter(p=>!(p in hours)).map(p=>'<button class="opt" data-ap="'+p+'">＋ '+pf(p)+'</button>').join('')+'</div></section>'+
  '<section><label class="f"><span>我的评价</span><textarea rows="5" data-k="review">'+esc(g.review)+'</textarea></label><label class="f"><span>中文名</span><input type="text" data-k="titleZh" value="'+esc(g.titleZh)+'"></label><label class="f"><span>英文名</span><input type="text" data-k="titleEn" value="'+esc(g.titleEn)+'"></label></section>'+
  '<section class="ops"><button id="mergeOne">合并到另一个游戏…</button><button class="red" id="del">删除</button></section>';
  const spot=n=>$(n[2].split(',')[0],s)||$(n[2].split(',').at(-1),s);
  need.forEach(n=>{const e=spot(n);(e?.closest('.f')||e?.closest('section')||e)?.classList.add('need')});
  $$('[data-need]',s).forEach(b=>b.onclick=()=>{const e=spot(NEEDS.find(n=>n[0]===b.dataset.need));e.scrollIntoView({block:'center',behavior:'smooth'});e.focus({preventScroll:true})});
  $$('[data-st]',s).forEach(b=>b.onclick=()=>classify(b.dataset.st));
  $$('[data-mt]',s).forEach(b=>b.onclick=()=>keepSide(()=>set({mainType:b.dataset.mt})));
  $$('[data-tr]',s).forEach(b=>b.onclick=()=>{const t=b.dataset.tr,l=g.traits||[];if(!l.includes(t)&&l.length>=4)return toast('最多 4 个要素，请先取消一个');keepSide(()=>set({traits:l.includes(t)?l.filter(x=>x!==t):[...l,t]}))});
  $$('[data-k]',s).forEach(i=>i.onchange=()=>{const k=i.dataset.k,v=i.value;if((k==='playedDate'||k==='releaseDate')&&v&&!/\d{4}\D+\d{1,2}/.test(v))return toast('日期写成 2026/12/22 这样');if(k==='score'&&v&&tab==='pending'&&unrated(g)){const nx=next();return run({action:'save',id:g.id,set:{score:v}},()=>{cur=nx||null}).then(()=>{$('#side').scrollTop=0;if(group==='score')$('[data-k=score]')?.focus()})}keepSide(()=>set({[k]:v}))});
  // 手填时长：平台记录更长时以平台记录为准
  $$('[data-h]',s).forEach(i=>i.onchange=()=>{const p=i.dataset.h,rec=Object.values(g.records||{}).filter(r=>r.platform===p).reduce((a,r)=>a+(r.minutes||0)/60,0);if(num(i.value)<rec-.05)toast(pf(p)+' 已记录 '+rec.toFixed(1)+' 小时，会按较大的算');keepSide(()=>set({manualHours:{...(g.manualHours||{}),[p]:num(i.value)}}))});
  $$('[data-ap]',s).forEach(b=>b.onclick=()=>keepSide(()=>set({platforms:[...(g.platforms||[]),b.dataset.ap]})));
  $$('[data-dp]',s).forEach(b=>b.onclick=()=>{const p=b.dataset.dp;if(Object.values(g.records||{}).some(r=>r.platform===p))return toast('这个平台有同步来的记录，不能移除');const h={...(g.manualHours||{})};delete h[p];keepSide(()=>set({platforms:(g.platforms||[]).filter(x=>x!==p),manualHours:h}))});
  $('#del').onclick=remove;$('#cv').onclick=()=>pickCover(g);$('#cw').onclick=()=>pickCover(g,true);$('#mergeOne').onclick=()=>pickMerge(g);
  const y=$('#nmYes'),n=$('#nmNo');if(y)y.onclick=()=>{const k=next();set({titleZh:g.nameCheck},()=>{if(tab==='names')cur=k})};if(n)n.onclick=()=>{const k=next();set({titleEn:g.titleEn||g.title},()=>{if(tab==='names')cur=k})};
}
async function keepSide(f){const y=$('#side').scrollTop;await f();$('#side').scrollTop=y}
const nextId=()=>{const i=rows.findIndex(x=>x.id===cur);return rows[i+1]?.id||rows[i-1]?.id||null};
function classify(st){const g=by[cur];if(!g)return;const n=nextId(),move=tab==='pending'&&st!=='待整理';run({action:'save',id:g.id,set:{status:st}},()=>{if(move){cur=n;$('#side').scrollTop=0}})}
function remove(){if(!cur)return;const n=nextId();run({action:'delete',ids:[cur]},()=>{cur=n})}
function dialog(html){const d=document.createElement('dialog');d.innerHTML=html;document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();return d}
async function pickCover(g,wide){
  const d=dialog('<div class="line" style="justify-content:space-between"><h2 style="font-size:18px">'+(wide?'换展示页大图':'换卡片封面')+'</h2><button data-x>关闭</button></div><p class="soft" style="margin-top:4px">'+(wide?'用在游戏展示页的顶部、「旅途中」和时间轴，横的图最合适。':'用在列表、封面墙和「远方」的海报，竖的图最合适。')+'</p><form class="line" style="margin-top:12px"><input type="search" placeholder="换个名字搜索" value="'+esc(g.titleEn||g.title)+'" style="flex:1;width:auto"><button>搜索</button><button type="button" id="up">上传图片</button><input type="file" accept="image/jpeg,image/png,image/webp" hidden></form><div class="pics'+(wide?' wide':'')+'"><p class="soft">正在找…</p></div>');
  $('[data-x]',d).onclick=()=>d.close();const file=$('input[type=file]',d),box=$('.pics',d);$('#up',d).onclick=()=>file.click();
  file.onchange=()=>{const f=file.files[0];if(!f)return;if(f.size>12e6)return toast('图片太大，请小于 12 MB');const r=new FileReader();r.onload=async()=>{try{await api('/api/cover',{id:g.id,data:r.result,kind:wide?'wide':'tall'});await load();d.close();draw();toast('封面已换')}catch(e){toast(e.message)}};r.readAsDataURL(f)};
  const find=async q=>{box.innerHTML='<p class="soft">正在找…</p>';try{const l=await api('/api/covers?id='+encodeURIComponent(g.id)+(wide?'&kind=wide':'')+(q?'&q='+encodeURIComponent(q):''));box.innerHTML=l.filter(o=>img(o.url)).map(o=>'<button data-u="'+esc(o.url)+'"><img alt="" src="'+esc(o.url)+'"><span>'+esc(o.label)+'</span></button>').join('')||'<p class="soft">没有找到，换个名字试试，或者上传一张。</p>';$$('img',box).forEach(i=>i.onerror=()=>i.parentElement.remove());$$('[data-u]',box).forEach(b=>b.onclick=()=>{d.close();run({action:'save',id:g.id,set:{[wide?'coverWide':'coverTall']:b.dataset.u}})})}catch(e){box.innerHTML='<p class="soft">'+esc(e.message)+'</p>'}};
  $('form',d).onsubmit=e=>{e.preventDefault();find($('input[type=search]',d).value.trim())};find('');
}
function pickMerge(g){
  const d=dialog('<div class="line" style="justify-content:space-between"><h2 style="font-size:18px">把《'+esc(g.title)+'》合并到</h2><button data-x>关闭</button></div><input type="search" placeholder="搜索游戏" style="margin-top:12px"><div id="mr" style="margin-top:10px"></div>');$('[data-x]',d).onclick=()=>d.close();const i=$('input',d);
  const f=()=>{const q=i.value.trim().toLowerCase();$('#mr',d).innerHTML=(q?games.filter(x=>x.id!==g.id&&[x.title,x.titleEn,...(x.aliases||[])].join(' ').toLowerCase().includes(q)).slice(0,12):[]).map(x=>'<button data-m="'+esc(x.id)+'" style="display:block;width:100%;margin-top:4px;text-align:left">'+esc(x.title)+' <span class="soft">'+(LABEL[x.status]||x.status)+(x.totalHours?'，'+x.totalHours+' 小时':'')+'</span></button>').join('');$$('[data-m]',d).forEach(b=>b.onclick=()=>{d.close();run({action:'merge',target:b.dataset.m,ids:[g.id]},()=>{cur=b.dataset.m})})};i.oninput=f;i.focus();
}

/* 冲突 */
function drawConflicts(){
  const uniq=a=>[...new Set(a)];
  const list=conflicts.map(c=>{
    const G=c.games.map(i=>by[i]).filter(Boolean);if(!G.length)return'';const dup=c.kind==='duplicate'||c.kind==='maybe',f=[],title=(G.find(g=>cjk(g.title))||G[0]).title;let why,go='保存';
    if(dup){const sc=uniq(G.map(g=>g.score).filter(v=>v!==''&&v!=null).map(String)),st=uniq(G.map(g=>g.status).filter(v=>v!=='待整理'));if(sc.length>1)f.push(['评分','score',sc.map(v=>[v,v])]);if(st.length>1)f.push(['状态','status',st.map(v=>[v,LABEL[v]||v])]);why=c.kind==='maybe'?'可能是同一个游戏的不同版本':G.length+' 条重复记录'+(sc.length>1&&st.length>1?'，评分和状态不一样':sc.length>1?'，评分不一样':st.length>1?'，状态不一样':'');go='合并'}
    else if(c.kind==='platform'){why='平台可能填错了';f.push(['平台','platform',uniq([c.suggest,...G[0].platforms]).map(v=>[v,pf(v)])])}
    else{why='还没发售，却已经玩了 '+G[0].totalHours+' 小时，可能是试玩版';f.push(['状态','status',[['计划游玩','保持计划游玩'],['游玩中','改为游玩中']]])}
    const P=picks[c.id]||{},lock=f.some(x=>!P[x[1]]);
    return '<section class="conf" data-c="'+esc(c.id)+'"><div><h2>'+esc(title)+'</h2><p class="why">'+why+'</p><ul>'+G.map(g=>'<li>'+esc(g.title)+(g.titleEn&&g.titleEn!==g.title?'（'+esc(g.titleEn)+'）':'')+'<span>：</span><span>'+[LABEL[g.status]||g.status,g.score&&g.score+' 分',g.totalHours&&g.totalHours+' 小时',(g.platforms||[]).map(pf).join('、')].filter(Boolean).join('，')+'</span></li>').join('')+'</ul></div><div>'+f.map(([t,k,o])=>'<div class="line"><span>'+t+'</span>'+o.map(([v,l])=>'<button class="on" data-pk="'+k+'" data-v="'+esc(v)+'" aria-pressed="'+(P[k]===v)+'">'+esc(l)+'</button>').join('')+'</div>').join('')+'<div class="line"><span></span><button class="pri" data-go'+(lock?' disabled':'')+'>'+go+'</button>'+(dup?'<button class="txt" data-no>'+(c.kind==='maybe'?'分开保留':'不是同一个游戏')+'</button>':'')+'</div>'+(dup?'<p class="soft" style="padding-left:50px">时长按平台合并，评价和笔记都保留。</p>':'')+'</div></section>'}).join('');
  $('#main').innerHTML='<div class="bar"><h1>冲突</h1><span class="soft">'+(conflicts.length?'还有 '+conflicts.length+' 条等你决定':'')+'</span></div>'+(list||'<p class="empty">冲突都解决了。</p>');
  $$('[data-c]').forEach(s=>{const c=conflicts.find(x=>x.id===s.dataset.c),G=c.games.map(i=>by[i]).filter(Boolean);
    $$('[data-pk]',s).forEach(b=>b.onclick=()=>{(picks[c.id]??={})[b.dataset.pk]=b.dataset.v;keep(drawConflicts)});
    $('[data-go]',s).onclick=()=>{const P=picks[c.id]||{};if(c.kind==='duplicate'||c.kind==='maybe'){const t=[...G].sort((a,b)=>(P.score?(String(b.score)===P.score)-(String(a.score)===P.score):0)||(b.status!=='待整理')-(a.status!=='待整理')||(score(b)??-1)-(score(a)??-1))[0];run({action:'merge',target:t.id,ids:c.games,set:P})}else if(c.kind==='platform'){const g=G[0],h=g.manualHours||{},tot=Object.values(h).reduce((a,b)=>a+b,0);run({action:'save',id:g.id,conflict:c.id,set:{platforms:[P.platform],...(tot?{manualHours:{[P.platform]:tot}}:{})}})}else run({action:'save',id:G[0].id,conflict:c.id,set:{status:P.status}})};
    const no=$('[data-no]',s);if(no)no.onclick=()=>run({action:'dismiss',conflict:c.id})});
}
function drawDeleted(){
  const q=$('#q').value.trim().toLowerCase(),l=excluded.filter(e=>!q||e.title.toLowerCase().includes(q)).slice().reverse();
  $('#main').innerHTML='<div class="bar"><h1>已删除</h1><span class="soft">以后同步都会跳过，随时可以恢复</span></div>'+(l.length?'<table><thead><tr><th scope="col">名字</th><th scope="col" style="width:120px">原因</th><th scope="col" style="width:120px">时间</th><th scope="col" style="width:90px"></th></tr></thead><tbody>'+l.map(e=>'<tr><th scope="row">'+esc(e.title)+'</th><td>'+esc(e.reason)+'</td><td class="soft">'+esc((e.at||'').slice(0,10))+'</td><td><button data-r="'+esc(e.id)+'">恢复</button></td></tr>').join('')+'</tbody></table>':'<p class="empty">还没有删除过游戏。</p>');
  $$('[data-r]').forEach(b=>b.onclick=()=>run({action:'restore',ids:[b.dataset.r]}));
}
function drawTypes(){
  const cnt=(k,t)=>games.filter(g=>k==='main'?g.mainType===t:(g.traits||[]).includes(t)).length;
  const part=(k,t,n)=>'<h2>'+t+'</h2><p class="soft">'+n+'</p>'+types[k].map(x=>'<div class="kv" data-k="'+k+'" data-t="'+esc(x)+'"><b>'+esc(x)+'</b><span class="soft">'+cnt(k,x)+' 个游戏</span><button data-re>改名或合并</button><button class="red" data-rm>删除</button></div>').join('')+'<form class="kv" data-new="'+k+'"><input type="text" placeholder="新增一个" aria-label="新增'+t+'"><button>新增</button></form>';
  $('#main').innerHTML='<div class="bar"><h1>类型和要素</h1></div><div class="sheet">'+part('main','主类型','每个游戏一个。改名后，所有用到它的游戏一起变。')+part('traits','要素','每个游戏最多四个。改成已有的名字，就是合并。')+'</div>';
  $$('.kv[data-t]').forEach(r=>{const kind=r.dataset.k,t=r.dataset.t;$('[data-re]',r).onclick=()=>{const v=prompt('把「'+t+'」改成（写已有的名字就是合并）',t);if(v?.trim()&&v.trim()!==t)run({action:'types',kind,from:t,to:v.trim()})};$('[data-rm]',r).onclick=()=>{const n=cnt(kind,t);if(!n||confirm(n+' 个游戏用到「'+t+'」，删除后它们会失去这个'+(kind==='main'?'主类型':'要素')+'。继续吗？'))run({action:'types',kind,from:t,to:''})}});
  $$('[data-new]').forEach(f=>f.onsubmit=e=>{e.preventDefault();const v=$('input',f).value.trim();if(v)run({action:'types',kind:f.dataset.new,to:v})});
}
function drawView(){
  const o=(l,t)=>'<option value="">'+t+'</option>'+l.map(x=>'<option>'+esc(x)+'</option>').join('');
  $('#main').innerHTML='<div class="bar"><h1>新筛选</h1></div><form class="sheet" style="max-width:420px"><label class="f"><span>名字</span><input type="text" id="vn" required placeholder="90 分以上的 JRPG"></label><label class="f"><span>主类型</span><select id="vt">'+o(types.main,'不限')+'</select></label><label class="f"><span>要素</span><select id="vr">'+o(types.traits,'不限')+'</select></label><label class="f"><span>状态</span><select id="vs">'+o([...KEYS,'计划游玩','待整理'],'不限')+'</select></label><label class="f"><span>最低评分</span><input type="number" min="0" max="100" id="vm"></label><p style="margin-top:16px"><button class="pri">保存筛选</button></p></form>';
  $('#main form').onsubmit=e=>{e.preventDefault();const v=views();v.push({name:$('#vn').value.trim(),type:$('#vt').value,trait:$('#vr').value,status:$('#vs').value,min:num($('#vm').value)});saveViews(v);tab='v:'+(v.length-1);draw()};
}

/* 同步与语言 */
const SRC={steam:['Steam','steamKey','Steam Web API Key','https://steamcommunity.com/dev/apikey','获取 Key'],psn:['PlayStation','psnNpsso','NPSSO 登录凭证','https://ca.account.sony.com/api/v1/ssocookie','登录后获取凭证'],igdb:['IGDB 封面和发售日期','igdbClient','Client ID','https://dev.twitch.tv/console/apps','打开 Twitch 控制台']};
const PICK=[['steam','Steam','游玩时长'],['psn','PlayStation','时长和奖杯'],['nintendo','Nintendo','游玩时长'],['covers','封面','补上缺的封面'],['releases','发售日期','更新还没玩的游戏']];
const syncKeys=()=>PICK.map(x=>x[0]).filter(k=>settings.connected[k]&&!(settings.syncOff||[]).includes(k));
function drawSettings(){
  const st=k=>{const s=settings.state[k];return s?.running?'同步中…':s?.ok===false?s.error:s?.ok?'这次更新 '+s.count+' 条':settings.lastSync?.[k]?'上次同步 '+settings.lastSync[k].slice(0,10):settings.connected[k]?'已连接':'未连接'};
  const row=(k,n,s,extra)=>{const[,key,ph,url,t]=SRC[k];return '<form class="kv" data-src><b>'+n+'<br><span class="soft" style="font-weight:400">'+esc(s)+'</span></b><input type="password" autocomplete="off" name="'+key+'" placeholder="'+ph+'">'+(extra||'')+'<button>保存</button><a href="'+url+'" target="_blank" rel="noopener">'+t+'</a></form>'};
  $('#main').innerHTML='<div class="bar"><h1>同步与语言</h1></div><div class="sheet"><h2>内容语言</h2><p class="soft">游戏名用哪种语言显示。没有对应译名时，显示原来的名字。</p><div class="ops" style="margin-top:8px">'+[['zh','中文优先'],['en','英文优先']].map(([v,t])=>'<button class="on" data-lang="'+v+'" aria-pressed="'+((settings.lang||window.UI_LANG)===v)+'">'+t+'</button>').join('')+'</div><h2>软件语言</h2><p class="soft">按钮、菜单和提示用哪种语言。</p><div class="ops" style="margin-top:8px" data-raw>'+[['zh','中文'],['en','English']].map(([v,t])=>'<button class="on" data-ui="'+v+'" lang="'+v+'" aria-pressed="'+(window.UI_LANG===v)+'">'+t+'</button>').join('')+'</div><h2>画廊名字</h2><form class="line" id="brandForm" style="margin-top:8px"><input type="text" id="brandName" aria-label="画廊名字" maxlength="40" value="'+esc(settings.brand||'')+'" style="width:220px"><button>保存</button><span class="soft">显示在左上角和标签页上</span></form><h2>平台</h2><p class="soft">凭证只存在这台电脑上。已连接的不用再填，留空就不会改。</p>'+row('steam','Steam',st('steam'),'<input type="text" inputmode="numeric" name="steamId" autocomplete="off" aria-label="17 位 Steam ID" placeholder="17 位 Steam ID" value="'+esc(settings.steamId||'')+'">')+row('psn','PlayStation',st('psn'))+'<div class="kv"><b>Nintendo<br><span class="soft" style="font-weight:400">'+esc(st('nintendo'))+'</span></b><button id="nsLogin">登录 Nintendo</button><input type="password" id="nsBack" autocomplete="off" placeholder="粘贴“选择此用户”的链接"><button id="nsGo">完成连接</button></div>'+row('igdb','IGDB',settings.igdbConfigured?'已配置。封面：'+st('covers'):'未配置','<input type="password" autocomplete="off" name="igdbSecret" placeholder="Client Secret">')+'<h2>点「立即同步」时更新哪些</h2><p class="soft">画廊「旅途」页和这里的同步按钮，都只更新打开的几项。</p>'+PICK.map(([k,n,t])=>'<label class="kv pick"><b>'+n+'<br><span class="soft" style="font-weight:400">'+(settings.connected[k]?t:k==='releases'?'先配置 IGDB':'还没连接')+'</span></b><input type="checkbox" role="switch" class="sw" data-pick="'+k+'"'+(settings.connected[k]?(settings.syncOff||[]).includes(k)?'':' checked':' disabled')+'></label>').join('')+'<div class="line" style="margin-top:14px"><button class="pri" id="syncAll">立即同步</button><span class="soft" id="pickText" role="status"></span></div><h2>自动同步</h2><div class="kv"><b>自动读取游玩记录<br><span class="soft" style="font-weight:400">每 '+settings.syncDays+' 天一次；封面和发售日期每天检查。不受上面的开关影响</span></b><label><input type="checkbox" id="auto"'+(settings.auto?' checked':'')+'> 打开</label></div></div>';
  const save=async v=>{try{await api('/api/settings',v);await load();draw();toast('已保存')}catch(e){toast(e.message)}};
  $$('[data-ui]').forEach(b=>b.onclick=async()=>{try{await api('/api/settings',{uiLang:b.dataset.ui});location.href='/edit.html?tab=settings'}catch(e){toast(e.message)}});
  $('#brandForm').onsubmit=async e=>{e.preventDefault();const v=$('#brandName').value.trim();if(!v)return toast('请输入名字');window.BRAND=v;await save({brand:v})};
  $$('[data-lang]').forEach(b=>b.onclick=()=>save({lang:b.dataset.lang}));$('#auto').onchange=e=>save({auto:e.target.checked});
  $$('[data-src]').forEach(f=>f.onsubmit=e=>{e.preventDefault();const v=Object.fromEntries([...new FormData(f)].map(([k,x])=>[k,x.trim()]).filter(x=>x[1]));Object.keys(v).length?save(v):toast('先填写内容再保存')});
  $('#nsLogin').onclick=async()=>{const app=/TGNOKApp/.test(navigator.userAgent),w=app?null:window.open('about:blank','_blank');try{const r=await api('/api/nintendo/login');if(app)location.href=r.url;else if(w){w.opener=null;w.location=r.url}else toast('请允许弹出窗口后重试')}catch(e){w?.close();toast(e.message)}};
  $('#nsGo').onclick=async()=>{try{await api('/api/nintendo/connect',{callback:$('#nsBack').value});await load();draw();toast('Nintendo 已连接')}catch(e){toast(e.message)}};
  const said=()=>{const k=syncKeys();$('#syncAll').disabled=!k.length;$('#pickText').textContent=k.length?'会更新：'+PICK.filter(x=>k.includes(x[0])).map(x=>x[1]).join('、'):'至少打开一项'};said();
  $$('[data-pick]').forEach(i=>i.onchange=async()=>{const was=settings.syncOff||[],k=i.dataset.pick;settings.syncOff=i.checked?was.filter(x=>x!==k):[...was,k];said();try{await api('/api/settings',{syncOff:settings.syncOff})}catch(e){settings.syncOff=was;i.checked=!i.checked;said();toast(e.message)}});
  $('#syncAll').onclick=async()=>{try{await api('/api/sync',{sources:syncKeys()});toast('开始同步');let n=0;const t=setInterval(async()=>{try{settings=await api('/api/settings');const run=Object.values(settings.state).some(s=>s.running);if(++n>1&&!run){clearInterval(t);await load();toast('同步完成')}if(tab==='settings'&&!$('#main input[type=password]:focus')&&![...$$('#main input[type=password]')].some(i=>i.value))draw()}catch{clearInterval(t)}},2000)}catch(e){toast(e.message)}};
}

/* 备份与恢复 */
function drawBackup(){
  $('#main').innerHTML='<div class="bar"><h1>备份与恢复</h1></div><div class="sheet"><div class="kv"><b>导出备份<br><span class="soft" style="font-weight:400">'+games.length+' 个游戏的评分、评价、笔记、时长和奖杯，已删除的游戏、类型、筛选，还有你上传的封面</span></b><a class="go" href="/api/export" download>导出备份</a></div><p class="soft" style="margin-top:8px">不含 Steam、PlayStation 等平台的登录凭证，所以可以放心存到网盘。换电脑后需要重新连接这些平台。</p><h2>从备份恢复</h2><div class="kv"><b>选择备份文件<br><span class="soft" style="font-weight:400">会用备份换掉现在的全部数据，换之前先自动存一份现在的</span></b><input type="file" id="bkFile" accept=".zip,application/zip" hidden><button id="bkPick">选择文件</button></div><div id="bkInfo"></div><h2>自动备份</h2><p class="soft">画廊打开时每天自动存一份，保留最近 30 天，在画廊文件夹的「backups」里。它和画廊在同一块硬盘上，所以偶尔也要导出一份，存到别处。</p></div>';
  const send=async(p,f)=>{const r=await fetch(p,{method:'POST',headers:{'Content-Type':'application/zip','X-Gallery-Request':'1'},body:f}),v=await r.json().catch(()=>({error:'没有读到结果，请重新打开画廊再试。'}));if(!r.ok)throw new Error(v.error);return v};
  $('#bkPick').onclick=()=>$('#bkFile').click();
  $('#bkFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const box=$('#bkInfo');try{
    const v=await send('/api/backup/check',f),t=new Date(v.at);
    box.innerHTML='<div class="kv"><b>'+(isNaN(t)?'':esc(t.toLocaleString('zh-CN',{dateStyle:'long',timeStyle:'short'}))+' 的备份')+'<br><span class="soft" style="font-weight:400">备份里有 '+v.games+' 个游戏，现在有 '+v.now+' 个</span></b><button id="bkNo">取消</button><button class="red" id="bkYes">用它换掉现在的数据</button></div>';
    $('#bkNo').onclick=()=>box.innerHTML='';
    $('#bkYes').onclick=async()=>{$('#bkYes').disabled=true;try{const r=await send('/api/backup/restore',f);sel.clear();cur=null;await load();draw();toast(r.label)}catch(x){toast(x.message);$('#bkYes').disabled=false}};
  }catch(x){box.innerHTML='';toast(x.message)}};
}

$('#q').oninput=()=>{if(['conflict','types','settings','backup','newview'].includes(tab)){tab='all';sel.clear()}const q=$('#q').value;draw();if($('#q').value!==q)$('#q').value=q};
$('#undo').onclick=undo;
$('#addBtn').onclick=()=>openAdd(async r=>{await load();$('#q').value='';sel.clear();tab='future';cur=r.id;draw();toast(r.label)});
addEventListener('keydown',e=>{
  if($('dialog[open]'))return;const typing=/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)&&e.target.type!=='checkbox',m=e.metaKey||e.ctrlKey;
  if(m&&e.key.toLowerCase()==='k'){e.preventDefault();$('#q').focus();$('#q').select();return}
  if(e.key==='Escape'&&typing){e.target.blur();return}
  if(typing)return;
  if(m&&e.key.toLowerCase()==='z'&&!e.shiftKey){e.preventDefault();undo();return}
  if(m||e.altKey)return;
  if(e.key.toLowerCase()==='e'){location.href=$('#done').href;return}
  if($('#side').hidden)return;
  if(/^[1-4]$/.test(e.key)){e.preventDefault();sel.size?run({action:'save',ids:[...sel],set:{status:KEYS[e.key-1]}},()=>sel.clear()):classify(KEYS[e.key-1])}
  else if(e.key==='ArrowDown'||e.key==='j'){e.preventDefault();step(1)}else if(e.key==='ArrowUp'||e.key==='k'){e.preventDefault();step(-1)}
  else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();sel.size?run({action:'delete',ids:[...sel]},()=>sel.clear()):remove()}
});
load().then(()=>{let id=new URLSearchParams(location.search).get('id');try{const f=sessionStorage.getItem('fromGame');sessionStorage.removeItem('fromGame');if(!id&&f&&by[f]){id=f;history.replaceState(null,'','?id='+encodeURIComponent(f))}}catch{}if(id&&by[id]){tab=by[id].status==='待整理'?'pending':by[id].status==='计划游玩'?'future':'past';cur=id;$('#done').href='/#/game/'+encodeURIComponent(id)}else tab=new URLSearchParams(location.search).get('tab')==='settings'?'settings':conflicts.length?'conflict':'pending';draw();if(id)$('tr.cur')?.scrollIntoView({block:'center'})}).catch(e=>{$('#main').innerHTML='<p class="empty">'+esc(e.message)+'</p>'});
