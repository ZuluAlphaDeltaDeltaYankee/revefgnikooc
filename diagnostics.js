/* Local-only rolling diagnostics. No uploads, save contents, or input recordings. */
(() => {
'use strict';
const KEY='cf-diagnostics-v1',MAX=1200,MAX_BYTES=300000;
let history=[];try{history=JSON.parse(localStorage.getItem(KEY)||'[]');if(!Array.isArray(history))history=[];}catch{}
const session=crypto.randomUUID(),started=Date.now();let dirty=false,storageError=false,lastFrame=0,frames=0,lastSample=performance.now(),lastMode='',build='unknown';
function clean(value){return String(value).replace(/(?:guest-)?[0-9a-f]{32,}/gi,'[redacted-id]').replace(/((?:token|secret|password|authorization)\s*[=:]\s*)[^\s,;]+/gi,'$1[redacted]').slice(0,700);}
function flush(){if(!dirty)return;try{let output=JSON.stringify(history);while(output.length>MAX_BYTES&&history.length>1){history.splice(0,Math.max(1,Math.floor(history.length/10)));output=JSON.stringify(history);}localStorage.setItem(KEY,output);dirty=false;}catch{storageError=true;}}
function event(type,data={}){history.push({time:new Date().toISOString(),session,type,data});if(history.length>MAX)history.splice(0,history.length-MAX);dirty=true;if(/error|abort|reset|lost|pagehide|boot|freeze|reload|retry/.test(type))flush();}
function native(message){const s=String(message);if(/\[(offline-reset|offline-state|offline-transition|offline-wallet|guest-protocol|guest-service|graphics)\]|ERROR|REJECTION|abort|out of memory|unreachable|exception|failed/i.test(s))event(/offline-reset/.test(s)?'native-reset':'runtime',{message:clean(s)});}
const original={};for(const level of ['log','warn','error']){original[level]=console[level].bind(console);console[level]=(...args)=>{original[level](...args);if(level!=='log'||/^\[(guest-protocol|guest-service)\]/.test(String(args[0])))event(level==='log'?'guest':'console-'+level,{message:clean(args.map(v=>typeof v==='string'?v:v?.message||String(v)).join(' '))});};}
const previous=history.at(-1);event('boot',{previousSession:previous?.session,previousEvent:previous?.type,previousTime:previous?.time,navigation:performance.getEntriesByType('navigation')[0]?.type||'unknown',wasDiscarded:!!document.wasDiscarded,isolated:!!globalThis.crossOriginIsolated,path:location.pathname,browser:navigator.userAgent,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio});
window.addEventListener('error',e=>event('error',{message:clean(e.message||'resource load error'),source:clean(e.filename||e.target?.src||''),line:e.lineno} ),true);
window.addEventListener('unhandledrejection',e=>event('error-rejection',{message:clean(e.reason?.stack||e.reason)}));
for(const name of ['pagehide','pageshow','freeze','resume','online','offline'])window.addEventListener(name,e=>{event(name,{persisted:e.persisted,visibility:document.visibilityState});flush();});
document.addEventListener('visibilitychange',()=>{event('visibility',{state:document.visibilityState});flush();});
window.addEventListener('resize',()=>event('resize',{viewport:[innerWidth,innerHeight],dpr:devicePixelRatio}));
function frame(mode){const now=performance.now();if(lastFrame&&now-lastFrame>3000)event('frame-gap',{seconds:+((now-lastFrame)/1000).toFixed(2),visibility:document.visibilityState});if(!lastFrame){event('first-frame',{mode});lastSample=now;frames=0;}lastFrame=now;frames++;lastMode=mode;if(now-lastSample>=10000){event('performance',{fps:+(frames*1000/(now-lastSample)).toFixed(1),mode,jsHeapBytes:performance.memory?.usedJSHeapSize,visibility:document.visibilityState});lastSample=now;frames=0;}}
function download(){event('user-reported-reset',{secondsSinceLastFrame:lastFrame?+((performance.now()-lastFrame)/1000).toFixed(2):null});flush();const report={format:'cf-diagnostics-v1',build,exportedAt:new Date().toISOString(),session,startedAt:new Date(started).toISOString(),storageError,note:'Local diagnostic events only; no save files or recorded clicks. Earlier sessions are included to diagnose reloads.',events:history};const a=document.createElement('a');const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));a.href=url;a.download='cooking-fever-logs-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function attach(){const canvas=document.querySelector('#canvas');for(const type of ['webglcontextlost','webglcontextrestored'])canvas?.addEventListener(type,()=>event(type,{visibility:document.visibilityState}));}

setInterval(()=>{if(lastFrame&&performance.now()-lastFrame>15000)event('no-recent-frames',{seconds:Math.round((performance.now()-lastFrame)/1000),visibility:document.visibilityState});flush();},5000);
globalThis.CFDiagnostics={event,native,frame,download,setBuild:v=>{build=v;event('build',{version:v});}};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',attach,{once:true});else attach();
})();
