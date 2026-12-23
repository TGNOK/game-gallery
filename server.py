from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlencode, urlparse, parse_qs
import base64, hashlib, io, json, mimetypes, secrets, shutil, subprocess, threading, time, re, unicodedata, uuid, sys, webbrowser, os, zipfile
from datetime import datetime, timedelta, timezone

ROOT=Path(__file__).resolve().parent
DATA=ROOT/'data'
DB=DATA/'games.json'
APP=DATA/'app.json'                # 软件设置：语言、画廊名字、Steam ID
CREDS=DATA/'credentials.json'
EXCLUDED=DATA/'excluded.json'      # 已删除和不收录的条目，同步时跳过
CONFLICTS=DATA/'conflicts.json'    # 等用户决定的冲突
PROFILE=DATA/'profile.json'        # 账号级数据，如 PSN 奖杯总数
TYPES=DATA/'types.json'            # 可用的主类型和要素
VIEWS=DATA/'views.json'            # 编辑模式里保存的筛选
COVERS=DATA/'covers'               # 自己上传的封面
RUNTIME=DATA/'runtime.json'        # 上次同步和备份的时间
BACKUPS=ROOT/'backups'/'每日'
SYNC_DAYS=30
# 平台会当成游戏上报的应用和工具
APPS={'bilibili','spotify','primevideo','youtube','netflix','sharefactorystudio','sharefactory','twitch','disney','appletv','crunchyroll','plex','rpgmakerxp','rpgmakermz','rpgmakermv','godotengine','wallpaperengine','losslessscaling','steamvr','obsstudio','blender','aseprite'}
LOCK=threading.RLock()
SYNC_LOCK=threading.Lock()
PORT=int(os.environ.get('GALLERY_PORT') or 8765)
CURL=shutil.which('curl') or '/usr/bin/curl'
WIN=os.name=='nt'
HIDE={'creationflags':0x08000000} if WIN else {}   # Windows 上不弹出黑色命令行窗口
# Windows 的注册表可能把 .js 记成纯文本，浏览器会拒绝运行，所以写死
for ext,kind in (('.js','text/javascript'),('.css','text/css'),('.png','image/png'),('.webp','image/webp')): mimetypes.add_type(kind,ext)
BRAND='Game Gallery'
VERSION=str(int(Path(__file__).stat().st_mtime))   # 启动文件用它判断运行中的是不是旧版
state={}
pending={}
def now(): return datetime.now(timezone.utc).isoformat()
def read(path,default):
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else default
def write(path,value):
    temp=path.with_suffix('.tmp')
    DATA.mkdir(mode=0o700,exist_ok=True)
    temp.write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf-8')
    temp.chmod(0o600)
    for left in range(20,-1,-1):
        try: return temp.replace(path)
        except PermissionError:
            # Windows 上文件正被读取或被杀毒软件扫描时，稍等再换
            if not WIN or not left: raise
            time.sleep(.05)
def games(): return read(DB,[])
def number(v):
    try: return float(v or 0)
    except (TypeError,ValueError): return 0.0
def platform_hours(g):
    # 每个平台取“平台记录”和“手填”中较大的，再由调用方相加。
    result={}
    for x in g.get('records',{}).values(): result[x['platform']]=result.get(x['platform'],0)+(x.get('minutes') or 0)/60
    for name,h in (g.get('manualHours') or {}).items(): result[name]=max(result.get(name,0),number(h))
    return result
def touch(g):
    g['manualPlayed']=now()
    if g['status'] in ('计划游玩','待整理'): g['statusBefore']=g['status']; g['status']='游玩中'
def total_hours(g): return round(sum(platform_hours(g).values()),1)
def last_played(g): return max([x.get('lastPlayed') or '' for x in g.get('records',{}).values()]+[g.get('manualPlayed') or ''])
def first_played(g):
    dates=[x['firstPlayed'] for x in g.get('records',{}).values() if x.get('firstPlayed')]
    return min(dates) if dates else ''
def platinums(g): return sum(int((x.get('trophies') or {}).get('platinum') or 0) for x in g.get('records',{}).values())
def present(g): return {**g,'totalHours':total_hours(g),'platformHours':{k:round(v,1) for k,v in platform_hours(g).items()},'lastPlayed':last_played(g),'firstPlayed':first_played(g),'platinums':platinums(g)}
def config(): return read(CREDS,{})
def steam_id():
    v=read(APP,{}).get('steamId')
    if not v: raise ValueError('请先填写 Steam ID。')
    return v
def norm(v): return ''.join(c for c in unicodedata.normalize('NFKC',str(v)).casefold() if c.isalnum())
def request(url,headers=None,body=None,form=None,redirect=True):
    # Use the system TLS trust store. Secrets travel through stdin, not shell arguments.
    def q(s): return json.dumps(str(s),ensure_ascii=False)
    cfg=['url = '+q(url),'silent','show-error','max-time = 30','write-out = "\\n%{http_code}"']
    if redirect: cfg.append('location')
    for k,v in (headers or {}).items(): cfg.append('header = '+q(k+': '+v))
    if body is not None:
        cfg+=['header = "Content-Type: application/json"','data = '+q(json.dumps(body))]
    if form is not None:
        cfg+=['header = "Content-Type: application/x-www-form-urlencoded"','data = '+q(urlencode(form))]
    result=subprocess.run([CURL,'--config','-'],input='\n'.join(cfg).encode(),capture_output=True,timeout=35,**HIDE)
    if result.returncode: raise ValueError('网络请求失败，请确认网络连接。')
    raw,_,status=result.stdout.rpartition(b'\n')
    if not status.startswith(b'2'): raise ValueError('服务返回 HTTP '+status.decode(errors='replace')+'，请检查授权或稍后重试。')
    try: return json.loads(raw)
    except Exception: raise ValueError('服务未返回有效数据。')
def steam_cover(i): return f'https://cdn.cloudflare.steamstatic.com/steam/apps/{i}/header.jpg'
def steam(c):
    if not c.get('steamKey'): raise ValueError('请先配置 Steam Web API Key。')
    data=request('https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?'+urlencode({'key':c['steamKey'],'steamid':steam_id(),'include_appinfo':1,'include_played_free_games':1}))
    r=data.get('response',{})
    if 'games' not in r: raise ValueError('Steam 游戏详情不可见或接口返回空数据。请检查隐私设置。')
    known={k:x.get('firstPlayed') for g in games() for k,x in g.get('records',{}).items()}
    rows=[dict(key='steam:'+str(x['appid']),title=x.get('name',str(x['appid'])),platform='Steam',minutes=x.get('playtime_forever',0),lastPlayed=datetime.fromtimestamp(x['rtime_last_played'],timezone.utc).isoformat() if x.get('rtime_last_played') else '',cover=steam_cover(x['appid']),steamId=str(x['appid'])) for x in r['games']]
    for x in rows:
        x['firstPlayed']=known.get(x['key']) or (steam_first_played(c,x['steamId']) if x['minutes'] else '')
    return rows
def steam_first_played(c,appid):
    try: data=request('https://api.steampowered.com/ISteamUserStats/GetPlayerAchievements/v1/?'+urlencode({'key':c['steamKey'],'steamid':steam_id(),'appid':appid}))
    except ValueError: return ''
    times=[a['unlocktime'] for a in data.get('playerstats',{}).get('achievements',[]) if a.get('achieved') and a.get('unlocktime')]
    return datetime.fromtimestamp(min(times),timezone.utc).isoformat() if times else ''
SONY='https://ca.account.sony.com/api/authz/v3/oauth'
# Public mobile client identifier from psn-api's documented integration.
PSN_BASIC='Basic MDk1MTUxNTktNzIzNy00MzcwLTliNDAtMzgwNmU2N2MwODkxOnVjUGprYTV0bnRCMktxc1A='
def psn_auth(c):
    if c.get('psnRefresh'):
        try: token=request(SONY+'/token',{'Authorization':PSN_BASIC},form={'refresh_token':c['psnRefresh'],'grant_type':'refresh_token','token_format':'jwt','scope':'psn:mobile.v2.core psn:clientapp'})
        except ValueError: token=None
        if token and token.get('access_token'):
            c['psnRefresh']=token.get('refresh_token',c['psnRefresh']); write(CREDS,c); return token['access_token']
    if not c.get('psnNpsso'): raise ValueError('请先连接 PlayStation 登录授权。')
    params={'access_type':'offline','client_id':'09515159-7237-4370-9b40-3806e67c0891','redirect_uri':'com.scee.psxandroid.scecompcall://redirect','response_type':'code','scope':'psn:mobile.v2.core psn:clientapp'}
    url=SONY+'/authorize?'+urlencode(params)
    cfg='url = '+json.dumps(url)+'\nheader = '+json.dumps('Cookie: npsso='+c['psnNpsso'])+'\nsilent\nshow-error\nmax-time = 30\ndump-header = "-"\noutput = "'+('NUL' if WIN else '/dev/null')+'"'
    r=subprocess.run([CURL,'--config','-'],input=cfg.encode(),capture_output=True,timeout=35,**HIDE)
    match=re.search(r'^location:\s*(.*)$',r.stdout.decode(errors='replace'),re.I|re.M)
    code=parse_qs(urlparse(match.group(1).strip()).query).get('code',[''])[0] if match else ''
    if not code: raise ValueError('PSN 登录授权已失效，请重新获取 NPSSO。')
    token=request(SONY+'/token',{'Authorization':PSN_BASIC},form={'code':code,'redirect_uri':params['redirect_uri'],'grant_type':'authorization_code','token_format':'jwt'})
    if not token.get('access_token'): raise ValueError('PSN 未返回授权。')
    c['psnRefresh']=token.get('refresh_token',''); c.pop('psnNpsso',None); write(CREDS,c)
    return token['access_token']
