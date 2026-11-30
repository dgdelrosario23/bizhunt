const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const sql=read('supabase/migrations/20261130_business_team_cashier.sql');
const js=read('hub/team.js');
test('membership grants cannot directly activate or update a cashier',()=>{
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/GRANT SELECT, INSERT, DELETE ON/);
 assert.match(sql,/invited_by=auth\.uid\(\) AND member_id IS NULL AND accepted_at IS NULL/);
 assert.match(sql,/u\.email_confirmed_at IS NOT NULL AND lower\(u\.email\)=m\.email/);
});
test('QR authorization is scoped to the active business and current owner',()=>{
 assert.match(sql,/m\.business_id=b\.id AND m\.invited_by=b\.owner_id AND m\.member_id=auth\.uid\(\)/);
 assert.match(sql,/inspect_visit_token\(text,uuid\)/);
 assert.match(sql,/process_visit_token\(text,uuid,text\)/);
 assert.match(sql,/IF changed=definition THEN RAISE EXCEPTION/);
});
test('cashier uses explicit QR confirmation and does not edit business data',()=>{
 assert.match(js,/db\.rpc\('inspect_visit_token'/);
 assert.match(js,/db\.rpc\('process_visit_token'/);
 assert.match(js,/if\(busy\|\|!verified\)return/);
 assert.doesNotMatch(js,/from\('businesses'\)\.(update|delete|insert)/);
 assert.match(read('hub/team-link.js'),/Team members/);
});
