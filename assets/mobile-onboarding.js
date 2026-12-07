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
  {scene:"welcome",title:"Your city. Your next adventure.",body:"Discover local. Earn more."},
  {scene:"discover",title:"Find your next favorite.",body:"Explore cafés, restaurants, and local gems."},
  {scene:"rewards",title:"Make every visit count.",body:"Collect stamps and unlock rewards."},
  {scene:"community",title:"Better together.",body:"Join communities and share your favorites."}
 ];
 const brand='<span class="bh-onboarding-brand" aria-label="BizHunt"><img class="bh-brand-icon" src="/assets/hunti-compass.svg?v=hunti1" width="24" height="24" alt="">BizHunt</span>';
 const flourish='<svg class="bh-onboarding-flourish" viewBox="0 0 170 22" aria-hidden="true" focusable="false"><path d="M5 18Q67 1 132 9" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M150 1Q151 8 159 11Q152 13 150 21Q148 14 140 11Q148 8 150 1Z" fill="currentColor"/></svg>';
 const scenes=new Set([...slides.map(slide=>slide.scene),"nearby","explorer","email"]);
 const scenePath=scene=>"../assets/onboarding/"+scene+".webp?v=3";
 function art(scene){
  if(!scenes.has(scene))return "";
  return '<div class="bh-onboarding-art" aria-hidden="true"><img src="'+scenePath(scene)+'" width="627" height="627" alt="" decoding="async"></div>';
 }
 function verificationArt(){return art("email")}
 function mountIntro(host,onFinish){
  let index=0,done=false;
  const finish=(mode)=>{if(done)return;done=true;onFinish(mode)};
  function draw(focus){
   const slide=slides[index],first=index===0,last=index===slides.length-1;
   const back='<button class="bh-onboarding-text" type="button" data-back>Back</button>';
   const skip='<button class="bh-onboarding-text" type="button" data-skip>Skip</button>';
   const signIn=(style)=>'<button class="bh-onboarding-'+style+'" type="button" data-login>Log in</button>';
   host.innerHTML='<section class="bh-onboarding bh-onboarding-intro" aria-labelledby="bhIntroTitle">'+
    '<div class="bh-onboarding-top">'+(first?'<span></span>'+brand+skip:back+(last?skip:signIn("text")))+'</div>'+
    '<div class="bh-onboarding-content">'+art(slide.scene)+'<h1 id="bhIntroTitle" tabindex="-1">'+slide.title+'</h1>'+flourish+'<p class="bh-onboarding-body">'+slide.body+'</p></div>'+
    '<footer class="bh-onboarding-footer"><p class="bh-onboarding-dots'+(first?' bh-onboarding-sr':'')+'"><span class="bh-onboarding-sr">Step '+(index+1)+' of '+slides.length+'</span>'+(!first?slides.slice(1).map((_,i)=>'<span aria-hidden="true"'+(i===index-1?' class="current"':'')+'></span>').join(""):'')+'</p>'+
    '<div class="bh-onboarding-actions'+(first||last?' bh-onboarding-stack':'')+'">'+(!first&&!last?skip:'')+'<button type="button" class="bh-onboarding-primary" data-next>'+(first?'Get started':last?'Create an account':'Next')+'</button>'+(first||last?signIn("secondary"):'')+'</div></footer></section>';
   const find=s=>host.querySelector(s);
   find("[data-skip]").onclick=()=>finish("signup");
   find("[data-login]").onclick=()=>finish("login");
   find("[data-next]").onclick=()=>{if(last)finish("signup");else{index++;draw(true)}};
   if(!first)find("[data-back]").onclick=()=>{index--;draw(true)};
   if(!last){const preload=host.ownerDocument.createElement("img");preload.src=scenePath(slides[index+1].scene)}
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
   dialog.innerHTML='<div class="bh-onboarding-top">'+brand+'</div><div class="bh-onboarding-content">'+art(welcome?"explorer":"nearby")+'<h2 id="bhActivationTitle" tabindex="-1">'+(welcome?"Welcome, Explorer!":"Explore what’s nearby.")+'</h2>'+flourish+'<p class="bh-onboarding-body">'+(welcome?"Your next favorite place is waiting.":"Find businesses and rewards near you. Location is optional.")+'</p><p class="bh-onboarding-status" role="status"></p></div><footer class="bh-onboarding-footer"><button type="button" class="bh-onboarding-primary" data-primary>'+(welcome?"Start exploring":"Allow location")+'</button>'+(welcome?'':'<button type="button" class="bh-onboarding-text" data-later>Not now</button>')+'</footer>';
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
 return {seen,shouldIntroduce,beginGoogle,cancelGoogle,newAccountOnReturn,shouldActivate,activated,mountIntro,mountActivation,verificationArt};
});
