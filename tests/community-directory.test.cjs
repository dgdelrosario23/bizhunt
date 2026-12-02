const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const directory=require('../assets/community-directory.js');
const groups=[{id:'a',name:'Infinity Running Community',category:'Sports & fitness',city:'Angeles City',visibility:'public'},{id:'b',name:'Private group',visibility:'private'},{id:'c',name:'Project Bente',category:'Nonprofit & volunteer',city:'Magalang',visibility:'public'},{id:'d',name:'Pending public group',visibility:'public'}];
test('My Groups includes joined and pending groups; Discover excludes membership and private groups',()=>{
 const members=[{community_id:'a',status:'active'},{community_id:'d',status:'pending'},{community_id:'p',status:'pending'}];
 const result=directory.partition(groups,members,[{id:'p',name:'Private invitation',visibility:'private',pendingOnly:true},{id:'x',name:'Unrelated invite'}]);
 assert.deepEqual(result.mine.map(c=>c.id),['a','d','p']);assert.deepEqual(result.discover.map(c=>c.id),['c']);assert.equal(result.byId.get('d').status,'pending');
});
test('filters match name, interest, city and whitespace-normalized area',()=>{
 assert.deepEqual(directory.filter(groups,{query:'running',category:'Sports & fitness',city:'Angeles City'}).map(c=>c.id),['a']);
 assert.deepEqual(directory.filter(groups,{query:'  bente  '}).map(c=>c.id),['c']);assert.equal(directory.filter(groups,{city:'Unknown'}).length,0);
});
test('whole card is one keyboard-accessible control; labels and fallback avatar are escaped',()=>{
 const html=directory.card({id:'a"',name:'<img onerror=bad>',visibility:'public',city:'Anywhere'},{status:'active'});
 assert.match(html,/^<button type="button"/);assert.match(html,/data-open="a&amp;quot;"|data-open="a&quot;"/);assert.match(html,/&lt;img onerror=bad&gt;/);assert.doesNotMatch(html,/<img/);assert.match(html,/Member/);assert.match(html,/data-member-count/);
 const pending=directory.card({id:'p',name:'Private invitation',visibility:'private',pendingOnly:true},{status:'pending'});assert.match(pending,/Request pending/);assert.doesNotMatch(pending,/data-member-count/);assert.equal(directory.initials('Infinity Running Community'),'IR');
});
test('home uses two tabs, existing creation and member count RPCs, and preserves embedded route',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../communities/index.html'),'utf8');
 assert.match(html,/data-home-tab="mine"/);assert.match(html,/data-home-tab="discover"/);assert.match(html,/directoryFilters"\)\.hidden=next!=="discover"/);
 assert.match(html,/db\.rpc\("bizhunt_create_community"/);assert.match(html,/db\.rpc\("bizhunt_community_member_count"/);assert.match(html,/dataset\.bhEmbedded==="profile"\)url\.searchParams\.set\("embedded","profile"\)/);
 assert.match(html,/m\.status==="pending"&&!communities\.some/);assert.match(html,/html\[data-bh-theme="dark"\] \.community-directory/);assert.doesNotMatch(html,/Any member can create a community\. No BizHunt approval needed\./);
});
