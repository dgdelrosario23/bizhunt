(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.BizHuntReferrals=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 const STORAGE_KEY='bizhunt-pending-referral-v1',TTL=7*24*60*60*1000,XP=50;
 function normalize(value){const code=String(value||'').trim().toUpperCase();return /^BH[A-F0-9]{12}$/.test(code)?code:''}
 function pending(storage,now=Date.now()){
  try{const data=JSON.parse(storage.getItem(STORAGE_KEY)||'null');if(data&&normalize(data.code)&&Number.isFinite(data.expires)&&data.expires>now)return normalize(data.code);storage.removeItem(STORAGE_KEY)}catch(_){}return '';
 }
 function capture(href,storage,now=Date.now()){
  const code=normalize(new URL(href).searchParams.get('ref'));if(!code)return pending(storage,now);
  try{storage.setItem(STORAGE_KEY,JSON.stringify({code,expires:now+TTL}))}catch(_){}return code;
 }
 function clear(storage){try{storage.removeItem(STORAGE_KEY)}catch(_){}}
 function inviteUrl(href,code){const url=new URL('../account/',href);url.searchParams.set('ref',normalize(code));return url.href}
 function appUrl(href,code,welcome=false){const url=new URL('../app/',href);if(normalize(code)){url.searchParams.set('section','profile');url.searchParams.set('ref',normalize(code))}if(welcome)url.searchParams.set('welcome','1');return url.href}
 async function status(db,owner){
  const [applied,invited,earned]=await Promise.all([
   db.from('bizhunt_referrals').select('created_at').eq('referred_user_id',owner).maybeSingle(),
   db.from('bizhunt_referrals').select('*',{count:'exact',head:true}).eq('referrer_user_id',owner),
   db.from('bizhunt_xp_events').select('*',{count:'exact',head:true}).eq('user_id',owner).eq('event_type','referral')
  ]);
  return {applied:applied.error?null:!!applied.data,invited:invited.error?null:invited.count,earned:earned.error?null:earned.count*XP};
 }
 async function mount(panel,{db,owner,active,href,code='',forget,clipboard,share}){
  if(!panel||!owner||!active())return;
  panel.hidden=false;panel.textContent='Loading referrals…';
  let result,summary;
  try{[result,summary]=await Promise.all([db.rpc('bizhunt_my_referral_code'),status(db,owner).catch(()=>({applied:null,invited:null,earned:null}))])}catch(_){if(active())panel.textContent='Could not load referrals. Refresh and try again.';return}
  if(!active())return;
  const own=normalize(result.data);if(result.error||!own){panel.textContent='Referrals are unavailable. Please try again later.';return}
  panel.innerHTML='<div class="referral-code-row"><div class="referral-code-label"><small>Your referral code</small><strong>'+own+'</strong></div><button type="button" class="btn alt referral-copy-btn" id="copyReferralCode">Copy</button></div><div class="referral-stats"><div><strong>'+ (summary.invited??'—') +'</strong><small>Successful referrals</small></div><div><strong>'+ (summary.earned==null?'—':summary.earned+' XP') +'</strong><small>Earned from referrals</small></div></div><div class="referral-v2-actions"><button type="button" class="btn alt" id="copyReferral">Copy link</button><button type="button" class="btn" id="shareReferral">Share invite</button></div><p class="referral-feedback" id="referralCopyStatus" role="status" hidden></p><div id="referralApplyArea"></div>';
  const find=id=>panel.querySelector('#'+id),area=find('referralApplyArea');
  function message(el,content,bad=false){el.hidden=false;el.className='referral-feedback '+(bad?'error':'success');el.textContent=content}
  async function copy(value,success){try{await clipboard.writeText(value);if(active())message(find('referralCopyStatus'),success)}catch(_){if(active())message(find('referralCopyStatus'),'Could not copy automatically. You can share your referral code manually.',true)}}
  find('copyReferralCode').onclick=()=>void copy(own,'Referral code copied.');
  find('copyReferral').onclick=()=>void copy(inviteUrl(href,own),'Invite link copied.');
  const shareButton=find('shareReferral');if(shareButton)shareButton.onclick=async()=>{const url=inviteUrl(href,own);if(typeof share!=='function'){await copy(url,'Invite link copied.');return}try{await share({title:'Join me on BizHunt',text:'Discover local favorites with BizHunt.',url})}catch(error){if(error?.name!=='AbortError')await copy(url,'Invite link copied.')}};
  function applied(){forget();area.innerHTML='<p class="referral-feedback success" role="status">✓ Referral code applied successfully.</p>'}
  if(summary.applied){applied();return}
  area.innerHTML='<details class="referral-more"><summary aria-label="Enter a friend’s referral code" title="Enter a friend’s referral code"></summary><form id="applyReferral"><label class="field">Have a friend’s code?<input name="code" placeholder="BH..." required maxlength="14" autocapitalize="characters" spellcheck="false"></label><button type="submit" class="btn alt">Apply referral code</button><p class="referral-feedback" id="referralApplyStatus" role="status" hidden></p></form><p class="muted">Only accounts created within the past 7 days can apply a code, once per account.</p><button class="referral-dismiss" type="button" id="dismissReferral" hidden>Remove prefilled code</button></details>';
  const form=find('applyReferral'),input=form.elements.code,button=form.querySelector('button[type="submit"]'),feedback=find('referralApplyStatus'),details=area.querySelector('details'),dismiss=find('dismissReferral');
  if(normalize(code)){input.value=normalize(code);details.open=true;dismiss.hidden=false}
  dismiss.onclick=()=>{forget();input.value='';dismiss.hidden=true;details.open=false};
  form.onsubmit=async ev=>{
   ev.preventDefault();if(button.disabled)return;
   const value=normalize(input.value);if(!value){message(feedback,'Enter a valid BizHunt referral code.',true);return}
   button.disabled=true;button.textContent='Applying…';input.disabled=true;dismiss.disabled=true;feedback.hidden=true;
   try{
    const response=await db.rpc('bizhunt_use_referral',{p_code:value});if(!active())return;
    if(!response.error){applied();return}
    // Confirm existing attribution after a duplicate attempt or a lost response.
    if(/already recorded/i.test(response.error.message||'')){
     const saved=await status(db,owner).catch(()=>null);if(!active())return;if(saved?.applied){applied();return}
    }
    message(feedback,response.error.message||'Could not apply the referral code.',true);
   }catch(_){if(active())message(feedback,'Could not confirm the referral. Check your connection and try again.',true)}
   finally{if(active()&&form.isConnected){button.disabled=false;button.textContent='Apply referral code';input.disabled=false;dismiss.disabled=false}}
  };
 }
 return {normalize,pending,capture,clear,inviteUrl,appUrl,status,mount,XP};
});
