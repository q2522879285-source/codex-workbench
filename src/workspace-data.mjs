
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {sampleWorkspace} from './sample-data.mjs';
const str=(v,max=500)=>typeof v==='string'?v.trim().slice(0,max):'';
const rows=(v,n)=>Array.isArray(v)?v.filter(x=>x&&typeof x==='object'&&!Array.isArray(x)).slice(0,n):[];
const id=(v,f)=>str(v,100).replace(/[^A-Za-z0-9_.:-]/g,'')||f;
function source(s,i){let url='';try{const u=new URL(s.url);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.hostname.includes('.')){u.search='';u.hash='';url=u.href;}}catch{};return {id:id(s.id,'source-'+i),label:str(s.label,100),url,kind:'web',available:!!url};}
function work(v,i){return {id:id(v.id,'work-'+i),title:str(v.title,110),status:['action','reply','waiting','verify','done','background'].includes(v.status)?v.status:'action',statusLabel:str(v.statusLabel,36),summary:str(v.summary,1600),nextAction:str(v.nextAction,400),latestProgress:str(v.latestProgress,500),updatedAt:str(v.updatedAt,50),sources:rows(v.sources,10).map(source)};}
function task(t,i){return {id:id(t.id,'task-'+i),title:str(t.title,110),summary:str(t.summary,900),status:t.status==='done'?'done':'active',at:str(t.at,50)};}
function daily(p,i){return {id:id(p.id,'project-'+i),title:str(p.title,110),summary:str(p.summary,900),tasks:rows(p.tasks,50).map(task),latest:p.latest&&typeof p.latest==='object'?task(p.latest,0):null,suggestions:(Array.isArray(p.suggestions)?p.suggestions:[]).slice(0,2).map(a=>str(a,140)).filter(Boolean)};}
export function sanitizeWorkspace(input){
  const v=input&&typeof input==='object'&&!Array.isArray(input)?input:{};
  const out={items:rows(v.items,180).map(work),recentProgress:rows(v.recentProgress,60).map(work),backgroundItems:rows(v.backgroundItems,40).map(work),dailyProjects:rows(v.dailyProjects,50).map(daily),updatedAt:str(v.updatedAt,50)};
  out.dailyRevision=createHash('sha256').update(JSON.stringify(out.dailyProjects)).digest('hex');
  out.dataFingerprint=createHash('sha256').update(JSON.stringify(out)).digest('hex');
  return out;
}
export async function readWorkspace(file){
  try{
    const s=await stat(file);if(!s.isFile()||s.size>1024*1024)throw new Error('workspace.json must be at most 1 MiB');
    return sanitizeWorkspace(JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/u,'')));
  }catch(e){
    if(e.code==='ENOENT')return sampleWorkspace();
    return {...sanitizeWorkspace({}),unavailable:true,message:'workspace.json 无法读取，请检查 JSON 格式。'};
  }
}

