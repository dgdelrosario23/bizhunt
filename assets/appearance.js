/* One device preference, shared by all authenticated BizHunt surfaces. */
(() => {
  const key = 'bizhunt.appearance';
  const root = document.documentElement;
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const valid = value => ['light', 'dark', 'system'].includes(value);
  let preference = 'system';
  try { const saved = localStorage.getItem(key); if (valid(saved)) preference = saved; } catch (_) {}
  function apply() {
    root.dataset.bhTheme = preference === 'system' ? (media.matches ? 'dark' : 'light') : preference;
    root.style.colorScheme = root.dataset.bhTheme;
    document.querySelectorAll('[data-bh-appearance]').forEach(select => { select.value = preference; });
  }
  function set(value) {
    if (!valid(value)) return;
    preference = value;
    try { localStorage.setItem(key, value); } catch (_) {}
    apply();
  }
  function control() {
    const label = document.createElement('label');
    label.className = 'bh-appearance-control';
    label.textContent = 'Appearance';
    const select = document.createElement('select');
    select.dataset.bhAppearance = '';
    for (const [value, text] of [['light','Light'],['dark','Dark'],['system','System default']]) {
      const option = document.createElement('option'); option.value = value; option.textContent = text; select.append(option);
    }
    select.value = preference;
    select.addEventListener('change', () => set(select.value));
    label.append(select);
    return label;
  }
  window.bizhuntAppearance = { control, set, get: () => preference };
  apply();
  if (media.addEventListener) media.addEventListener('change', apply); else media.addListener(apply);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) { preference = valid(event.newValue) ? event.newValue : 'system'; apply(); }
  });
  document.addEventListener('DOMContentLoaded', () => {
    const host = document.querySelector('[data-bh-appearance-host]');
    if (host) host.append(control());
  });
})();
