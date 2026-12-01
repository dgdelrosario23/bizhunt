const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const sql=read('supabase/migrations/20261201_business_team_manager.sql'),js=read('hub/cashier.js');
test('manager operations are explicitly scoped and role changes owner-only',()=>{
 assert.match(sql,/role text NOT NULL DEFAULT 'cashier' CHECK/);
 assert.match(sql,/b\.owner_id=auth\.uid\(\) AND m\.accepted_at IS NOT NULL FOR UPDATE/);
 assert.match(sql,/m\.member_id=auth\.uid\(\) AND m\.accepted_at IS NOT NULL AND m\.role='manager'/);
 assert.match(sql,/WHERE id=p_target AND business_id=p_business/);
 assert.match(sql,/REVOKE ALL ON FUNCTION.*manager_business_action/);
 assert.doesNotMatch(sql,/GRANT UPDATE ON|CREATE POLICY|EXECUTE p_data/);
});
test('role-aware invitation and owner activity use server RPCs',()=>{
 assert.match(read('hub/team.js'),/set_business_team_role/);
 assert.match(read('hub/team.js'),/owner_business_team_activity/);
 assert.match(read('assets/customer-team.js'),/my_business_team_invites_v2/);
 assert.match(sql,/FROM public\.my_business_team_invites\(\) i/);
 assert.match(sql,/Owner access required/);
});
class Node{constructor(tag){this.tag=tag;this.children=[];this.style={};this.attrs={};this.textContent='';this.isConnected=true;}append(...x){this.children.push(...x)}replaceChildren(...x){this.children=x}setAttribute(k,v){this.attrs[k]=v}addEventListener(){}}
const flatten=n=>[n,...n.children.flatMap(flatten)];
for(const role of ['cashier','manager'])test(role+' sees only authorized controls',async()=>{
 const nodes=Object.fromEntries(['nav','content','status','businessName','workspaceRole'].map(k=>[k,new Node(k)]));
 const snapshot={business:{name:'Cafe',weekly_hours:{}},campaigns:[{id:'c',name:'Rewards',reward:'Coffee',stamp_goal:5,active:true}],promos:[{id:'p',title:'Deal',active:true}],overview:{},history:[]};
 const db={auth:{getUser:async()=>({data:{user:{id:'fixture'}}})},rpc:async name=>({data:name==='cashier_business_snapshot'?snapshot:name==='my_business_team_role'?role:{today:{},week:{},days:[]}})};
 vm.runInNewContext(js,{document:{getElementById:k=>nodes[k],createElement:t=>new Node(t)},window:{supabase:{createClient:()=>db},addEventListener(){}},location:{search:'?business=fixture'},URLSearchParams,Option:class extends Node{constructor(l,v){super('option');this.textContent=l;this.value=v}},encodeURIComponent});
 await new Promise(setImmediate);
 for(const [index,labels] of [[1,['Create loyalty campaign','Edit appearance','Pause campaign']],[3,['Create promotion','Pause promotion']],[4,['Edit business details','Edit business hours']]]){nodes.nav.children[index].onclick();const rendered=flatten(nodes.content).map(n=>n.textContent);for(const label of labels)assert.equal(rendered.includes(label),role==='manager',label);}
});

test('all migration function bodies use paired PostgreSQL dollar-quote delimiters',()=>{
 const starts=sql.match(/ AS \$\$/g)||[],ends=sql.match(/\$\$;/g)||[];
 assert.equal(starts.length,6);assert.equal(ends.length,6);
 assert.equal((sql.match(/\$manager_analytics\$/g)||[]).length,2);
 assert.doesNotMatch(sql,/(?:AS|END) \$(?!\$|manager_analytics\$)/);
});