def duration_mins(v):
    m=re.fullmatch(r'P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?',v or '')
    if not m: return None
    d,h,mi,s=[int(x or 0) for x in m.groups()]
    return d*1440+h*60+mi+s/60
def psn(c):
    token=psn_auth(c); headers={'Authorization':'Bearer '+token,'Accept-Language':'zh-CN'}
    root='https://m.np.playstation.com/api/gamelist/v2/users/me/titles'
    rows=[]; offset=0
    while True:
        d=request(root+'?'+urlencode({'limit':100,'offset':offset}),headers)
        if 'titles' not in d: raise ValueError('PSN 没有返回游玩记录。')
        for x in d['titles']:
            concept=x.get('concept') or {}; image=x.get('localizedImageUrl') or x.get('imageUrl') or ''
            images=(concept.get('media') or {}).get('images') or []
            banner=next((i.get('url') for i in images if 'BANNER' in i.get('type','')),None)
            rows.append(dict(key='psn:'+x['titleId'],title=x.get('localizedName') or x.get('name'),aliases=[x.get('name',''),concept.get('name','')],platform='Playstation',minutes=duration_mins(x.get('playDuration')),lastPlayed=x.get('lastPlayedDateTime',''),firstPlayed=x.get('firstPlayedDateTime',''),cover=banner or image,conceptId=concept.get('id')))
        offset+=len(d['titles'])
        if not d['titles'] or offset>=d.get('totalItemCount',offset): break
    # 奖杯是附加信息，取不到时保留游玩记录。按 titleId 查询，PS4 和 PS5 版各算各的。
    trophy='https://m.np.playstation.com/api/trophy/v1/users/me'
    old={k:x for g in games() for k,x in g.get('records',{}).items() if x.get('trophies')}
    for i in range(0,len(rows),5):
        chunk=rows[i:i+5]
        try: found=request(trophy+'/titles/trophyTitles?'+urlencode({'npTitleIds':','.join(x['key'][4:] for x in chunk)}),headers).get('titles',[])
        except ValueError: found=[]
        by={t.get('npTitleId'):(t.get('trophyTitles') or [None])[0] for t in found}
        for x in chunk:
            t=by.get(x['key'][4:])
            if t: x['trophies']=t.get('earnedTrophies',{}); x['trophyProgress']=t.get('progress'); x['trophySet']=t.get('npCommunicationId')
            elif x['key'] in old:
                for f in ('trophies','trophyProgress','trophySet'):
                    if f in old[x['key']]: x[f]=old[x['key']][f]
        time.sleep(.2)
    try:
        summary=request(trophy+'/trophySummary',headers)
        if summary.get('earnedTrophies'):
            with LOCK: write(PROFILE,{**read(PROFILE,{}),'psnTrophies':summary['earnedTrophies'],'psnLevel':summary.get('trophyLevel'),'at':now()})
    except ValueError: pass
    return rows
NID='5c38e31cd085304b'
NBASE='https://accounts.nintendo.com/connect/1.0.0/'
NUA='com.nintendo.znej/3.0.3 (iOS/26.0.1)'
def nintendo_login():
    verifier=secrets.token_urlsafe(32); state_val=secrets.token_urlsafe(36)
    challenge=base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')
    pending.update(verifier=verifier,state=state_val)
    return NBASE+'authorize?'+urlencode({'client_id':NID,'redirect_uri':'npf'+NID+'://auth','response_type':'session_token_code','scope':'openid user user.mii user.email user.links[].id','session_token_code_challenge':challenge,'session_token_code_challenge_method':'S256','state':state_val,'theme':'login_form'})
def nintendo_connect(callback,c):
    p=parse_qs(urlparse(callback).fragment)
    if not pending.get('verifier') or p.get('state',[''])[0]!=pending.get('state') or not p.get('session_token_code'): raise ValueError('登录链接无效或已过期，请重新开始连接。')
    t=request(NBASE+'api/session_token',{'User-Agent':NUA},form={'client_id':NID,'session_token_code':p['session_token_code'][0],'session_token_code_verifier':pending['verifier']})
    if not t.get('session_token'): raise ValueError('任天堂未返回授权。')
    pending.clear(); c['nintendoSession']=t['session_token']; write(CREDS,c)
def nintendo(c):
    if not c.get('nintendoSession'): raise ValueError('请先连接 Nintendo Account。')
    t=request(NBASE+'api/token',{'User-Agent':NUA},body={'client_id':NID,'session_token':c['nintendoSession'],'grant_type':'urn:ietf:params:oauth:grant-type:jwt-bearer-session-token'})
    if not t.get('access_token'): raise ValueError('Nintendo 登录授权失效。')
    def history(tok):
        return request('https://app-api.znej.nintendo.com/api/v2.0/users/me/play_histories',{'Authorization':'Bearer '+tok,'Gentry-Locale':'zh-TW','User-Agent':NUA})
    try: data=history(t['access_token'])
    except ValueError: data=history(t.get('id_token') or t['access_token'])
    if 'playHistories' not in data: raise ValueError('Nintendo 未返回游玩记录。')
    return [dict(key='ns:'+x['titleId']+':'+str(x.get('platform') or x.get('deviceType','')),title=x['titleName'],platform='Nintendo',device=x.get('platform') or x.get('deviceType'),minutes=x.get('totalPlayedMinutes'),lastPlayed=x.get('lastPlayedAt') or '',firstPlayed=x.get('firstPlayedAt') or '',cover=x.get('imageUrl','')) for x in data['playHistories']]
def auto_status(allgames):
    # 用户手动改过状态的不动；还在“冲突”里的等用户决定。
    waiting={i for c in read(CONFLICTS,[]) for i in c['games']}
    week=(datetime.now(timezone.utc)-timedelta(days=7)).isoformat()
    for g in allgames:
        if g['id'] in waiting or g.get('statusManual'): continue
        new=None; h=total_hours(g)
        if platinums(g): new='白金'
        elif g['status']=='计划游玩' and h>=1: new='游玩中'
        elif g['status']=='待整理' and h>=1 and last_played(g)>=week and not re.search(r'\b(demo|beta|trial)\b|体验版|试玩',g['title'],re.I): new='游玩中'
        if new and new!=g['status']: g['statusBefore']=g['status']; g['status']=new
def exclude(game_id,reason='已删除'):
    with LOCK:
        collection=games(); g=next((x for x in collection if x['id']==game_id),None)
        if not g: raise ValueError('没有找到这个游戏')
        listed=[e for e in read(EXCLUDED,[]) if e['id']!=game_id]
        listed.append({'id':g['id'],'title':g['title'],'reason':reason,'keys':list(g.get('records',{})),'at':now(),'game':g})
        write(EXCLUDED,listed); collection.remove(g); write(DB,collection)
        cs=[{**c,'games':[i for i in c['games'] if i!=game_id]} for c in read(CONFLICTS,[])]
        write(CONFLICTS,[c for c in cs if len(c['games'])>=(2 if c['kind'] in ('duplicate','maybe') else 1)])
def restore(game_id):
    with LOCK:
        listed=read(EXCLUDED,[]); e=next((x for x in listed if x['id']==game_id),None)
        if not e: raise ValueError('没有找到已删除的条目')
        collection=games(); collection.append(e['game']); write(DB,collection)
        write(EXCLUDED,[x for x in listed if x is not e])
def daily_backup():
    today=datetime.now().strftime('%Y-%m-%d'); folder=BACKUPS/today
    if folder.exists(): return
    folder.mkdir(parents=True); os.chmod(BACKUPS.parent,0o700)
    for f in (DB,EXCLUDED,CONFLICTS,PROFILE,TYPES,VIEWS,APP):
        if f.exists(): shutil.copy2(f,folder/f.name)
    for old in sorted(x for x in BACKUPS.iterdir() if re.fullmatch(r'\d{4}-\d\d-\d\d',x.name))[:-30]: shutil.rmtree(old,ignore_errors=True)
