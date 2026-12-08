const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const page = fs.readFileSync(path.join(__dirname, '../app/index.html'), 'utf8');
const start = page.indexOf('function discoverBusinessMapIcon(');
const end = page.indexOf('function clearDiscoverMap(', start);
assert.ok(start >= 0 && end > start);

function render(logo_path) {
  const requested = [];
  class Element {
    constructor(tag) {
      this.tag = tag;
      this.children = [];
      this.events = {};
      this.hidden = false;
      this.classList = new Set();
    }
    setAttribute(name, value) { this[name] = value; }
    append(child) { child.parent = this; this.children.push(child); }
    remove() { this.parent.children = this.parent.children.filter(child => child !== this); }
    addEventListener(name, handler) { this.events[name] = handler; }
  }
  const icon = vm.runInNewContext(page.slice(start,end) + '\ndiscoverBusinessMapIcon(business)', {
    business: {logo_path, cover_path:'stores/cover.webp'},
    document: {createElement:tag => new Element(tag)},
    photoURL: file => { requested.push(file); return 'https://media.example/' + file; },
    shopEmoji: () => '☕',
    L: {divIcon: options => options},
  });
  return {icon, requested};
}

test('a map pin uses the stored logo and keeps its existing footprint', () => {
  const {icon, requested} = render(' stores/logo.webp ');
  const [fallback, image] = icon.html.children;
  assert.deepEqual(requested, ['stores/logo.webp']);
  assert.equal(image.src, 'https://media.example/stores/logo.webp');
  assert.equal(image.alt, '');
  assert.equal(icon.html['aria-hidden'], 'true');
  assert.equal(icon.iconSize.join(','), '30,30');
  assert.equal(fallback.hidden, false);
  image.events.load();
  assert.ok(image.classList.has('is-loaded'));
  assert.equal(fallback.hidden, true);
});

test('a failed logo falls back to the category icon, not the cover photo', () => {
  const {icon} = render('missing.webp');
  const [fallback, image] = icon.html.children;
  image.events.error();
  assert.deepEqual(icon.html.children, [fallback]);
  assert.equal(fallback.textContent, '☕');
  assert.equal(fallback.hidden, false);
});

test('missing or blank logos leave category pins unchanged', () => {
  for (const logo of [null, '', '  ']) {
    const {icon, requested} = render(logo);
    assert.deepEqual(requested, []);
    assert.equal(icon.html.children.length, 1);
    assert.equal(icon.html.children[0].textContent, '☕');
  }
});
