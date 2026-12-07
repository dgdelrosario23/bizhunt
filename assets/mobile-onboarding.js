/* Shared by the account entry point and the authenticated Discover shell. */
(function(root,factory){
 const api=factory();
 if(typeof module==="object"&&module.exports)module.exports=api;
 else root.BizHuntOnboarding=api;
})(typeof globalThis==="object"?globalThis:this,function(){
 const seenKey="bizhunt-mobile-intro-v1", activationKey="bizhunt-mobile-activated-v1-", googleKey="bizhunt-mobile-google-start-v1";
 const read=(storage,key)=>{try{return storage?.getItem(key)}catch(_){return null}};
 const write=(storage,key,value)=>{try{storage?.setItem(key,value)}catch(_){}};
 const remove=(storage,key)=>{try{storage?.removeItem(key)}catch(_){}};
 const seen=storage=>write(storage,seenKey,"1");
 function shouldIntroduce(href,storage,hasReferral=false){
  const {searchParams:params,hash}=new URL(href);
  return !read(storage,seenKey)&&!hasReferral&&!hash
   &&!["ref","flow","code","error","error_code","signin","signup"].some(key=>params.has(key));
 }
 function beginGoogle(storage,now=Date.now()){write(storage,googleKey,String(now))}
 function cancelGoogle(storage){remove(storage,googleKey)}
 function newAccountOnReturn(href,user,sessionStorage,now=Date.now()){
  const {searchParams:params}=new URL(href);
  const created=Date.parse(user?.created_at),lastSignIn=Date.parse(user?.last_sign_in_at);
  if(!Number.isFinite(created)||created>now+60000)return false;
  if(params.get("flow")==="verify"){
   // The same verify link can also be requested after a failed sign-in.
   const confirmed=Date.parse(user?.email_confirmed_at);
   return now-created<=7*86400000&&confirmed>=created-60000&&Math.abs(lastSignIn-confirmed)<=120000
    &&now-lastSignIn>=-60000&&now-lastSignIn<=120000;
  }
  const googleStart=Number(read(sessionStorage,googleKey));
  cancelGoogle(sessionStorage);
  return googleStart>0&&now-googleStart>=0&&now-googleStart<=900000
   &&created>=googleStart-60000&&lastSignIn>=created-60000&&lastSignIn<=now+60000
   &&lastSignIn-created<=120000;
 }
 function shouldActivate(href,owner,storage){
  return Boolean(owner&&new URL(href).searchParams.get("welcome")==="1"&&!read(storage,activationKey+owner));
 }
 const activated=(storage,owner)=>write(storage,activationKey+owner,"1");
 const slides=[
  {style:"welcome",tag:"YOUR LOCAL EXPLORER",title:"Discover local. Earn more.",body:"Meet Hunti, your guide to finding local favorites and getting more out of every visit.",symbol:"✦"},
  {style:"discover",tag:"DISCOVER",title:"Find your next favorite",body:"Explore cafés, restaurants, and local businesses. Check menus, hours, and what’s nearby before you go.",symbol:"⌖"},
  {style:"rewards",tag:"EARN",title:"Make visits count",body:"Show My QR at participating businesses to collect stamps, then track your progress and rewards in Wallet.",symbol:"★"},
  {style:"community",tag:"CONNECT",title:"Find your community",body:"Find local groups, explore their events, and unlock perks from community partners.",symbol:"♡"}
 ];
 const brand='<span class="bh-onboarding-brand" aria-label="BizHunt">Biz<b>Hunt</b> <span aria-hidden="true">✦</span></span>';
 const art=(style,symbol)=>'<div class="bh-onboarding-art bh-onboarding-art--'+style+'" aria-hidden="true"><span class="bh-onboarding-orbit"></span><span class="bh-onboarding-spark">✦</span><img src="../assets/hunti-compass.svg" width="154" height="154" alt=""><span class="bh-onboarding-badge">'+symbol+'</span></div>';
 function mountIntro(host,onFinish){
  let index=0,done=false;
  const finish=(mode)=>{if(done)return;done=true;onFinish(mode)};
  function draw(focus){
   const slide=slides[index],last=index===slides.length-1;
   host.innerHTML='<section class="bh-onboarding bh-onboarding-intro" aria-labelledby="bhIntroTitle"><div class="bh-onboarding-top">'+brand+'<button class="bh-onboarding-text" type="button" data-skip>Skip</button></div><div class="bh-onboarding-content">'+art(slide.style,slide.symbol)+'<p class="bh-onboarding-kicker">'+slide.tag+'</p><h1 id="bhIntroTitle" tabindex="-1">'+slide.title+'</h1><p class="bh-onboarding-body">'+slide.body+'</p></div><footer class="bh-onboarding-footer"><p class="bh-onboarding-dots"><span class="bh-onboarding-sr">Step '+(index+1)+' of '+slides.length+'</span>'+slides.map((_,i)=>'<span aria-hidden="true"'+(i===index?' class="current"':'')+'></span>').join("")+'</p><div class="bh-onboarding-actions">'+(index?'<button type="button" class="bh-onboarding-secondary" data-back>Back</button>':'')+'<button type="button" class="bh-onboarding-primary" data-next>'+(last?'Create an account':'Continue')+'</button></div><button class="bh-onboarding-text" type="button" data-login>Already have an account? <strong>Sign in</strong></button></footer></section>';
   const find=s=>host.querySelector(s);
   find("[data-skip]").onclick=()=>finish("signup");
   find("[data-login]").onclick=()=>finish("login");
   find("[data-next]").onclick=()=>{if(last)finish("signup");else{index++;draw(true)}};
   if(index)find("[data-back]").onclick=()=>{index--;draw(true)};
   if(focus)find("h1").focus();
  }
  draw(false);
 }
 function mountActivation(doc,{geo,onFinish}){
  const dialog=doc.createElement("dialog");
  if(typeof dialog.showModal!=="function"){onFinish(null);return null}
  dialog.className="bh-onboarding bh-onboarding-dialog";
  dialog.setAttribute("aria-labelledby","bhActivationTitle");
  let welcome=false,coords=null,done=false,welcomeText="";
  function finish(){
   if(done)return;
   done=true;dialog.close();dialog.remove();onFinish(coords);
  }
  function proceed(message=""){welcome=true;welcomeText=message;draw()}
  function draw(){
   dialog.innerHTML='<div class="bh-onboarding-top">'+brand+'</div><div class="bh-onboarding-content">'+art(welcome?"welcome":"discover",welcome?"✦":"⌖")+'<h2 id="bhActivationTitle" tabindex="-1">'+(welcome?"Welcome to BizHunt!":"Find places near you")+'</h2><p class="bh-onboarding-body">'+(welcome?"You’re ready to explore. Find a place to visit, then start collecting stamps.":"Share your location to see closer businesses first. You can explore without it.")+'</p><p class="bh-onboarding-status" role="status"></p></div><footer class="bh-onboarding-footer"><button type="button" class="bh-onboarding-primary" data-primary>'+(welcome?"Explore Discover":"Use my location")+'</button>'+(welcome?'':'<button type="button" class="bh-onboarding-text" data-later>Not now</button>')+'</footer>';
   const find=s=>dialog.querySelector(s),primary=find("[data-primary]");
   find("[role=status]").textContent=welcomeText;
   primary.onclick=()=>{
    if(welcome){finish();return}
    primary.disabled=true;find("[role=status]").textContent="Waiting for location…";
    const unavailable=()=>{if(!done&&!welcome)proceed("Location wasn’t available. You can still explore.")};
    try{
     if(!geo){unavailable();return}
     geo.getCurrentPosition(({coords:position})=>{
      if(done||welcome)return; // Ignore a late response if the user left.
      coords={lat:position.latitude,lon:position.longitude};
      proceed();
     },unavailable,{enableHighAccuracy:false,timeout:8000,maximumAge:300000});
    }catch(_){unavailable()}
   };
   if(!welcome)find("[data-later]").onclick=()=>proceed();
   if(dialog.open)find("h2").focus();
  }
  dialog.addEventListener("cancel",event=>{event.preventDefault();if(welcome)finish();else proceed()});
  draw();
  doc.body.appendChild(dialog);
  dialog.showModal();
  dialog.querySelector("h2").focus();
  // Route changes (e.g. cross-tab sign-out) may close without sorting.
  return ()=>{done=true;dialog.close();dialog.remove()};
 }
 return {seen,shouldIntroduce,beginGoogle,cancelGoogle,newAccountOnReturn,shouldActivate,activated,mountIntro,mountActivation};
});