def merge(entries):
    with LOCK:
        allgames=games()
        skip={k for e in read(EXCLUDED,[]) for k in e.get('keys',[])}
        for x in entries:
            if x['key'] in skip or norm(x['title']) in APPS: continue
            key=x['key']; target=next((g for g in allgames if key in g.get('records',{})),None)
            if not target and x.get('steamId'):
                found=[g for g in allgames if g.get('metadataSteamId')==x['steamId']]
                if len(found)==1: target=found[0]
            if not target:
                names={norm(t) for t in [x['title']]+x.get('aliases',[]) if t}
                found=[g for g in allgames if names.intersection(norm(t) for t in [g['title']]+g.get('aliases',[]) if t)]
                if len(found)==1: target=found[0]
                elif len(found)>1:
                    chosen=[g for g in found if x['platform'] in g.get('platforms',[]) and g['status']!='计划游玩']
                    if len(chosen)==1: target=chosen[0]
            if not target:
                matching=[g for g in allgames if x.get('conceptId') and any(r.get('conceptId')==x['conceptId'] for r in g.get('records',{}).values())]
                if len(matching)==1: target=matching[0]
            if not target:
                target=dict(id=str(uuid.uuid4()),title=x['title'],status='待整理',release='已发售',platforms=[],score='',review='',genre='',hours='',playedDate='',releaseDate='',cover='',aliases=[],records={})
                allgames.append(target)
            target.setdefault('records',{})[key]=x
            target['platforms']=list(dict.fromkeys(target.get('platforms',[])+[x['platform']]))
            target['aliases']=list(dict.fromkeys(target.get('aliases',[])+[a for a in [x['title']]+x.get('aliases',[]) if a and a!=target['title']]))
            if not target.get('cover') and x.get('cover'): target['cover']=x['cover']
            if x.get('steamId'): target['metadataSteamId']=x['steamId']
        auto_status(allgames)
        write(DB,allgames)
def update_cover(game_id, image, *, steam_id=None, igdb_id=None, alias=None):
    with LOCK:
        current=games()
        item=next((i for i in current if i['id']==game_id),None)
        if not item or item.get('cover'): return False
        item['cover']=image
        if steam_id: item['metadataSteamId']=str(steam_id)
        if igdb_id: item['igdbId']=igdb_id
        if alias: item['aliases']=list(dict.fromkeys(item.get('aliases',[])+[alias]))
        write(DB,current)
        return True
def steam_search_cover(g):
    queries=list(dict.fromkeys([g['title']]+g.get('aliases',[])))
    names={norm(x) for x in queries}
    for query in queries:
        locale='schinese' if re.search(r'[\u4e00-\u9fff]',query) else 'english'
        result=request('https://store.steampowered.com/api/storesearch/?'+urlencode({'term':query,'l':locale,'cc':'ca'}))
        matches=[x for x in result.get('items',[]) if norm(x.get('name','')) in names and x.get('id')]
        if len(matches)==1:
            match=matches[0]
            return update_cover(g['id'],steam_cover(match['id']),steam_id=match['id'],alias=match['name'])
    return False
# IGDB 以英文名为主；这里补充中文条目对应的官方英文名（可附年份以区分重制版）。
IGDB_NAMES={
    '宝可梦：朱/紫':('Pokémon Scarlet',None),
    '宝可梦风波':('Pokémon Winds',None),
    '恶魔城：贝尔蒙特的诅咒':("Castlevania: Belmont's Curse",None),
    '塞尔达传说：时之笛重制版':('The Legend of Zelda: Ocarina of Time',2026),
    '最终幻想 Resonance':('Final Fantasy Resonance',None),
    '辐射5':('Fallout 5',None),
    '辐射：新拉斯维加斯 重制版':('Fallout: New Vegas Remastered',None),
    '皇牌空战8:希孚之翼':('Ace Combat 8: Wings of Theve',None),
}
def fold(v): return ''.join(c for c in unicodedata.normalize('NFKD',str(v)).casefold() if c.isalnum())
def igdb_queries(g):
    # 去掉维基百科式后缀，如 "(2020 video game)"，并把年份留作筛选条件。
    result=[IGDB_NAMES[g['title']]] if g['title'] in IGDB_NAMES else []
    for name in g.get('aliases',[])+[g['title']]:
        if not name: continue
        m=re.search(r'\s*\((?:(\d{4}) )?video game\)$',name)
        result.append((name[:m.start()],int(m.group(1)) if m.group(1) else None) if m else (name,None))
    return list(dict.fromkeys(result))
def igdb_art(x): return ((x.get('artworks') or [x.get('cover') or {}])[0] or {}).get('image_id')
def igdb_pick(candidates,query,year,names):
    # 主名称完全一致优先，其次才看别名；仍有歧义时宁可跳过，不猜。
    found=[x for x in candidates if fold(x.get('name',''))==fold(query)]
    if not found: found=[x for x in candidates if names.intersection(fold(a.get('name','')) for a in x.get('alternative_names',[]))]
    if year: found=[x for x in found if x.get('first_release_date') and datetime.fromtimestamp(x['first_release_date'],timezone.utc).year==year]
    for keep in (lambda x:not x.get('version_parent'),igdb_art):
        if len(found)>1: found=[x for x in found if keep(x)] or found
    return found[0] if len(found)==1 else None
def igdb_search(c,token,query):
    headers={'Client-ID':c['igdbClient'],'Authorization':'Bearer '+token,'Content-Type':'text/plain'}
    clause='search '+json.dumps(query,ensure_ascii=False)+'; fields name,cover.image_id,artworks.image_id,first_release_date,release_dates.human,release_dates.date,release_dates.platform,version_parent,alternative_names.name; limit 50;'
    cfg='url = "https://api.igdb.com/v4/games"\nsilent\nshow-error\nfail\nmax-time = 25\n'+'\n'.join('header = '+json.dumps(k+': '+v) for k,v in headers.items())+'\ndata = '+json.dumps(clause,ensure_ascii=False)
    try: return json.loads(subprocess.check_output([CURL,'--config','-'],input=cfg.encode(),stderr=subprocess.DEVNULL,timeout=30,**HIDE))
    finally: time.sleep(.28)
def igdb_cover(c,token,g):
    queries=igdb_queries(g); names={fold(q) for q,_ in queries}
    for query,year in queries:
        match=igdb_pick(igdb_search(c,token,query),query,year,names)
        art=igdb_art(match) if match else None
        if art: return update_cover(g['id'],'https://images.igdb.com/igdb/image/upload/t_720p/'+art+'.jpg',igdb_id=match['id'],alias=match['name'])
    return False
def cover_sync(c):
    token=None
    if c.get('igdbClient') and c.get('igdbSecret'):
        token=request('https://id.twitch.tv/oauth2/token',form={'client_id':c['igdbClient'],'client_secret':c['igdbSecret'],'grant_type':'client_credentials'})['access_token']
    updated=0
    for g in games():
        if g.get('cover'): continue
        try:
            if steam_search_cover(g):
                updated+=1
                continue
        except ValueError: pass
        if not token: continue
        try:
            if igdb_cover(c,token,g): updated+=1
        except Exception as e: print('[封面] IGDB 查询失败：'+g['title']+'（'+type(e).__name__+'）',flush=True)
    if token: updated+=art_sync(c,token)
    return updated
IGDB_PLATFORMS={'Playstation':(167,48),'Nintendo':(508,130),'Steam':(6,),'Xbox':(169,49)}
NOT_LAUNCH=re.compile('alpha|beta|early|advanced|cancel|offline|playtest|demo',re.I)
def exact_release(match,platforms):
    # 只认精确到日的正式发售日：不算测试、抢先体验；写了平台就只看这个平台，不拿别的平台凑数。
    def launch(d):
        st=d.get('status'); return not (isinstance(st,dict) and NOT_LAUNCH.search(st.get('name') or ''))
    dates=[d for d in match.get('release_dates',[]) if d.get('date') and launch(d) and re.fullmatch(r'[A-Z][a-z]{2} \d{1,2}, \d{4}',d.get('human') or '')]
    wanted={i for p in platforms for i in IGDB_PLATFORMS.get(p,())}
    pool=[d for d in dates if d.get('platform') in wanted] if wanted else dates
    return datetime.fromtimestamp(min(d['date'] for d in pool),timezone.utc) if pool else None
def parse_date(v):
    m=re.search(r'(\d{4})\D+(\d{1,2})\D+(\d{1,2})',str(v or ''))
    return m and '%04d-%02d-%02d'%tuple(map(int,m.groups()))
