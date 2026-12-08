const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const referrals = require('../assets/referrals.js');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const app = read('app/index.html');
const launch = app.slice(app.indexOf('const customerLaunchParams='), app.indexOf('const PROJECT_URL='));
const autoOpen = app.match(/if\(pendingReferral&&[^\n]+?profileSectionOpen="invite"\}/)[0];
const code = 'BHABCDEF123456';

function opened(query, pendingReferral = code, profileSectionOpen = null) {
  const context = vm.createContext({
    URL, location: { href: 'https://example.test/app/' + query },
    window: { BizHuntReferrals: referrals }, pendingReferral, profileSectionOpen,
    user: { id:'tester' }, explorerOpen:false, referralAutoOpenedFor:null,
  });
  vm.runInContext(launch + autoOpen, context);
  return [context.profileSectionOpen, context.pendingReferral];
}

test('all role switch links explicitly request the personal Profile', () => {
  const founder = read('founder/index.html');
  assert.match(founder, /href="\.\.\/app\/\?section=profile" aria-label="Customer app"/);
  assert.match(founder, /href="\.\.\/app\/\?section=profile">Customer app ↗/);
  assert.match(read('hub/index.html'), /href="\.\.\/app\/\?section=profile" class="bh-profile-menu-item">👤 Personal profile/);
  assert.match(read('hub/cashier.js'), /Personal profile','\.\.\/app\/\?section=profile'/);
});

test('stored invites do not open Explore together for a role switch, and are not erased', () => {
  assert.deepEqual(opened('?section=profile'), [null, code]);
  assert.deepEqual(opened('?section=profile&ref=invalid'), [null, code]);
  assert.deepEqual(opened('?section=profile', ''), [null, '']);
});

test('real referral links still open Explore together with the referral prefilled', () => {
  assert.deepEqual(opened('?section=profile&ref=' + code), ['invite', code]);
  assert.deepEqual(opened('?ref=' + code), ['invite', code]);
});

test('plain app arrival keeps existing saved-referral behavior and explicit child routes win', () => {
  assert.deepEqual(opened(''), ['invite', code]);
  assert.deepEqual(opened('?section=profile&profileView=groups', code, 'groups'), ['groups', code]);
});
