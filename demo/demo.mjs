
import {sampleWorkspace} from '../src/sample-data.mjs';
const model=sampleWorkspace();
const name='builtin:orbit:demo';
window.__SOPHIA_SIDEBAR_CONFIG__={orbitKey:'demo',binding:'localDemoBridge'};
const host=document.querySelector('[data-app-shell-main-content-top-fade]');
const original=document.querySelector('[data-demo-stock]');
const trigger=document.querySelector('[data-demo-dot]');
const shell=document.querySelector('[data-demo-new]');
trigger.dataset.sidebarDestination=name;
function openDemo(){
  trigger.setAttribute('aria-current','page');original.hidden=true;host.hidden=false;
  window.__sophiaSidebar__?.sync();
  const s=window.__sophiaSidebar__?.getState();if(s?.mounted)window.__sophiaSidebar__.setData(model,s.generation);
}
trigger.addEventListener('click',openDemo);
shell.addEventListener('click',()=>{trigger.removeAttribute('aria-current');host.hidden=true;original.hidden=false;});
function art(i){
  const canvas=document.createElement('canvas');canvas.width=780;canvas.height=490;
  const c=canvas.getContext('2d'), gold=i===1;
  const g=c.createLinearGradient(0,0,780,490);g.addColorStop(0,gold?'#181828':'#051a24');g.addColorStop(1,gold?'#653f47':'#345a57');c.fillStyle=g;c.fillRect(0,0,780,490);
  c.save();c.translate(570,240);c.rotate(gold?-.43:.35);
  for(let j=0;j<26;j++){c.strokeStyle=gold?'rgba(255,197,158,.48)':'rgba(167,242,223,.48)';c.lineWidth=j%4===0?2:1;c.beginPath();c.ellipse(0,0,47+j*5,103+j*3,0,0,7);c.stroke();}c.restore();
  c.fillStyle=gold?'#ffdaba':'#caf3de';c.font='18px sans-serif';c.fillText('AFTERLIGHT / SCREENING SERIES',54,67);c.font='700 64px Microsoft YaHei, sans-serif';c.fillText(gold?'城中倒影':'夜潮余光',50,268);c.font='15px sans-serif';c.fillText('DESIGN STUDY 0'+(i+1)+'  /  EXAMPLE STUDIO',55,417);
  return canvas.toDataURL('image/jpeg',.88);
}
const artworks=[art(0),art(1)];
const projects=[{id:'screening',label:'暮色放映',face:'work',online:true},{id:'studio',label:'折叠展厅',face:'daily',online:true}];
const entries=[{id:'art-1',label:'海报 · 夜潮余光.jpg',relative:'art-1.jpg',kind:'image',bytes:85000},{id:'art-2',label:'海报 · 城中倒影.jpg',relative:'art-2.jpg',kind:'image',bytes:84000},{id:'run',label:'放映清单.md',relative:'run.md',kind:'document',bytes:260}];
window.localDemoBridge=raw=>{
  const msg=JSON.parse(raw);const {requestId,generation,action,asset}=msg;
  let reply;
  if(action==='refresh')reply={ok:true,data:model};
  else if(action==='assetBrowse')reply={ok:true,asset:{projects,relative:'',entries:asset.projectId?entries.filter(e=>!asset.query||e.label.includes(asset.query)):[]}};
  else{
    const n=entries.findIndex(i=>i.relative===asset?.relative);
    const e=entries[n];reply=e?{ok:true,asset:{...e,projectId:asset.projectId,bytes:e.bytes,absolutePath:'D:\\Example Assets\\'+e.label,...(n<2?{preview:artworks[n],thumbnail:artworks[n]}:{previewText:'暮色放映\n18:30 检查场地\n19:00 开场与放映'})}}:{ok:false,message:'无示例预览'};
  }
  setTimeout(()=>window.__sophiaSidebar__?.receive({requestId,generation,...reply}),50);
};
const composer=document.querySelector('[data-composer-markdown]');
const messages=document.querySelector('.messages-scroll');
document.querySelector('[data-demo-send]').addEventListener('click',()=>{
  const t=composer.textContent.trim();
  if(!t)return;
  const row=document.createElement('div');row.className='message-row self';
  const b=document.createElement('p');b.className='message-bubble message-body';b.textContent=t;b.dataset.messageId='demo-'+Date.now();
  row.append(b);messages.append(row);composer.textContent='';messages.scrollTop=messages.scrollHeight;
});
openDemo();
await import('../src/workbench.js');
openDemo();