DEFAULT_TYPES={'main':['动作冒险','ARPG','JRPG','CRPG','魂类','恐怖','平台跳跃','解谜','策略','模拟','视觉小说','互动电影','类银河','Roguelike','竞速','格斗','多人竞技','网络游戏','派对'],
    'traits':['剧情','动作','射击','开放世界','解谜','回合制','战棋','潜行','多人合作','第一人称','对战','生存','建造','探索','恐怖','无双','弹幕','高难度','互动叙事','卡牌','音乐','类银河','Roguelike']}
def types():
    saved=read(TYPES,None)
    if saved: return saved
    used=games(); result={k:list(v) for k,v in DEFAULT_TYPES.items()}
    for g in used:
        if g.get('mainType') and g['mainType'] not in result['main']: result['main'].append(g['mainType'])
        for t in g.get('traits',[]):
            if t not in result['traits']: result['traits'].append(t)
    return result
UNDO=[]
EDITABLE={'titleZh','titleEn','status','release','releaseDate','platforms','score','review','mainType','traits','playedDate','manualHours','cover','coverTall','coverWide','aliases','launchPrice'}
def platform_name(v):
    # 只留四个具体平台，别的都归到“其他”。
    v=str(v).strip(); return v if v in ('Playstation','Nintendo','Steam','Xbox','未填') else '其他'
def apply_fields(g,values):
    for k,v in values.items():
        if k not in EDITABLE: continue
        if k=='traits': v=list(dict.fromkeys(str(x).strip() for x in v if str(x).strip()))[:4]
        elif k=='aliases': v=list(dict.fromkeys(str(x).strip() for x in v if str(x).strip()))
        elif k=='platforms': v=list(dict.fromkeys(platform_name(x) for x in v if str(x).strip()))
        elif k=='manualHours':
            hours={}
            for n,h in v.items():
                if number(h)>0: n=platform_name(n); hours[n]=round(hours.get(n,0)+number(h),1)
            v=hours
        elif k=='launchPrice':
            v=str(v).strip(); v=round(max(0,number(v))) if v else None; g.pop('launchPriceFrom',None)
        elif k=='score':
            v=str(v).strip()
            if v and not 0<=number(v)<=100: raise ValueError('评分要在 0 到 100 之间')
        else: v=str(v or '').strip()
        if k=='status' and v!=g.get('status'): g['statusManual']=True
        if k=='mainType' and v!=g.get('mainType'): g['typeSource']='user'
        if k=='coverTall': g['coverManual']=bool(v)
        if k=='coverWide': g['wideManual']=bool(v)
        if k in ('titleZh','titleEn'): g.pop('nameCheck',None)
        g[k]=v
    if 'titleZh' in values or 'titleEn' in values or not g.get('title'):
        old=g.get('title'); g['title']=g.get('titleZh') or g.get('titleEn') or old or ''
        if not g['title']: raise ValueError('请至少填一个名字')
        g['aliases']=list(dict.fromkeys(a for a in g.get('aliases',[])+[old,g.get('titleEn')] if a and a!=g['title']))
def absorb(a,b):
    for f in ('review','score','cover','coverTall','coverWide','playedDate','releaseDate','mainType','titleZh','titleEn','igdbId','metadataSteamId','launchPriceFrom'):
        if not a.get(f) and b.get(f): a[f]=b[f]
    if a.get('launchPrice') is None and b.get('launchPrice') is not None: a['launchPrice']=b['launchPrice']
    if a.get('review') and b.get('review') and b['review'] not in a['review']: a['review']+='\n\n'+b['review']
    a['traits']=(a.get('traits') or b.get('traits') or [])[:4]
    a['aliases']=[t for t in dict.fromkeys(a.get('aliases',[])+[b['title']]+b.get('aliases',[])) if t and t!=a['title']]
    a['platforms']=list(dict.fromkeys(a.get('platforms',[])+b.get('platforms',[])))
    x,y=a.get('manualHours') or {},b.get('manualHours') or {}
    a['manualHours']={k:max(number(x.get(k)),number(y.get(k))) for k in {**x,**y}}
    a.setdefault('records',{}).update(b.get('records',{})); a['notes']=sorted(a.get('notes',[])+b.get('notes',[]),key=lambda n:n['at'],reverse=True)
    a.setdefault('mergedOriginals',[]).append(b)
def tidy(conflicts,alive):
    out=[]
    for c in conflicts:
        left=[i for i in c['games'] if i in alive]
        if len(left)>=(2 if c['kind'] in ('duplicate','maybe') else 1): out.append({**c,'games':left})
    return out
def edit(body):
    action=body.get('action')
    with LOCK:
        before={'games':games(),'excluded':read(EXCLUDED,[]),'conflicts':read(CONFLICTS,[]),'types':types()}
        col,exc,con,typ=[json.loads(json.dumps(before[k])) for k in ('games','excluded','conflicts','types')]
        find={g['id']:g for g in col}; ids=[i for i in body.get('ids',[body.get('id')]) if i]; label='已保存'; result={}
        if action=='save':
            for i in ids:
                if i not in find: raise ValueError('没有找到这个游戏')
                apply_fields(find[i],body.get('set',{}))
                for t in body.get('addTraits',[]): find[i]['traits']=list(dict.fromkeys(find[i].get('traits',[])+[t]))[:4]
            if body.get('conflict'): con=[c for c in con if c['id']!=body['conflict']]
            if len(ids)>1: label='已修改 '+str(len(ids))+' 个游戏'
        elif action=='delete':
            for i in ids:
                g=find.get(i)
                if not g: continue
                exc=[e for e in exc if e['id']!=i]+[{'id':i,'title':g['title'],'reason':'已删除','keys':list(g.get('records',{})),'at':now(),'game':g}]
            col=[g for g in col if g['id'] not in ids]; label='已删除 '+str(len(ids))+' 个，以后同步会跳过'
        elif action=='restore':
            col+=[e['game'] for e in exc if e['id'] in ids and e['id'] not in find]; exc=[e for e in exc if e['id'] not in ids]; label='已恢复 '+str(len(ids))+' 个'
        elif action=='merge':
            a=find.get(body.get('target')); others=[find[i] for i in ids if i in find and i!=body.get('target')]
            if not a or not others: raise ValueError('请选择不同的游戏')
            for b in others: absorb(a,b)
            apply_fields(a,body.get('set',{})); gone={b['id'] for b in others}; col=[g for g in col if g['id'] not in gone]; label='已合并：'+a['title']; result={'id':a['id']}
        elif action=='dismiss':
            con=[c for c in con if c['id']!=body.get('conflict')]; label='已分开保留'
        elif action=='create':
            v=body.get('game',{}); g={'id':str(uuid.uuid4()),'title':'','status':'计划游玩','release':'','platforms':[],'score':'','review':'','genre':'','hours':'','playedDate':'','releaseDate':'','cover':'','aliases':[],'records':{},'traits':[],'mainType':'','notes':[],'addedAt':now()}
            apply_fields(g,v); g.pop('statusManual',None); g.pop('wideManual',None); g['coverManual']=False
            for f in ('igdbId','metadataSteamId'):
                if v.get(f): g[f]=v[f] if f=='igdbId' else str(v[f])
            col.append(g); label='已添加：'+g['title']; result={'id':g['id']}
        elif action=='types':
            kind=body.get('kind'); a=str(body.get('from') or '').strip(); b=str(body.get('to') or '').strip()
            if kind not in ('main','traits'): raise ValueError('未知的分类')
            if not a:
                if not b: raise ValueError('请输入名字')
                if b in typ[kind]: raise ValueError('已经有这个了')
                typ[kind].append(b); label='已新增：'+b
            else:
                n=0
                for g in col:
                    if kind=='main' and g.get('mainType')==a: g['mainType']=b; n+=1
                    if kind=='traits' and a in g.get('traits',[]): g['traits']=list(dict.fromkeys(b if t==a else t for t in g['traits'] if t!=a or b)); n+=1
                typ[kind]=list(dict.fromkeys(b if t==a else t for t in typ[kind] if t!=a or b)); label=('已改名' if b else '已删除')+'，影响 '+str(n)+' 个游戏'
        else: raise ValueError('未知操作')
        con=tidy(con,{g['id'] for g in col})
        old={g['id']:g for g in before['games']}; new={g['id']:g for g in col}
        UNDO.append({'label':label,'games':[g for i,g in old.items() if new.get(i)!=g],'created':[i for i in new if i not in old],'excluded':before['excluded'],'conflicts':before['conflicts'],'types':before['types']}); del UNDO[:-60]
        write(DB,col); write(EXCLUDED,exc); write(CONFLICTS,con); write(TYPES,typ)
        return {'ok':True,'label':label,**result}
