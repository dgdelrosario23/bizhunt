import {readPage,loadPage,projectUrl,publishableKey,media,escapeHtml as esc} from "./public-data.mjs";

const url=new URL(location.href), page=readPage(url), referrals=window.BizHuntReferrals;
const sharing=window.BizHuntSharing, view=document.getElementById("guest-view");
const gate=document.getElementById("guest-gate");
let db,user,profile,following=false,pending=false;
const storage=(()=>{try{return localStorage}catch{return null}})();
const referral=referrals.capture(url,storage);

function guestLink(kind,id){
 return sharing.link(url.origin,kind,id).href;
}
function button(action,label,deal=""){
 return '<button type="button" class="guest-button secondary" data-action="'+action+'"'+(deal?' data-deal="'+esc(deal)+'"':"")+'>'+label+'</button>';
}
function card(title,content){
 return '<section class="guest-card"><h2>'+title+'</h2>'+content+'</section>';
}
function actionLink(action,deal){
 const app=new URL("/app/",url.origin);
 if(action==="claim"&&deal){app.searchParams.set("section","deals");app.searchParams.set("deal",deal)}
 else if(["wallet","qr","profile"].includes(action))app.searchParams.set("section",action);
 else if(page.kind==="business"){
  app.searchParams.set("section","discover");
  app.searchParams.set("business",page.id);
  app.searchParams.set("businessTab",{claim:"promos",review:"reviews"}[action]||"gallery");
 }else app.searchParams.set("section",action==="claim"?"deals":"discover");
 return app.href;
}
const actionLabels={follow:"follow this profile",save:"save this business",review:"write a review",claim:"save a deal",wallet:"open your Wallet",qr:"show your QR code",profile:"open your profile"};
function prompt(action,deal){
 const destination=new URL(url);
 destination.searchParams.set("view",page?.kind||"discover");
 destination.searchParams.set("action",action);
 if(deal)destination.searchParams.set("deal",deal);
 if(referral)destination.searchParams.set("ref",referral);
 const account=new URL("/account/",url.origin);
 account.searchParams.set("return",sharing.target(destination.href,url.origin));
 if(referral)account.searchParams.set("ref",referral);
 account.searchParams.set("signin","1");
 document.getElementById("guest-signin").href=account.href;
 account.searchParams.delete("signin");
 account.searchParams.set("signup","1");
 document.getElementById("guest-signup").href=account.href;
 document.getElementById("guest-gate-description").textContent="Sign in to "+actionLabels[action]+".";
 if(!gate.open)gate.showModal();
}

