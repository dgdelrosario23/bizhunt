/* Customer-side business membership and invitation dialog. */
async function renderAssignedBusinesses(panel, accountId) {
  try {
    const r=await db.from('business_team_members').select('business_id').eq('member_id',accountId);
    if(r.error||!r.data?.length||user?.id!==accountId||!panel.isConnected)return;
    const ids=r.data.map(m=>m.business_id).filter(id=>!ownedBusinesses.some(b=>b.id===id));
    if(!ids.length)return;
    const result=await db.from('businesses').select('id,name,category,location').in('id',ids);
    if(result.error||user?.id!==accountId||!panel.isConnected)return;
    panel.querySelectorAll('[data-assigned-business]').forEach(el=>el.remove());
    const anchor=panel.querySelector('#toggleCreateBusiness')?.closest('.card');
    for(const b of result.data||[]){const div=document.createElement('div');div.className='card bh-owned-business-card';div.dataset.assignedBusiness=b.id;const info=document.createElement('div');info.className='bh-owned-business-details';const title=document.createElement('strong');title.textContent=b.name;const desc=document.createElement('p');desc.className='muted';desc.textContent=[b.category,b.location,'Cashier'].filter(Boolean).join(' · ');info.append(title,desc);const link=document.createElement('a');link.className='bh-owned-business-manage';link.href='../hub/?business='+encodeURIComponent(b.id);link.textContent='Open ›';div.append(info,link);if(anchor)anchor.before(div);else panel.append(div);}
    if(result.data?.length){const empty=[...panel.children].find(el=>el.textContent.trim()==='No businesses yet.');empty?.remove();}
  }catch{/* Preserve existing owner list if membership lookup fails. */}
}
async function showTeamInvitationDialog(){
  if(!user||document.getElementById('bhTeamInviteDialog'))return;
  const accountId=user.id,dialog=document.createElement('dialog');dialog.id='bhTeamInviteDialog';dialog.style.cssText='width:min(92vw,420px);border:0;border-radius:18px;padding:20px;color:#24345e;box-shadow:0 12px 50px #101c3c66';
  const title=document.createElement('h2');title.textContent='Business team invitations';const body=document.createElement('div');body.textContent='Loading invitations…';const close=document.createElement('button');close.type='button';close.className='btn alt full';close.textContent='Close';close.onclick=()=>dialog.close();dialog.append(title,body,close);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
  async function update(){try{const r=await db.rpc('my_business_team_invites');if(!dialog.isConnected||user?.id!==accountId)return;if(r.error)throw new Error(r.error.message);body.replaceChildren();if(!r.data?.length){body.textContent='No pending invitations.';return;}for(const row of r.data){const card=document.createElement('section');card.className='card';const heading=document.createElement('strong');heading.textContent='Join '+row.business_name;const text=document.createElement('p');text.textContent=row.business_name+' invited you to join as a Cashier. You can view business details and scan loyalty and promo QR codes.';const actions=document.createElement('div');actions.className='row';for(const accept of [false,true]){const button=document.createElement('button');button.type='button';button.className=accept?'btn':'btn alt';button.textContent=accept?'Accept invitation':'Decline';button.onclick=async()=>{if(user?.id!==accountId)return;actions.querySelectorAll('button').forEach(b=>b.disabled=true);try{const response=await db.rpc('respond_business_team_invite',{p_id:row.id,p_accept:accept});if(response.error)throw new Error(response.error.message);if(!response.data){await update();return;}notify(accept?'Invitation accepted. Open My Businesses to access your cashier workspace.':'Invitation declined.');if(accept){dialog.close();closeNotificationCenter();navigateMainSection('profile');const panel=document.querySelector('[data-profile-section="businesses"]');if(panel)await renderAssignedBusinesses(panel,accountId);}else await update();}catch(e){text.textContent=e.message;actions.querySelectorAll('button').forEach(b=>b.disabled=false);}};actions.append(button);}card.append(heading,text,actions);body.append(card);}}catch(e){body.textContent=e.message||'Unable to load invitations.';}}
  await update();
}
