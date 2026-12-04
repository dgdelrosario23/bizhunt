/* Shared merchant hub presentation. No data access or transaction logic. */
window.BizHuntMerchantUI=(()=>{
 const paths={search:'<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',overview:'<path d="M3 12h7V3H3zM14 3h7v13h-7zM3 16h7v5H3zM14 20h7v1h-7z"/>',campaigns:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',scanner:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM21 14v7h-7m3-4h4"/>',promos:'<path d="M3 5h10l8 8-8 8L3 11z"/><circle cx="7.5" cy="8.5" r="1"/>',business:'<path d="M3 9l2-5h14l2 5v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 14v7h14v-7M10 21v-5h4v5"/>'};
 function icon(key){return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[key]||paths.business)+'</svg>'}
 function initials(name){return String(name||'Business').trim().split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]||'').join('').toUpperCase()||'B'}
 function within(items,days,now=new Date()){const start=new Date(now);start.setHours(0,0,0,0);start.setDate(start.getDate()-(days-1));return items.filter(x=>{const t=Date.parse(x.created_at);return Number.isFinite(t)&&t>=start.getTime()&&t<=now.getTime()})}
 function loyaltyLoadedMetrics(stamps,redemptions){
   const byCampaign=new Map();
   function get(id){let m=byCampaign.get(id);if(!m){m={counts:new Map(),total_stamp_events:0,total_reward_redemptions:0};byCampaign.set(id,m);}return m;}
   for(const row of stamps){if(!row.campaign_id)continue;const m=get(row.campaign_id);m.total_stamp_events++;if(row.customer_id)m.counts.set(row.customer_id,(m.counts.get(row.customer_id)||0)+1);}
   for(const row of redemptions){if(row.campaign_id)get(row.campaign_id).total_reward_redemptions++;}
   return new Map([...byCampaign].map(([id,{counts,...totals}])=>[id,{...totals,customers_with_stamps:counts.size,customers_with_multiple_stamps:[...counts.values()].filter(n=>n>=2).length}]));
 }
 const loyaltyRoots=new WeakSet();
 function bindLoyaltyMenus(root){
   if(!root||loyaltyRoots.has(root))return;
   loyaltyRoots.add(root);
   const otherMenus=target=>root.querySelectorAll('.mh-loyalty-menu[open]').forEach(menu=>{if(!menu.contains(target))menu.open=false;});
   document.addEventListener('click',e=>otherMenus(e.target));
   root.addEventListener('focusin',e=>otherMenus(e.target));
   root.addEventListener('keydown',e=>{const menu=e.target.closest('.mh-loyalty-menu[open]');if(e.key==='Escape'&&menu){e.preventDefault();menu.open=false;menu.querySelector('summary').focus();}});
 }
 function bindLoyaltySearch(toggle,panel,input,onClose){
   const group=toggle.closest('.mh-loyalty-search-group');
   function setOpen(open){
     group.toggleAttribute('data-search-open',open);panel.inert=!open;
     toggle.setAttribute('aria-expanded',String(open));toggle.title=open?'Close loyalty search':'Search loyalty campaigns';toggle.setAttribute('aria-label',toggle.title);
     if(open)input.focus();
     else{input.value='';onClose();toggle.focus();}
   }
   toggle.addEventListener('click',()=>setOpen(!group.hasAttribute('data-search-open')));
   group.addEventListener('keydown',e=>{if(e.key==='Escape'&&group.hasAttribute('data-search-open')){e.preventDefault();setOpen(false);}});
 }
 function bindLoyaltyCreate(trigger,dialog,x,isBusy,onOpen){
   function close(){if(!isBusy()&&dialog.open)dialog.close();}
   trigger.addEventListener('click',()=>{if(dialog.open)return;onOpen();dialog.showModal();dialog.querySelector('input[name="name"],input:not([type="hidden"])')?.focus();});
   x.addEventListener('click',close);
   dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
   dialog.addEventListener('close',()=>{if(trigger.isConnected)trigger.focus();});
   return close;
 }
 return {icon,initials,within,loyaltyLoadedMetrics,bindLoyaltyMenus,bindLoyaltySearch,bindLoyaltyCreate};
})();