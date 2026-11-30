/* Customer motion is presentation-only. Observe confirmed snapshots, never award rewards. */
(() => {
  'use strict';
  function createTracker() {
    let account = null, loyalty = null, xp = null;
    const pending = new Map();
    let xpPending = null;
    function reset(id) {
      if (account === id) return;
      account = id; loyalty = null; xp = null; pending.clear(); xpPending = null;
    }
    function updateLoyalty(id, cards) {
      reset(id);
      if (!id || !Array.isArray(cards)) return;
      const next = new Map(cards.map(c => [c.id, c]));
      for (const [key, card] of next) {
        const old = loyalty?.get(key);
        const queued = pending.get(key);
        if (queued && (card.filled < queued.to || card.goal !== queued.goal)) pending.delete(key);
        if (!old || old.goal !== card.goal || card.filled <= old.filled || !card.newStamp) continue;
        pending.set(key, {from:pending.get(key)?.from ?? old.filled,to:card.filled,goal:card.goal,unlock:card.filled === card.goal && old.filled < card.goal});
      }
      for (const key of pending.keys()) if (!next.has(key)) pending.delete(key);
      loyalty = next;
    }
    function updateXp(id, value, level) {
      reset(id);
      if (!id || !Number.isSafeInteger(value) || value < 0 || !Number.isInteger(level)) return;
      if (xp && value > xp.value) xpPending = {from:xpPending?.from ?? xp.value,to:value,levelUp:level > xp.level || !!xpPending?.levelUp};
      if (xp && value < xp.value) xpPending = null;
      xp = {value,level};
    }
    return {reset,updateLoyalty,updateXp,takeCard(key,filled){const p=pending.get(key);if(p && filled!==undefined && p.to!==filled)return;pending.delete(key);return p;},takeXp(value){const p=xpPending;if(p && value!==undefined && p.to!==value)return null;xpPending=null;return p;}};
  }
  // Node fixture tests exercise the same state machine as the app.
  if (typeof module === 'object' && module.exports) { module.exports = {createTracker}; return; }
  const tracker = createTracker();
  const preferences = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const animate = (el, frames, options) => {
    if (!preferences || preferences.matches || !el?.animate) return;
    let anim;
    try { anim = el.animate(frames, options); } catch { return; }
    const stop = () => { if (preferences.matches) anim.cancel(); };
    preferences.addEventListener?.('change', stop);
    anim.finished.catch(() => {}).finally(() => preferences.removeEventListener?.('change', stop));
  };
  const ease = 'cubic-bezier(.2,.7,.2,1)';
  let activeTab = null, recentStamps = null;
  let owner = null;
  function account(id) {
    if (owner === id) return;
    owner = id; recentStamps = null; activeTab = null; tracker.reset(id);
  }
  function loyalty(id, campaigns, stamps, balance) {
    account(id);
    const current = new Set(stamps.map(s => s.id));
    const fresh = new Set(stamps.filter(s => recentStamps && !recentStamps.has(s.id)).map(s => s.campaign_id));
    tracker.updateLoyalty(id,campaigns.filter(c => Number(c.stamp_goal)>0).map(c => ({id:c.id,goal:Number(c.stamp_goal),filled:Math.min(Number(c.stamp_goal),balance(c)),newStamp:fresh.has(c.id)})));
    recentStamps = current;
  }
  function meter(el, from=0, to=1) {
    if (to <= 0) return;
    animate(el,[{transform:`scaleX(${Math.min(1,from/to)})`},{transform:'scaleX(1)'}],{duration:480,easing:ease});
  }
  function countXp(el, change) {
    if (!preferences || preferences.matches || !el || !window.requestAnimationFrame) return;
    const original = el.textContent;
    const accessible = document.createElement('span'), visual = document.createElement('span');
    accessible.textContent = original; accessible.className = 'bh-xp-count-original';
    visual.setAttribute('aria-hidden','true'); visual.className = 'bh-xp-count-visual';
    visual.textContent = `⚡ ${change.from} XP`;
    el.classList.add('bh-xp-counting'); el.replaceChildren(accessible,visual);
    const start = performance.now();
    const tick = now => {
      if (preferences.matches || !el.isConnected || now-start >= 550) {
        if (visual.parentNode === el) el.textContent = original;
        el.classList.remove('bh-xp-counting'); return;
      }
      const progress = Math.max(0,Math.min(1,(now-start)/550));
      visual.textContent = `⚡ ${Math.round(change.from+(change.to-change.from)*(1-(1-progress)**3))} XP`;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  function render(id, section) {
    account(id);
    const button = document.querySelector('#nav button[aria-current="page"]');
    const tab = button?.dataset.tab;
    if (activeTab && tab && activeTab !== tab && tab !== 'qr') animate(button.querySelector('.nav-icon'),[{transform:'scale(.88)'},{transform:'scale(1.09)',offset:.65},{transform:'scale(1)'}],{duration:240,easing:ease});
    activeTab = tab || null;
    if (!id) return;
    if (section === 'wallet') {
      for (const card of document.querySelectorAll('#view .wallet-card[id^="wallet-campaign-"]')) {
        const key = card.id.slice('wallet-campaign-'.length), progress = card.querySelector('.bh-progress-track');
        const change = tracker.takeCard(key,Number(progress?.getAttribute('aria-valuenow')));
        if (!change) continue;
        meter(card.querySelector('.bh-progress-track > span'),change.from,change.to);
        const stamps = card.querySelectorAll('.stamps .done');
        for (let i=change.from;i<Math.min(change.to,stamps.length);i++) animate(stamps[i],[{transform:'scale(.75)'},{transform:'scale(1.13)',offset:.65},{transform:'scale(1)'}],{duration:420,delay:Math.min(120,(i-change.from)*35),easing:ease});
        if (change.unlock) animate(card.querySelector('.wallet-status'),[{transform:'scale(.92)'},{transform:'scale(1.08)',offset:.65},{transform:'scale(1)'}],{duration:560,easing:ease});
      }
    }
    if (section === 'profile') {
      const card = document.querySelector('#view .explorer-card[data-motion-xp]');
      if (!card) return;
      const change = tracker.takeXp(Number(card.dataset.motionXp));
      if (!change) return;
      meter(card.querySelector('.bh-xp-progress > span'));
      countXp(card.querySelector('.explorer-card-top > strong'),change);
      if (change.levelUp) animate(card.querySelector('.explorer-card-top > span'),[{transform:'scale(.95)'},{transform:'scale(1.08)',offset:.65},{transform:'scale(1)'}],{duration:600,easing:ease});
    }
  }
  window.bizhuntCustomerMotion = {account,loyalty,xp(id,value,level){account(id);tracker.updateXp(id,value,level);},render};
})();
