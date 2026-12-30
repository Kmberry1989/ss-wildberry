/* S.S. Wildberry procedural SFX — WebAudio synth, no audio files.
   Picks: localStorage wildberrySfxPicks {soundId: variantIndex}
   Default variant is Deep (2) for every sound; explicit picks win.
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
['winFanfare','Win Fanfare','Rewards'],
 ['swordSwing','Sword Swing','Combat'],['blockImpact','Block Impact','Combat'],
 ['hit','Hit','Combat'],['knockdown','Knockdown','Combat'],
 ['jump','Jump','Movement'],['land','Land','Movement'],['splash','Splash','Water'],
 ['gullCry','Gull Cry','Creatures'],['dolphinChirp','Dolphin Chirp','Creatures'],
 ['whaleSpout','Whale Spout','Creatures'],['thunder','Thunder','Weather'],
 ['wavesLoop','Ambient Waves Loop','Water'],
 ['danceBeat','Dance Beat','Celebration'],
 ['letterTap','Letter Tap','Crossword'],['letterErase','Letter Erase','Crossword'],
 ['wordFilled','Word Filled','Crossword'],['scrollUnroll','Scroll Unroll','Crossword'],
 ['chestRattle','Chest Rattle','Rewards'],['coinPour','Coin Pour','Rewards'],
 ['confused','Gentle Confusion','Crossword'],['hintSparkle','Hint Sparkle','Crossword'],
 ['voyageMusic','Voyage Music','Voyage']
];
var VARIANT_NAMES=['Classic','Bright','Deep'];
var LOOP_IDS={wavesLoop:1,danceBeat:1,voyageMusic:1};
var ctx=null,master=null,analyser=null,noiseBuf=null,whiteBuf=null;
var picks={},volume=0.9,muted=false;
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
 /* compressor lets the Deep cannon/pop recipes hit audibly without clipping */
 var comp=ctx.createDynamicsCompressor();
 comp.threshold.value=-18;comp.knee.value=24;comp.ratio.value=6;
 comp.attack.value=0.003;comp.release.value=0.18;
 master.connect(comp);comp.connect(analyser);analyser.connect(ctx.destination);
 var len=ctx.sampleRate*2;noiseBuf=ctx.createBuffer(1,len,ctx.sampleRate);
 var d=noiseBuf.getChannelData(0),last=0;
 for(var i=0;i<len;i++){var w=Math.random()*2-1;last=(last+0.02*w)/1.02;d[i]=w*0.55+last*1.6;}
 /* plain white noise for whoosh/soft sounds — the pink-ish buffer above
    carries heavy low end that reads as an impact thump */
 whiteBuf=ctx.createBuffer(1,len,ctx.sampleRate);
 var wd=whiteBuf.getChannelData(0);
 for(var j=0;j<len;j++)wd[j]=Math.random()*2-1;
 return ctx;
}
var primed=false;
function unlock(){
 var c=ensure();if(!c)return c;
 if(c.state==='suspended')c.resume();
 if(!primed){primed=true;
  /* silent prime buffer: fully unlocks output on iOS/Safari */
  try{var b=c.createBuffer(1,1,c.sampleRate),src=c.createBufferSource();
   src.buffer=b;src.connect(master);src.start(0);}catch(e){}
 }
 return c;
}
['pointerdown','keydown','touchstart'].forEach(function(ev){
 window.addEventListener(ev,function h(){unlock();},{passive:true});
});
function now(){return ctx.currentTime;}
function tone(f0,f1,dur,type,gain,delay,attack){
 var t=now()+(delay||0),o=ctx.createOscillator(),g=ctx.createGain();
 o.type=type||'sine';o.frequency.setValueAtTime(Math.max(20,f0),t);
 o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+dur);
 g.gain.setValueAtTime(0.0001,t);
 g.gain.exponentialRampToValueAtTime(gain||0.2,t+(attack||0.012));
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
/* Soft whoosh: white noise, bandpass sweeping up then back down, slow
   swell envelope (peak ~40% in), highpass floor so no low thump.
   No impact transient — for sail/wind/water/creature air sounds. */
