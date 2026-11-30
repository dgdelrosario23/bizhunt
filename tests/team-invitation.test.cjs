const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const sql=read('supabase/migrations/20261130_team_invitation_experience.sql');
const team=read('hub/team.js');
const app=read('app/index.html');
const mail=read('supabase/functions/team-invitation-email/index.ts');
test('only verified matching recipients can list/respond to current pending invites',()=>{
 assert.match(sql,/u\.email_confirmed_at IS NOT NULL AND lower\(u\.email\)=m\.email/);
 assert.match(sql,/m\.id=p_id AND u\.id=auth\.uid\(\)/);
 assert.match(sql,/m\.declined_at IS NULL AND m\.expires_at>now\(\)/);
 assert.match(sql,/respond_business_team_invite\(invitation\.id,true\)/);
});
test('owner rescinds and renews through scoped policies, notifications remain server generated',()=>{
 assert.match(sql,/b\.owner_id=auth\.uid\(\) AND m\.invited_by=b\.owner_id/);
 assert.match(sql,/AFTER INSERT ON public\.business_team_members/);
 assert.match(sql,/REVOKE ALL ON FUNCTION.*notify_business_team_invite/);
 assert.match(sql,/'business_team_invite'/);
});
test('profile, inbox and employee workspace use individual invite responses',()=>{
 assert.match(app,/void showTeamInvitationDialog\(\)/);
 assert.doesNotMatch(app,/teamShortcut\.href/);
 assert.match(app,/k==="business_team_invite"/);
 assert.match(team,/p_id:row\.id,p_accept:accept/);
 assert.match(team,/\$\('employee'\)\.hidden=!assigned\.length/);
 assert.match(team,/Share by email/);
});
test('email attempts are owner-scoped and rate limited, provider secret stays on server',()=>{
 assert.match(sql,/pg_advisory_xact_lock\(hashtextextended\(auth\.uid\(\)::text,913\)\)/);
 assert.match(sql,/interval '24 hours'\)>=20/);
 assert.match(mail,/Deno\.env\.get\('RESEND_API_KEY'\)/);
 assert.match(mail,/to:\[row\.recipient\]/);
 assert.doesNotMatch(team,/RESEND_API_KEY/);
});
