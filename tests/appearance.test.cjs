const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const script=fs.readFileSync('assets/appearance.js','utf8');
function setup(saved=null, dark=false){
  const handlers={},mediaHandlers={};const root={dataset:{},style:{}};const savedValues=new Map(saved?[[ 'bizhunt.appearance',saved]]:[]);
  const media={matches:dark,addEventListener:(type,cb)=>mediaHandlers[type]=cb};
  const document={documentElement:root,querySelectorAll:()=>[],querySelector:()=>null,addEventListener:()=>{}};
  const window={matchMedia:()=>media,addEventListener:(type,cb)=>handlers[type]=cb};
  vm.runInNewContext(script,{window,document,localStorage:{getItem:k=>savedValues.get(k),setItem:(k,v)=>savedValues.set(k,v)}});
  return {root,media,handlers,mediaHandlers,api:window.bizhuntAppearance,savedValues};
}
test('system default follows OS and updates live',()=>{const x=setup(null,true);assert.equal(x.root.dataset.bhTheme,'dark');x.media.matches=false;x.mediaHandlers.change();assert.equal(x.root.dataset.bhTheme,'light');});
test('explicit choice persists and overrides OS changes',()=>{const x=setup(null,true);x.api.set('light');assert.equal(x.savedValues.get('bizhunt.appearance'),'light');x.mediaHandlers.change();assert.equal(x.root.dataset.bhTheme,'light');assert.equal(setup('light',true).root.dataset.bhTheme,'light');});
test('cross-tab changes and invalid values handled safely',()=>{const x=setup('light',false);x.handlers.storage({key:'bizhunt.appearance',newValue:'dark'});assert.equal(x.root.dataset.bhTheme,'dark');x.api.set('invalid');assert.equal(x.api.get(),'dark');x.handlers.storage({key:'bizhunt.appearance',newValue:null});assert.equal(x.root.dataset.bhTheme,'light');});
test('theme loaded across authenticated interfaces and QR quiet zone stays white',()=>{for(const p of ['app/index.html','hub/index.html','hub/cashier.html','hub/team.html','founder/index.html','communities/index.html','townhall/index.html','emergency/index.html']){const html=fs.readFileSync(p,'utf8');assert.match(html,/data-bh-surface=/);assert.match(html,/appearance\.js/);assert.match(html,/appearance-generated\.css/);}assert.match(fs.readFileSync('assets/appearance.css','utf8'),/\.qr[^\n]*background:#fff!important/);assert.doesNotMatch(fs.readFileSync('index.html','utf8'),/appearance\.js/);});
