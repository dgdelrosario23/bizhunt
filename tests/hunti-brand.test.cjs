const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{join}=require('node:path');
const file=p=>readFileSync(join(__dirname,'..',p),'utf8');
const mark=file('assets/hunti-compass.svg').match(/<g class="bh-hunti-mark">[\s\S]+<\/g>/)[0];

test('the install icon, inline refresh and standalone splash use the same Hunti outline',()=>{
 for(const p of ['app/icon.svg','app/index.html','app/splash.svg','assets/bizhunt-share-card.svg']){
  assert.ok(file(p).includes(mark),p);
 }
 assert.match(file('app/index.html'),/prefers-reduced-motion: reduce[^\n]+finish\(\);return/);
 assert.match(file('app/index.html'),/html\[data-bh-theme="dark"\]/);
 assert.match(file('app/index.html'),/new Event\("bizhunt:launch-ready"\)/);
 assert.match(file('app/splash.svg'),/prefers-color-scheme:dark/);
});

test('all current headers have the same mark or the Hunti favicon, without duplicating accessible text',()=>{
 const mainPages=['index.html','account/index.html','app/index.html','hub/index.html','hub/cashier.html','hub/flyer.html','founder/index.html','about/index.html','businesses/index.html','discover/index.html','faq/index.html','loyalty-program/index.html','landing/index.html','loyalty/index.html','merchant/index.html','townhall/index.html'];
 for(const p of mainPages){
  const html=file(p);
  assert.match(html,/class="bh-brand-icon[^"]*" src="\/assets\/hunti-compass\.svg\?v=hunti1"[^>]* alt=""/,p);
  assert.match(html,/href="\/app\/icon\.svg\?v=hunti1"/,p);
 }
 for(const p of ['vip/index.html','communities/index.html'])assert.match(file(p),/href="\/app\/icon\.svg\?v=hunti1"/);
});
test('installed icons, share preview and cache point to refreshed assets',()=>{
 const manifest=JSON.parse(file('app/manifest.webmanifest'));
 assert.ok(manifest.icons.some(i=>i.purpose==='maskable'&&i.src==='./icon.svg?v=hunti1'));
 assert.match(file('app/index.html'),/rel="apple-touch-icon" href="\.\/apple-touch-icon\.png\?v=hunti1"/);
 const png=readFileSync(join(__dirname,'../app/apple-touch-icon.png'));assert.equal(png.readUInt32BE(16),180);assert.equal(png.readUInt32BE(20),180);
 const sw=file('app/sw.js');
 for(const asset of ['/app/apple-touch-icon.png','/assets/hunti-compass.svg','/app/icon.svg','/assets/hunti-brand.css'])assert.ok(sw.includes(asset+'?v=hunti1'),asset);
 assert.match(file('index.html'),/social-preview-v2\.jpg\?v=hunti1/);
});
