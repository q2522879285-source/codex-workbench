import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : fallback; };
const installDir = path.resolve(arg('--install-dir', path.dirname(here)));
const stateDir = path.resolve(arg('--state-dir', path.join(process.env.LOCALAPPDATA || '', 'OpenCodexWorkbench')));
const port = Number(arg('--port', '4469'));
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid debug port');
const config={orbitKey:arg('--dot',''),dataPath:path.join(stateDir,'workspace.json')};
if(config.orbitKey&&!/^[a-f0-9-]{36}~[a-f0-9]{32}$/i.test(config.orbitKey))throw new Error('Invalid Dot identifier');
const { CdpClient, readTargets } = await import(pathToFileURL(path.join(installDir, 'src/cdp-client.mjs')));
const { readWorkspace }=await import(pathToFileURL(path.join(installDir,'src/workspace-data.mjs')));
let cachedDaily=null,lastDailyStamp=null;
const uiSource = await fs.readFile(path.join(installDir, 'src/workbench.js'), 'utf8');
const uiHash = crypto.createHash('sha256').update(uiSource).digest('hex');
const binding = 'codexSophiaSidebar';
let client = null, targetId = null, currentContext = null, initialized = false, stopping = false;
let contexts = new Map(), lastGeneration = null, lastDataStamp = null, lastOpenedAt = 0;
let activeRequests = new Set(), completedRequests = new Set(), tickBusy = false;
let rendererEpoch = 0;
let deliverySequence = 0;
let lastAutomaticReadAt = 0;
const sessionNow = () => ({ client, contextId: currentContext, epoch: rendererEpoch });
const isCurrent = session => !stopping && session.client === client && session.contextId === currentContext && session.epoch === rendererEpoch;