function safeWebsite(value){
 try{const website=new URL(value);return ["https:","http:"].includes(website.protocol)?website.href:""}catch{return ""}
}
function image(path,attrs,bucket){
 const src=media(path,bucket);
 return src?'<img src="'+esc(src)+'" '+attrs+' loading="lazy">':"";
}
function offer(deal,action){
 const date=new Date(deal.ends_at);
 const expires=Number.isFinite(+date)?new Intl.DateTimeFormat("en-PH",{dateStyle:"medium",timeZone:"Asia/Manila"}).format(date):"";
 return '<div class="guest-offer"><h3>'+esc(deal.title)+'</h3>'+(
  deal.business?'<p><a href="'+guestLink("business",deal.business)+'">'+esc(deal.name)+'</a></p>':""
 )+'<p>'+esc(deal.description)+'</p>'+(deal.terms?'<details><summary>Terms &amp; conditions</summary><p>'+esc(deal.terms)+'</p></details>':"")+
 (expires?'<p class="guest-muted">Ends '+esc(expires)+'</p>':"")+
 button(action,"Save deal",deal.id)+'</div>';
}
function renderBusiness(b){
 const website=safeWebsite(b.website);
 const photos=(b.gallery||[]).map(path=>{
  const src=media(path);
  return src?'<a href="'+esc(src)+'" target="_blank" rel="noopener">'+image(path,'alt="Business gallery photo"')+'</a>':"";
 }).join("");
 const menus=[...(b.menu||[]).map(m=>({...m,bucket:"bizhunt-business-menus"})),
  ...(b.curatedMenu||[]).map(file_path=>({file_path,title:"Menu photo"}))].map(m=>{
   const src=media(m.file_path,m.bucket);
   const label=esc(m.title||"Menu");
   return src?'<a href="'+esc(src)+'" target="_blank" rel="noopener">'+
    (m.file_type==="application/pdf"?label:image(m.file_path,'class="guest-menu-image" alt="'+label+'"',m.bucket))+'</a>':"";
 }).join("");
 const reviews=(b.reviews||[]).map(r=>'<div class="guest-review"><strong>'+esc(r.rating)+' / 5</strong><p>'+esc(r.review_text)+'</p>'+
  (r.merchant_reply?'<p class="guest-muted">Business reply · '+esc(r.merchant_reply)+'</p>':"")+'</div>').join("");
 const share='<button class="guest-button secondary" data-share-profile="business" data-share-id="'+esc(b.id)+'" data-share-title="'+esc(b.name)+'">Share</button>';
 const schedule=Object.entries(b.weekly||{}).filter(([day,hours])=>
  /^(mon(day)?|tue(sday)?|wed(nesday)?|thu(rsday)?|fri(day)?|sat(urday)?|sun(day)?)$/.test(day)&&hours
 );
 const hours=schedule.length?'<details><summary>Business hours</summary><dl class="guest-hours">'+schedule.map(([day,h])=>
  '<div><dt>'+esc(day)+'</dt><dd>'+esc(h.closed?"Closed":h.open&&h.close?h.open+" – "+h.close:"Hours unavailable")+'</dd></div>'
 ).join("")+'</dl></details>':"";
 const contact=[b.phone?'<a href="tel:'+esc(String(b.phone).replace(/[^+\d]/g,""))+'">Call</a>':"",
  website?'<a href="'+esc(website)+'" target="_blank" rel="noopener">Website</a>':""].filter(Boolean).join(" · ");
 return '<article class="guest-card guest-profile">'+image(b.cover,'class="guest-cover" alt=""')+
 '<div class="guest-profile-body"><div class="guest-identity">'+image(b.logo,'class="guest-logo" alt=""')+
 '<div><h1>'+esc(b.name)+'</h1><small>'+esc(b.category)+'</small></div></div><p>'+esc(b.location)+'</p>'+hours+'<p>'+esc(b.description)+'</p>'+
 (contact?'<p>'+contact+'</p>':"")+'<div class="guest-actions">'+button("follow","Follow")+(!page.id.startsWith("curated-")?button("save","Save"):"")+share+'</div></div></article>'+
 (photos?card("Photos",'<div class="guest-grid">'+photos+'</div>'):"")+
 (menus?card("Menu",'<div class="guest-grid">'+menus+'</div>'):"")+
 (!page.id.startsWith("curated-")?card("Reviews",(reviews||'<p class="guest-muted">No reviews yet.</p>')+button("review","Write a review")):"")+
 (b.deals?.length?card("Deals",b.deals.map(d=>offer(d,"claim")).join("")):"");
}
function renderMember(member){
 const controls='<div class="guest-actions">'+button("follow",following?"Following":"Follow")+
 '<button class="guest-button secondary" data-share-profile="member" data-share-id="'+esc(member.username)+'" data-share-title="'+esc(member.name)+'">Share</button></div>';
 const collections=member.collections.map(c=>card(esc(c.title),'<p>'+esc(c.description)+'</p>')).join("");
 const initials=member.name.replace(/^@/,"").split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join("").toUpperCase();
 return '<article class="guest-card"><div class="guest-identity"><span class="guest-initials" aria-hidden="true">'+esc(initials)+'</span><div><h1>'+esc(member.name)+'</h1><p class="guest-muted">@'+esc(member.username)+'</p></div></div><p>' +esc(member.description)+'</p>'+controls+'<p role="status" id="member-follow-status"></p></article>'+
 (collections?'<h2>Public collections</h2>'+collections:"");
}
function renderDirectory(items){
 const paging=(label,index)=>{
  const destination=new URL(url);destination.searchParams.set("page",index);
  return '<a class="guest-button secondary" href="'+esc(destination.pathname+destination.search)+'">'+label+'</a>';
 };
 const controls=(page.page?paging("Previous",page.page-1):"")+(items.length===25&&page.page<200?paging("Next",page.page+1):"");
 const discover=page.kind==="discover";
 const search=discover?'<form class="guest-search"><input type="hidden" name="view" value="discover"><input type="search" name="q" maxlength="100" aria-label="Search businesses" placeholder="Search places, categories, or cities" value="'+esc(page.search)+'"><button class="guest-button primary">Search</button></form>':"";
 return '<h1>'+(discover?"Discover":"Deals")+'</h1>'+search+(items.map(b=>discover?
  '<article class="guest-card"><div class="guest-identity">'+image(b.logo||b.cover,'class="guest-logo" alt=""')+
  '<div><h2><a href="'+guestLink("business",b.id)+'">'+esc(b.name)+'</a></h2><small>'+esc([b.category,b.location].filter(Boolean).join(" · "))+'</small></div></div></article>':
  '<article class="guest-card">'+offer(b,"claim")+'</article>').join("")||'<p class="guest-help">No results found.</p>')+
  (controls?'<div class="guest-actions">'+controls+'</div>':"");
}
async function followMember(control){
 if(!profile||pending)return;
 pending=true;
 control.disabled=true;
 const status=document.getElementById("member-follow-status");
 try{
  const query=db.from("community_user_follows");
  const result=following?await query.delete().eq("follower_id",user.id).eq("followed_id",profile.user_id):
   await query.upsert({follower_id:user.id,followed_id:profile.user_id},{ignoreDuplicates:true});
  if(result.error)throw result.error;
  following=!following;
  control.textContent=following?"Following":"Follow";
  control.setAttribute("aria-pressed",String(following));
  status.textContent=following?"Profile followed.":"Profile unfollowed.";
 }catch{status.textContent="Could not update your follow. Try again."}
 finally{control.disabled=false;pending=false}
}

