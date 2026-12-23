/* 添加游戏：远方页和编辑模式共用 */
(()=>{
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const P={Playstation:'PlayStation'},ALL=['Playstation','Nintendo','Steam','Xbox'];
async function call(path,body){const r=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Gallery-Request':'1'},body:JSON.stringify(body)});const v=await r.json().catch(()=>({error:'后台没有响应'}));if(!r.ok)throw new Error(v.error||'请求失败');return v}
window.openAdd=(done,first='')=>{
  const d=document.createElement('dialog');d.className='addbox';document.body.append(d);
  let q=first,items=null,cur=null,plat='',busy=false,msg='',manual=false,when='someday';
  const today=new Date().toLocaleDateString('sv');
  const place=()=>manual?{ready:'随时可以出发',next:'明年，日期待定',someday:'还在画饼'}[when]:cur.date&&cur.date>today?'接下来这一年':cur.released?'随时可以出发':cur.year&&cur.year<=new Date().getFullYear()+1?'明年，日期待定':'还在画饼';
  const zh=t=>{const[y,m,x]=t.split('-');return y+'年'+ +m+'月'+ +x+'日'};
  const draw=()=>{
    d.innerHTML='<div class="hd"><h2>添加游戏</h2><button class="x" data-a="close">关闭</button></div><form><input type="search" aria-label="游戏名" placeholder="中文名或英文名，会联网搜索" value="'+e(q)+'"><button class="go2"'+(busy?' disabled':'')+'>'+(busy?'搜索中…':'搜索')+'</button></form><p class="s" role="status">'+e(msg)+'</p>'+
    (items||[]).map((x,i)=>'<button class="hit" data-i="'+i+'" aria-pressed="'+(cur===x)+'">'+(x.coverTall?'<img alt="" src="'+e(x.coverTall)+'">':'<i></i>')+'<span><b>'+e(x.titleZh||x.titleEn)+'</b><small>'+e([x.titleZh&&x.titleEn,x.mainType,x.date?zh(x.date):x.released?(x.year?x.year+' 年':'已发售'):'日期未公布'].filter(Boolean).join('，'))+'</small></span>'+(x.have?'<em>已经在库里</em>':'')+'</button>').join('')+
    (items&&q.trim()&&!manual?'<button class="x" data-a="manual" style="color:#ffb09c">都不是，只用「'+e(q.trim())+'」这个名字添加</button>':'')+
    (cur||manual?'<div class="pick"><p class="s">想在哪个平台玩</p><div class="ops2">'+(manual||!cur.platforms.length?ALL:cur.platforms).map(p=>'<button data-p="'+p+'" aria-pressed="'+(plat===p)+'">'+(P[p]||p)+'</button>').join('')+'</div>'+(manual?'<p class="s">现在的情况</p><div class="ops2">'+[['ready','已经发售'],['next','明年能玩'],['someday','还没消息']].map(([k,t])=>'<button data-w="'+k+'" aria-pressed="'+(when===k)+'">'+t+'</button>').join('')+'</div>':'')+'<div class="ft"><p>添加后会出现在<b>「'+place()+'」</b></p><button class="go2" data-a="add"'+(busy?' disabled':'')+'>添加</button></div></div>':'');
    d.querySelector('form').onsubmit=async v=>{v.preventDefault();q=d.querySelector('input').value;if(!q.trim())return;busy=true;cur=null;manual=false;msg='';draw();try{const r=await call('/api/search?q='+encodeURIComponent(q.trim()));items=r.items;msg=items.length?'网上找到 '+items.length+' 个结果，点选你要的那个':'没有搜到。换成英文名试试，或者先只存名字。';if(!r.igdb)msg='还没有配置 IGDB，只能先存名字。'}catch(x){items=[];msg=x.message}busy=false;draw()};
    d.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{const x=items[b.dataset.i];if(x.have){msg='《'+x.have.title+'》已经在库里了，状态是「'+x.have.status+'」。';draw();return}cur=x;manual=false;msg='';plat=x.platforms.length===1?x.platforms[0]:x.platforms.includes(plat)?plat:'';draw()});
    d.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{plat=plat===b.dataset.p?'':b.dataset.p;draw()});
    d.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{when=b.dataset.w;draw()});
    d.querySelectorAll('[data-a]').forEach(b=>b.onclick=async()=>{const a=b.dataset.a;if(a==='close')return d.close();if(a==='manual'){manual=true;cur=null;draw();return}
      const n=q.trim(),cjk=/[\u4e00-\u9fff]/.test(n),l=place(),release=l==='随时可以出发'?'已发售':l==='还在画饼'?'仅画饼':'明年能玩';
      const g=manual?{titleZh:cjk?n:'',titleEn:cjk?'':n}:{titleZh:cur.titleZh||(cjk?n:''),titleEn:cur.titleEn,coverTall:cur.coverTall,coverWide:cur.coverWide,cover:cur.coverWide||cur.coverTall,mainType:cur.mainType,traits:cur.traits,igdbId:cur.igdbId,metadataSteamId:cur.metadataSteamId,releaseDate:cur.date&&cur.date>today?zh(cur.date):''};
      busy=true;draw();try{const r=await call('/api/edit',{action:'create',game:{...g,platforms:plat?[plat]:[],status:'计划游玩',release}});d.close();done&&done(r)}catch(x){busy=false;msg=x.message;draw()}});
  };
  d.addEventListener('close',()=>d.remove());draw();d.showModal();d.querySelector('input').focus();if(first)d.querySelector('form').requestSubmit();
};
})();
