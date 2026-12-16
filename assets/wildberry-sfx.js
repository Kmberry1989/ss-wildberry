/* S.S. Wildberry procedural SFX — WebAudio synth, no audio files.
   Picks: localStorage wildberrySfxPicks {soundId: variantIndex}
   Volume/mute: wildberrySfxVolume (0..1), wildberrySfxMuted ('1'/'0')
   Usage: WildberrySFX.play('cannonFire'); WildberrySFX.startLoop('waves'); */
(function(){
'use strict';
var SOUNDS=[
 // id, label, group
 ['tap','UI Tap','Interface'],['sailWhoosh','Sail Whoosh','Voyage'],
 ['arrivalChime','Arrival Chime','Voyage'],['puzzlePlace','Puzzle Place','Puzzle'],
 ['puzzleCorrect','Puzzle Correct','Puzzle'],['solveFanfare','Solve Fanfare','Puzzle'],
 ['coin','Coin','Rewards'],['chestOpen','Chest Open','Rewards'],
 ['chatterChirp','Chatter Chirp','Captain Chatter'],['chatterQuestion','Chatter Question','Captain Chatter'],
 ['cannonCreak','Cannon Aim Creak','Bubble Cannon'],['cannonFire','Cannon Fire Boom','Bubble Cannon'],
 ['bubblePop','Bubble Pop','Bubble Cannon'],['clusterSplash','Cluster Fall Splash','Bubble Cannon'],
 ['reflexStar','Reflex Star','Bubble Cannon'],['winFanfare','Win Fanfare','Rewards'],
 ['swordSwing','Sword Swing','Combat'],['blockImpact','Block Impact','Combat'],
 ['hit','Hit','Combat'],['knockdown','Knockdown','Combat'],
 ['jump','Jump','Movement'],['land','Land','Movement'],['splash','Splash','Water'],
 ['gullCry','Gull Cry','Creatures'],['dolphinChirp','Dolphin Chirp','Creatures'],
 ['whaleSpout','Whale Spout','Creatures'],['thunder','Thunder','Weather'],
 ['rainLoop','Rain Loop','Weather'],['wavesLoop','Ambient Waves Loop','Water'],
 ['danceBeat','Dance Beat','Celebration']
];
var VARIANT_NAMES=['Classic','Bright','Deep'];
var LOOP_IDS={rainLoop:1,wavesLoop:1,danceBeat:1};
var ctx=null,master=null,analyser=null,noiseBuf=null;
var picks={},volume=0.8,muted=false;
try{picks=JSON.parse(localStorage.getItem('wildberrySfxPicks')||'{}')||{};}catch(e){picks={};}
try{var v=parseFloat(localStorage.getItem('wildberrySfxVolume'));if(!isNaN(v))volume=Math.min(1,Math.max(0,v));
 muted=localStorage.getItem('wildberrySfxMuted')==='1';}catch(e){}
function save(){try{localStorage.setItem('wildberrySfxPicks',JSON.stringify(picks));
 localStorage.setItem('wildberrySfxVolume',String(volume));
 localStorage.setItem('wildberrySfxMuted',muted?'1':'0');}catch(e){}}
function ensure(){
 if(ctx)return ctx;
 var AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;
 ctx=new AC();
 master=ctx.createGain();master.gain.value=muted?0:volume;
 analyser=ctx.createAnalyser();analyser.fftSize=256;
 master.connect(analyser);analyser.connect(ctx.destination);
 var len=ctx.sampleRate*2;noiseBuf=ctx.createBuffer(1,len,ctx.sampleRate);
 var d=noiseBuf.getChannelData(0),last=0;
 for(var i=0;i<len;i++){var w=Math.random()*2-1;last=(last+0.02*w)/1.02;d[i]=w*0.55+last*1.6;}
 return ctx;
}
function unlock(){var c=ensure();if(c&&c.state==='suspended')c.resume();return c;}
['pointerdown','keydown','touchstart'].forEach(function(ev){
 window.addEventListener(ev,function h(){unlock();},{passive:true});
});
function now(){return ctx.currentTime;}
function tone(f0,f1,dur,type,gain,delay){
 var t=now()+(delay||0),o=ctx.createOscillator(),g=ctx.createGain();
 o.type=type||'sine';o.frequency.setValueAtTime(Math.max(20,f0),t);
 o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+dur);
 g.gain.setValueAtTime(0.0001,t);
 g.gain.exponentialRampToValueAtTime(gain||0.2,t+0.012);
 g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
 o.connect(g);g.connect(master);o.start(t);o.stop(t+dur+0.05);
 return o;
}
function noise(dur,filterType,f0,f1,gain,delay,q){
 var t=now()+(delay||0),s=ctx.createBufferSource();s.buffer=noiseBuf;s.loop=true;
 var f=ctx.createBiquadFilter();f.type=filterType||'lowpass';f.Q.value=q||0.8;
 f.frequency.setValueAtTime(f0,t);
 f.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t+dur);
 var g=ctx.createGain();g.gain.setValueAtTime(0.0001,t);
 g.gain.exponentialRampToValueAtTime(gain||0.2,t+0.015);
 g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
 s.connect(f);f.connect(g);g.connect(master);s.start(t);s.stop(t+dur+0.05);
 return s;
}
function arp(notes,step,type,gain,noteDur){
 notes.forEach(function(n,i){tone(n,n,noteDur||0.22,type,gain,i*step);});
}
/* variant character: 0 classic, 1 bright (higher, edgier wave), 2 deep (lower, softer) */
function vp(v){return{m:[1,1.335,0.749][v]||1,
 wave:['triangle','square','sine'][v]||'triangle',
 soft:['sine','triangle','sine'][v]||'sine',
 g:[1,0.8,1.1][v]||1};}
