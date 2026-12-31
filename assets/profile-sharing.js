(function(root){
 const path="/share/", key="bizhunt-share-return-v1";
 const uuid=/^(curated-)?[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
 const username=/^[a-z0-9_]{3,24}$/;
 const sections=["discover","deals","business","member"];
 function target(value,origin){
  try{
   const url=new URL(value,origin);
   if(!value||url.origin!==origin||url.pathname!==path)return "";
   const kind=url.searchParams.get("view"),id=url.searchParams.get("id")||"";
   if(!sections.includes(kind)||kind==="business"&&!uuid.test(id)||kind==="member"&&!username.test(id))return "";
   const cleaned=link(origin,kind,id,url.searchParams.get("ref"));
   const action=url.searchParams.get("action");
   if(kind==="discover"&&url.searchParams.has("q"))cleaned.searchParams.set("q",url.searchParams.get("q").slice(0,100));
   const index=url.searchParams.get("page");
   if(["discover","deals"].includes(kind)&&/^[0-9]{1,3}$/.test(index||"")&&+index<=200)cleaned.searchParams.set("page",index);
   if(["follow","save","review","claim","wallet","qr","profile"].includes(action))cleaned.searchParams.set("action",action);
   const deal=url.searchParams.get("deal");
   if(action==="claim"&&uuid.test(deal||"")&&!deal.startsWith("curated-"))cleaned.searchParams.set("deal",deal);
   return cleaned.pathname+cleaned.search;
  }catch{return ""}
 }
 function link(origin,kind,id,ref){
  const url=new URL(path,origin);
  url.searchParams.set("view",kind);
  if(id)url.searchParams.set("id",id);
  const code=root.BizHuntReferrals?.normalize(ref);
  if(code)url.searchParams.set("ref",code);
  return url;
 }
 function accountReturn(href,session,persistent){
  const url=new URL(href), direct=target(url.searchParams.get("return"),url.origin);
  if(direct){
   try{session?.setItem(key,direct)}catch{}
   return direct;
  }
  try{
   const verify=url.searchParams.get("flow")==="verify";
   const saved=verify?JSON.parse(persistent?.getItem(key)||"null"):null;
   return target(session?.getItem(key)||(saved?.expires>Date.now()?saved.path:""),url.origin);
  }catch{return ""}
 }
 function rememberVerification(storage,path){
  if(path)try{storage?.setItem(key,JSON.stringify({path,expires:Date.now()+7*86400000}))}catch{}
 }
 function clearReturn(...stores){
  for(const storage of stores)try{storage?.removeItem(key)}catch{}
 }
 async function open(button,db,kind,id,title,origin=location.origin){
  button.disabled=true;
  try{
   if(!target(link(origin,kind,id).href,origin))throw new Error("Profile unavailable");
   const manage=button.dataset.manageSharing==="1"&&db;
   let code="",enabled=true;
   if(manage){
    const result=await db.from("community_profiles").select("public_share_enabled").eq("username",id).single();
    if(result.error)throw result.error;
    enabled=result.data.public_share_enabled;
   }
   if(db){
    const result=await db.rpc("bizhunt_my_referral_code");
    code=root.BizHuntReferrals?.normalize(result.data);
    if(result.error||!code)throw new Error("Referral unavailable");
   }
   const url=link(origin,kind,id,code).href;
   const dialog=document.createElement("dialog");
   dialog.className="bh-share-dialog";
   dialog.innerHTML='<form method="dialog"><button class="bh-share-close" aria-label="Close">×</button></form><h2>Share profile</h2><label>Profile link<input readonly></label><div class="bh-share-actions"><button type="button" data-copy>Copy link</button><button type="button" data-share>Share</button></div><p role="status"></p>';
   const field=dialog.querySelector("input"), status=dialog.querySelector("[role=status]");
   const controls=dialog.querySelector(".bh-share-actions");
   if(manage){
    const explanation=document.createElement("p"), toggle=document.createElement("button");
    explanation.textContent="A public link shows your name, username, bio, and public collections.";
    toggle.type="button";
    toggle.className="bh-share-toggle";
    controls.before(explanation,toggle);
    const update=()=>{
     field.closest("label").hidden=!enabled;
     controls.hidden=!enabled;
     toggle.textContent=enabled?"Turn off public link":"Enable public link";
    };
    update();
    toggle.onclick=async()=>{
     toggle.disabled=true;
     try{
      const result=await db.from("community_profiles").update({public_share_enabled:!enabled}).eq("username",id).select("public_share_enabled").single();
      if(result.error)throw result.error;
      enabled=result.data.public_share_enabled;
      status.textContent=enabled?"Public link enabled.":"Public link turned off.";
      update();
     }catch{status.textContent="Could not update sharing. Try again."}
     finally{toggle.disabled=false}
    };
   }
   field.value=url;
   const copy=async()=>{
    try{await navigator.clipboard.writeText(url);status.textContent="Link copied."}
    catch{field.focus();field.select();status.textContent="Select and copy the link."}
   };
   dialog.querySelector("[data-copy]").onclick=copy;
   const native=dialog.querySelector("[data-share]");
   native.hidden=typeof navigator.share!=="function";
   native.onclick=async()=>{
    try{await navigator.share({title,url});dialog.close()}
    catch(error){if(error.name!=="AbortError")await copy()}
   };
   dialog.addEventListener("close",()=>{dialog.remove();button.focus()},{once:true});
   document.body.append(dialog);
   dialog.showModal();
  }catch{
   const message=document.createElement("span");
   message.setAttribute("role","status");
   message.textContent="Could not prepare the share link. Try again.";
   button.after(message);
   setTimeout(()=>message.remove(),4500);
  }finally{button.disabled=false}
 }
 function bind(container,db){
  container.querySelectorAll("[data-share-profile]").forEach(button=>{
   button.onclick=()=>open(button,db,button.dataset.shareProfile,button.dataset.shareId,button.dataset.shareTitle);
  });
 }
 root.BizHuntSharing={link,target,accountReturn,rememberVerification,clearReturn,bind};
})(globalThis);
