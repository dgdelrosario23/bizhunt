const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const page=fs.readFileSync(path.join(__dirname,'../founder/index.html'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'../assets/founder-console-v2.css'),'utf8');
const overview=page.slice(page.indexOf('function founderStat('),page.indexOf('async function loadFounderOverview('));
const icons=page.slice(page.indexOf('function founderNavIcon('),page.indexOf('function syncFounderSidebar('));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const fmt=n=>Number(n||0).toLocaleString('en-US');
function harness(){
 const calls=[],queue=[],nodes={content:{innerHTML:''},f1Overview:{innerHTML:''},overviewPeriod:{value:''}};
 const ctx=vm.createContext({$:(id)=>nodes[id],document:{getElementById:id=>nodes[id]},esc,fmt,overviewDays:30,db:{rpc:(name,args)=>{calls.push({name,args});return queue.shift()||Promise.resolve({data:{}})}}});
 vm.runInContext(icons+'\n'+overview,ctx);
 return {ctx,nodes,calls,queue};
}
const fixture={users:145,businesses:31,stamps:300,redemptions:17,cities:4,active_campaigns:9,unique_customers:101,repeat_customers:23,monthly:[{month:'2026-11',stamps:0,users:5,businesses:2,redemptions:0},{month:'2026-12',stamps:10,users:8,businesses:3,redemptions:2}],top_businesses:[{name:'Sample <Cafe>',location:'A&B',stamps:8,redemptions:1}]};

test('overview retains all six KPIs, accessible exact chart values and escaped table content',()=>{
 const h=harness();h.ctx.draw(fixture);const html=h.nodes.content.innerHTML;
 assert.equal((html.match(/class="stat founder-kpi"/g)||[]).length,6);
 for(const [label,value] of [['Registered users',145],['Total businesses',31],['Stamps issued',300],['Rewards redeemed',17],['Cities / areas covered*',4],['Active campaigns',9]]) {
  const pattern=new RegExp(label.replace('*','\\*').replace('/','\\/')+'[\\s\\S]*?<strong>'+value+'</strong>');
  assert.match(html,pattern);
 }
 assert.match(html,/2026-11: 0 stamps; 2026-12: 10 stamps/);
 assert.match(html,/height:0px/);assert.match(html,/height:140px/);
 assert.match(html,/Sample &lt;Cafe&gt;/);assert.match(html,/A&amp;B/);
 assert.match(html,/Customers with at least 2 stamps<\/span><strong>23/);
 assert.ok(html.includes('not necessarily separate visits or days'));
 assert.ok(html.includes('Reporting period'));
 assert.equal(h.calls[0].name,'bizhunt_founder_overview_v2');
 assert.equal(h.calls[0].args.p_days,30);
});
test('period selector, real comparisons and no baseline remain intact',async()=>{
 const h=harness();h.queue.push(Promise.resolve({data:{new_users:5,previous_new_users:10,new_businesses:8,previous_new_businesses:4,stamps:9,previous_stamps:0,redemptions:0,previous_redemptions:5,claimed_businesses:12,unclaimed_registered_businesses:4,pending_verifications:3,open_reports:1}}));
 await h.ctx.loadOverviewV2();
 const html=h.nodes.f1Overview.innerHTML;
 assert.match(html,/-50.0% vs prior period/);assert.match(html,/\+100.0% vs prior period/);
 assert.match(html,/No comparable baseline/);assert.match(html,/Pending verification requests<\/span><strong>3/);
 h.ctx.draw(fixture);h.nodes.overviewPeriod.onchange({target:{value:'90'}});
 assert.equal(h.calls.at(-1).args.p_days,90);
});
test('missing optional analytics and empty data stay distinct',async()=>{
 const h=harness();
 h.queue.push(Promise.resolve({error:{message:'optional unavailable'}}));h.ctx.draw({...fixture,monthly:[],top_businesses:[]});
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(h.nodes.f1Overview.innerHTML,/optional F1 analytics migration/);
 assert.match(h.nodes.content.innerHTML,/No monthly activity yet/);
 assert.match(h.nodes.content.innerHTML,/No businesses registered yet/);
 assert.doesNotMatch(h.nodes.content.innerHTML,/role="img"/);
});
test('stale period response does not overwrite a newly rendered overview',async()=>{
 const h=harness();let finish;
 h.queue.push(new Promise(resolve=>{finish=resolve}));const old=h.ctx.loadOverviewV2();
 h.nodes.f1Overview={innerHTML:'new render'};
 finish({data:{new_users:12}});await old;
 assert.equal(h.nodes.f1Overview.innerHTML,'new render');
});
test('stylesheet is isolated to founder, inherits theme, and loads after shared appearance',()=>{
 assert.ok(page.indexOf('assets/founder-console-v2.css')>page.indexOf('assets/appearance.css'));
 assert.match(css,/html\[data-bh-theme="dark"\]\[data-bh-surface="founder"\]/);
 assert.match(css,/repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/\.founder-mobile-icon svg/);
 // No global rules: every actual selector starts with the founder surface scope.
 for(const line of css.split('\n').map(x=>x.trim()).filter(x=>x.includes('{')&&!x.startsWith('@')&&!x.startsWith('/*')))assert.match(line,/^html\[data-bh-/);
});