function log(message) { console.log(`${new Date().toISOString()} ${message}`); }
const safeData=data=>data;
async function readData(){
  const data=await readWorkspace(config.dataPath);
  return {...data,deliverySequence:++deliverySequence};
}
async function stateInContext(session = sessionNow()) {
  if (!session.client || !session.contextId || !isCurrent(session)) return null;
  const expression = `(()=>{if(window!==window.top || location.href!=='app://-/index.html')return null;const key=${JSON.stringify(config.orbitKey)};const selected=document.querySelector('[data-sidebar-destination="builtin:orbit:'+key+'"][aria-current="page"]');const s=window.__sophiaSidebar__?.getState?.();return selected&&s?.orbitKey===key?s:null})()`;
  const result = await session.client.send('Runtime.evaluate', { expression, contextId: session.contextId, returnByValue: true });
  return isCurrent(session) ? result.result?.value || null : null;
}
async function reply(request, result, session) {
  if (!isCurrent(session)) return;
  const payload = { requestId: request.requestId, generation: request.generation, ...result };
  await session.client.send('Runtime.evaluate', { expression: `window.__sophiaSidebar__?.receive?.(${JSON.stringify(payload)})`, contextId:session.contextId, returnByValue: true }).catch(() => {});
}
const assetConfigPath=path.join(stateDir,'projects.json');
const assetExt={
 '.png':'image','.jpg':'image','.jpeg':'image','.gif':'image','.webp':'image','.bmp':'image',
 '.mp4':'video','.mov':'video','.m4v':'video','.webm':'video','.mkv':'video','.avi':'video',
 '.wav':'audio','.mp3':'audio','.aac':'audio','.m4a':'audio','.flac':'audio',
 '.pdf':'document','.md':'document','.txt':'document','.docx':'document','.pptx':'document','.xlsx':'document',
 '.zip':'archive','.7z':'archive','.glb':'model','.gltf':'model','.psd':'design','.ai':'design','.svg':'design'
};
const blockedAssetName=n=>n.startsWith('.')||/^(node_modules|__pycache__|auth|credentials?|secrets?|tokens?|private-keys?|action-trash|duplicate-quarantine|backups?|tmp|temp|cache|logs?)$/iu.test(n)||/^(backup-|rebuild-before-)/iu.test(n);
const sameAssetPath=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
const withinAsset=(base,file)=>{const v=path.relative(base,file);return v!== '..'&&!v.startsWith('..'+path.sep)&&!path.isAbsolute(v);};
const assetDirs=(v)=>{
  const s=String(v??'');if(s.length>650||/[\0:\r\n]/u.test(s)||/^[\\/]/u.test(s))throw Error('目录不在资产库内。');
  const all=s.split(/[\\/]/u).filter(v=>v&&v!=='.');
  if(all.some(v=>v==='..'||blockedAssetName(v)))throw Error('目录不在资产库内。');
  return all;
};
async function absoluteAsset(root,rel,file=false){
  const pieces=assetDirs(rel), candidate=path.resolve(root,...pieces);
  const resolved=await fs.realpath(candidate);
  if(!withinAsset(root,resolved)||!sameAssetPath(resolved,candidate))throw Error('目录或文件使用了外部链接。');
  const st=await fs.lstat(candidate);
  if(st.isSymbolicLink()||(file?!st.isFile():!st.isDirectory()))throw Error('找不到该资产。');
  return {absolute:candidate,relative:pieces.join('/'),st};
}
async function projectCatalog(){
  const st=await fs.stat(assetConfigPath).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
  if(!st)return [];
  if(!st.isFile()||st.size>256000)throw Error('原资产库配置读不到。');
  const data=JSON.parse((await fs.readFile(assetConfigPath,'utf8')).replace(/^\uFEFF/u,''));
  const all=await Promise.all((Array.isArray(data.projects)?data.projects:[]).slice(0,60).map(async record=>{
    const id=String(record?.id||''), label=String(record?.name||id).slice(0,100), original=String(record?.path||'');
    if(!id||id.length>130||!path.isAbsolute(original)||!(/^[A-Za-z]:[\\/]/u.test(original)&&!original.startsWith('\\\\')))return null;
    const base=path.resolve(original);
    let online=false;
    try{const real=await fs.realpath(base);online=sameAssetPath(base,real)&&(await fs.lstat(base)).isDirectory();}catch{}
    const roots=(Array.isArray(record.scanRoots)&&record.scanRoots.length?record.scanRoots:['.'])
      .slice(0,50).flatMap(s=>{try{return [assetDirs(s).join('/')];}catch{return [];}});
    return {id,label,base,online,roots,face:record.face==='daily'?'daily':'work'};
  }));
  return all.filter(Boolean);
}
function assetRootMatch(project,relative,directory=false){
  const rel=assetDirs(relative).join('/').toLowerCase();
  return project.roots.some(v=>{
    v=v.toLowerCase();
    return !v||rel===v||rel.startsWith(v+'/')||(directory&&(!rel||v.startsWith(rel+'/')));
  });
}
async function readAssetEntries(project,relative,limit=380){
  const folder=await absoluteAsset(project.base,relative);
  if(!assetRootMatch(project,folder.relative,true))throw Error('目录未加入原资产库。');
  const entries=[];let seen=0,limited=false;
  const dir=await fs.opendir(folder.absolute);
  for await(const ent of dir){
    if(++seen>limit){limited=true;break;}
    if(blockedAssetName(ent.name)||ent.isSymbolicLink())continue;
    const dirEntry=ent.isDirectory();
    const kind=dirEntry?'folder':assetExt[path.extname(ent.name).toLowerCase()];
    if(!kind||(!dirEntry&&!ent.isFile()))continue;
    const rel=[folder.relative,ent.name].filter(Boolean).join('/');
    if(!assetRootMatch(project,rel,dirEntry))continue;
    entries.push({relative:rel,label:ent.name,kind});
  }
  entries.sort((a,b)=>Number(b.kind==='folder')-Number(a.kind==='folder')||a.label.localeCompare(b.label,'zh-CN',{numeric:true}));
  return {entries,limited,relative:folder.relative};
}
async function browseAssets(p,signal){
  const projects=await projectCatalog();
  const catalog=projects.map(({id,label,face,online})=>({id,label,face,online}));
  if(!p.projectId)return {projects:catalog};
  const project=projects.find(x=>x.id===p.projectId&&x.online);
  if(!project)throw Error('这个项目的目录目前不在线。');
  if(!p.query){
    const res=await readAssetEntries(project,p.relative);
    return {...res,projects:catalog};
  }
  const first=assetDirs(p.relative).join('/'),queue=[first],results=[];
  const started=Date.now();let scanned=0,limited=false;
  const needle=String(p.query).slice(0,90).normalize('NFKC').toLowerCase();
  while(queue.length&&scanned<65&&results.length<120&&Date.now()-started<850&&!signal?.aborted){
    const rel=queue.shift();const level=rel.split('/').length-first.split('/').length;
    let r;try{r=await readAssetEntries(project,rel,320);}catch(e){if(!scanned)throw e;continue;}
    scanned++;limited ||= r.limited;
    for(const item of r.entries){
      if(item.label.normalize('NFKC').toLowerCase().includes(needle)&&results.length<120)results.push(item);
      if(item.kind==='folder'&&level<7&&queue.length<200)queue.push(item.relative);
    }
  }
  return {projects:catalog,entries:results,relative:first,limited:limited||!!queue.length};
}
const fixedAssetFfmpeg=process.platform==='win32'?'ffmpeg.exe':'ffmpeg';

