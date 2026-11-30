// Build 8adc35469a1dc891
/* GitHub Pages: threaded Wasm isolation and virtual large files from 20 MB parts. */
'use strict';
const BASE=new URL('./',self.location.href);
let manifestPromise;
const manifest=()=>manifestPromise??=fetch(new URL('chunks.json',BASE),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Missing chunk manifest');return r.json();});
const headers=original=>{const h=new Headers(original);h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy','require-corp');h.set('Cross-Origin-Resource-Policy','same-origin');return h;};
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
async function partBytes(part,cacheName){
 const url=new URL(part.path,BASE);const cache=await caches.open(cacheName);let response=await cache.match(url);let cached=!!response;
 if(!response)response=await fetch(url,{cache:'no-store'});
 if(!response.ok)throw Error('Could not load '+part.path+' ('+response.status+')');
 const data=new Uint8Array(await response.arrayBuffer());
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('');
 if(data.length!==part.size||hash!==part.sha256){if(cached)await cache.delete(url);throw Error('Chunk integrity check failed: '+part.path);}
 if(!cached)try{await cache.put(url,new Response(data));}catch{/* A full asset cache must not prevent playing. */}
 return data;
}
async function respond(request){
 const url=new URL(request.url);if(url.origin!==BASE.origin)return fetch(request);
 const path=url.pathname.slice(BASE.pathname.length);const data=await manifest();const file=data.files[path];
 if(file){
  let index=0;const stream=new ReadableStream({async pull(controller){try{if(index===file.parts.length){controller.close();return;}controller.enqueue(await partBytes(file.parts[index++],'cf-parts-'+data.version));}catch(error){controller.error(error);}},cancel(){index=file.parts.length;}});
  return new Response(stream,{headers:headers({'Content-Type':file.type,'Content-Length':String(file.size),'Cache-Control':'no-store'})});
 }
 const response=await fetch(request);return new Response(response.body,{status:response.status,statusText:response.statusText,headers:headers(response.headers)});
}
self.addEventListener('fetch',event=>{if(new URL(event.request.url).origin===BASE.origin)event.respondWith(respond(event.request).catch(()=>fetch(event.request)));});