def undo():
    with LOCK:
        if not UNDO: raise ValueError('没有可以撤销的操作')
        u=UNDO.pop(); back={g['id']:g for g in u['games']}; drop=set(u['created'])
        col=[back.pop(g['id'],g) for g in games() if g['id'] not in drop]+[]
        col+=list(back.values())
        write(DB,col); write(EXCLUDED,u['excluded']); write(CONFLICTS,u['conflicts']); write(TYPES,u['types'])
        return {'ok':True,'label':'已撤销：'+u['label']}
GENRE={12:'ARPG',34:'视觉小说',10:'竞速',4:'格斗',8:'平台跳跃',9:'解谜',15:'策略',11:'策略',16:'策略',24:'策略',13:'模拟',31:'动作冒险',5:'动作冒险',25:'动作冒险'}
def guess_type(x):
    ge,th,pp,gm=[set(x.get(k,[])) for k in ('genres','themes','player_perspectives','game_modes')]
    main='恐怖' if 19 in th else 'JRPG' if 12 in ge and 16 in ge else next((GENRE[k] for k in (12,34,10,4,8,9,15,11,16,24,13,31,5,25) if k in ge),'动作冒险')
    tr=[n for n,ok in (('射击',5 in ge),('开放世界',38 in th),('潜行',23 in th),('回合制',16 in ge),('战棋',24 in ge),('生存',21 in th),('动作',1 in th or 25 in ge),('解谜',9 in ge),('第一人称',1 in pp),('多人合作',3 in gm),('剧情',31 in ge or 12 in ge)) if ok and n!=main]
    return main,(tr+[t for t in ('剧情','动作') if t not in tr and t!=main])[:3] if len(tr)<2 else tr[:3]
def backup_files(): return {'games.json':DB,'excluded.json':EXCLUDED,'conflicts.json':CONFLICTS,'types.json':TYPES,'profile.json':PROFILE,'views.json':VIEWS,'app.json':APP}
def export_zip():
    # 完整备份：数据和自己上传的封面。不含任何平台凭证。
    out=io.BytesIO()
    with LOCK, zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
        z.writestr('backup.json',json.dumps({'app':'game-gallery','format':1,'at':now(),'games':len(games())},ensure_ascii=False))
        for name,f in backup_files().items():
            if f.exists(): z.write(f,name)
        if COVERS.exists():
            for f in COVERS.iterdir():
                if re.fullmatch(r'[0-9a-f]{32}\.(jpg|png|webp)',f.name): z.write(f,'covers/'+f.name)
        z.writestr('说明.txt',read(APP,{}).get('brand',BRAND)+' 的完整备份。要恢复时，在编辑模式的「备份与恢复」里选择这个文件。\n里面没有 Steam、PlayStation 等平台的登录凭证，换电脑后需要重新连接。\n')
    return out.getvalue()
def read_backup(raw):
    try: z=zipfile.ZipFile(io.BytesIO(raw))
    except zipfile.BadZipFile: raise ValueError('这不是画廊的备份文件')
    names=set(z.namelist())
    if not {'backup.json','games.json'}<=names: raise ValueError('这不是画廊的备份文件')
    if sum(i.file_size for i in z.infolist())>800_000_000: raise ValueError('备份文件太大')
    try: info=json.loads(z.read('backup.json')); data={n:json.loads(z.read(n)) for n in backup_files() if n in names}
    except Exception: raise ValueError('备份文件已损坏')
    g=data['games.json']
    if not isinstance(g,list) or not all(isinstance(x,dict) and x.get('id') and x.get('title') and x.get('status') for x in g): raise ValueError('备份里的游戏数据不完整')
    return z,info,data
def restore_zip(raw):
    z,info,data=read_backup(raw)
    if not SYNC_LOCK.acquire(False): raise ValueError('正在同步，请等同步结束再恢复')
    try:
        with LOCK:
            # 先把现在的数据存一份，恢复错了还能找回来。
            safe=ROOT/'backups'/'恢复前'; safe.mkdir(parents=True,exist_ok=True); (safe/(datetime.now().strftime('%Y-%m-%d %H%M%S')+'.zip')).write_bytes(export_zip())
            for n in z.namelist():
                m=re.fullmatch(r'covers/([0-9a-f]{32}\.(jpg|png|webp))',n)
                if m: COVERS.mkdir(exist_ok=True); (COVERS/m.group(1)).write_bytes(z.read(n)); os.chmod(COVERS/m.group(1),0o600)
            for n,f in backup_files().items():
                if n in data: write(f,data[n])
                elif n not in ('profile.json','app.json') and f.exists(): f.unlink()
            UNDO.clear()
    finally: SYNC_LOCK.release()
    return {'ok':True,'label':'已恢复 '+str(len(data['games.json']))+' 个游戏'}
def igdb_token(c):
    if not (c.get('igdbClient') and c.get('igdbSecret')): return None
    if state.get('_token',('',0))[1]<time.time(): state['_token']=(request('https://id.twitch.tv/oauth2/token',form={'client_id':c['igdbClient'],'client_secret':c['igdbSecret'],'grant_type':'client_credentials'})['access_token'],time.time()+3000)
    return state['_token'][0]
SEARCH_FIELDS='name,cover.image_id,artworks.image_id,screenshots.image_id,first_release_date,release_dates.human,release_dates.date,release_dates.platform,platforms,genres,themes,player_perspectives,game_modes,version_parent,total_rating_count,external_games.uid,external_games.external_game_source,alternative_names.name'
def web_search(q):
    # IGDB 按英文名和别名搜；中文再借 Steam 的中文商店对上英文名。
    c=config(); token=igdb_token(c); found=[]; zh={}
    if token: found+=igdb_query(c,token,'games','search '+json.dumps(q,ensure_ascii=False)+'; fields '+SEARCH_FIELDS+'; limit 20;')
    try: items=request('https://store.steampowered.com/api/storesearch/?'+urlencode({'term':q,'l':'schinese' if re.search(r'[\u4e00-\u9fff]',q) else 'english','cc':'ca'})).get('items',[])[:8]
    except ValueError: items=[]
    if items and token:
        ids=','.join('"'+str(x['id'])+'"' for x in items); names={str(x['id']):x['name'] for x in items}
        try:
            for row in igdb_query(c,token,'external_games','fields uid,'+','.join('game.'+f for f in SEARCH_FIELDS.split(','))+'; where uid=('+ids+') & external_game_source=1; limit 50;'):
                if row.get('game'):
                    found.append(row['game'])
                    if re.search(r'[\u4e00-\u9fff]',names.get(row['uid'],'')): zh[row['game']['id']]=names[row['uid']]
        except Exception: pass
    have={}
    for g in games():
        if g.get('igdbId'): have[('i',g['igdbId'])]=g
        for n in [g['title'],g.get('titleEn')]: have.setdefault(('n',fold(n or '')),g)
    out=[]; seen=set(); inverse={i:k for k,v in IGDB_PLATFORMS.items() for i in v}
    for x in found:
        if x['id'] in seen or x.get('version_parent'): continue
        seen.add(x['id']); main,tr=guess_type(x); ps=[k for k in IGDB_PLATFORMS if any(inverse.get(p)==k for p in x.get('platforms',[]))]
        day=exact_release(x,ps); first=x.get('first_release_date'); mine=have.get(('i',x['id'])) or have.get(('n',fold(x['name'])))
        steam_id=next((e['uid'] for e in x.get('external_games',[]) if e.get('external_game_source')==1 and str(e.get('uid','')).isdigit()),None)
        out.append({'igdbId':x['id'],'titleEn':x['name'],'titleZh':zh.get(x['id'],''),'coverTall':IGDB_IMG+'t_cover_big_2x/'+x['cover']['image_id']+'.jpg' if x.get('cover') else '','coverWide':IGDB_IMG+'t_1080p/'+x['artworks'][0]['image_id']+'.jpg' if x.get('artworks') else '',
            'date':day.strftime('%Y-%m-%d') if day else '','released':bool(first and first<=time.time()),'year':datetime.fromtimestamp(first,timezone.utc).year if first else None,'platforms':ps,'mainType':main,'traits':tr,'metadataSteamId':steam_id,'popular':x.get('total_rating_count') or 0,
            'have':{'id':mine['id'],'title':mine['title'],'status':mine['status']} if mine else None})
    key=fold(q); out.sort(key=lambda o:(fold(o['titleEn'])!=key and fold(o['titleZh'])!=key,-o['popular'])); return {'items':out[:12],'igdb':bool(token)}
