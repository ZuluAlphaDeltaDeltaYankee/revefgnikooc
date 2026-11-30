/* Browser output for the original Gear music and PCM sound channels. */
(() => {
'use strict';
let context,master,analyser,musicGain,musicNode,musicUrl,musicPath='',wantedMusic=false,pausedMusic=false,musicVolume=1;
const music=new Audio();music.preload='auto';music.onended=()=>{if(!music.loop)wantedMusic=false;};const buffers=new Map(),voices=new Map();let startedVoices=0,peak=0;
const button=()=>document.querySelector('#enable-sound');
function ensure(){if(context)return context;context=new (window.AudioContext||window.webkitAudioContext)();master=context.createGain();master.gain.value=.8;analyser=context.createAnalyser();analyser.fftSize=512;master.connect(analyser);analyser.connect(context.destination);musicGain=context.createGain();musicGain.gain.value=musicVolume;musicGain.connect(master);musicNode=context.createMediaElementSource(music);musicNode.connect(musicGain);context.onstatechange=refresh;refresh();return context;}
function refresh(){const b=button();if(b)b.hidden=!!context&&context.state==='running';}
async function unlock(){try{ensure();await context.resume();if(wantedMusic&&!pausedMusic)await music.play();}catch{}refresh();}
addEventListener('pointerdown',unlock,{capture:true,passive:true});addEventListener('keydown',unlock,{capture:true});
function stop(channel){const v=voices.get(channel);if(!v)return;voices.delete(channel);try{v.source.stop();}catch{}v.source.disconnect();v.gain.disconnect();v.pan.disconnect();}
function play(channel,key,ptr,count,rate,offset,loop,slot,heap){
 ensure();stop(channel);if(count<=0||rate<8000)return;
 let buffer=buffers.get(key);if(!buffer){buffer=context.createBuffer(1,count,rate);const dst=buffer.getChannelData(0);let maximum=0;for(let i=0;i<count;i++){const v=heap[(ptr>>>1)+i]/32768;dst[i]=v;maximum=Math.max(maximum,Math.abs(v));}peak=Math.max(peak,maximum);buffers.set(key,buffer);}
 const source=context.createBufferSource(),gain=context.createGain(),pan=context.createStereoPanner();source.buffer=buffer;source.loop=!!loop;source.connect(gain);gain.connect(pan);pan.connect(master);const memory=new Uint32Array(heap.buffer);const voice={source,gain,pan};voices.set(channel,voice);startedVoices++;
 source.onended=()=>{if(voices.get(channel)!==voice)return;voices.delete(channel);source.disconnect();gain.disconnect();pan.disconnect();if(slot){memory[slot>>>2]=0;memory[(slot+4)>>>2]=0;}};
 const start=loop?(offset/rate)%buffer.duration:Math.min(Math.max(0,offset/rate),Math.max(0,buffer.duration-.00001));source.start(0,start);refresh();
}
function volume(channel,left,right){const v=voices.get(channel);if(!v)return;left=Math.max(0,Math.min(1,left));right=Math.max(0,Math.min(1,right));const high=Math.max(left,right);v.gain.gain.setValueAtTime(high,context.currentTime);v.pan.pan.setValueAtTime(high?(right-left)/high:0,context.currentTime);}
function speed(channel,value){const v=voices.get(channel);if(v)v.source.playbackRate.setValueAtTime(Math.max(.01,value),context.currentTime);}
function setMusic(fs,path,offset,length,loop){
 ensure();wantedMusic=true;pausedMusic=false;
 if(musicPath!==path){music.pause();const data=new Uint8Array(length),stream=fs.open('/game.apk','r');try{if(fs.read(stream,data,0,length,offset)!==length)throw Error('Incomplete music asset');}finally{fs.close(stream);}if(musicUrl)URL.revokeObjectURL(musicUrl);music.src=musicUrl=URL.createObjectURL(new Blob([data],{type:'audio/mp4'}));musicPath=path;}
 music.loop=!!loop;music.play().catch(refresh);refresh();
}
function musicCommand(command,value){ensure();if(command==='stop'){wantedMusic=false;music.pause();music.currentTime=0;}if(command==='pause'){pausedMusic=true;music.pause();}if(command==='resume'){pausedMusic=false;wantedMusic=true;music.play().catch(refresh);}if(command==='volume'){musicVolume=Math.max(0,Math.min(1,value));musicGain.gain.setValueAtTime(musicVolume,context.currentTime);}refresh();}
function stopAll(){for(const channel of voices.keys())stop(channel);musicCommand('stop');}
setInterval(()=>{const output=document.querySelector('#audio-state');if(!output)return;let rms=0;if(analyser&&context.state==='running'){const samples=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(samples);rms=Math.sqrt(samples.reduce((a,v)=>a+v*v,0)/samples.length);}output.textContent=JSON.stringify({context:context?.state||'not-created',music:musicPath,musicTime:music.currentTime,musicPlaying:!music.paused,musicVolume,voices:voices.size,startedVoices,pcmPeak:peak,outputRms:rms});},500);
globalThis.CFAudio={play,volume,speed,stop,drop:key=>buffers.delete(key),music:setMusic,musicCommand,stopAll,unlock,isPlaying:()=>wantedMusic&&!pausedMusic,isPaused:()=>pausedMusic,position:()=>music.currentTime};
})();
