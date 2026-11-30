const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({ ...(process.env.BIZHUNT_CHROMIUM_PATH ? {executablePath:process.env.BIZHUNT_CHROMIUM_PATH} : {}) });
  try {
    for (const mode of ['no-preference', 'reduce']) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: mode });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.setContent('<main id="view"><div class="analytics-tile"><strong>1,250</strong></div><div class="analytics-tile"><strong>12.5%</strong></div><div class="bh-insights-bar" style="height:80px;width:20px"></div><div class="bh-setup-track"><span style="display:block;width:50%;height:6px"></span></div><div id="scanFeedback">Ready</div><button id="openScanner">Open QR scanner</button></main>');
      await page.addStyleTag({path:path.join(__dirname,'../assets/motion.css')});
      await page.addScriptTag({path:path.join(__dirname,'../assets/motion.js')});
      await page.waitForTimeout(80);
      const animated = mode === 'no-preference';
      assert.equal(await page.locator('.bh-motion-count').count(), animated ? 1 : 0);
      if (animated) {
        assert.equal(await page.locator('.bh-motion-original').textContent(), '1,250');
        assert.equal(await page.locator('.bh-motion-count').getAttribute('aria-hidden'), 'true');
        assert.equal(await page.locator('.bh-motion-bar').count(), 1);
        assert.equal(await page.locator('.bh-motion-meter').count(), 1);
      }
      await page.waitForTimeout(650);
      assert.equal(await page.locator('.analytics-tile strong').first().textContent(), '1,250');
      assert.equal(await page.locator('.analytics-tile strong').last().textContent(), '12.5%');
      assert.equal(await page.locator('#scanFeedback').getAttribute('class'), null);
      await page.evaluate(() => document.querySelector('#view').insertAdjacentHTML('beforeend','<div class="analytics-tile"><strong>42</strong></div>'));
      await page.waitForTimeout(80);
      assert.equal(await page.locator('.bh-motion-count').count(), animated ? 1 : 0);
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.waitForTimeout(100);
      assert.equal(await page.locator('.analytics-tile strong').last().textContent(), '42');
      assert.equal(await page.locator('.bh-motion-count').count(), 0);
      assert.deepEqual(errors, []);
      await page.close();
      console.log(`PASS ${mode}: counters, data accuracy, chart/meter, dynamic analytics, scanner isolation`);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