var RECIPES={
 tap:function(p){tone(660*p.m,520*p.m,0.07,p.wave,0.12*p.g);},
 sailWhoosh:function(p){noise(1.4,'bandpass',300,1400*p.m,0.16*p.g,0,1.2);
   noise(1.4,'bandpass',900*p.m,260,0.1*p.g,0.25,1.2);},
 arrivalChime:function(p){arp([523,659,784].map(function(n){return n*p.m;}),0.13,p.soft,0.16*p.g,0.5);},
 puzzlePlace:function(p){tone(340*p.m,240*p.m,0.09,'sine',0.2*p.g);noise(0.05,'highpass',1800,2400,0.05,0);},
 puzzleCorrect:function(p){arp([659,880].map(function(n){return n*p.m;}),0.09,p.wave,0.14*p.g,0.25);},
 solveFanfare:function(p){arp([523,659,784,1047].map(function(n){return n*p.m;}),0.11,p.wave,0.16*p.g,0.45);
   tone(1319*p.m,1319*p.m,0.6,p.soft,0.12*p.g,0.46);},
 coin:function(p){tone(988*p.m,988*p.m,0.08,'square',0.07*p.g);
   tone(1319*p.m,1319*p.m,0.28,'square',0.07*p.g,0.08);},
 chestOpen:function(p){noise(0.35,'bandpass',500,900*p.m,0.1*p.g,0,4);
   arp([784,988,1175].map(function(n){return n*p.m;}),0.08,p.soft,0.13*p.g,0.4);},
 chatterChirp:function(p){[0,0.09,0.18].forEach(function(d,i){
   tone((1500+i*260)*p.m,(2100+i*200)*p.m,0.07,'sine',0.11*p.g,d);});},
 chatterQuestion:function(p){tone(880*p.m,1175*p.m,0.16,p.soft,0.14*p.g);
   tone(1175*p.m,1568*p.m,0.22,p.soft,0.14*p.g,0.17);},
 cannonCreak:function(p){tone(140*p.m,95*p.m,0.4,'sawtooth',0.045*p.g);
   noise(0.4,'bandpass',700,420,0.05*p.g,0,6);},
 cannonFire:function(p){noise(0.7,'lowpass',900*p.m,60,0.5*p.g);
   tone(120*p.m,38,0.65,'sine',0.55*p.g);noise(0.18,'highpass',1200,3000,0.12,0);},
 bubblePop:function(p){tone(520*p.m,980*p.m,0.09,'sine',0.22*p.g);
   noise(0.05,'bandpass',1600*p.m,900,0.08,0,3);},
 clusterSplash:function(p){noise(0.8,'bandpass',500,1800*p.m,0.2*p.g,0,0.7);
   [0.1,0.22,0.34].forEach(function(d,i){tone((700-i*120)*p.m,420*p.m,0.12,'sine',0.07*p.g,d);});},
 reflexStar:function(p){arp([1047,1319,1568,2093].map(function(n){return n*p.m;}),0.06,p.soft,0.12*p.g,0.3);},
 winFanfare:function(p){arp([523,659,784,1047,784,1047].map(function(n){return n*p.m;}),0.13,p.wave,0.16*p.g,0.4);
   tone(1319*p.m,1319*p.m,0.9,p.soft,0.15*p.g,0.8);
   noise(0.8,'highpass',3000,5000,0.04,0.7);},
 swordSwing:function(p){noise(0.22,'bandpass',2400*p.m,500,0.16*p.g,0,2.5);},
 blockImpact:function(p){tone(2200*p.m,1700*p.m,0.28,'square',0.05*p.g);
   tone(3300*p.m,2600*p.m,0.2,'sine',0.09*p.g);noise(0.08,'highpass',2500,4000,0.1,0);},
 hit:function(p){tone(190*p.m,80,0.18,'sine',0.32*p.g);noise(0.12,'lowpass',700,200,0.2*p.g,0);},
 knockdown:function(p){tone(150*p.m,45,0.5,'sine',0.45*p.g);
   noise(0.45,'lowpass',600,90,0.3*p.g,0.02);
   [0.25,0.4].forEach(function(d){tone(900*p.m,700*p.m,0.08,'sine',0.05*p.g,d);});},
 jump:function(p){tone(300*p.m,640*p.m,0.18,p.soft,0.14*p.g);},
 land:function(p){noise(0.14,'lowpass',500,140,0.2*p.g);tone(130*p.m,70,0.14,'sine',0.2*p.g);},
 splash:function(p){noise(0.6,'bandpass',900,2400*p.m,0.18*p.g,0,0.6);
   noise(0.5,'lowpass',1400,400,0.1*p.g,0.08);},
 gullCry:function(p){[0,0.22].forEach(function(d){
   tone(1350*p.m,950*p.m,0.18,'sawtooth',0.045*p.g,d);
   tone(1800*p.m,1250*p.m,0.16,'sine',0.08*p.g,d);});},
 dolphinChirp:function(p){[0,0.1,0.2,0.3].forEach(function(d,i){
   tone((1900+i*300)*p.m,(2600+i*240)*p.m,0.08,'sine',0.09*p.g,d);});},
 whaleSpout:function(p){noise(1.1,'bandpass',600,2000*p.m,0.16*p.g,0,0.8);
   tone(220*p.m,330*p.m,0.9,'sine',0.07*p.g,0.1);},
 thunder:function(p){noise(2.2,'lowpass',420*p.m,55,0.42*p.g);
   noise(0.5,'lowpass',1200,300,0.18*p.g,0);tone(70*p.m,36,1.8,'sine',0.3*p.g,0.05);},
 rainLoop:function(p){noise(2.5,'highpass',1800,2600*p.m,0.07*p.g);},
 wavesLoop:function(p){noise(3,'lowpass',700*p.m,320,0.14*p.g);
   noise(3,'bandpass',500,1100*p.m,0.06*p.g,0.4,0.7);},
 danceBeat:function(p){[0,0.25,0.5,0.75].forEach(function(d,i){
   tone(i%2?98*p.m:73*p.m,45,0.16,'sine',0.34*p.g,d);
   if(i%2)noise(0.06,'highpass',5000,7000,0.06,d);
   tone((523*Math.pow(1.26,i%3))*p.m,(523*Math.pow(1.26,i%3))*p.m,0.14,p.wave,0.07*p.g,d);});}
};
var loops={};
function play(id,variant){
 var c=unlock();if(!c||muted)return false;
 var v=(variant!==undefined?variant:(picks[id]||0))|0;
 v=Math.min(2,Math.max(0,v));
 var fn=RECIPES[id];if(!fn)return false;
 try{fn(vp(v));}catch(e){return false;}
 return true;
}
function startLoop(id,variant){
 if(!LOOP_IDS[id])return play(id,variant);
 stopLoop(id);
 var step=function(){play(id,variant);};
 step();
 var period=id==='danceBeat'?1000:(id==='rainLoop'?2300:2800);
 loops[id]=setInterval(step,period);
 return true;
}
function stopLoop(id){if(loops[id]){clearInterval(loops[id]);delete loops[id];}}
function setPick(id,v){picks[id]=Math.min(2,Math.max(0,v|0));save();}
window.WildberrySFX={
 play:play,startLoop:startLoop,stopLoop:stopLoop,unlock:unlock,
 sounds:SOUNDS.map(function(s){return{id:s[0],label:s[1],group:s[2],
   variants:VARIANT_NAMES.slice(),loop:!!LOOP_IDS[s[0]]};}),
 get picks(){return Object.assign({},picks);},
 setPick:setPick,
 getPick:function(id){return picks[id]||0;},
 get volume(){return volume;},
 setVolume:function(v){volume=Math.min(1,Math.max(0,+v||0));save();
   if(master)master.gain.value=muted?0:volume;},
 get muted(){return muted;},
 setMuted:function(m){muted=!!m;save();if(master)master.gain.value=muted?0:volume;},
 get analyser(){unlock();return analyser;},
 get context(){return ctx;}
};
/* gentle UI tap on buttons, opt out with data-no-sfx */
document.addEventListener('click',function(e){
 var b=e.target&&e.target.closest?e.target.closest('button'):null;
 if(b&&!b.hasAttribute('data-no-sfx'))play('tap');
},true);
})();
