/* Read-only merchant views. The server authorizes every snapshot and transaction. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id), db=window.supabase?.createClient('https://cjvcqdlwadmuktxtdxcz.supabase.co','sb_publishable_V1lSJqiAyQtSgo0T3gY1Cg_tU4xYCsx');
  const business=new URLSearchParams(location.search).get('business');
  const tabs=[['overview','Overview','📊'],['campaigns','Loyalty','🎯'],['scanner','Scanner','▦'],['promos','Promos','🎟️'],['business','Business','🏪']];
  let current='scanner', data, user, stream, generation=0, busy=false, role='cashier',brand=null,brandLoaded=false;
  const isManager=()=>role==='manager';
  const status=t=>{$('status').textContent=t;};
  const check=r=>{if(r.error)throw new Error(r.error.message);return r.data;};
  function el(tag,text,cls){const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;}
  function card(title){const node=el('section');node.append(el('h3',title));$('content').append(node);return node;}
  function staffMedia(path,cls){if(!path)return null;const img=el('img',null,cls);img.alt='';img.loading='lazy';img.src=db.storage.from('bizhunt-business-media').getPublicUrl(path).data.publicUrl;return img;}
  function staffCover(host){const img=staffMedia(brand?.cover_path,'mh-cover');if(img)host.prepend(img);}
  function stop(){generation++;stream?.getTracks().forEach(t=>t.stop());stream=null;}
  async function refresh(){data=check(await db.rpc('cashier_business_snapshot',{p_business:business}));if(!data?.business)throw Error('Business unavailable');const access=await db.rpc('my_business_team_role',{p_business:business});role=!access.error&&access.data==='manager'?'manager':'cashier';$('workspaceRole').textContent=isManager()?'Manager':'Cashier';$('businessName').textContent=data.business.name;$('mhStaffAvatar').textContent=BizHuntMerchantUI.initials(data.business.name);if(!brandLoaded){try{const r=await db.from('businesses').select('logo_path,cover_path').eq('id',business).maybeSingle();if(!r.error){brand=r.data;brandLoaded=true;}}catch{}}const logo=staffMedia(brand?.logo_path);if(logo)$('mhStaffAvatar').replaceChildren(logo);}
  function profileSwitch(){
    const panel=el('section'),head=el('div',null,'bh-profile-context-head'),title=el('strong','🏪 '+data.business.name),trigger=el('button',null,'bh-profile-switch-trigger'),menu=el('div',null,'bh-profile-menu');
    trigger.type='button';trigger.title='Switch profile';trigger.setAttribute('aria-label','Switch profile');trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls','cashierProfileMenu');
    trigger.innerHTML='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7h14l-4-4m4 4-4 4M17 17H3l4-4m-4 4 4 4"/></svg>';
    menu.id='cashierProfileMenu';menu.hidden=true;
    function item(label,href,role,active=false){const link=el('a',label,'bh-profile-menu-item'+(active?' is-active':''));link.href=href;if(role)link.append(el('small',role,'bh-profile-role'));if(active)link.setAttribute('aria-current','page');return link;}
    const personal=item('👤 Personal profile','../app/?section=profile');menu.append(personal,item('🏪 '+data.business.name+' ✓','../hub/?business='+encodeURIComponent(business),isManager()?'Manager':'Cashier',true));
    let loaded=false;
    trigger.onclick=async()=>{menu.hidden=!menu.hidden;trigger.setAttribute('aria-expanded',String(!menu.hidden));if(menu.hidden||loaded)return;loaded=true;const accountId=user.id;try{const [owned,assignments]=await Promise.all([db.from('businesses').select('id,name').eq('owner_id',accountId),db.from('business_team_members').select('business_id,role').eq('member_id',accountId)]);const owners=check(owned)||[],ids=(check(assignments)||[]).map(m=>m.business_id).filter(id=>id!==business&&!owners.some(b=>b.id===id));const assigned=ids.length?check(await db.from('businesses').select('id,name').in('id',ids)):[];if(!menu.isConnected||user.id!==accountId)return;for(const b of owners)if(b.id!==business)menu.append(item('🏪 '+b.name,'../hub/?business='+encodeURIComponent(b.id),'Owner'));for(const b of assigned||[])menu.append(item('🏪 '+b.name,'../hub/?business='+encodeURIComponent(b.id),(assignments.data||[]).find(m=>m.business_id===b.id)?.role==='manager'?'Manager':'Cashier'));}catch{loaded=false;}};
    panel.addEventListener('keydown',event=>{if(event.key==='Escape'&&!menu.hidden){menu.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.focus();}});
    $('bhStaffSwitch').replaceChildren(trigger);$('bhStaffMenu').replaceChildren(menu);menu.addEventListener('keydown',event=>{if(event.key==='Escape'&&!menu.hidden){menu.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.focus();}});
  }
  function nav(){const n=$('nav');n.hidden=false;n.replaceChildren();for(const [key,label,icon] of tabs){const b=el('button');b.type='button';b.setAttribute('aria-label',label);b.dataset.tab=key;const glyph=el('span',null,'nav-icon');glyph.innerHTML=BizHuntMerchantUI.icon(key);glyph.setAttribute('aria-hidden','true');b.append(glyph,el('span',label,'nav-label'));if(key===current)b.setAttribute('aria-current','page');b.onclick=()=>{if(busy)return;current=key;render();};n.append(b);}}
  function metrics(host,values,fields){const grid=el('div',null,'cashier-metrics');for(const [key,label,icon] of fields){const cell=el('div',null,'cashier-stat');cell.append(el('span',icon,'cashier-stat-icon'),el('strong',values?.[key]??'—'),el('small',label));grid.append(cell);}host.append(grid);}
  const activityFields=[['stamps','Stamps issued','⭐'],['rewards','Rewards redeemed','🎁'],['promos','Promos redeemed','🎟️']];
  function overview(){
    const heading=el('div',null,'cashier-overview-head mh-overview-controls');const reload=el('button','↻','cashier-refresh');reload.type='button';reload.title='Refresh overview';reload.setAttribute('aria-label','Refresh overview');heading.append(reload);$('content').append(heading);
    const live=el('div');$('content').append(live);const totals=card('All-time business totals');metrics(totals,data.overview,[['stamps','Stamps issued','⭐'],['rewards','Rewards redeemed','🎁'],['promo_redemptions','Promos redeemed','🎟️']]);
    let request=0;
    async function loadStats(){const run=++request;reload.disabled=true;live.replaceChildren(el('p','Loading today’s activity…','muted'));try{const s=check(await db.rpc('cashier_overview_stats',{p_business:business}));if(!s?.today||!s?.week||!Array.isArray(s.days))throw Error('Daily statistics unavailable');if(!live.isConnected||current!=='overview'||run!==request)return;live.replaceChildren();
      function block(title,description){const p=el('section',null,'cashier-overview-card'),h=el('div',null,'cashier-section-head');h.append(el('h3',title),el('small',description,'muted'));p.append(h);live.append(p);return p;}
      const today=block('Business activity','Philippine time · '+s.date);const range=el('div',null,'mh-range'),rangeStats=el('div');range.setAttribute('role','group');range.setAttribute('aria-label','Activity time range');for(const [label,values] of [['Today',s.today],['7 days',s.week]]){const b=el('button',label);b.type='button';b.setAttribute('aria-pressed',String(label==='Today'));b.onclick=()=>{for(const x of range.children)x.setAttribute('aria-pressed',String(x===b));rangeStats.replaceChildren();metrics(rangeStats,values,activityFields);};range.append(b);}today.append(range,rangeStats);metrics(rangeStats,s.today,activityFields);
      const mine=block('My activity today','Only transactions you processed');metrics(mine,s.today,[['my_stamps','Stamps issued','⭐'],['my_rewards','Rewards redeemed','🎁'],['my_promos','Promos redeemed','🎟️']]);
      const available=block('Available to customers','Current store offerings');const shortcuts=el('div',null,'cashier-offerings');for(const [key,label,tab] of [['active_campaigns','Active loyalty campaigns','campaigns'],['live_promos','Live promotions','promos']]){const b=el('div',null,'cashier-offering');b.append(el('strong',s[key]??'—'),el('span',label));shortcuts.append(b);}available.append(shortcuts);
      const week=block('Last 7 days','Business activity · includes today');metrics(week,s.week,activityFields);const chart=el('div',null,'cashier-chart');chart.setAttribute('aria-label','Daily transaction totals for the last seven days');const counts=s.days.map(d=>Number(d.stamps||0)+Number(d.rewards||0)+Number(d.promos||0));const max=Math.max(1,...counts);s.days.forEach((d,i)=>{const col=el('div',null,'cashier-day'),track=el('div',null,'cashier-track'),bar=el('span',null,'cashier-bar');bar.style.height=(counts[i]/max*100)+'%';track.append(bar);const date=new Date(d.date+'T00:00:00Z');col.append(el('strong',counts[i]),track,el('small',date.toLocaleDateString('en-PH',{weekday:'short',timeZone:'UTC'})));chart.append(col);});week.append(chart,el('p','Daily total = stamps issued + rewards and promos redeemed.','muted'));
    }catch{if(live.isConnected&&current==='overview'&&run===request)live.replaceChildren(el('p','Daily statistics are temporarily unavailable. All-time totals remain visible below.','muted'));}finally{if(run===request)reload.disabled=false;}}
    reload.onclick=async()=>{reload.disabled=true;try{await refresh();if(current!=='overview'||!live.isConnected)return;totals.replaceChildren(el('h3','All-time business totals'));metrics(totals,data.overview,[['stamps','Stamps issued','⭐'],['rewards','Rewards redeemed','🎁'],['promo_redemptions','Promos redeemed','🎟️']]);await loadStats();}catch(e){if(live.isConnected&&current==='overview')live.replaceChildren(el('p','Could not refresh. Please reopen the business.','muted'));}finally{reload.disabled=false;}};void loadStats();
  }
  function heading(eyebrow,title){$('content').append(el('div',eyebrow,'eyebrow'),el('h2',title,'heading'));}
  function badge(text,active=false){return el('span',text,'pill '+(active?'live':'paused'));}
  function readRow(host,label,value){const r=el('div',null,'read-row');r.append(el('strong',label),el('span',value==null||value===''?'Not set':value));host.append(r);}
  function dateLabel(value){const d=new Date(value);return value&&Number.isFinite(d.getTime())?d.toLocaleDateString('en-PH',{timeZone:'Asia/Manila',month:'short',day:'numeric',year:'numeric'}):'—';}
  async function managerAnalytics(){const s=card('Manager analytics');s.append(el('p','Loading additional business metrics…','muted'));try{const values=check(await db.rpc('manager_business_analytics',{p_business:business}));if(!s.isConnected||current!=='overview'||!isManager())return;s.replaceChildren(el('h3','Manager analytics'));metrics(s,values,[['customers','Unique loyalty customers','👥'],['repeat_stamp_customers','Customers with multiple stamps','↻'],['promo_vouchers','Promo vouchers saved','🎟️'],['reviews','Reviews','💬'],['average_rating','Average rating','★']]);s.append(el('p','All-time aggregate figures. Multiple stamps do not necessarily mean separate visits.','muted'));}catch{if(s.isConnected)s.replaceChildren(el('h3','Manager analytics'),el('p','Additional analytics unavailable.','muted'));}}
  async function managerAction(action,target,payload,button){
    if(!isManager()||busy)return;busy=true;button.disabled=true;
    const dialog=button.closest('.mh-loyalty-dialog'), error=dialog?.querySelector('.mh-loyalty-form-error');let saved=false;
    if(error){error.hidden=true;error.textContent='';}
    try{check(await db.rpc('manager_business_action',{p_business:business,p_action:action,p_target:target,p_data:payload}));saved=true;dialog?.close();await refresh();render();status('Changes saved.');}
    catch(e){const message=saved?'Changes saved, but the dashboard could not refresh. Reload to see the update.':e.message||'Unable to save changes.';if(error&&dialog.open){error.textContent=message;error.hidden=false;}else status(message);}finally{busy=false;button.disabled=false;}
  }
  function managerForm(host,title,action,target,fields,build){
    const details=el('details',null,'manager-form'),summary=el('summary',title),form=el('form'),inputs={};details.append(summary,form);
    for(const f of fields){if(f.type==='loyalty-color'){const field=el('div',null,'mh-loyalty-color-field'),input=el('input');input.type='hidden';input.value=f.value;const choices=el('div');choices.innerHTML=BizHuntMerchantUI.loyaltyPaletteUI(input.value);field.append(el('strong',f.label),input,choices);form.append(field);inputs[f.key]=input;BizHuntMerchantUI.bindLoyaltyPalette(field,input);continue;}const label=el('label',f.label),input=el(f.options?'select':f.type==='textarea'?'textarea':'input');if(f.options){for(const [value,name] of f.options)input.append(new Option(name,value));}else if(f.type!=='textarea')input.type=f.type||'text';input.value=f.value??'';if(f.required)input.required=true;if(f.maxLength)input.maxLength=f.maxLength;if(f.min!=null)input.min=f.min;if(f.max!=null)input.max=f.max;label.append(input);form.append(label);inputs[f.key]=input;}
    const button=el('button','Save changes');button.type='submit';form.append(button);form.onsubmit=e=>{e.preventDefault();try{const payload=build(inputs);void managerAction(action,target,payload,button);}catch(error){status(error.message);}};host.append(details);return details;
  }
  const fieldsValue=inputs=>Object.fromEntries(Object.entries(inputs).map(([key,input])=>[key,input.value]));
  function toggleManager(host,label,action,id,active){const button=el('button',label,'alt manager-action');button.type='button';button.onclick=()=>{if(window.confirm(label+'?'))void managerAction(action,id,{active},button);};host.append(button);}
  function campaignEditor(host,c,menu){
    const fields=[{key:'name',label:'Campaign name',required:true,maxLength:100,value:c?.name},{key:'card_color',label:'Card color',type:'loyalty-color',value:c?(c.card_color||'#7042dc'):BizHuntMerchantUI.loyaltyDefaultColor}];
    if(!c)fields.push({key:'reward',label:'Reward',required:true,maxLength:200},{key:'stamp_goal',label:'Stamp goal',type:'number',required:true,min:2,max:20,value:5});
    const editor=managerForm(host,c?'Edit appearance':'Create loyalty campaign',c?'campaign_appearance':'campaign_create',c?.id||null,fields,inputs=>{const v=fieldsValue(inputs);if(!c)v.stamp_goal=Number(v.stamp_goal);return v;});
    if(c&&menu){
      const panel=menu.querySelector('.mh-loyalty-menu-panel'), summary=menu.querySelector('summary'), edit=el('button','Edit appearance');
      editor.hidden=true;editor.open=true;editor.querySelector('summary').hidden=true;editor.id='staff-edit-campaign-'+c.id;
      edit.type='button';edit.setAttribute('aria-controls',editor.id);edit.setAttribute('aria-expanded','false');panel.append(edit);
      const cancel=el('button','Cancel','alt');cancel.type='button';editor.querySelector('form').append(cancel);
      cancel.onclick=()=>{editor.hidden=true;edit.setAttribute('aria-expanded','false');summary.focus();};
      edit.onclick=()=>{editor.hidden=!editor.hidden;edit.setAttribute('aria-expanded',String(!editor.hidden));menu.open=false;if(editor.hidden)summary.focus();else editor.querySelector('input').focus();};
      const statusButton=el('button',c.active?'Pause campaign':'Resume campaign');statusButton.type='button';panel.append(statusButton);
      statusButton.onclick=()=>{menu.open=false;summary.focus();if(window.confirm(statusButton.textContent+'?'))void managerAction('campaign_status',c.id,{active:!c.active},statusButton);};
    }
  }
  function promoEditor(host){
    managerForm(host,'Create promotion','promo_create',null,[{key:'title',label:'Title',required:true,maxLength:100},{key:'description',label:'Description',type:'textarea',maxLength:1000},{key:'terms',label:'Terms & conditions',type:'textarea',maxLength:1000},{key:'starts_at',label:'Starts',type:'datetime-local',required:true},{key:'ends_at',label:'Ends',type:'datetime-local',required:true},{key:'distribution_mode',label:'Distribution',options:[['guaranteed','Guaranteed voucher'],['first_come','First come, first served']],value:'guaranteed'},{key:'cap',label:'Maximum saves / redeems (optional)',type:'number',min:1}],inputs=>{const v=fieldsValue(inputs);v.starts_at=new Date(v.starts_at).toISOString();v.ends_at=new Date(v.ends_at).toISOString();v.cap=v.cap?Number(v.cap):null;return v;});
  }
  function businessEditor(host,b){
    managerForm(host,'Edit business details','business_details',null,[{key:'description',label:'Description',type:'textarea',maxLength:350,value:b.description},{key:'phone',label:'Phone',maxLength:40,value:b.phone},{key:'website',label:'Website',type:'url',maxLength:240,value:b.website},{key:'instagram',label:'Instagram',maxLength:100,value:b.instagram},{key:'service_area',label:'Service area',maxLength:180,value:b.service_area}],fieldsValue);
    const details=el('details',null,'manager-form'),form=el('form'),inputs={};details.append(el('summary','Edit business hours'),form);
    for(const day of ['monday','tuesday','wednesday','thursday','friday','saturday','sunday']){const d=b.weekly_hours?.[day]||b.weekly_hours?.[day.slice(0,3)]||{},row=el('div',null,'hours-row'),closed=el('input'),open=el('input'),close=el('input'),label=el('label');closed.type='checkbox';closed.checked=!!d.closed||!d.open;open.type=close.type='time';open.value=d.open||'09:00';close.value=d.close||'17:00';label.append(closed,el('span','Closed'));open.setAttribute('aria-label',day+' opens');close.setAttribute('aria-label',day+' closes');row.append(el('strong',day[0].toUpperCase()+day.slice(1)),label,open,close);form.append(row);inputs[day]={closed,open,close};}
    const button=el('button','Save hours');button.type='submit';form.append(button);form.onsubmit=e=>{e.preventDefault();const weekly_hours=Object.fromEntries(Object.entries(inputs).map(([day,v])=>[day,v.closed.checked?{closed:true}:{closed:false,open:v.open.value,close:v.close.value}]));void managerAction('business_hours',null,{weekly_hours},button);};host.append(details);
  }
  function campaignView(){
    const host=$('content'), campaigns=data.campaigns, cards=[];
    const toolbar=el('div',null,'mh-loyalty-toolbar'), filters=el('div',null,'bh-campaign-filters');
    filters.setAttribute('role','group');filters.setAttribute('aria-label','Filter loyalty campaigns');
    const searchButton=el('button',null,'mh-loyalty-search-button');searchButton.type='button';searchButton.title='Search loyalty campaigns';searchButton.setAttribute('aria-label',searchButton.title);searchButton.setAttribute('aria-expanded','false');searchButton.setAttribute('aria-controls','staffLoyaltySearchPanel');searchButton.innerHTML=BizHuntMerchantUI.icon('search');
    const searchGroup=el('div',null,'mh-loyalty-search-group');toolbar.append(searchGroup);const filterRow=el('div',null,'mh-loyalty-filter-row');filterRow.append(filters);
    const searchPanel=el('div',null,'mh-loyalty-search-panel'), search=el('input');searchPanel.id='staffLoyaltySearchPanel';searchPanel.inert=true;search.type='search';search.placeholder='Search campaign or reward';search.autocomplete='off';search.setAttribute('aria-label',search.placeholder);searchPanel.append(search);searchGroup.append(searchPanel,searchButton);
    const clear=el('button','Clear filters','alt mh-loyalty-clear');clear.type='button';clear.hidden=true;host.append(toolbar,filterRow,clear);
    if(isManager()){
      const create=el('button','+ Create','alt mh-loyalty-create'), panel=el('dialog',null,'mh-loyalty-dialog');
      const head=el('div',null,'mh-loyalty-dialog-head'), title=el('h3','Create loyalty campaign'), x=el('button','×','mh-loyalty-dialog-close'), error=el('p',null,'mh-loyalty-form-error');
      title.id='staffLoyaltyCreateTitle';x.type='button';x.setAttribute('aria-label','Close create campaign');head.append(title,x);error.setAttribute('role','alert');error.hidden=true;
      panel.id='staffLoyaltyCreatePanel';panel.setAttribute('aria-labelledby',title.id);panel.append(head,error);create.type='button';create.setAttribute('aria-controls',panel.id);create.setAttribute('aria-haspopup','dialog');toolbar.append(create);
      campaignEditor(panel,null);const editor=panel.querySelector('details');editor.open=true;editor.querySelector('summary').hidden=true;host.append(panel);
      BizHuntMerchantUI.bindLoyaltyCreate(create,panel,x,()=>busy,()=>{error.hidden=true;error.textContent='';});
    }
    const empty=el('p',campaigns.length?'No loyalty campaigns match your search or filter.':'No loyalty campaigns yet.','bh-campaign-empty-filter');host.append(empty);
    let filter='all';
    function apply(){
      const q=search.value.trim().toLowerCase();let shown=0;
      for(const [campaign,node] of cards){const active=campaign.active?'active':'paused';node.hidden=!(filter==='all'||filter===active)||!String(campaign.name+' '+(campaign.reward||'')).toLowerCase().includes(q);if(!node.hidden)shown++;}
      empty.hidden=shown>0;clear.hidden=filter==='all'&&!q;
      for(const b of filters.children){const on=b.dataset.filter===filter;b.classList.toggle('is-active',on);b.setAttribute('aria-pressed',String(on));}
    }
    const activeCount=campaigns.filter(c=>c.active).length;
    for(const [key,label,n] of [['all','All',campaigns.length],['active','Active',activeCount],['paused','Paused',campaigns.length-activeCount]]){
      const button=el('button',label+' ');button.type='button';button.dataset.filter=key;button.append(el('span',String(n),'mh-filter-count'));button.onclick=()=>{filter=key;apply();};filters.append(button);
    }
    clear.onclick=()=>{search.value='';filter='all';apply();};search.addEventListener('input',apply);BizHuntMerchantUI.bindLoyaltySearch(searchButton,searchPanel,search,apply);
    for(const c of campaigns){
      const card=el('section',null,'bh-campaign-v2 mh-loyalty-card'),head=el('div',null,'mh-loyalty-card-head'),title=el('div',null,'mh-loyalty-card-title');
      if(/^#[0-9a-f]{6}$/i.test(c.card_color||''))card.style.setProperty('--mh-campaign-accent',c.card_color);
      title.append(el('h3',c.name),badge(c.active?'Active':'Paused',c.active));head.append(title);
      let menu;
      if(isManager()){menu=el('details',null,'mh-loyalty-menu');const summary=el('summary','⋯');summary.title='Campaign options';summary.setAttribute('aria-label','Options for '+c.name);menu.append(summary,el('div',null,'mh-loyalty-menu-panel'));head.append(menu);}
      const reward=el('p',null,'mh-loyalty-reward'), arrow=el('span',' → ');arrow.setAttribute('aria-hidden','true');reward.append(String(c.stamp_goal)+' stamps',arrow,el('span',' earns ','mh-sr-only'),c.reward||'Not set');card.append(head,reward);
      const stats=el('div',null,'mh-loyalty-stats');stats.setAttribute('role','group');stats.setAttribute('aria-label','Campaign activity');
      for(const [value,label] of [[c.customers_with_stamps,'Customers'],[c.customers_with_multiple_stamps,'Customers with 2+ stamps'],[c.stamps,'Stamps issued'],[c.rewards,'Rewards redeemed']]){
        if(value==null||!Number.isSafeInteger(Number(value))||Number(value)<0)continue;
        const metric=el('div');metric.append(el('strong',Number(value)),el('span',label));stats.append(metric);
      }
      if(stats.children.length)card.append(stats);
      if(menu)campaignEditor(card,c,menu);
      host.append(card);cards.push([c,card]);
    }
    BizHuntMerchantUI.bindLoyaltyMenus(host);
    apply();
  }
  function lifecycle(p){const now=Date.now();if(p.ends_at&&Date.parse(p.ends_at)<=now)return 'Expired';if(p.starts_at&&Date.parse(p.starts_at)>now)return 'Scheduled';return p.active?'Live':'Paused';}
  function promoView(){
    const summary=card('Promotion performance');metrics(summary,{live:data.promos.filter(p=>lifecycle(p)==='Live').length,total:data.promos.length,redeemed:data.overview?.promo_redemptions},[['live','Live promotions','🎟️'],['total','Total promotions','📋'],['redeemed','All-time redeems','✓']]);
    if(isManager())promoEditor(card('Manage promotions'));if(!data.promos.length){card('No promotions yet').append(el('p','Promotions published by the business owner will appear here.','muted'));return;}
    for(const p of data.promos){const s=el('section'),top=el('div',null,'row'),title=el('h3',p.title),state=lifecycle(p);top.append(title,badge(state,state==='Live'));s.classList.add('bh-promo-list-card');s.append(top,el('p',p.description||'No description.'));staffCover(s);readRow(s,'Starts',dateLabel(p.starts_at));readRow(s,'Ends',dateLabel(p.ends_at));if(p.distribution_mode)readRow(s,'Distribution',p.distribution_mode==='first_come'?'First come, first served':'Guaranteed voucher');if(p.terms){const terms=el('div',null,'promo-terms');terms.append(el('strong','Terms & conditions'),el('p',p.terms,'muted'));s.append(terms);}if(p.redeems!=null)readRow(s,'Redeemed vouchers',p.redeems);if(isManager())toggleManager(s,p.active?'Pause promotion':'Resume promotion','promo_status',p.id,!p.active);$('content').append(s);}
  }
  function businessView(){
    profileSwitch();heading('YOUR LOCAL STOREFRONT','Business');const b=data.business,summary=el('div',null,'bh-store-summary');summary.append(el('strong','🏪 '+b.name),el('p',[b.category,b.location].filter(Boolean).join(' · ')));staffCover(summary);$('content').append(summary);
    const sections=el('div',null,'bh-store-sections');function group(title){const g=el('details',null,'bh-store-section');g.append(el('summary',title));sections.append(g);return g;}
    const profile=group('Basic information & branding');readRow(profile,'Business name',b.name);readRow(profile,'Category',b.category);profile.append(el('p',b.description||'No description set.','muted'));
    const hours=group('Business hours'),h=b.weekly_hours||{};for(const [day,label] of [['mon','Monday'],['tue','Tuesday'],['wed','Wednesday'],['thu','Thursday'],['fri','Friday'],['sat','Saturday'],['sun','Sunday']]){const d=h[day]||h[label.toLowerCase()];readRow(hours,label,!d?'Not set':d.closed?'Closed':d.open&&d.close?d.open+' – '+d.close:'Not set');}
    const location=group('Location & service area');readRow(location,'Address',b.location);if(b.service_area)readRow(location,'Service area',b.service_area);const contact=group('Contact & social links');readRow(contact,'Phone',b.phone);readRow(contact,'Website',b.website);readRow(contact,'Instagram',b.instagram);
    if(b.photo_count!=null&&b.menu_count!=null){const media=group('Photos & menu');readRow(media,'Photos',b.photo_count);readRow(media,'Menu files',b.menu_count);}const verification=group('Business verification');verification.append(badge(b.verification_status||'Not verified',b.verification_status==='verified'));if(window.bizhuntAppearance){const control=window.bizhuntAppearance.control();control.classList.add('bh-store-section');control.dataset.bhMerchantAppearance='true';sections.append(control);}$('content').append(sections);if(isManager())businessEditor(card('Manage business details'),b);
  }
  function render(){stop();$('mhStaffIdentity').hidden=current!=='business';$('content').replaceChildren();$('bhStaffSwitch').replaceChildren();$('bhStaffMenu').replaceChildren();nav();if(current!=='scanner')$('content').append(el('p',isManager()?'Manager access · Daily operations':'🔒 View only · Cashier access','cashier-read-only'));
    if(current==='overview'){overview();if(isManager())void managerAnalytics();}
    if(current==='campaigns')campaignView();
    if(current==='promos')promoView();
    if(current==='business')businessView();
    if(current==='scanner'){const hero=el('div',null,'scan-hero');hero.append(el('strong','Scan customer QR'),el('p','Issue stamps or redeem rewards and promo vouchers.'));$('content').append(hero);scanner();const s=card('My recent transactions');if(!data.history.length)s.append(el('p','No transactions yet.','muted'));for(const h of data.history){const row=el('div',null,'tx');row.append(el('strong',h.action+' · '+h.label),el('br'),el('span',new Date(h.occurred_at).toLocaleString(),'muted'));s.append(row);}}
  }
  function scanner(){const s=card('Simple scanner'),type=el('select');s.className='scanner-card';type.setAttribute('aria-label','QR type');type.id='scanType';for(const [value,label] of [['loyalty','Loyalty QR'],['promo','Promo voucher QR']])type.append(new Option(label,value));const campaign=el('select');campaign.setAttribute('aria-label','Active campaign');for(const c of data.campaigns.filter(c=>c.active))campaign.append(new Option(c.name,c.id));const code=el('input');code.setAttribute('aria-label','Customer QR code');code.placeholder='Paste customer QR code';code.autocomplete='off';const camera=el('button','Open QR scanner','alt'),video=el('video'),confirm=el('button','Verify code'),result=el('p');video.hidden=true;video.playsInline=true;video.muted=true;video.setAttribute('playsinline','');let verified=null;
    function reset(){verified=null;confirm.textContent=type.value==='promo'?'Verify & redeem':'Verify code';result.textContent='';}
    type.onchange=()=>{stop();video.hidden=true;campaign.hidden=type.value==='promo';code.value='';reset();};campaign.onchange=reset;code.oninput=reset;
    camera.onclick=async()=>{stop();if(!window.BizHuntQRScanner?.canScan()){result.textContent='Camera scanning unavailable. Paste the code instead.';return;}const epoch=generation;try{const detector=window.BizHuntQRScanner.createDetector();const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(epoch!==generation){next.getTracks().forEach(t=>t.stop());return;}stream=next;video.srcObject=stream;video.hidden=false;await video.play();if(epoch!==generation)return;async function loop(){if(epoch!==generation)return;try{const found=await detector.detect(video);if(epoch!==generation)return;if(found[0]?.rawValue){code.value=found[0].rawValue;reset();stop();video.hidden=true;return;}}catch{stop();video.hidden=true;result.textContent='Camera unavailable. Paste the code.';return;}if(epoch===generation)setTimeout(loop,250);}loop();}catch{if(epoch!==generation)return;stop();video.hidden=true;result.textContent='Unable to open camera. Check permission or paste the code.';}};
    confirm.onclick=async()=>{if(busy)return;const raw=code.value.trim(),selected=campaign.value,kind=type.value;const token=kind==='promo'?raw.replace(/^BIZHUNT_PROMO:/,''):raw.toLowerCase();busy=true;confirm.disabled=true;try{if(kind==='promo'){if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token))throw Error('Enter a valid voucher code.');if(!window.confirm('Redeem this promo voucher?'))return;check(await db.rpc('cashier_redeem_promo',{p_business:business,p_voucher:token}));}else{if(!/^[0-9a-f]{48}$/.test(token)||!selected)throw Error('Select a campaign and enter a valid QR code.');if(!verified||verified.token!==token||verified.campaign!==selected){const rows=check(await db.rpc('inspect_visit_token',{p_token:token,p_campaign:selected}));const action=rows?.[0]?.action_type;if(!['stamp','redeem'].includes(action))throw Error('Invalid QR action');if(code.value.trim().toLowerCase()!==token||campaign.value!==selected||type.value!==kind)return;verified={token,campaign:selected,action};confirm.textContent=action==='stamp'?'Confirm stamp':'Confirm reward';result.textContent='QR verified. Confirm to proceed.';return;}check(await db.rpc('process_visit_token',{p_token:token,p_campaign:selected,p_action:verified.action}));}await refresh();render();status('Transaction completed.');}catch(e){reset();result.textContent=e.message||'Transaction unavailable. Check history before retrying.';}finally{busy=false;confirm.disabled=false;}};
    const frame=el('div',null,'mh-camera-frame');frame.append(video);s.append(type,campaign,camera,frame,code,confirm,result);
  }
  window.addEventListener('pagehide',stop);
  (async()=>{try{if(!db||!business)throw Error('Business unavailable');user=check(await db.auth.getUser()).user;if(!user)throw Error('Sign in to BizHunt first.');await refresh();render();status('');}catch(e){status(e.message||'Unable to load business');$('nav').hidden=true;$('content').replaceChildren();}})();
})();
