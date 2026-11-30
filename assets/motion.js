/* Progressive enhancement for rendered analytics; never reads or writes backend data. */
(() => {
  'use strict';
  const root = document.getElementById('view') || document.getElementById('content');
  if (!root || !window.IntersectionObserver || !window.MutationObserver || !window.matchMedia) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const values = '.analytics-tile > strong,.stat > strong,.substat > strong,.f1-metric > strong';
  const bars = '.bh-insights-bar,.bh-trend-pair > span,.chart .bar';
  const meters = '.bh-setup-track > span';
  const selector = `${values},${bars},${meters}`;
  const seen = new WeakSet();
  const active = new Map();

  function count(el) {
    // Only whole, non-negative counts; leave placeholders, rates and formatted unknowns intact.
    const original = el.textContent;
    if (el.children.length || !/^\d{1,3}(?:,\d{3})*$|^\d+$/.test(original)) return;
    const target = Number(original.replaceAll(',', ''));
    if (!Number.isSafeInteger(target) || target < 2) return;
    const originalSpan = document.createElement('span');
    originalSpan.className = 'bh-motion-original';
    originalSpan.textContent = original;
    const visual = document.createElement('span');
    visual.className = 'bh-motion-count';
    visual.setAttribute('aria-hidden', 'true');
    visual.textContent = '0';
    el.classList.add('bh-motion-value');
    el.replaceChildren(originalSpan, visual);
    const format = n => original.includes(',') ? n.toLocaleString('en-US') : String(n);
    let frame;
    const finish = () => {
      cancelAnimationFrame(frame);
      active.delete(el);
      // Never overwrite a value replaced by an existing dashboard refresh.
      if (originalSpan.parentNode === el && visual.parentNode === el && el.childNodes.length === 2) el.textContent = originalSpan.textContent;
      el.classList.remove('bh-motion-value');
    };
    const start = performance.now();
    function tick(now) {
      if (reduced.matches || !el.isConnected || visual.parentNode !== el) return finish();
      const progress = Math.min(1, Math.max(0, (now - start) / 550));
      if (progress === 1) return finish();
      visual.textContent = format(Math.round(target * (1 - (1 - progress) ** 3)));
      frame = requestAnimationFrame(tick);
    }
    active.set(el, finish);
    frame = requestAnimationFrame(tick);
  }

  const visibility = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      visibility.unobserve(target);
      if (reduced.matches || !root.contains(target)) continue;
      if (target.matches(values)) count(target);
      else target.classList.add(target.matches(meters) ? 'bh-motion-meter' : 'bh-motion-bar');
    }
  });
  function register(scope) {
    if (scope.nodeType !== 1) return;
    const elements = [...scope.querySelectorAll(selector)];
    if (scope.matches(selector)) elements.unshift(scope);
    for (const el of elements) {
      if (seen.has(el)) continue;
      seen.add(el);
      if (!reduced.matches) visibility.observe(el);
    }
  }
  register(root);
  new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) register(node);
      for (const node of record.removedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches(selector)) visibility.unobserve(node);
        for (const el of node.querySelectorAll(selector)) visibility.unobserve(el);
      }
    }
  }).observe(root, {childList:true, subtree:true});
  reduced.addEventListener?.('change', () => {
    if (reduced.matches) for (const finish of active.values()) finish();
  });
})();
