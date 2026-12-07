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

test('the four intro stories show distinct original scenes with decorative artwork and accessible controls',()=>{
 const assertScenes=['welcome','discover','rewards','community'],rendered=[];
 const host={
  ownerDocument:{createElement:()=>({})},set innerHTML(markup){rendered.push(markup);this.controls={}},
  querySelector(key){return this.controls[key]??=( {focus(){}} )}
 };
 let mode;
 onboarding.mountIntro(host,value=>{mode=value});
 for(const [i,scene] of assertScenes.entries()){
  assert.match(rendered[i],new RegExp('/onboarding/'+scene+'\\.webp'));
  assert.match(rendered[i],/width="627" height="627" alt=""/);
  assert.match(rendered[i],new RegExp('Step '+(i+1)+' of 4'));
  assert.match(rendered[i],/data-skip/);
  assert.match(rendered[i],/data-login/);
  host.querySelector('[data-next]').onclick();
 }
 assert.equal(mode,'signup');
 assert.match(onboarding.verificationArt(),/\/onboarding\/email\.webp/);
});

test('all scene sources are real, distinct WebP assets in the service-worker manifest',()=>{
 const {readFileSync}=require('node:fs'),{join}=require('node:path'),{createHash}=require('node:crypto');
 const root=join(__dirname,'..'),sw=readFileSync(join(root,'app','sw.js'),'utf8');
 const hash=new Set();
 for(const name of ['welcome','discover','rewards','community','nearby','explorer','email']){
  const relative='assets/onboarding/'+name+'.webp',data=readFileSync(join(root,relative));
  assert.equal(data.toString('ascii',8,12),'WEBP');
  assert.ok(sw.includes('"/'+relative+'?v=3"'));
  assert.ok(sw.includes('"/'+relative+'"'));
  // Lossy WebP frame header stores physical dimensions, independent of HTML sizing.
  assert.equal(data.toString('ascii',12,16),'VP8 ');
  assert.equal(data.readUInt16LE(26)&0x3fff,627);
  assert.equal(data.readUInt16LE(28)&0x3fff,627);
  hash.add(createHash('sha256').update(data).digest('hex'));
 }
 assert.equal(hash.size,7);
});