const previewPython=process.platform==='win32'?'python.exe':'python3';
const pdfFirstPage=[
  'import sys,io,pypdfium2 as p',
  'doc=p.PdfDocument(sys.argv[1]); page=doc[0]',
  'scale=min(1.5,840/max(page.get_width(),page.get_height()))',
  'image=page.render(scale=scale).to_pil().convert("RGB"); out=io.BytesIO()',
  'image.save(out,format="JPEG",quality=82);sys.stdout.buffer.write(out.getvalue())'
].join('\n');
const wordFirstText=[
  'import sys,zipfile,xml.etree.ElementTree as E',
  'with zipfile.ZipFile(sys.argv[1]) as z:',
  ' info=z.getinfo("word/document.xml")',
  ' if info.file_size>524288: sys.exit(2)',
  ' root=E.fromstring(z.read(info))',
  ' ns="{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"',
  ' text="\\n".join("".join(t.text or "" for t in p.iter(ns+"t")) for p in root.iter(ns+"p"))',
  ' sys.stdout.buffer.write(text[:5000].encode("utf-8"))'
].join('\n');
async function documentPreview(item,ext,summary,signal){
  try{
    if(['.md','.txt','.csv','.json'].includes(ext)){
      const fd=await fs.open(item.absolute,'r');
      try{const b=Buffer.alloc(16384),{bytesRead}=await fd.read(b,0,b.length,0);summary.previewText=b.subarray(0,bytesRead).toString('utf8').slice(0,5000);}finally{await fd.close();}
    }else if((ext==='.pdf'||ext==='.docx')&&item.st.size<=32_000_000){
      const {stdout}=await execFileAsync(previewPython,['-I','-B','-c',ext==='.pdf'?pdfFirstPage:wordFirstText,item.absolute],
        {windowsHide:true,encoding:'buffer',maxBuffer:1_250_000,timeout:6000,signal});
      if(ext==='.pdf'&&stdout[0]===255&&stdout[1]===216)summary.preview='data:image/jpeg;base64,'+stdout.toString('base64');
      else if(ext==='.docx')summary.previewText=stdout.toString('utf8').slice(0,5000);
    }
  }catch{}
  if(!summary.preview&&!summary.previewText)summary.previewUnavailable=true;
  return summary;
}