def cover_choices(game_id,q='',wide=False):
    g=next((x for x in games() if x['id']==game_id),None)
    if not g: raise ValueError('没有找到这个游戏')
    c=config(); token=igdb_token(c); out=[]
    def add(u,label):
        if u and u not in [o['url'] for o in out]: out.append({'url':u,'label':label})
    fields='fields name,cover.image_id,artworks.image_id,screenshots.image_id'
    sid=str(g.get('metadataSteamId') or ''); steam_art='https://cdn.cloudflare.steamstatic.com/steam/apps/'+sid+'/'
    if wide and sid and not q: add(steam_art+'library_hero.jpg','Steam 横幅')
    if token:
        rows=[]
        if g.get('igdbId') and not q: rows+=igdb_query(c,token,'games',fields+'; where id='+str(int(g['igdbId']))+'; limit 1;')
        rows+=igdb_query(c,token,'games','search '+json.dumps(q or g.get('titleEn') or g['title'],ensure_ascii=False)+'; '+fields+'; limit '+('4' if wide else '12')+';')
        if wide:
            for x in rows:
                for a in (x.get('artworks') or [])[:8]: add(IGDB_IMG+'t_1080p/'+a['image_id']+'.jpg',x['name']+' 宣传图')
                for a in (x.get('screenshots') or [])[:6]: add(IGDB_IMG+'t_1080p/'+a['image_id']+'.jpg',x['name']+' 截图')
        else:
            for x in rows:
                if x.get('cover'): add(IGDB_IMG+'t_cover_big_2x/'+x['cover']['image_id']+'.jpg',x['name'])
            for x in rows[:1]:
                for a in (x.get('artworks') or [])[:6]: add(IGDB_IMG+'t_1080p/'+a['image_id']+'.jpg','宣传图')
    if sid and not q: add(steam_art+('header.jpg' if wide else 'library_600x900.jpg'),'Steam')
    if not q and not wide:
        for x in g.get('records',{}).values(): add(x.get('cover'),x['platform'])
    return out[:36]
def save_cover(game_id,data,wide=False):
    raw=base64.b64decode(str(data).split(',',1)[-1]); ext='jpg' if raw[:3]==b'\xff\xd8\xff' else 'png' if raw[:8]==b'\x89PNG\r\n\x1a\n' else 'webp' if raw[:4]==b'RIFF' and raw[8:12]==b'WEBP' else None
    if not ext: raise ValueError('只支持 JPG、PNG 和 WebP 图片')
    COVERS.mkdir(exist_ok=True); name=uuid.uuid4().hex+'.'+ext; (COVERS/name).write_bytes(raw); os.chmod(COVERS/name,0o600)
    return edit({'action':'save','id':game_id,'set':{'coverWide' if wide else 'coverTall':'/covers/'+name}})
def igdb_query(c,token,endpoint,clause):
    headers={'Client-ID':c['igdbClient'],'Authorization':'Bearer '+token,'Content-Type':'text/plain'}
    cfg='url = "https://api.igdb.com/v4/'+endpoint+'"\nsilent\nshow-error\nfail\nmax-time = 25\n'+'\n'.join('header = '+json.dumps(k+': '+v) for k,v in headers.items())+'\ndata = '+json.dumps(clause,ensure_ascii=False)
    try: return json.loads(subprocess.check_output([CURL,'--config','-'],input=cfg.encode(),stderr=subprocess.DEVNULL,timeout=30,**HIDE))
    finally: time.sleep(.28)
IGDB_IMG='https://images.igdb.com/igdb/image/upload/'
EDITION=re.compile(r"\s*[-–—:]?\s*(director'?s cut|definitive edition|complete edition|deluxe edition|game of the year( edition)?|goty( edition)?|remastered|ultimate edition|enhanced edition|legacy edition|windows edition|legacy|\(f2p\))\s*$",re.I)
def art_names(g):
    # 英文名最可靠；带版本后缀的先查原名，再查去掉后缀的名字。
    first=[IGDB_NAMES[g['title']]] if g['title'] in IGDB_NAMES else []
    names=[]
    for q in [g.get('titleEn')]+[a for a in g.get('aliases',[])]:
        if not q or re.search(r'[\u4e00-\u9fff]',q): continue
        q=re.sub(r'[™®©]|\s*PS4\s*&\s*PS5','',q).strip(); m=re.search(r'\s*\((?:(\d{4}) )?video game\)$',q)
        names.append((q[:m.start()],int(m.group(1)) if m.group(1) else None) if m else (q,None))
    names+=[(EDITION.sub('',q),y) for q,y in names if EDITION.search(q)]
    years=[y for _,y in names if y]
    return list(dict.fromkeys(first+[(q,y or (years[0] if years else None)) for q,y in names if q]))[:5]
def art_pick(found,query,year,g):
    found=[x for x in found if (x.get('cover') or {}).get('image_id')]
    same=[x for x in found if fold(x.get('name',''))==fold(query)] or [x for x in found if fold(query) in {fold(a.get('name','')) for a in x.get('alternative_names',[])}]
    if year: same=[x for x in same if x.get('first_release_date') and datetime.fromtimestamp(x['first_release_date'],timezone.utc).year==year]
    wanted={i for p in g.get('platforms',[]) for i in IGDB_PLATFORMS.get(p,())}
    for keep in (lambda x:wanted.intersection(x.get('platforms',[])),lambda x:not x.get('version_parent')):
        if len(same)>1: same=[x for x in same if keep(x)] or same
    return max(same,key=lambda x:(x.get('total_rating_count') or 0,x.get('first_release_date') or 0)) if same else None
def art_sync(c,token):
    # 竖版封面（3:4）和横版大图。没找到的 14 天后再试。
    limit=(datetime.now(timezone.utc)-timedelta(days=14)).isoformat()
    todo=[g for g in games() if not g.get('coverTall') and (g.get('artTried') or '')<limit]
    todo.sort(key=lambda g:g['status']=='待整理'); done={}; count=0
    fields='name,cover.image_id,artworks.image_id,first_release_date,platforms,version_parent,total_rating_count,alternative_names.name'
    def flush():
        nonlocal count
        if not done: return
        with LOCK:
            current=games()
            for g in current:
                x=done.get(g['id'],0)
                if x==0: continue
                g['artTried']=now()
                if not x: continue
                g['coverTall']=IGDB_IMG+'t_cover_big_2x/'+x['cover']['image_id']+'.jpg'
                if x.get('artworks') and not g.get('wideManual'): g['coverWide']=IGDB_IMG+'t_1080p/'+x['artworks'][0]['image_id']+'.jpg'
                if not g.get('igdbId'): g['igdbId']=x['id']
                if not g.get('cover'): g['cover']=g.get('coverWide') or g['coverTall']
                count+=1
            write(DB,current)
        done.clear()
    steam={str(g['metadataSteamId']):g for g in todo if g.get('metadataSteamId')}; ids=list(steam)
    for i in range(0,len(ids),100):
        part=','.join('"'+x+'"' for x in ids[i:i+100] if x.isdigit())
        try: rows=igdb_query(c,token,'external_games','fields uid,'+','.join('game.'+f for f in fields.split(','))+'; where uid=('+part+') & external_game_source=1; limit 500;')
        except Exception as e: print('[封面] 按 Steam 编号查询失败（'+type(e).__name__+'），改用名字查。',flush=True); break
        for row in rows:
            x=row.get('game') or {}
            if row.get('uid') in steam and (x.get('cover') or {}).get('image_id'): done[steam[row['uid']]['id']]=x
        flush()
    have={g['id'] for g in games() if g.get('coverTall')}; miss=[]
    for g in todo:
        if g['id'] in have: continue
        hit=None; failed=False
        for q,year in art_names(g):
            try: hit=art_pick(igdb_query(c,token,'games','search '+json.dumps(q,ensure_ascii=False)+'; fields '+fields+'; limit 50;'),q,year,g)
            except Exception: failed=True; continue
            if hit: break
        if hit or not failed: done[g['id']]=hit
        if not hit and g['status']!='待整理': miss.append(g['title'])
        if len(done)>=20: flush()
    flush()
    if todo: print('[封面] 新补竖版封面 '+str(count)+' 张。'+('没找到：'+'、'.join(miss) if miss else ''),flush=True)
    return count
def apply_release(item,new,today):
    # new 是 IGDB 现在写的日期。只有 IGDB 自己改了日期才算改期；第一次看到时不覆盖已有的日期。
    seen=item.get('igdbDate'); old=parse_date(item.get('releaseDate')); before=(item.get('releaseDate'),item.get('release'))
    if new:
        item['igdbDate']=new
        moved=seen and new!=seen
        if (not old or (moved and new!=old)) and not (old and old>today and new<=today):
            y,m,d=map(int,new.split('-')); item['releaseDate']=f'{y}年{m}月{d}日'
            if old: item.setdefault('releaseHistory',[]).append({'from':old,'to':new,'at':now()})
    date=parse_date(item.get('releaseDate'))
    if date and date<=today: item['release']='已发售'
    return before!=(item.get('releaseDate'),item.get('release'))