function noiseSoft(dur,fBase,fPeak,gain,delay,q){
 var t=now()+(delay||0),s=ctx.createBufferSource();s.buffer=whiteBuf;s.loop=true;
 s.playbackRate.value=0.9+Math.random()*0.2;
 var hp=ctx.createBiquadFilter();hp.type='highpass';hp.frequency.value=240;
 var f=ctx.createBiquadFilter();f.type='bandpass';f.Q.value=q||0.9;
 f.frequency.setValueAtTime(fBase,t);
 f.frequency.exponentialRampToValueAtTime(fPeak,t+dur*0.45);
 f.frequency.exponentialRampToValueAtTime(Math.max(120,fBase*0.8),t+dur);
 var g=ctx.createGain();g.gain.setValueAtTime(0.0001,t);
 g.gain.linearRampToValueAtTime(gain||0.12,t+dur*0.4);
 g.gain.linearRampToValueAtTime(0.0001,t+dur);
 s.connect(hp);hp.connect(f);f.connect(g);g.connect(master);
 s.start(t);s.stop(t+dur+0.05);
 return s;
}
function arp(notes,step,type,gain,noteDur,attack){
 notes.forEach(function(n,i){tone(n,n,noteDur||0.22,type,gain,i*step,attack);});
}
/* variant character: 0 classic, 1 bright (higher, edgier wave), 2 deep (lower, softer) */
function vp(v){return{m:[1,1.335,0.749][v]||1,
 wave:['triangle','square','sine'][v]||'triangle',
 soft:['sine','triangle','sine'][v]||'sine',
 g:[1,0.8,1.1][v]||1};}
