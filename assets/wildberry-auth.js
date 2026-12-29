'use strict';
/* Google sign-in + per-user progress on the existing PartSnap Firebase
   project. Guest play always works: progress stays in localStorage.
   Signed in, crossword progress mirrors to wildberryUsers/<uid>/crossword. */
window.WBAuth=(function(){
 let user=null,db=null,auth=null,readyResolve,listeners=[],saveTimer=0,pendingSave=null;
 const ready=new Promise(r=>readyResolve=r);
 function emit(){listeners.forEach(fn=>{try{fn(user);}catch(e){}});}
 function isTouchMobile(){
  try{
   const ua=navigator.userAgent||'';
   return /Android|iPhone|iPad|iPod/i.test(ua)||
    (window.matchMedia&&matchMedia('(pointer: coarse)').matches&&
     Math.min(window.innerWidth||9999,window.innerHeight||9999)<820);
  }catch(e){return false;}
 }
 function pending(){try{return sessionStorage.getItem('wb-auth-pending')==='1';}catch(e){return false;}}
 function setPending(v){try{v?sessionStorage.setItem('wb-auth-pending','1'):sessionStorage.removeItem('wb-auth-pending');}catch(e){}}
 function ensureFirebase(){
  if(auth)return true;
  if(!window.firebase||!window.WILDBERRY_FIREBASE_CONFIG)return false;
  try{
   if(!firebase.apps.length)firebase.initializeApp(window.WILDBERRY_FIREBASE_CONFIG);
   auth=firebase.auth();db=firebase.database();
   auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(()=>{});
   return true;
  }catch(e){return false;}
 }
 function chip(){
  let el=document.getElementById('wbAuthChip');
  if(!el){
   el=document.createElement('button');el.id='wbAuthChip';el.type='button';
   el.style.cssText='position:fixed;top:calc(10px + env(safe-area-inset-top));right:12px;z-index:60;'+
    'display:flex;align-items:center;gap:8px;background:#fffdf6;color:#17323f;border:2px solid #d9bd8a;'+
    'border-radius:999px;padding:6px 14px 6px 8px;font:700 15px Georgia,serif;cursor:pointer;'+
    'box-shadow:0 4px 14px rgba(23,50,63,.25);max-width:62vw';
   document.body.appendChild(el);
  }
  if(user){
   el.innerHTML=(user.photoURL?'<img src="'+user.photoURL+'" alt="" style="width:26px;height:26px;border-radius:50%">':'')+
    '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+
    (user.displayName||user.email||'Signed in')+'</span><span style="color:#7a5a2e">Sign out</span>';
   el.onclick=()=>signOut();
  }else if(pending()){
   el.innerHTML='<span style="padding-left:6px">Signing in\u2026</span>';el.onclick=null;
  }else{
   el.innerHTML='<span style="padding-left:6px">Sign in with Google</span>';
   el.onclick=()=>signIn().catch(showError);
  }
 }
 function splash(errorMsg){
  if(sessionStorage.getItem('wb-guest')==='1'&&!errorMsg)return;
  const old=document.getElementById('wbSplash');if(old)old.remove();
  const el=document.createElement('div');el.id='wbSplash';
  el.style.cssText='position:fixed;inset:0;z-index:80;display:grid;place-items:center;'+
   'background:linear-gradient(rgba(23,50,63,.55),rgba(23,50,63,.72));padding:20px';
  el.innerHTML='<div style="background:#fffdf6;border:3px solid #d9bd8a;border-radius:22px;'+
   'padding:26px 24px;max-width:400px;width:100%;text-align:center;'+
   'box-shadow:0 24px 60px rgba(0,0,0,.4);font-family:Georgia,serif;color:#17323f">'+
   '<img src="assets/hub/wordmark-v6-gold.webp" alt="S.S. Wildberry" style="width:min(240px,70vw);height:auto">'+
   '<p style="font-size:17px;line-height:1.45;margin:14px 0 20px">Sign in to keep your progress '+
   'on every device, or play as a guest on this one.</p>'+
   '<button id="wbSplashGoogle" type="button" style="display:block;width:100%;padding:14px;'+
   'font:700 18px Georgia,serif;background:#17323f;color:#fff8e6;border:2px solid #e8a33d;'+
   'border-radius:999px;cursor:pointer">Sign in with Google</button>'+
   '<button id="wbSplashGuest" type="button" style="display:block;width:100%;padding:12px;margin-top:10px;'+
   'font:700 17px Georgia,serif;background:none;color:#5b3a1e;border:2px solid #d9bd8a;'+
   'border-radius:999px;cursor:pointer">Play as guest</button>'+
   '<p id="wbSplashError" style="display:'+(errorMsg?'block':'none')+';color:#a33;font-size:15px;margin:14px 0 0">'+(errorMsg||'')+'</p></div>';
  document.body.appendChild(el);
  el.querySelector('#wbSplashGuest').onclick=()=>{
   setPending(false);sessionStorage.setItem('wb-guest','1');el.remove();chip();};
  el.querySelector('#wbSplashGoogle').onclick=ev=>{
   ev.currentTarget.disabled=true;ev.currentTarget.textContent='Signing in\u2026';
   signIn().then(()=>{if(!pending())el.remove();}).catch(err=>{
    ev.currentTarget.disabled=false;ev.currentTarget.textContent='Sign in with Google';
    const e=el.querySelector('#wbSplashError');e.style.display='block';
    e.textContent=err&&err.code==='auth/unauthorized-domain'
     ?'Google sign-in is not switched on for this web address yet. Play as guest for now.'
     :'Sign-in did not finish. Play as guest, or try again.';});
  };
 }
 function showError(err){
  if(err&&err.code==='auth/unauthorized-domain')
   alert('Google sign-in is not switched on for this web address yet. Guest progress still saves on this device.');
 }
 function signIn(){
  if(!ensureFirebase())return Promise.reject(new Error('firebase unavailable'));
  const provider=new firebase.auth.GoogleAuthProvider();
  /* Mobile Safari often leaves the Google popup blank forever and never
     rejects, so touch devices go straight to the full-page redirect. */
  if(isTouchMobile()){
   setPending(true);chip();
   return auth.signInWithRedirect(provider).catch(err=>{setPending(false);chip();throw err;});
  }
  return auth.signInWithPopup(provider).catch(err=>{
   if(err&&(err.code==='auth/popup-blocked'||err.code==='auth/cancelled-popup-request'||
      err.code==='auth/popup-closed-by-user')){
    setPending(true);
    return auth.signInWithRedirect(provider).catch(e2=>{setPending(false);throw e2;});
   }
   throw err;
  });
 }
 function signOut(){setPending(false);if(auth)auth.signOut().catch(()=>{});}
 function init(opts){
  opts=opts||{};
  if(opts.onUser)listeners.push(opts.onUser);
  if(opts.splash){chip();}
  if(!ensureFirebase()){readyResolve(null);if(opts.splash)splash();emit();return ready;}
  let first=true,redirectSettled=!pending();
  if(opts.splash&&pending())chip();
  auth.getRedirectResult().then(result=>{
   redirectSettled=true;
   const wasPending=pending();setPending(false);
   if(result&&result.user){user=result.user;
    const sp=document.getElementById('wbSplash');if(sp)sp.remove();if(opts.splash)chip();emit();}
   else if(wasPending&&opts.splash&&!user){
    chip();splash('Sign-in did not finish. Play as guest, or try again.');}
  }).catch(err=>{
   redirectSettled=true;setPending(false);
   if(opts.splash&&!user){chip();
    splash(err&&err.code==='auth/unauthorized-domain'
     ?'Google sign-in is not switched on for this web address yet. Play as guest for now.'
     :'Sign-in did not finish. Play as guest, or try again.');}
  });
  auth.onAuthStateChanged(u=>{
   user=u;
   if(u)setPending(false);
   if(opts.splash){chip();if(!u&&first&&redirectSettled)splash();
    const sp=document.getElementById('wbSplash');if(u&&sp)sp.remove();}
   if(first){first=false;readyResolve(u);}
   emit();
  });
  return ready;
 }
 function loadCrossword(){
  if(!user||!db)return Promise.resolve(null);
  return db.ref('wildberryUsers/'+user.uid+'/crossword').once('value')
   .then(s=>s.val()).catch(()=>null);
 }
 function saveCrossword(data){
  if(!user||!db)return;
  pendingSave=JSON.parse(JSON.stringify(data));
  clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>{
   if(user&&pendingSave)
    db.ref('wildberryUsers/'+user.uid+'/crossword').set(pendingSave).catch(()=>{});
  },600);
 }
 return {init,signIn,signOut,loadCrossword,saveCrossword,ready,
  get user(){return user;}};
})();