async function init(){
 const current=document.querySelector('.guest-nav a[href="?view='+ (page?.kind==="deals"?"deals":"discover") +'"]');
 current?.setAttribute("aria-current","page");
 if(window.supabase){
  db=window.supabase.createClient(projectUrl,publishableKey);
  const auth=await db.auth.getSession().catch(()=>null);
  user=auth?.data?.session?.user;
  if(user)document.querySelector(".guest-header [data-action]").textContent="My Profile";
 }
 if(!page){view.innerHTML='<p class="guest-help">This page is unavailable.</p>';return}
 const result=await loadPage(page);
 if(!result){view.innerHTML='<p class="guest-help">This profile is unavailable.</p>';return}
 if(page.kind==="member"&&user){
  const {data}=await db.from("community_profiles").select("user_id").eq("username",page.id).maybeSingle();
  profile=data;
  if(profile&&profile.user_id!==user.id){
   const relationship=await db.from("community_user_follows").select("followed_id").eq("follower_id",user.id).eq("followed_id",profile.user_id).maybeSingle();
   following=!!relationship.data;
  }
 }
 view.className="guest-content";
 view.innerHTML=page.kind==="member"?renderMember(result):page.kind==="business"?renderBusiness(result):renderDirectory(result);
 if(result.name)document.title=result.name+" | BizHunt";
 sharing.bind(view,user?db:null);
 const follow=view.querySelector('[data-action="follow"]');
 if(profile?.user_id===user?.id&&profile)follow?.remove();
 if(profile&&follow?.isConnected)follow.setAttribute("aria-pressed",String(following));
 const action=url.searchParams.get("action");
 if(user&&Object.hasOwn(actionLabels,action)){
  const next=document.createElement("aside");
  next.className="guest-card";
  const label=document.createElement("p");
  label.textContent="You’re signed in. Continue to "+actionLabels[action]+".";
  next.append(label);
  if(page.kind==="member"&&action==="follow"&&follow?.isConnected){
   const button=follow.cloneNode(true);next.append(button);
   button.addEventListener("click",()=>next.remove());
  }else if(action!=="follow"||page.kind!=="member"){
   const link=document.createElement("a");link.className="guest-button primary";link.href=actionLink(action,url.searchParams.get("deal"));link.textContent="Continue";
   next.append(link);
  }
  view.prepend(next);
  const cleaned=new URL(location.href);
  cleaned.searchParams.delete("action");
  cleaned.searchParams.delete("deal");
  history.replaceState(null,"",cleaned);
 }
}
document.addEventListener("click",event=>{
 const control=event.target.closest("[data-action]");
 if(!control)return;
 const {action,deal}=control.dataset;
 if(!user){prompt(action,deal);return}
 if(action==="follow"&&page?.kind==="member"){void followMember(view.querySelector('article [data-action="follow"]'));return}
 location.assign(actionLink(action,deal));
});
init().catch(()=>{
 view.innerHTML='<p class="guest-help">Could not load BizHunt. <button class="guest-button secondary">Try again</button></p>';
 view.querySelector("button").onclick=()=>location.reload();
});