let previewInFlight=null;
const assetControllers=new Set();
async function viewAsset(p,preview,controller,thumb=false){
  const project=(await projectCatalog()).find(x=>x.id===p.projectId&&x.online);
  if(!project||!assetRootMatch(project,p.relative))throw Error('这份资产不在已登记的项目里。');
  const item=await absoluteAsset(project.base,p.relative,true);
  const ext=path.extname(item.absolute).toLowerCase(),kind=assetExt[ext];
  if(!kind)throw Error('这不是已支持的资产类型。');
  const summary={id:crypto.createHash('sha256').update(project.id+'\u0000'+item.relative).digest('hex').slice(0,24),
    label:path.basename(item.absolute),kind,absolutePath:item.absolute,bytes:item.st.size,project:project.label,relative:item.relative};
  if(!preview)return summary;
  if(thumb&&kind!=='image')return summary;
  if(kind==='document'){
    previewInFlight?.abort();previewInFlight=controller;
    try{return await documentPreview(item,ext,summary,controller.signal);}finally{if(previewInFlight===controller)previewInFlight=null;}
  }
  if(!['image','video','audio'].includes(kind))return summary;
  if(kind==='image'&&item.st.size>160_000_000)return {...summary,previewUnavailable:true};
  if(!thumb){previewInFlight?.abort();previewInFlight=controller;}
  try{
    // Only prefixed, resolved asset paths reach this trusted exe. No server or file contents as executable instructions.
    const cut=kind==='image'?['-frames:v','1','-vf',(thumb?'scale=96:72:force_original_aspect_ratio=decrease':'scale=700:440:force_original_aspect_ratio=decrease'),'-f','image2pipe','-c:v','mjpeg','-q:v','4']
      :kind==='video'?['-t','8','-vf','scale=640:360:force_original_aspect_ratio=decrease:force_divisible_by=2','-pix_fmt','yuv420p','-c:v','libx264','-preset','ultrafast','-crf','30','-c:a','aac','-b:a','64k','-movflags','frag_keyframe+empty_moov','-f','mp4']
      :['-t','12','-vn','-c:a','libmp3lame','-b:a','64k','-f','mp3'];
    const {stdout}=await execFileAsync(fixedAssetFfmpeg,['-hide_banner','-loglevel','error','-nostdin','-max_alloc','268435456','-filter_threads','1','-protocol_whitelist','file,pipe','-threads','2','-i',item.absolute,...cut,'pipe:1'],
      {windowsHide:true,encoding:'buffer',maxBuffer:2_200_000,timeout:8500,signal:controller?.signal});
    if(stdout?.length>0&&stdout.length<=2_200_000){
      const m=kind==='image'?'image/jpeg':kind==='video'?'video/mp4':'audio/mpeg';
      summary.preview='data:'+m+';base64,'+stdout.toString('base64');
    }
  }catch{
    summary.previewUnavailable=true;
  }finally{if(previewInFlight===controller)previewInFlight=null;}
  return summary;
}
async function readAssetRequest(request,session){
  const state=await stateInContext(session);
  if(request.action==='assetCancel'){
    for(const entry of assetControllers)if(entry.generation===request.generation&&entry.epoch===session.epoch)entry.controller.abort();
    return;
  }
  const eligible=s=>s?.assetOpen||(s?.compareOpen&&['assetPreview','assetReference'].includes(request.action));
  if(!state?.mounted||!eligible(state)||state.generation!==request.generation)throw Error('资产页已切换。');
  const p=request.asset;
  if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['projectId','relative','query'].includes(k)))throw Error('资产请求无效。');
  if(['projectId','relative','query'].some(k=>p[k]!==undefined&&(typeof p[k]!=='string'||p[k].length>(k==='relative'?650:130))))throw Error('资产请求无效。');
  const a=request.action;
  const controller=new AbortController(),entry={controller,generation:request.generation,epoch:session.epoch};
  assetControllers.add(entry);
  try{
    const result=a==='assetBrowse'?await browseAssets(p,controller.signal):await viewAsset(p,a==='assetPreview'||a==='assetThumb',controller,a==='assetThumb');
    if(controller.signal.aborted)return;
    const current=await stateInContext(session);
    if(current?.mounted&&eligible(current)&&current.generation===request.generation)await reply(request,{ok:true,asset:result},session);
  }finally{assetControllers.delete(entry);}
}