var RECIPES={
 tap:function(p){tone(660*p.m,520*p.m,0.07,p.wave,0.12*p.g);},
 sailWhoosh:function(p){noiseSoft(1.25,380,950*p.m,0.0195*p.g,0,0.8);
   noiseSoft(1.05,700,1700*p.m,0.0075*p.g,0.18,1.1);},
 arrivalChime:function(p){arp([523,659,784].map(function(n){return n*p.m;}),0.13,p.soft,0.14*p.g,0.5,0.045);},
 puzzlePlace:function(p){tone(430*p.m,320*p.m,0.11,'sine',0.13*p.g,0,0.025);},
 puzzleCorrect:function(p){arp([659,880].map(function(n){return n*p.m;}),0.09,p.wave,0.14*p.g,0.25);},
 solveFanfare:function(p){arp([523,659,784,1047].map(function(n){return n*p.m;}),0.11,p.wave,0.16*p.g,0.45);
   tone(1319*p.m,1319*p.m,0.6,p.soft,0.12*p.g,0.46);},
 coin:function(p){tone(988*p.m,988*p.m,0.09,'triangle',0.1*p.g,0,0.008);
   tone(1319*p.m,1319*p.m,0.3,'triangle',0.1*p.g,0.08,0.008);},
 chestOpen:function(p){noiseSoft(0.45,420,900*p.m,0.06*p.g,0,1.4);
   arp([784,988,1175].map(function(n){return n*p.m;}),0.08,p.soft,0.12*p.g,0.4,0.04);},
 chatterChirp:function(p){[0,0.09,0.18].forEach(function(d,i){
   tone((1500+i*260)*p.m,(2100+i*200)*p.m,0.08,'sine',0.1*p.g,d,0.03);});},
 chatterQuestion:function(p){tone(880*p.m,1175*p.m,0.17,p.soft,0.13*p.g,0,0.04);
   tone(1175*p.m,1568*p.m,0.24,p.soft,0.13*p.g,0.17,0.04);},
 cannonCreak:function(p){noiseSoft(0.14,480,720*p.m,0.016*p.g,0,3);
   tone(175*p.m,135*p.m,0.1,'triangle',0.01*p.g,0,0.035);},
 cannonFire:function(p){noise(0.7,'lowpass',900*p.m,60,0.65*p.g);
   tone(120*p.m,38,0.65,'sine',0.7*p.g);noise(0.18,'highpass',1200,3000,0.16,0);},
 bubblePop:function(p){tone(520*p.m,980*p.m,0.09,'sine',0.3*p.g);
   noise(0.05,'bandpass',1600*p.m,900,0.08,0,3);},
 clusterSplash:function(p){noiseSoft(0.8,520,1700*p.m,0.021*p.g,0,0.7);
   [0.12,0.24,0.36].forEach(function(d,i){tone((700-i*120)*p.m,420*p.m,0.13,'sine',0.009*p.g,d,0.03);});},
 winFanfare:function(p){arp([523,659,784,1047,784,1047].map(function(n){return n*p.m;}),0.13,p.wave,0.16*p.g,0.4);
   tone(1319*p.m,1319*p.m,0.9,p.soft,0.15*p.g,0.8);
   noise(0.8,'highpass',3000,5000,0.04,0.7);},
 swordSwing:function(p){noiseSoft(0.24,900,2600*p.m,0.0195*p.g,0,1.8);},
 blockImpact:function(p){tone(2200*p.m,1700*p.m,0.28,'square',0.05*p.g);
   tone(3300*p.m,2600*p.m,0.2,'sine',0.09*p.g);noise(0.08,'highpass',2500,4000,0.1,0);},
 hit:function(p){tone(190*p.m,80,0.18,'sine',0.32*p.g);noise(0.12,'lowpass',700,200,0.2*p.g,0);},
 knockdown:function(p){tone(150*p.m,45,0.5,'sine',0.45*p.g);
   noise(0.45,'lowpass',600,90,0.3*p.g,0.02);
   [0.25,0.4].forEach(function(d){tone(900*p.m,700*p.m,0.08,'sine',0.05*p.g,d);});},
 jump:function(p){tone(300*p.m,640*p.m,0.19,p.soft,0.12*p.g,0,0.035);},
 land:function(p){noise(0.14,'lowpass',500,140,0.2*p.g);tone(130*p.m,70,0.14,'sine',0.2*p.g);},
 splash:function(p){noiseSoft(0.65,800,2300*p.m,0.0195*p.g,0,0.6);
   noiseSoft(0.5,600,1300*p.m,0.009*p.g,0.1,0.8);},
 gullCry:function(p){[0,0.24].forEach(function(d){
   tone(1450*p.m,980*p.m,0.2,'triangle',0.07*p.g,d,0.05);
   tone(1900*p.m,1300*p.m,0.17,'sine',0.05*p.g,d,0.05);});},
 dolphinChirp:function(p){[0,0.1,0.2,0.3].forEach(function(d,i){
   tone((1900+i*300)*p.m,(2600+i*240)*p.m,0.09,'sine',0.08*p.g,d,0.03);});},
 whaleSpout:function(p){noiseSoft(1.15,550,1900*p.m,0.0165*p.g,0,0.8);
   tone(220*p.m,330*p.m,0.9,'sine',0.006*p.g,0.12,0.25);},
 thunder:function(p){noise(2.2,'lowpass',420*p.m,55,0.42*p.g);
   noise(0.5,'lowpass',1200,300,0.18*p.g,0);tone(70*p.m,36,1.8,'sine',0.3*p.g,0.05);},
 /* one soft swell; startLoop spaces these very far apart (18-30s) */
 wavesLoop:function(p){noiseSoft(3.4,420,850*p.m,0.0105*p.g,0,0.6);
   noiseSoft(2.8,650,1200*p.m,0.0045*p.g,0.6,0.8);},
 voyageMusic:function(p){arp([392,494,587,494].map(function(n){return n*p.m;}),0.85,p.soft,0.055*p.g,1.5,0.35);
   tone(196*p.m,196*p.m,3.4,p.soft,0.045*p.g,0,0.6);tone(294*p.m,294*p.m,3.4,p.soft,0.03*p.g,1.7,0.6);},
 letterTap:function(p){var d=0.94+Math.random()*0.12;
   noiseSoft(0.05,2400*d,3600*d,0.035*p.g,0,2.2);
   tone(740*p.m*d,560*p.m*d,0.055,p.soft,0.07*p.g,0,0.006);},
 letterErase:function(p){noiseSoft(0.09,1500,800,0.03*p.g,0,1.6);
   tone(420*p.m,300*p.m,0.08,p.soft,0.05*p.g,0,0.01);},
 wordFilled:function(p){arp([784,988,1175].map(function(n){return n*p.m;}),0.07,p.soft,0.11*p.g,0.32,0.02);
   noiseSoft(0.22,1800,3200,0.018*p.g,0.02,1.4);},
 scrollUnroll:function(p){noiseSoft(0.85,500,1500*p.m,0.045*p.g,0,0.9);
   noiseSoft(0.6,900,2200*p.m,0.025*p.g,0.18,1.2);
   tone(196*p.m,294*p.m,0.5,p.soft,0.035*p.g,0.1,0.18);},
 chestRattle:function(p){[0,0.07,0.15,0.24].forEach(function(d,i){
   tone((1500-i*180)*p.m,(1100-i*120)*p.m,0.05,'square',0.028*p.g,d,0.004);
   noise(0.045,'bandpass',2600-i*300,1800,0.05*p.g,d,4);});
   tone(150*p.m,90*p.m,0.16,'sine',0.12*p.g,0,0.008);},
 coinPour:function(p){for(var i=0;i<14;i++){
   tone((1500+Math.random()*1400)*p.m,(1900+Math.random()*1200)*p.m,0.09,'triangle',
     0.045*p.g,i*0.055+Math.random()*0.03,0.004);}
   noiseSoft(0.9,2600,4200,0.03*p.g,0.05,1.1);},
 confused:function(p){tone(587*p.m,554*p.m,0.22,p.soft,0.09*p.g,0,0.05);
   tone(494*p.m,466*p.m,0.34,p.soft,0.09*p.g,0.24,0.05);},
 hintSparkle:function(p){arp([1047,1319,1568].map(function(n){return n*p.m;}),0.06,p.soft,0.10*p.g,0.34,0.015);tone(2093*p.m,2093*p.m,0.28,p.soft,0.045*p.g,0.16,0.02);},
 danceBeat:function(p){[0,0.25,0.5,0.75].forEach(function(d,i){
   tone(i%2?98*p.m:73*p.m,45,0.16,'sine',0.34*p.g,d);
   if(i%2)noise(0.06,'highpass',5000,7000,0.06,d);
   tone((523*Math.pow(1.26,i%3))*p.m,(523*Math.pow(1.26,i%3))*p.m,0.14,p.wave,0.07*p.g,d);});}
};
var loops={};
/* minimum ms between retriggers — aim-drag must never spam the creak */
var THROTTLE={cannonCreak:900},lastPlayed={};
function play(id,variant){
 var c=unlock();if(!c||muted)return false;
 if(THROTTLE[id]){var tms=Date.now();
   if(lastPlayed[id]&&tms-lastPlayed[id]<THROTTLE[id])return false;
   lastPlayed[id]=tms;}
 var v=(variant!==undefined?variant:(picks[id]!==undefined?picks[id]:2))|0;
 v=Math.min(2,Math.max(0,v));
 var fn=RECIPES[id];if(!fn)return false;
 var run=function(){try{fn(vp(v));}catch(e){}};
 if(c.state!=='running'){
  /* context still resuming (first click): schedule once it is actually
     running instead of firing nodes into a suspended clock */
  var done=false;
  var go=function(){if(done)return;done=true;run();};
  try{c.resume().then(go,go);}catch(e){go();}
  setTimeout(go,350);
 }else run();
 return true;
}
function startLoop(id,variant){
 if(id==='rainLoop')return false; /* removed per Kyle — safe no-op */
 /* No background sounds in games (Kyle, Dec 23): waves/music loops may
    only be auditioned in the Sound Lab, never started by a game. */
 if((id==='wavesLoop'||id==='voyageMusic')&&
    !/sound-lab\.html$/.test(location.pathname))return false;
 if(!LOOP_IDS[id])return play(id,variant);
 stopLoop(id);
 var step=function(){
   play(id,variant);
   /* waves: one soft swell, then a long quiet gap (18-30s) */
   var period=id==='wavesLoop'?(18000+Math.random()*12000):(id==='voyageMusic'?6800:1000);
   loops[id]=setTimeout(step,period);
 };
 step();
 return true;
}
function stopLoop(id){if(loops[id]){clearTimeout(loops[id]);delete loops[id];}}
function setPick(id,v){picks[id]=Math.min(2,Math.max(0,v|0));save();}
window.WildberrySFX={
 play:play,startLoop:startLoop,stopLoop:stopLoop,unlock:unlock,
 sounds:SOUNDS.map(function(s){return{id:s[0],label:s[1],group:s[2],
   variants:VARIANT_NAMES.slice(),loop:!!LOOP_IDS[s[0]]};}),
 get picks(){return Object.assign({},picks);},
 setPick:setPick,
 getPick:function(id){return picks[id]!==undefined?picks[id]:2;},
 get volume(){return volume;},
 setVolume:function(v){volume=Math.min(1,Math.max(0,+v||0));save();
   if(master)master.gain.value=muted?0:volume;},
 get muted(){return muted;},
 setMuted:function(m){muted=!!m;save();if(master)master.gain.value=muted?0:volume;},
 get analyser(){unlock();return analyser;},
 get context(){return ctx;},
 state:function(){return{ctxState:ctx?ctx.state:'none',volume:volume,muted:muted,
   defaultVariant:2,primed:primed};}
};
/* gentle UI tap on buttons, opt out with data-no-sfx */
document.addEventListener('click',function(e){
 var b=e.target&&e.target.closest?e.target.closest('button'):null;
 if(b&&!b.hasAttribute('data-no-sfx'))play('tap');
},true);
})();