def igdb_by_id(c,token,i):
    base='release_dates.human,release_dates.date,release_dates.platform'
    for fields in (base+',release_dates.status.name',base):
        try: found=igdb_query(c,token,'games',f'fields name,{fields}; where id = {int(i)};')
        except Exception: continue
        return found[0] if found else None
def release_sync(c):
    if not (c.get('igdbClient') and c.get('igdbSecret')): return 0
    token=request('https://id.twitch.tv/oauth2/token',form={'client_id':c['igdbClient'],'client_secret':c['igdbSecret'],'grant_type':'client_credentials'})['access_token']
    changed=0; today=datetime.now().strftime('%Y-%m-%d')
    for g in games():
        if g['status']!='计划游玩' or (g.get('release')=='已发售' and not g.get('releaseDate')): continue
        when=None; found=g.get('igdbId')
        try:
            if not found:
                queries=igdb_queries(g); names={fold(q) for q,_ in queries}
                for q,year in queries:
                    match=igdb_pick(igdb_search(c,token,q),q,year,names)
                    if match: found=match['id']; break
            match=found and igdb_by_id(c,token,found); when=match and exact_release(match,g.get('platforms',[]))
        except Exception as e: print('[发售日期] 查询失败：'+g['title']+'（'+type(e).__name__+'）',flush=True)
        with LOCK:
            current=games(); item=next((x for x in current if x['id']==g['id']),None)
            if not item: continue
            if found and not item.get('igdbId'): item['igdbId']=found
            changed+=apply_release(item,when.strftime('%Y-%m-%d') if when else None,today); write(DB,current)
    return changed
USD_CNY={2010:6.77,2011:6.46,2012:6.31,2013:6.15,2014:6.16,2015:6.28,2016:6.64,2017:6.76,2018:6.61,2019:6.91,2020:6.90,2021:6.45,2022:6.73,2023:7.08,2024:7.20,2025:7.19,2026:6.79}   # 年平均汇率
def price_sync():
    # 新归类的游戏还没有首发价时，用 Steam 美区原价乘发售那年的汇率先填上；可以在编辑模式里改。
    todo=[g for g in games() if g['status'] not in ('待整理','计划游玩') and g.get('launchPrice') is None and g.get('metadataSteamId')][:20]
    for g in todo:
        try: d=request('https://store.steampowered.com/api/appdetails?'+urlencode({'appids':g['metadataSteamId'],'cc':'us','l':'english'}))[str(g['metadataSteamId'])]['data']
        except Exception: continue
        cents=0 if d.get('is_free') else (d.get('price_overview') or {}).get('initial')
        if cents is None or (cents and d['price_overview'].get('currency')!='USD'): continue
        m=re.search(r'(\d{4})',(d.get('release_date') or {}).get('date') or ''); year=int(m.group(1)) if m else datetime.now().year
        with LOCK:
            current=games(); item=next((x for x in current if x['id']==g['id']),None)
            if item and item.get('launchPrice') is None:
                item['launchPrice']=round(cents/100*USD_CNY.get(year,USD_CNY[max(USD_CNY)])); item['launchPriceFrom']={'usd':cents/100,'year':year}; write(DB,current)
        time.sleep(1)
SOURCES={'steam':steam,'psn':psn,'nintendo':nintendo,'covers':cover_sync,'releases':release_sync}
LOCAL=('covers','releases')
def connected(c,key):
    return bool({'steam':c.get('steamKey') and read(APP,{}).get('steamId'),'psn':c.get('psnNpsso') or c.get('psnRefresh'),'nintendo':c.get('nintendoSession'),'covers':True,'releases':c.get('igdbClient') and c.get('igdbSecret')}[key])
def sync(keys):
    if not SYNC_LOCK.acquire(False): return
    try:
        for k in keys:
            c=config(); state[k]={'running':True,'at':now()}
            try:
                result=SOURCES[k](c)
                if k not in LOCAL:
                    merge(result)
                    with LOCK: write(RUNTIME,{**read(RUNTIME,{}),'sync':{**read(RUNTIME,{}).get('sync',{}),k:now()}})
                state[k]={'ok':True,'at':now(),'count':result if k in LOCAL else len(result)}
            except Exception as e:
                state[k]={'ok':False,'at':now(),'error':str(e) if isinstance(e,ValueError) else '同步失败，请检查网络或重新登录。'}
    finally: SYNC_LOCK.release()
def due(key):
    at=read(RUNTIME,{}).get('sync',{}).get(key)
    return not at or datetime.now(timezone.utc)-datetime.fromisoformat(at)>=timedelta(days=SYNC_DAYS)
def schedule():
    # 每小时醒来一次：备份每天一次，游玩记录每 30 天一次，封面每天补一次。
    covers=None
    while True:
        try:
            daily_backup()
            c=config()
            if c.get('auto',True):
                sync([k for k in SOURCES if k not in LOCAL and connected(c,k) and due(k)])
                if covers!=datetime.now().date(): sync(['covers','releases']); covers=datetime.now().date()
                price_sync()
        except Exception as e: print('[定时任务] '+type(e).__name__+'：'+str(e),flush=True)
        time.sleep(3600)
class Server(ThreadingHTTPServer):
    allow_reuse_address=not WIN   # Windows 上打开它会让两个后台同时占用一个端口
    daemon_threads=True
