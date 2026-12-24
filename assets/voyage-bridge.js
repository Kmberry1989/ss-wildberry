/* Voyage bridge: shared sound toggle + return-to-voyage rewards.
   No background sounds (Kyle, Dec 23): no ambience/music/waves loops in
   any game — only established reaction/action SFX play.
   Games launched with ?from=voyage&island=<id>&game=<id> show a return
   chip; coins earned in the game are banked into the voyage save. */
(function(){
'use strict';
var q=new URLSearchParams(location.search);
var fromVoyage=q.get('from')==='voyage';
var island=q.get('island')||'castleberry';
var game=q.get('game')||location.pathname.split('/').pop().replace('.html','');
var baseline=null,earned=0,started=false;
function sfx(){return window.WildberrySFX;}
function ensureAudible(){var s=sfx();if(!s)return;s.unlock();if(s.volume<0.7)s.setVolume(0.9);}
function startAmbience(){/* removed per Kyle — no background sounds */}
function stopAmbience(){var s=sfx();if(!s)return;started=false;
  s.stopLoop('wavesLoop');s.stopLoop('voyageMusic');}
['pointerdown','touchstart','keydown'].forEach(function(ev){
  window.addEventListener(ev,function(){ensureAudible();paint();},{passive:true});
});
var toggle=null;
function paint(){if(toggle)toggle.textContent=(sfx()&&sfx().muted)?'Sound off':'Sound on';}
function makeToggle(){
  if(document.getElementById('soundToggle')||document.getElementById('mute'))return;
  toggle=document.createElement('button');toggle.id='wbSoundToggle';toggle.type='button';
  toggle.style.cssText='position:fixed;right:10px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:9999;'+
    'background:rgba(16,42,58,.92);color:#f4ecd8;border:1.5px solid rgba(244,236,216,.5);border-radius:999px;'+
    'padding:8px 14px;font:800 13px -apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer';
  toggle.onclick=function(e){e.stopPropagation();var s=sfx();if(!s)return;
    ensureAudible();s.setMuted(!s.muted);
    if(s.muted)stopAmbience();else s.play('coin');
    paint();};
  document.body.appendChild(toggle);paint();
}
function scanCoins(){
  var max=0,els=document.querySelectorAll('#score,#coins,#scoreEl,.coins');
  els.forEach(function(el){var m=(el.textContent||'').match(/(\d+)\s*coins/);
    if(m)max=Math.max(max,+m[1]);});
  if(!els.length){var m=(document.body.innerText||'').match(/(\d+)\s*coins/g);
    if(m)m.forEach(function(t){max=Math.max(max,parseInt(t,10)||0);});}
  return max;
}
var chip=null;
function updateEarned(){
  var now=scanCoins();
  if(baseline===null)baseline=now;
  earned=Math.max(earned,now-baseline);
  if(chip)chip.textContent='Return to Voyage'+(earned>0?' · +'+earned+' coins':'');
  return earned;
}
function returnNow(){
  updateEarned();
  try{localStorage.setItem('wb-voyage-return',JSON.stringify(
    {island:island,game:game,coins:earned,at:Date.now()}));}catch(e){}
  var url='index.html?return=1&island='+encodeURIComponent(island);
  if(window.WBTransition)WBTransition.go(url,'voyage');
  else location.href=url;
}
function makeReturn(){
  if(!fromVoyage)return;
  chip=document.createElement('button');chip.id='wbReturnVoyage';chip.type='button';
  chip.style.cssText='position:fixed;left:10px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:9999;'+
    'background:#b7791f;color:#fff;border:1.5px solid #e0a83c;border-radius:999px;'+
    'padding:10px 16px;font:800 14px -apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer;'+
    'box-shadow:0 4px 16px rgba(10,32,44,.4)';
  chip.onclick=function(e){e.stopPropagation();returnNow();};
  document.body.appendChild(chip);updateEarned();
  setInterval(updateEarned,700);
}
function init(){makeToggle();makeReturn();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();
window.__voyageBridge={get earned(){return updateEarned();},returnNow:returnNow,
  startAmbience:startAmbience,stopAmbience:stopAmbience,fromVoyage:fromVoyage};
})();