let reviewBusy=false;
async function captureReview(request,session){
  if(reviewBusy)throw Error('正在截取监修区域，请稍后重试');
  reviewBusy=true;
  try{
    const active=async()=>{
      const s=await stateInContext(session);
      return s?.mounted&&!s.stockView&&s.generation===request.generation&&s.reviewCaptureRequestId===request.requestId;
    };
    if(!await active())return;
    const box=request.asset;
    const keys=['x','y','width','height','viewportWidth','viewportHeight'];
    if(!box||!keys.every(k=>Number.isSafeInteger(box[k]))||box.x<0||box.y<0||
      box.width<14||box.height<14||box.x+box.width>box.viewportWidth||box.y+box.height>box.viewportHeight||
      box.viewportWidth*box.viewportHeight>16_777_216)throw Error('圈选范围无效');
    const viewport=async()=>(await session.client.send('Page.getLayoutMetrics',{})).cssVisualViewport;
    const before=await viewport();
    if(!before||Math.abs(before.clientWidth-box.viewportWidth)>32||Math.abs(before.clientHeight-box.viewportHeight)>32||
       Math.abs(before.scale-1)>.035)throw Error('窗口已变化，请重新圈选');
    if(!await active())return;
    // Use only the Codex renderer, not the OS screen. The full frame remains in
    // local process memory and is masked in the originating renderer; only the mask can be pasted.
    const shot=await session.client.send('Page.captureScreenshot',{format:'jpeg',quality:93,fromSurface:true,captureBeyondViewport:false});
    const after=await viewport();
    if(!after||['clientWidth','clientHeight','pageX','pageY','scale'].some(k=>before[k]!==after[k]))
      throw Error('窗口已变化，请重新圈选');
    if(typeof shot.data!=='string'||shot.data.length>12_000_000||!/^\/9j\/[A-Za-z0-9+/=]+$/.test(shot.data))throw Error('截图不可用');
    if(await active())await reply(request,{ok:true,asset:{dataUrl:'data:image/jpeg;base64,'+shot.data}},session);
  }finally{reviewBusy=false;}
}
async function handleBinding(event, sender) {
  if (sender !== client || event.name !== binding || event.executionContextId !== currentContext || typeof event.payload !== 'string' || event.payload.length > 2048) return;
  let request;
  try { request = JSON.parse(event.payload); } catch { return; }
  if (!request || !/^[A-Za-z0-9_-]{1,100}$/.test(request.requestId || '') || !/^[A-Za-z0-9_-]{1,100}$/.test(request.generation || '') || !['refresh','assetBrowse','assetReference','assetPreview','assetThumb','assetCancel','reviewCapture'].includes(request.action)) return;
  const requestKey = `${request.generation}:${request.requestId}`;
  if (activeRequests.has(requestKey) || completedRequests.has(requestKey) || activeRequests.size >= 8) return;
  const session = sessionNow();
  activeRequests.add(requestKey);
  try {
    if(request.action==='reviewCapture'){await captureReview(request,session);return;}
    if(request.action.startsWith('asset')){await readAssetRequest(request,session);return;}
    const state = await stateInContext(session);
    if (!state?.mounted || state.generation !== request.generation) throw new Error('当前Codex界面已切换，请重试');
    const data = await readData();
    if (!isCurrent(session)) return;
    await reply(request, { ok: !data.unavailable, data: safeData(data), message: data.unavailable ? data.message : '已重新读取本地清单' }, session);
  } catch (error) {
    await reply(request, { ok: false, message: String(error.message || error).slice(0,160) }, session);
  } finally { activeRequests.delete(requestKey);completedRequests.add(requestKey);if(completedRequests.size>128)completedRequests.delete(completedRequests.values().next().value); }
}
async function attach(target) {
  rendererEpoch++;client?.close(); client = new CdpClient(target.webSocketDebuggerUrl); targetId = target.id;
  const attachedClient = client;
  contexts = new Map(); currentContext = null; initialized = false; lastGeneration = null; lastDataStamp = null; lastDailyStamp=null;
  await client.connect();
  client.on('Runtime.executionContextCreated', e => {if(attachedClient===client)contexts.set(e.context.id, e.context);});
  client.on('Runtime.executionContextDestroyed', e => {if(attachedClient!==client)return;contexts.delete(e.executionContextId);if(e.executionContextId===currentContext){rendererEpoch++;currentContext=null;initialized=false;lastGeneration=null;}});
  client.on('Runtime.executionContextsCleared', () => {if(attachedClient!==client)return;rendererEpoch++;contexts.clear();currentContext=null;initialized=false;lastGeneration=null;});
  client.on('Runtime.bindingCalled', event => { handleBinding(event, attachedClient).catch(() => {}); });
  await client.send('Runtime.enable');
  log('Connected to existing native Codex renderer');
}
async function initialize() {
  const tree = await client.send('Page.getFrameTree');
  const mainFrame = tree.frameTree.frame.id;
  const context = [...contexts.values()].find(c => c.auxData?.isDefault && c.auxData.frameId === mainFrame);
  if (!context) throw new Error('Native top-level execution context unavailable');
  currentContext = context.id;
  const session = sessionNow();
  await client.send('Runtime.addBinding', { name: binding, executionContextId: currentContext });
  if(!isCurrent(session))return;
  const chosen=await client.send('Runtime.evaluate',{contextId:currentContext,returnByValue:true,expression:"(()=>{const dest='builtin:orbit:';const nodes=[...document.querySelectorAll('[data-sidebar-destination^=\"builtin:orbit:\"]')];const a=nodes.find(n=>n.getAttribute('aria-current')==='page')||(nodes.length===1?nodes[0]:null);return a?.getAttribute('data-sidebar-destination')?.slice(dest.length)||''})()"});
  const orbitKey=config.orbitKey||chosen.result?.value;
  if(!/^[a-f0-9-]{36}~[a-f0-9]{32}$/i.test(orbitKey||''))return;
  config.orbitKey=orbitKey;
  const expression = `window.__SOPHIA_SIDEBAR_CONFIG__=${JSON.stringify({orbitKey:config.orbitKey,binding,interfaceReview:true,version:uiHash})};\n${uiSource}`;
  const result = await client.send('Runtime.evaluate', {expression, contextId:currentContext, returnByValue:true});
  if(!isCurrent(session))return;
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || 'Sidebar initialization failed');
  initialized = true;
  log('Sophia sidebar attached without modifying app security settings');
}
async function tick() {
  if (stopping || tickBusy) return;
  tickBusy = true;
  try {
    const targets = await readTargets(port);
    const target = targets.find(t => t.type === 'page' && t.url === 'app://-/index.html' && t.webSocketDebuggerUrl);
    if(target){const u=new URL(target.webSocketDebuggerUrl);if(u.protocol!=='ws:'||u.hostname!=='127.0.0.1'||Number(u.port)!==port||!u.pathname.startsWith('/devtools/page/'))throw Error('Unexpected renderer address');}
    if (!target) { client?.close();client=null;targetId=null;return; }
    if (!client || targetId !== target.id || client.socket?.readyState !== 1) await attach(target);
    if (!initialized) await initialize();
    if (!initialized)return;
    const session=sessionNow();
    const result = await client.send('Runtime.evaluate',{expression:'window.__sophiaSidebar__?.sync?.();window.__sophiaSidebar__?.getState?.()',contextId:currentContext,returnByValue:true});
    const state = result.result?.value;
    if(!isCurrent(session))return;
    if (!state) { initialized=false;return; }
    if (!state.mounted || state.orbitKey !== config.orbitKey || state.collapsed === true) {lastGeneration=null;return;}
    // Re-read both authoritative inputs each cycle. mtime:size misses patrol
    // updates and same-size replacements; UI renders only when content changes.
    // Keep live work refreshes unchanged. Daily has no work list to render;
    // warm once on mount and recheck every 30s until the work face returns.
    const now=Date.now();
    if(state.deskFace==='daily'&&state.generation===lastGeneration&&now-lastAutomaticReadAt<29000)return;
    const data = await readData();

    if(!isCurrent(session))return;
    lastAutomaticReadAt=Date.now();
    const stamp = data.dataFingerprint+':'+data.dailyRevision;
    if (state.generation !== lastGeneration || stamp !== lastDataStamp) {
      const delivered=await client.send('Runtime.evaluate',{expression:`window.__sophiaSidebar__?.setData?.(${JSON.stringify(safeData(data))},${JSON.stringify(state.generation)})`,contextId:currentContext,returnByValue:true});
      if(delivered.result?.value===true){lastGeneration=state.generation;lastDataStamp=stamp;lastDailyStamp=data.dailyRevision;}
    }
  } catch(error) {
    log(`Sidebar unavailable: ${String(error.message || error).slice(0,180)}`);
    if (client?.socket?.readyState !== 1) {client?.close();client=null;initialized=false;}
  } finally {tickBusy=false;}
}
async function stop() {
  if(stopping)return;stopping=true;clearInterval(timer);
  if(client && currentContext) await client.send('Runtime.evaluate',{expression:'window.__sophiaSidebar__?.destroy?.()',contextId:currentContext,returnByValue:true}).catch(()=>{});
  await client?.send('Runtime.removeBinding',{name:binding}).catch(()=>{});
  client?.close();await fs.unlink(path.join(stateDir,'workbench-host.pid')).catch(()=>{});process.exit(0);
}
await fs.mkdir(stateDir,{recursive:true});
await fs.writeFile(path.join(stateDir,'workbench-host.pid'),String(process.pid));
process.on('SIGINT',stop);process.on('SIGTERM',stop);
const timer=setInterval(tick,5000);await tick();