class Handler(SimpleHTTPRequestHandler):
    extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.js':'text/javascript','.css':'text/css'}
    def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(ROOT/'static'),**kwargs)
    def log_message(self,*args): pass
    def end_headers(self):
        if not self.path.startswith('/api/'): self.send_header('Cache-Control','no-cache')
        super().end_headers()
    def reply(self,obj,status=200):
        b=json.dumps(obj,ensure_ascii=False).encode(); self.send_response(status); self.send_header('Content-Type','application/json; charset=utf-8'); self.send_header('Cache-Control','no-store'); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        path=urlparse(self.path).path
        if path=='/api/ui.js':
            # 页面最先读到语言和名字，避免先闪一下别的语言
            a=read(APP,{}); b=('window.UI_LANG='+json.dumps(a.get('uiLang',''))+';window.BRAND='+json.dumps(a.get('brand') or BRAND)+';').encode()
            self.send_response(200); self.send_header('Content-Type','text/javascript; charset=utf-8'); self.send_header('Cache-Control','no-store'); self.send_header('Content-Length',str(len(b))); self.end_headers(); return self.wfile.write(b)
        if path=='/api/version': return self.reply({'version':VERSION if ROOT.exists() else 'moved','pid':os.getpid()})
        if path=='/api/types': return self.reply(types())
        if path in ('/api/search','/api/covers'):
            q=parse_qs(urlparse(self.path).query)
            try: return self.reply(web_search(q.get('q',[''])[0].strip()[:120]) if path=='/api/search' else cover_choices(q.get('id',[''])[0],q.get('q',[''])[0].strip()[:120],q.get('kind',[''])[0]=='wide'))
            except Exception as e: return self.reply({'error':str(e) if isinstance(e,ValueError) else '联网搜索失败，请稍后再试。'},400)
        if path=='/api/export':
            b=export_zip(); stamp=datetime.now().strftime('%Y-%m-%d')
            self.send_response(200); self.send_header('Content-Type','application/zip'); self.send_header('Content-Disposition','attachment; filename="game-gallery-'+stamp+'.zip"'); self.send_header('Content-Length',str(len(b))); self.end_headers(); return self.wfile.write(b)
        m=re.fullmatch(r'/covers/([0-9a-f]{32}\.(jpg|png|webp))',path)
        if m and (COVERS/m.group(1)).is_file():
            b=(COVERS/m.group(1)).read_bytes(); self.send_response(200); self.send_header('Content-Type','image/'+m.group(2).replace('jpg','jpeg')); self.send_header('Content-Length',str(len(b))); self.end_headers(); return self.wfile.write(b)
        if path=='/api/games': return self.reply([present(g) for g in games()])
        if path=='/api/excluded': return self.reply([{k:e[k] for k in ('id','title','reason','at')} for e in read(EXCLUDED,[])])
        if path=='/api/conflicts': return self.reply(read(CONFLICTS,[]))
        if path=='/api/profile': return self.reply(read(PROFILE,{}))
        if path=='/api/settings':
            c=config(); a=read(APP,{}); return self.reply({'connected':{k:connected(c,k) for k in SOURCES},'state':{k:v for k,v in state.items() if k in SOURCES},'auto':c.get('auto',True),'lang':c.get('lang',''),'syncOff':[k for k in c.get('syncOff',[]) if k in SOURCES],'undo':UNDO[-1]['label'] if UNDO else '','lastSync':read(RUNTIME,{}).get('sync',{}),'syncDays':SYNC_DAYS,'views':read(VIEWS,None),'steamId':a.get('steamId',''),'uiLang':a.get('uiLang',''),'brand':a.get('brand') or BRAND,'igdbConfigured':bool(c.get('igdbClient') and c.get('igdbSecret'))})
        if path=='/api/nintendo/login': return self.reply({'url':nintendo_login()})
        if path.startswith('/api/'): return self.reply({'error':'后台程序是旧版，请重新双击「启动游戏画廊」。'},404)
        return super().do_GET()
    def do_POST(self):
        if self.headers.get('X-Gallery-Request')!='1' or self.headers.get('Origin') not in (None,'http://127.0.0.1:'+str(PORT),'http://localhost:'+str(PORT)): return self.reply({'error':'无效请求'},403)
        if urlparse(self.path).path in ('/api/backup/check','/api/backup/restore'):
            try:
                size=int(self.headers.get('Content-Length',0))
                if not 0<size<=500_000_000: raise ValueError('备份文件是空的或太大')
                raw=self.rfile.read(size)
                if self.path.endswith('restore'): return self.reply(restore_zip(raw))
                _,info,data=read_backup(raw); return self.reply({'at':info.get('at',''),'games':len(data['games.json']),'now':len(games())})
            except Exception as e: return self.reply({'error':str(e) if isinstance(e,ValueError) else '恢复失败，现在的数据没有改动。'},400)
        try:
            body=json.loads(self.rfile.read(min(int(self.headers.get('Content-Length',0)),20_000_000)) or b'{}')
            path=urlparse(self.path).path
            if path=='/api/views':
                v=body.get('views')
                if not isinstance(v,list) or len(v)>50 or not all(isinstance(x,dict) and x.get('name') for x in v): raise ValueError('筛选内容不对')
                write(VIEWS,[{k:x.get(k) for k in ('name','type','trait','status','min')} for x in v]); return self.reply({'ok':True})
            if path=='/api/settings':
                with LOCK:
                    a=read(APP,{}); mine={k:str(body[k]).strip()[:40] for k in ('uiLang','brand','steamId') if k in body}
                    if mine.get('uiLang') not in (None,'','zh','en'): raise ValueError('未知操作')
                    if mine.get('steamId') and not re.fullmatch(r'\d{17}',mine['steamId']): raise ValueError('Steam ID 应该是 17 位数字')
                    if mine: write(APP,{**a,**mine})
                    c=config()
                    for k in ['steamKey','psnNpsso','igdbClient','igdbSecret','auto','lang']:
                        if k in body and (body[k] or k=='auto'):
                            c[k]=body[k]
                            if k=='psnNpsso': c.pop('psnRefresh',None)
                    # 点「立即同步」时跳过的来源；自动同步不受影响
                    if isinstance(body.get('syncOff'),list): c['syncOff']=[k for k in SOURCES if k in body['syncOff']]
                    write(CREDS,c)
                return self.reply({'ok':True})
            if path=='/api/nintendo/connect':
                nintendo_connect(body.get('callback',''),config()); return self.reply({'ok':True})
            if path=='/api/sync':
                keys=[k for k in body.get('sources',list(SOURCES)) if k in SOURCES]
                threading.Thread(target=sync,args=(keys,),daemon=True).start(); return self.reply({'ok':True})
            if path=='/api/game':
                with LOCK:
                    collection=games(); g=next((x for x in collection if x['id']==body.get('id')),None)
                    if not g:
                        g={'id':str(uuid.uuid4()),'records':{},'aliases':[]}; collection.append(g)
                    if 'status' in body and body['status']!=g.get('status'): g['statusManual']=True
                    if 'hours' in body and str(body['hours'] or '')!=str(g.get('hours') or ''):
                        h=number(body['hours']); main=max(platform_hours(g) or {(body.get('platforms') or g.get('platforms') or ['未填'])[0]:0},key=lambda k:platform_hours(g).get(k,0))
                        g['manualHours']={main:h} if h else {}
                    for k in ['title','status','release','releaseDate','platforms','score','review','genre','playedDate','hours','cover','aliases']:
                        if k in body: g[k]=body[k]
                    if not g.get('title'): raise ValueError('请输入游戏名')
                    write(DB,collection)
                if not g.get('cover') and config().get('auto',True):
                    threading.Thread(target=sync,args=(['covers'],),daemon=True).start()
                return self.reply(g)
            if path=='/api/edit': return self.reply(edit(body))
            if path=='/api/undo': return self.reply(undo())
            if path=='/api/cover': return self.reply(save_cover(body.get('id'),body.get('data',''),body.get('kind')=='wide'))
            if path=='/api/note':
                with LOCK:
                    collection=games(); g=next((x for x in collection if x['id']==body.get('id')),None)
                    if not g: raise ValueError('没有找到这个游戏')
                    notes=g.setdefault('notes',[]); text=str(body.get('text') or '').strip()[:5000]
                    if body.get('remove'): g['notes']=[x for x in notes if x['id']!=body.get('note')]
                    elif not text: raise ValueError('先写点什么再保存。')
                    elif body.get('note'):
                        for x in notes:
                            if x['id']==body['note']: x['text']=text; x['editedAt']=now()
                    else:
                        notes.insert(0,{'id':str(uuid.uuid4()),'text':text,'at':now(),'hours':total_hours(g)}); touch(g)
                    write(DB,collection)
                return self.reply(present(g))
            if path=='/api/progress':
                with LOCK:
                    collection=games(); g=next((x for x in collection if x['id']==body.get('id')),None)
                    if not g: raise ValueError('没有找到这个游戏')
                    if body.get('hours') not in (None,''):
                        h=max(0,number(body['hours'])); parts=platform_hours(g)
                        if abs(h-total_hours(g))>=.05:
                            main=max(parts,key=parts.get) if parts else (g.get('platforms') or ['未填'])[0]
                            g['manualHours']={**(g.get('manualHours') or {}),main:round(max(0,h-sum(v for k,v in parts.items() if k!=main)),1)}
                    touch(g); write(DB,collection)
                return self.reply(present(g))
            if path=='/api/delete': exclude(body.get('id')); return self.reply({'ok':True})
            if path=='/api/restore': restore(body.get('id')); return self.reply({'ok':True})
            if path=='/api/merge':
                with LOCK:
                    collection=games(); a=next((g for g in collection if g['id']==body.get('target')),None); b=next((g for g in collection if g['id']==body.get('source')),None)
                    if not a or not b or a is b: raise ValueError('请选择不同的游戏')
                    for field in ['review','score','genre','cover','hours','playedDate','releaseDate']:
                        if not a.get(field): a[field]=b.get(field,'')
                    a['aliases']=list(dict.fromkeys(a.get('aliases',[])+[b['title']]+b.get('aliases',[])))
                    a['platforms']=list(dict.fromkeys(a.get('platforms',[])+b.get('platforms',[])))
                    a['manualHours']={k:max(number((a.get('manualHours') or {}).get(k)),number((b.get('manualHours') or {}).get(k))) for k in {**(a.get('manualHours') or {}),**(b.get('manualHours') or {})}}
                    a.setdefault('records',{}).update(b.get('records',{})); a.setdefault('mergedOriginals',[]).append(b)
                    collection.remove(b); write(DB,collection)
                    cs=[{**c,'games':[i for i in c['games'] if i!=b['id']]} for c in read(CONFLICTS,[])]
                    write(CONFLICTS,[c for c in cs if len(c['games'])>=(2 if c['kind'] in ('duplicate','maybe') else 1)])
                return self.reply({'ok':True})
            return self.reply({'error':'未知操作'},404)
        except Exception as e: return self.reply({'error':str(e) if isinstance(e,ValueError) else '操作失败'},400)
if __name__=='__main__':
    DATA.mkdir(mode=0o700,exist_ok=True)
    for out in (sys.stdout,sys.stderr):
        if hasattr(out,'reconfigure'): out.reconfigure(encoding='utf-8',errors='replace')
    server=Server(('127.0.0.1',PORT),Handler)
    threading.Thread(target=schedule,daemon=True).start()
    print('Game Gallery: http://127.0.0.1:'+str(PORT),flush=True)
    if '--open' in sys.argv: threading.Timer(.5,lambda:webbrowser.open('http://127.0.0.1:'+str(PORT))).start()
    if '--app' in sys.argv:
        # 由应用启动：应用退出（包括意外退出）后自己也结束。
        parent=os.getppid()
        def follow():
            if WIN: sys.stdin.buffer.read()   # 启动程序结束时，这根管道会自动断开
            else:
                while os.getppid()==parent: time.sleep(2)
            with LOCK: os._exit(0)
        threading.Thread(target=follow,daemon=True).start()
    server.serve_forever()
