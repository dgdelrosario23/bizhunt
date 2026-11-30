/* Separate cashier workspace: all authorization is enforced by Supabase. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const status = message => { $('status').textContent = message; };
  const option = (id, label) => new Option(label, id);
  const db = window.supabase?.createClient('https://cjvcqdlwadmuktxtdxcz.supabase.co','sb_publishable_V1lSJqiAyQtSgo0T3gY1Cg_tU4xYCsx');
  let user, version=0, verified=null, stream=null, scanning=false, busy=false;
  function check(r){if(r.error)throw new Error(r.error.message);return r.data;}
  async function deliver(invitationId){try{const r=await db.functions.invoke('team-invitation-email',{body:{invitation_id:invitationId}});return !r.error;}catch{return false;}}
  function reset(){verified=null;$('confirm').hidden=true;$('result').textContent='';}
  function stop(){scanning=false;stream?.getTracks().forEach(t=>t.stop());stream=null;$('video').hidden=true;}
  async function members(){
    const id=$('business').value; const list=$('members');list.replaceChildren();if(!id)return;
    const rows=check(await db.from('business_team_members').select('id,email,accepted_at,invited_by,expires_at,declined_at').eq('business_id',id).order('created_at',{ascending:false}));
    if(id!==$('business').value)return;
    for(const row of rows){const li=document.createElement('li'),name=document.createElement('div'),meta=document.createElement('small'),actions=document.createElement('div');name.className='team-name';name.textContent=row.email;meta.className='team-meta';const previous=row.invited_by!==user.id,state=previous?'Previous owner':row.accepted_at?'Active':row.declined_at?'Declined':Date.parse(row.expires_at)<=Date.now()?'Expired':'Pending';meta.textContent='Cashier · '+state;actions.className='team-actions';const button=document.createElement('button');button.className='secondary';button.textContent=row.accepted_at?'Revoke access':'Remove';button.onclick=()=>run(async()=>{if(!window.confirm('Remove this invitation or employee access?'))return;check(await db.from('business_team_members').delete().eq('id',row.id).eq('business_id',id));await members();status('Access removed.');});if(!previous&&['Pending','Expired'].includes(state)){const resend=document.createElement('button');resend.className='secondary';resend.textContent='Resend invitation';resend.onclick=()=>run(async()=>{resend.disabled=true;try{const ok=check(await db.rpc('remind_business_team_invite',{p_id:row.id}));if(!ok){status('Please wait before resending this invitation.');return;}const sent=await deliver(row.id);await members();status(sent?'Invitation renewed and email submitted for delivery.':'Invitation renewed in-app. Automatic email unavailable; use Share by email.');}finally{resend.disabled=false;}});const email=document.createElement('a');email.textContent='Share by email';email.href='mailto:'+encodeURIComponent(row.email)+'?subject='+encodeURIComponent('Your BizHunt cashier invitation')+'&body='+encodeURIComponent('You have been invited to join '+$('business').selectedOptions[0].textContent+' as a cashier. Sign in with this email and accept at https://bizhunt.app/hub/team.html');actions.append(resend,email);}actions.append(button);li.append(name,meta,actions);list.append(li);}
  }
  async function invitations(){const rows=check(await db.rpc('my_business_team_invites'));const list=$('invitations');list.replaceChildren();$('pending').hidden=!rows.length;for(const row of rows){const li=document.createElement('li'),title=document.createElement('div'),meta=document.createElement('small'),actions=document.createElement('div');title.className='pending-title';title.textContent=row.business_name+' invited you to become a Cashier';meta.className='team-meta';meta.textContent='Expires '+new Date(row.expires_at).toLocaleDateString();actions.className='team-actions';for(const accept of [true,false]){const button=document.createElement('button');button.textContent=accept?'Accept':'Decline';if(!accept)button.className='secondary';button.onclick=()=>run(async()=>{if(!accept&&!window.confirm('Decline this invitation?'))return;const ok=check(await db.rpc('respond_business_team_invite',{p_id:row.id,p_accept:accept}));await load(accept?row.business_id:null);status(ok?(accept?'Invitation accepted. You can now use the cashier workspace.':'Invitation declined.'):'Invitation is no longer available.');});actions.append(button);}li.append(title,meta,actions);list.append(li);}return rows;}
  async function campaigns(){
    reset();stop();const id=$('assigned').value;$('scanner').hidden=true;$('campaign').replaceChildren();if(!id)return;
    const rows=check(await db.from('campaigns').select('id,name').eq('business_id',id).eq('active',true));
    if(id!==$('assigned').value)return;for(const c of rows)$('campaign').append(option(c.id,c.name));$('scanner').hidden=!rows.length;
  }
  async function load(preferredBusiness){
    const epoch=++version;reset();stop();$('owner').hidden=true;$('employee').hidden=true;$('pending').hidden=true;$('signin').hidden=true;
    const r=await db.auth.getUser();user=r.data?.user;if(!user){$('signin').hidden=false;status('Sign in to continue.');return;}
    const owned=check(await db.from('businesses').select('id,name').eq('owner_id',user.id));
    const assignments=check(await db.from('business_team_members').select('business_id').eq('member_id',user.id));
    const ids=assignments.map(m=>m.business_id);const assigned=ids.length?check(await db.from('businesses').select('id,name').in('id',ids)):[];if(epoch!==version)return;
    $('business').replaceChildren(...owned.map(b=>option(b.id,b.name)));$('assigned').replaceChildren(...assigned.map(b=>option(b.id,b.name)));
    const requested=new URLSearchParams(location.search).get('business');if(owned.some(b=>b.id===requested))$('business').value=requested;
    if(preferredBusiness&&assigned.some(b=>b.id===preferredBusiness))$('assigned').value=preferredBusiness;
    $('owner').hidden=!owned.length;$('employee').hidden=!assigned.length;await members();await invitations();await campaigns();status('Signed in as '+user.email);
  }
  async function run(fn){try{await fn();}catch(error){status(error.message||'Unable to complete request.');}}
  $('invite').onsubmit=e=>{e.preventDefault();run(async()=>{const button=$('invite').querySelector('button');if(button.disabled)return;button.disabled=true;try{const row=check(await db.from('business_team_members').insert({business_id:$('business').value,invited_by:user.id,email:$('email').value.trim().toLowerCase()}).select('id').single());$('email').value='';const sent=await deliver(row.id);await members();status(sent?'Invitation created and email submitted for delivery.':'Invitation created in-app. Automatic email unavailable; use Share by email.');}finally{button.disabled=false;}});};
  $('business').onchange=()=>run(members);$('assigned').onchange=()=>run(campaigns);
  $('code').oninput=reset;$('campaign').onchange=reset;
  $('scanner').onsubmit=e=>{e.preventDefault();run(async()=>{if(busy)return;reset();stop();const token=$('code').value.trim().toLowerCase(),campaign=$('campaign').value;const rows=check(await db.rpc('inspect_visit_token',{p_token:token,p_campaign:campaign}));const row=rows?.[0];if(!row||!['stamp','redeem'].includes(row.action_type))throw new Error('Invalid QR action.');if(token!==$('code').value.trim().toLowerCase()||campaign!==$('campaign').value)return;verified={token,campaign,action:row.action_type};$('confirm').textContent=row.action_type==='stamp'?'Issue stamp':'Redeem reward';$('confirm').hidden=false;$('result').textContent='Customer QR verified. Confirm to proceed.';});};
  $('confirm').onclick=()=>run(async()=>{if(busy||!verified)return;const v=verified;reset();busy=true;$('confirm').disabled=true;try{check(await db.rpc('process_visit_token',{p_token:v.token,p_campaign:v.campaign,p_action:v.action}));$('code').value='';$('result').textContent=v.action==='stamp'?'Stamp issued.':'Reward redeemed.';}catch(e){$('result').textContent='Transaction not confirmed. Ask for a fresh QR before retrying.';throw e;}finally{busy=false;$('confirm').disabled=false;}});
  if('BarcodeDetector' in window&&navigator.mediaDevices?.getUserMedia){$('camera').hidden=false;$('camera').onclick=()=>run(async()=>{stop();reset();const detector=new BarcodeDetector({formats:['qr_code']});stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}});$('video').srcObject=stream;$('video').hidden=false;await $('video').play();scanning=true;const scan=async()=>{if(!scanning)return;try{const codes=await detector.detect($('video'));const raw=codes[0]?.rawValue;if(/^[0-9a-f]{48}$/i.test(raw||'')){$('code').value=raw;stop();return;}}catch(e){stop();status('Camera scan unavailable. Paste the customer code.');return;}requestAnimationFrame(scan);};scan();});}
  window.addEventListener('pagehide',stop);
  if(db)run(load);else status('Connection unavailable. Reload this page.');
})();
