const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'../app/index.html'),'utf8');
for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(!/\bsrc=|application\/ld\+json|type="module/.test(m[1]))new vm.Script(m[2]);
const between=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const code=between('function navigateMainSection(next){','const customerPerfEnabled=')+'\n'+between('function fetchPromotionSnapshot(owner){','async function loadPromosCustomer()')+'\n'+between('let walletBalanceSources=null','function stampUI(');
function fixture(warm=true){
 const stats={render:0,load:0,nav:0,requests:[],scroll:[],status:''};
 let pending=[];
 const result={campaigns:[{id:'c',stamp_goal:5}],stamp_events:[{id:'s',campaign_id:'c',created_at:'2026-01-01'}],reward_redemptions:[],business_promos:[],promo_vouchers:[],bizhunt_promo_availability:[]};
 function query(name){const q={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,lte:()=>q,gt:()=>q,then(resolve,reject){stats.requests.push(name);pending.push({name,resolve,reject})}};return q;}
 const ctx=vm.createContext({URL,Date,Map,Set,Promise,console:{warn(){}},db:{from:query,rpc:query},user:{id:'u'},tab:'discover',mainNavVersion:0,customerPerfRun:1,customerCacheUserId:warm?'u':null,customerCacheUpdatedAt:warm?Date.now():0,mainNavSection:()=>ctx.tab,mainNavHasDetail:()=>false,rememberMainScroll(){},stopStampQrWatch(){},location:{href:'https://example.test/app/'},history:{replaceState(){}},window:{scrollY:80,scrollTo(o){stats.scroll.push(o.top)}},requestAnimationFrame(fn){stats.frame=fn},clear(){},nav(){stats.nav++},render(){stats.render++},restoreMainScroll(){},load(){stats.load++;return Promise.resolve()},$:id=>id==='walletSyncStatus'?{set textContent(v){stats.status=v}}:id==='view'?{}:null,campaigns:[{id:'c',stamp_goal:5}],stamps:[],redemptions:[],promos:[],vouchers:[],promoAvailability:{},feedInitialized:true,seenActivity:new Set(),celebration:null});
 ctx.document={querySelector:()=>null};
 vm.runInContext(code,ctx);
 return {ctx,stats,result,flush:async(errorName)=>{await new Promise(resolve=>setImmediate(resolve));const batch=pending;pending=[];for(const q of batch)q.resolve(q.name===errorName?{error:{message:'offline'}}:{data:result[q.name]||[]});await new Promise(resolve=>setImmediate(resolve));}};
}
(async()=>{
 const f=fixture();f.ctx.navigateMainSection('wallet');assert.equal(f.stats.render,1,'warm Wallet renders before network');assert.equal(f.stats.load,0,'no full app refresh');
 const p=f.ctx.refreshWallet();assert.equal(f.ctx.refreshWallet(),p,'deduplicates same refresh');await f.flush();await p;
 assert.equal(f.stats.requests.length,6);assert.equal(f.ctx.stamps.length,1);assert.equal(f.stats.render,2);assert.equal(f.ctx.balance({id:'c',stamp_goal:5}),1);f.stats.frame();assert.equal(f.stats.scroll.at(-1),80);
 const same=f.ctx.refreshWallet();await f.flush();await same;assert.equal(f.stats.render,2,'unchanged snapshot does not re-render');
 const err=f.ctx.refreshWallet();await f.flush('stamp_events');await err;assert.equal(f.ctx.stamps.length,1,'failed query preserves last confirmed snapshot');assert.match(f.stats.status,/Could not refresh/);
 const late=f.ctx.refreshWallet();f.ctx.tab='deals';f.ctx.mainNavVersion++;f.result.stamp_events=[];await f.flush();await late;assert.equal(f.ctx.stamps.length,1,'late response cannot update another section');
 const switched=fixture();switched.ctx.navigateMainSection('wallet');const pending=switched.ctx.refreshWallet();switched.ctx.user={id:'other'};await switched.flush();await pending;assert.equal(switched.ctx.stamps.length,0,'account switch discards pending response');
 const busy=fixture();busy.ctx.navigateMainSection('wallet');const waiting=busy.ctx.refreshWallet();busy.ctx.document.querySelector=()=>({disabled:true});await busy.flush();await waiting;assert.equal(busy.ctx.stamps.length,0,'in-progress voucher operation retains rendered snapshot');assert.match(busy.stats.status,/Updates available/);
 const newer=fixture();newer.ctx.navigateMainSection('wallet');const older=newer.ctx.refreshWallet();newer.ctx.customerPerfRun++;await newer.flush();await older;assert.equal(newer.ctx.stamps.length,0,'new full load invalidates background refresh');
 const stale=fixture();stale.ctx.customerCacheUpdatedAt=1;stale.ctx.navigateMainSection('wallet');assert.equal(stale.stats.render,1,'older same-account snapshot opens immediately');await stale.flush();
 const cold=fixture(false);await cold.ctx.navigateMainSection('wallet');assert.equal(cold.stats.nav,1,'cold Wallet highlights immediately');assert.equal(cold.stats.load,1,'cold Wallet uses full initial load');assert.equal(cold.stats.render,0,'no cached data displayed for cold account');
 f.ctx.redemptions=[{campaign_id:'c'}];assert.equal(f.ctx.balance({id:'c',stamp_goal:5}),0,'balance index invalidates on replacement');
 console.log('PASS: cached/cold navigation, six targeted reads, deduplication, unchanged/error snapshots, scroll restoration, late/account guards, indexed balances');
})().catch(error=>{console.error(error);process.exitCode=1});
