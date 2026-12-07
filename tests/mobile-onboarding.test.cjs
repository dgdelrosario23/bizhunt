const test=require('node:test');
const assert=require('node:assert/strict');
const onboarding=require('../assets/mobile-onboarding.js');
const account='https://bizhunt.app/account/';
const app='https://bizhunt.app/app/';
const storage=()=>{const entries=new Map();return {getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)}};

test('intro appears once per browser and never interrupts explicit auth entry points',()=>{
 const store=storage();
 assert.equal(onboarding.shouldIntroduce(account,store),true);
 for(const suffix of ['?ref=BHA12345678901','?flow=recovery','?flow=verify','?signup=1','?signin=1','?error=access_denied','?code=abc','#access_token=abc']){
  assert.equal(onboarding.shouldIntroduce(account+suffix,store),false,suffix);
 }
 assert.equal(onboarding.shouldIntroduce(account,store,true),false,'pending referral');
 onboarding.seen(store);
 assert.equal(onboarding.shouldIntroduce(account,store),false);
 assert.equal(onboarding.shouldIntroduce(account,storage()),true);
});

test('activation is requested explicitly and cannot replay for a completed account',()=>{
 const store=storage();
 assert.equal(onboarding.shouldActivate(app,'me',store),false);
 assert.equal(onboarding.shouldActivate(app+'?welcome=1',null,store),false);
 assert.equal(onboarding.shouldActivate(app+'?welcome=1','me',store),true);
 onboarding.activated(store,'me');
 assert.equal(onboarding.shouldActivate(app+'?welcome=1','me',store),false);
 assert.equal(onboarding.shouldActivate(app+'?welcome=1','another',store),true);
});

test('a new verification can activate, but existing or stale sign-ins do not',()=>{
 const now=Date.parse('2026-12-07T22:15:00Z');
 const user={created_at:'2026-12-07T21:00:00Z',email_confirmed_at:'2026-12-07T22:14:00Z',last_sign_in_at:'2026-12-07T22:14:00Z'};
 assert.equal(onboarding.newAccountOnReturn(account+'?flow=verify',user,storage(),now),true);
 assert.equal(onboarding.newAccountOnReturn(account+'?flow=verify',{...user,email_confirmed_at:'2026-12-07T21:00:00Z'},storage(),now),false);
 assert.equal(onboarding.newAccountOnReturn(account+'?flow=verify',{...user,last_sign_in_at:'2026-12-07T22:00:00Z'},storage(),now),false);
 assert.equal(onboarding.newAccountOnReturn(account,user,storage(),now),false);
});

test('new Google account uses a fresh single-use sign-up window; existing and failed attempts do not',()=>{
 const now=Date.parse('2026-12-07T22:15:00Z'),store=storage();
 const user={created_at:'2026-12-07T22:14:30Z',last_sign_in_at:'2026-12-07T22:14:30Z'};
 assert.equal(onboarding.newAccountOnReturn(account,user,store,now),false);
 onboarding.beginGoogle(store,now-60000);
 assert.equal(onboarding.newAccountOnReturn(account,user,store,now),true);
 assert.equal(onboarding.newAccountOnReturn(account,user,store,now),false);
 onboarding.beginGoogle(store,now-60000);
 assert.equal(onboarding.newAccountOnReturn(account,{...user,created_at:'2026-12-01T22:14:00Z'},store,now),false);
 onboarding.beginGoogle(store,now-1000000);
 assert.equal(onboarding.newAccountOnReturn(account,user,store,now),false);
 onboarding.beginGoogle(store,now-60000);
 onboarding.cancelGoogle(store);
 assert.equal(onboarding.newAccountOnReturn(account,user,store,now),false);
});

test('disabled browser storage does not break auth entry checks or activation',()=>{
 const inaccessible=new Proxy({},{get(){throw new Error('Storage unavailable')}});
 assert.equal(onboarding.shouldIntroduce(account,inaccessible),true);
 assert.equal(onboarding.shouldIntroduce(account+'?signin=1',inaccessible),false);
 assert.equal(onboarding.shouldActivate(app+'?welcome=1','me',inaccessible),true);
 assert.doesNotThrow(()=>onboarding.seen(inaccessible));
 assert.doesNotThrow(()=>onboarding.activated(inaccessible,'me'));
});
