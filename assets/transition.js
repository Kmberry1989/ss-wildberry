/* Screen transitions (Kyle, Dec 24): launching a minigame briefly fades
   through that game's Hub picture like a loading screen — full image,
   no crop, no stretch, game title under it. Works from the voyage
   message bottles, the island card, and the Hub cards/footer.
   Launch side fades the picture in and holds a beat, then navigates;
   the destination page shows the same picture and fades it out. */
(function(){
'use strict';
var ART={
  cannon:{title:'Bubble Cannon',img:'assets/hub/card-cannon-v1.webp'},
  runner:{title:'Boardwalk Runner',img:'assets/hub/card-runner-v1.webp'},
  sword:{title:'Pirate Sword Play',img:'assets/hub/card-sword-v1.webp'},
  minigames:{title:'Casual Minigames',img:'assets/hub/card-minigames-v1.webp'},
  freeroam:{title:'Free Roam',img:'assets/hub/card-freeroam-v1.webp'},
  voyage:{title:'S.S. Wildberry',img:'assets/hub/play-v2.webp'}
};
/* The fifteen casual games share the Casual Minigames Hub picture,
   each with its own title (bottle deep-links carry ?tab=). */
var TAB_TITLES={ws:'Word Search',fd:'Find the Difference',sc:'Word Scramble',
  mem:'Memory Match',simon:'Simon Says',sort:'Treasure Sorting',
  odd:'Odd One Out',miss:"What's Missing",pair:'Spot the Pair',
  pic:'Picture Match',ball:'Ball Sort',cup:'Cup Shuffle',
  letter:'Missing Letter',alpha:'Alphabetized',fish:'Fishing'};
var KEY='wb-transition';
var reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var FADE_IN=reduced?60:280, HOLD=reduced?120:420,
    ARRIVE_HOLD=reduced?80:260, FADE_OUT=reduced?80:420;
var overlay=null,busy=false;

function ensureStyle(){
  if(document.getElementById('wbTransitionStyle'))return;
  var st=document.createElement('style');st.id='wbTransitionStyle';
  st.textContent=
   '#wbTransition{position:fixed;inset:0;z-index:99999;display:flex;'+
   'flex-direction:column;align-items:center;justify-content:center;gap:14px;'+
   'background:linear-gradient(#0d3a4d,#123f57 55%,#0a2c3d);opacity:0;'+
   'pointer-events:none;padding:calc(12px + env(safe-area-inset-top)) 12px '+
   'calc(12px + env(safe-area-inset-bottom))}'+
   '#wbTransition.show{pointer-events:auto}'+
   '#wbTransition img{max-width:min(100%,1100px);max-height:calc(100% - 84px);'+
   'width:auto;height:auto;object-fit:contain;border-radius:18px;'+
   'border:3px solid rgba(244,236,216,.55);box-shadow:0 18px 50px rgba(0,0,0,.5)}'+
   '#wbTransition .wbTransTitle{color:#f4ecd8;font:800 clamp(22px,4.5vw,38px) '+
   'Georgia,serif;letter-spacing:.02em;text-align:center;'+
   'text-shadow:0 2px 10px rgba(0,0,0,.55)}';
  (document.head||document.documentElement).appendChild(st);
}
function build(game,title){
  ensureStyle();
  var art=ART[game]||ART.minigames;
  if(!overlay){
    overlay=document.createElement('div');overlay.id='wbTransition';
    overlay.setAttribute('role','status');
    overlay.innerHTML='<img alt=""><div class="wbTransTitle"></div>';
    document.body.appendChild(overlay);
  }
  var img=overlay.querySelector('img');
  if(img.getAttribute('src')!==art.img)img.src=art.img;
  overlay.querySelector('.wbTransTitle').textContent=title||art.title;
  return overlay;
}
function preload(){
  Object.keys(ART).forEach(function(k){var i=new Image();i.src=ART[k].img;});
}
/* Launch: fade the Hub picture in, hold briefly, then go. The pending
   flag lets the destination fade the same picture back out. */
function go(url,game,title){
  if(game==='minigames')return; /* Kyle Dec 24: casual games being rebuilt, not loadable */
  if(busy)return;busy=true;
  var art=ART[game]||ART.minigames;
  try{sessionStorage.setItem(KEY,JSON.stringify(
    {game:game,title:title||art.title,at:Date.now()}));}catch(e){}
  var el=build(game,title);
  el.classList.add('show');
  el.style.transition='opacity '+FADE_IN+'ms ease';
  requestAnimationFrame(function(){requestAnimationFrame(function(){
    el.style.opacity='1';
    setTimeout(function(){location.href=url;},FADE_IN+HOLD);
  });});
  /* Safety: never strand the player on the loading picture. */
  setTimeout(function(){if(busy)location.href=url;},FADE_IN+HOLD+2500);
}
/* Arrival: if we just transitioned here, show the picture, then fade. */
function arrive(){
  var pending=null;
  try{pending=JSON.parse(sessionStorage.getItem(KEY)||'null');
      sessionStorage.removeItem(KEY);}catch(e){}
  if(!pending||!ART[pending.game]||Date.now()-pending.at>15000)return;
  var el=build(pending.game,pending.title);
  el.classList.add('show');
  el.style.transition='none';el.style.opacity='1';
  setTimeout(function(){
    el.style.transition='opacity '+FADE_OUT+'ms ease';
    el.style.opacity='0';
    setTimeout(function(){el.classList.remove('show');},FADE_OUT+60);
  },ARRIVE_HOLD);
}
/* Hub: intercept minigame card/footer links. */
function wireHub(){
  document.querySelectorAll('a[href]').forEach(function(a){
    var href=a.getAttribute('href')||'';
    var m=href.match(/^(cannon|runner|sword|freeroam)\.html(\?.*)?$/);
    if(!m)return;
    a.addEventListener('click',function(e){
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button>0)return;
      e.preventDefault();
      go(href,m[1]);
    });
  });
}
function init(){
  preload();
  arrive();
  wireHub();
}
if(document.readyState==='loading')
  document.addEventListener('DOMContentLoaded',init);
else init();
window.WBTransition={go:go,ART:ART,TAB_TITLES:TAB_TITLES,
  get busy(){return busy;}};
})();
