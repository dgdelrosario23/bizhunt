/* Isolated fixtures: no backend, authentication, or production transactions. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname,'..');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const css = read('assets/motion.css');
for (const page of ['app','hub','founder','communities']) {
  const html = read(`${page}/index.html`);
  assert.ok(html.includes('../assets/motion.css'),`${page}: shared CSS`);
  assert.ok(html.includes('bh-loading-state'),`${page}: loading state`);
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc=|application\/ld\+json|type="module/.test(match[1])) continue;
    new vm.Script(match[2]);
  }
}
const sw = read('app/sw.js');
new vm.Script(sw);
assert.ok(sw.includes('bizhunt-shell-v7') && sw.includes('/assets/motion.css'));
assert.ok(css.includes('prefers-reduced-motion:reduce'));
assert.ok(css.includes('data-tab="scanner"].active') && css.includes('data-tab="qr"].active'));
console.log('PASS: surface integration, inline script syntax, PWA cache, reduced-motion and QR guards');

if (!process.argv.includes('--browser')) process.exit(0);
const {chromium} = require('playwright');
(async()=>{
  const browser = await chromium.launch(process.env.BIZHUNT_CHROMIUM_PATH?{executablePath:process.env.BIZHUNT_CHROMIUM_PATH}:{});
  try {
    for (const preference of ['no-preference','reduce']) {
      const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:preference});
      await page.setContent('<body class="bh-motion-customer"><div id="notice"><div class="notice">Saved</div></div><nav id="nav"><button data-tab="wallet" class="active">Wallet</button></nav><main id="view"><p class="bh-loading-state" role="status">Loading…</p><div class="deal-list-details" hidden>Details</div></main><div class="bh-notification-dialog">Notifications</div></body>');
      await page.addStyleTag({content:css});
      const animation = (selector,pseudo)=>page.locator(selector).evaluate((el,p)=>getComputedStyle(el,p||null).animationName,pseudo);
      assert.equal(await animation('.bh-loading-state','::after'),preference==='reduce'?'none':'bh-loading-sheen');
      assert.equal(await animation('.bh-notification-dialog'),preference==='reduce'?'none':'bh-sheet-enter');
      assert.equal(await page.locator('.deal-list-details').isVisible(),false);
      await page.locator('.deal-list-details').evaluate(el=>el.hidden=false);
      assert.equal(await page.locator('.deal-list-details').isVisible(),true);
      assert.equal(await animation('.deal-list-details'),preference==='reduce'?'none':'bh-surface-enter');
      await page.locator('#nav button').evaluate(el=>el.dataset.tab='qr');
      assert.equal(await animation('#notice>.notice'),'none');
      await page.locator('body').evaluate(el=>el.className='bh-motion-merchant');
      await page.locator('#nav button').evaluate(el=>el.dataset.tab='scanner');
      assert.equal(await animation('#notice>.notice'),'none');
      await page.close();
    }
    console.log('PASS: visual styles, hidden panels, reduced motion, customer QR and scanner exclusions');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
