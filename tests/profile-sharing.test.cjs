const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const origin="https://bizhunt.app";
const business="12345678-1234-1234-1234-123456789abc";
const code="BH123456ABCDEF";
const state=()=>{const data=new Map();return {getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)}};
const globals={URL,BizHuntReferrals:require("../assets/referrals.js")};
vm.runInNewContext(fs.readFileSync(require.resolve("../assets/profile-sharing.js"),"utf8"),globals);
const sharing=globals.BizHuntSharing;

test("share route and sign-in callback retain the referrer, destination and specific deal",()=>{
 const share=sharing.link(origin,"business","curated-"+business,code);
 const account=new URL("/account/",origin);
 share.searchParams.set("action","claim");
 share.searchParams.set("deal",business);
 account.searchParams.set("return",share.href);
 const session=state(), persistent=state();
 const destination=sharing.accountReturn(account.href,session,persistent);
 assert.equal(destination,share.pathname+share.search);
 assert.equal(sharing.accountReturn(origin+"/account/",session,persistent),destination);
 sharing.rememberVerification(persistent,destination);
 assert.equal(sharing.accountReturn(origin+"/account/?flow=verify",state(),persistent),destination);
 assert.equal(sharing.accountReturn(origin+"/account/",state(),persistent),"");
 sharing.clearReturn(session,persistent);
 assert.equal(sharing.accountReturn(origin+"/account/?flow=verify",session,persistent),"");
});
test("auth return only permits supported BizHunt sharing routes",()=>{
 for(const url of ["https://evil.test/share/?view=discover","//evil.test/share/?view=discover","/account/","/share/?view=business&id=invalid","/share/?view=member&id=<svg>"]){
  assert.equal(sharing.target(url,origin),"");
 }
 assert.equal(sharing.target("/share/?view=discover&q=coffee&page=2&action=delete&url=https://evil.test",origin),"/share/?view=discover&q=coffee&page=2");
});
test("crawler receives escaped server-rendered metadata and the attributed click URL",async()=>{
 const {handle}=await import("../workers/profile-sharing/worker.mjs");
 const url=sharing.link(origin,"business",business,code);
 const originFetch=async()=>new Response("<html><head><!-- SHARE_METADATA_START --><meta content='fallback'><!-- SHARE_METADATA_END --></head></html>",{headers:{etag:"stale","content-length":"135"}});
 const render=await handle(new Request(url),originFetch,async page=>{
  assert.equal(page.id,business);
  return {name:'Cafe "A" <3',category:"Café",city:"Angeles",cover:"folder/photo.jpg"};
 });
 const html=await render.text();
 assert.equal(render.status,200);
 assert.equal(render.headers.get("etag"),null);
 assert.match(html,/Cafe &quot;A&quot; &lt;3/);
 assert.match(html,/bizhunt-business-media\/folder\/photo.jpg/);
 assert.match(html,/&amp;ref=BH123456ABCDEF/);
 assert.doesNotMatch(html,/fallback/);
 assert.equal((await handle(new Request(url),originFetch,async()=>null)).status,404);
 assert.equal((await handle(new Request(url),originFetch,async()=>{throw Error("offline")})).status,503);
});
test("member crawlers receive the branded image fallback and public identity",async()=>{
 const {metadata}=await import("../workers/profile-sharing/worker.mjs");
 const html=metadata(sharing.link(origin,"member","darwin",code),{kind:"member"},{name:"Darwin",username:"darwin"});
 assert.match(html,/Darwin \| BizHunt/);
 assert.match(html,/social-preview-v2.jpg/);
});
