const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../app/index.html'),'utf8');
const profile=source.slice(source.indexOf('function organizeProfile(){'),source.indexOf('async function loadCommunityWallet('));

test('activity and reports retain the Settings-style full-width menu rows',()=>{
 assert.match(profile,/for\(const id of \["activity","reports"\]\)\{const button=byId\.get\(id\);if\(button\)menu\.append\(button\)\}/);
 assert.match(profile,/if\(id==="activity"\)\{\$\("profileActivity"\)\?\.click\(\);return\}/);
 assert.match(profile,/if\(id==="reports"\)\$\("loadMyReports"\)\?\.click\(\)/);
 assert.doesNotMatch(profile,/profile-tile-grid-secondary/);
});

test('notification preferences move under Settings and load when the panel opens',()=>{
 assert.match(profile,/notificationPanel=detail\.querySelector\('\[data-profile-section="notifications"\]'\)/);
 assert.match(profile,/privacy\.querySelector\("\.card"\)\.before\(\.\.\.notificationPanel\.children\);notificationPanel\.remove\(\)/);
 assert.match(profile,/profileSectionOpen==="settings"\)\{const prefs=\$\("bhNotificationPrefs"\);if\(prefs&&!prefs\.hasChildNodes\(\)\)\{prefs\.textContent=.*?void loadNotificationPreferences\(user\.id\)/);
});

test('referral code form is collapsed by default, with copy actions outside the disclosure',()=>{
 const referral=fs.readFileSync(path.join(__dirname,'../assets/referrals.js'),'utf8');
 assert.match(referral,/id="copyReferral">Copy invite link<\/button>/);
 assert.match(referral,/<details class="referral-more"><summary aria-label="[^"]+" title="[^"]+"><\/summary><form id="applyReferral">/);
 assert.match(referral,/Only accounts created within the past 7 days can apply a code, once per account\./);
 assert.match(source,/\.referral-more\[open\]>summary::after/);
 assert.match(referral,/form\.onsubmit=async/);
 assert.doesNotMatch(source,/Referral attribution does not currently award points/);
});
