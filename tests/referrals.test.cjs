const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const referral=require('../assets/referrals.js');
const code='BH123456ABCDEF',own='BHABCDEF123456';
function storage(){let data=new Map();return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}}
function database({applied=false,invited=3,earned=3,submit=async()=>({data:'OK'})}={}){
 let calls=[];
 return {calls,from(table){let filters={};let q={select(){return q},eq(k,v){filters[k]=v;return q},maybeSingle:async()=>{calls.push([table,filters]);return {data:applied?{created_at:'now'}:null}},then(resolve){calls.push([table,filters]);return Promise.resolve({count:table==='bizhunt_xp_events'?earned:invited}).then(resolve)}};return q},rpc:async(name,args)=>{calls.push([name,args]);return name==='bizhunt_my_referral_code'?{data:own}:submit(args)}}
}
function fixture(){
 const nodes={},make=()=>({hidden:true,disabled:false,textContent:'',isConnected:true});
 const panel=make(),area=make(),details=make(),input=make(),button=make(),form=make();
 for(const id of ['copyReferralCode','copyReferral','referralCopyStatus','referralApplyStatus','dismissReferral'])nodes[id]=make();
 nodes.referralApplyArea=area;nodes.applyReferral=form;form.elements={code:input};form.querySelector=()=>button;panel.querySelector=s=>nodes[s.slice(1)];area.querySelector=()=>details;
 Object.defineProperty(area,'innerHTML',{get(){return this.html||''},set(v){this.html=v;form.isConnected=v.includes('id="applyReferral"')}});
 return {panel,area,details,input,button,form,nodes};
}
test('invite link uses the correct account path; pending code survives signup and expires',()=>{
 const mem=storage(),url=referral.inviteUrl('https://bizhunt.app/app/',code);
 assert.equal(url,'https://bizhunt.app/account/?ref='+code);assert.equal(referral.capture(url,mem,10),code);
 assert.equal(referral.capture('https://bizhunt.app/account/?flow=verify',mem,11),code);
 assert.equal(referral.appUrl(url,code,true),'https://bizhunt.app/app/?section=profile&ref='+code+'&welcome=1');
 assert.equal(referral.pending(mem,7*86400000+11),'');assert.equal(referral.normalize(' '+code.toLowerCase()+' '),code);assert.equal(referral.normalize('<script>'),'');
});
test('status queries only the signed-in account and reflects actual awarded referral events',async()=>{
 const db=database({invited:3,earned:2,applied:true});assert.deepEqual(await referral.status(db,'me'),{applied:true,invited:3,earned:100});
 assert.deepEqual(db.calls,[['bizhunt_referrals',{referred_user_id:'me'}],['bizhunt_referrals',{referrer_user_id:'me'}],['bizhunt_xp_events',{user_id:'me',event_type:'referral'}]]);
});
test('prefill, submit loading, duplicate click protection, and persistent success',async()=>{
 let finish;let dc=0;const db=database({submit:()=>new Promise(resolve=>finish=resolve)}),f=fixture();
 await referral.mount(f.panel,{db,owner:'me',active:()=>true,href:'https://bizhunt.app/app/',code,forget:()=>dc++,clipboard:{writeText:async()=>{}}});
 assert.equal(f.input.value,code);assert.equal(f.details.open,true);assert.match(f.panel.innerHTML,/150 XP/);assert.match(f.panel.innerHTML,/Friends invited/);
 const event={preventDefault(){}};const first=f.form.onsubmit(event);assert.equal(f.button.disabled,true);assert.equal(f.button.textContent,'Applying…');await f.form.onsubmit(event);assert.equal(db.calls.filter(([n])=>n==='bizhunt_use_referral').length,1);
 finish({data:'OK'});await first;assert.match(f.area.innerHTML,/Referral code applied successfully/);assert.equal(dc,1);assert.equal(f.form.isConnected,false);
 const saved=fixture();await referral.mount(saved.panel,{db:database({applied:true}),owner:'me',active:()=>true,href:'https://bizhunt.app/app/',forget:()=>{},clipboard:{}});assert.match(saved.area.innerHTML,/Referral code applied successfully/);
});
test('invalid code and rejected or interrupted request give inline feedback and re-enable form',async()=>{
 let failures=0;const db=database({submit:async()=>{if(failures++)throw Error('offline');return {error:{message:'Referral code not found'}}}}),f=fixture();
 await referral.mount(f.panel,{db,owner:'me',active:()=>true,href:'https://bizhunt.app/app/',forget:()=>{},clipboard:{}});
 const event={preventDefault(){}};f.input.value='invalid';await f.form.onsubmit(event);assert.match(f.nodes.referralApplyStatus.textContent,/valid BizHunt/);
 f.input.value=code;await f.form.onsubmit(event);assert.equal(f.nodes.referralApplyStatus.textContent,'Referral code not found');assert.equal(f.button.disabled,false);
 await f.form.onsubmit(event);assert.match(f.nodes.referralApplyStatus.textContent,/Check your connection/);assert.equal(f.button.disabled,false);
});
test('migration awards only the referrer, preserves eligibility and uses an idempotent event key',()=>{
 const sql=fs.readFileSync(path.join(__dirname,'../supabase/migrations/20261202_referral_xp.sql'),'utf8');
 assert.match(sql,/values\(new\.referrer_user_id,'referral:'\|\|new\.referred_user_id::text,'referral',50\)/i);
 assert.match(sql,/after insert on public\.bizhunt_referrals/i);assert.match(sql,/on conflict\(user_id,event_key\) do nothing/i);
 assert.match(sql,/select referrer_user_id,'referral:'\|\|referred_user_id::text,'referral',50,created_at/i);
 assert.match(sql,/v_created<now\(\)-interval '7 days'/);assert.match(sql,/v_referrer=v_user/);assert.match(sql,/unique_violation/);
 assert.match(sql,/revoke all on function public\.bizhunt_award_referral_xp\(\) from public,anon,authenticated/);
 for(const delimiter of ['$referral_xp$','$use_referral$'])assert.equal(sql.split(delimiter).length,3);
});
