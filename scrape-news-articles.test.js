// scrape-news-articles.test.js
// Run: node --test scrape-news-articles.test.js
const { test } = require('node:test');
const assert = require('node:assert');
const { normalizeUrl, parseDate, isStale } = require('./scrape-news-articles');

test('normalizeUrl: strips trailing slash', () => {
  assert.strictEqual(normalizeUrl('https://x.com/a/'), 'https://x.com/a');
});

test('normalizeUrl: strips utm_* tracking params', () => {
  const out = normalizeUrl('https://x.com/a?utm_source=x&id=1');
  assert.ok(!out.includes('utm_source'), 'utm_source should be removed');
  assert.ok(out.includes('id=1'), 'id=1 should be preserved');
});

test('normalizeUrl: preserves non-tracking params (id=)', () => {
  assert.strictEqual(normalizeUrl('https://x.com/a?id=42'), 'https://x.com/a?id=42');
});

test('normalizeUrl: removes fragment', () => {
  assert.strictEqual(normalizeUrl('https://x.com/a#top'), 'https://x.com/a');
});

test('normalizeUrl: upgrades http to https', () => {
  assert.strictEqual(normalizeUrl('http://x.com/a'), 'https://x.com/a');
});

test('normalizeUrl: returns malformed input unchanged (does not throw)', () => {
  assert.strictEqual(normalizeUrl('not a url'), 'not a url');
});

test('normalizeUrl: returns null for null/undefined', () => {
  assert.strictEqual(normalizeUrl(null), null);
  assert.strictEqual(normalizeUrl(undefined), null);
});

test('parseDate: handles ISO 8601', () => {
  const out = parseDate('2026-04-01T12:00:00Z');
  assert.ok(out && out.startsWith('2026-04-01T12:00'), `expected ISO 2026-04-01T12:00..., got ${out}`);
});

test('parseDate: handles RFC 2822', () => {
  const out = parseDate('Tue, 01 Apr 2026 12:00:00 GMT');
  assert.ok(out && out.startsWith('2026-04-01T12:00'), `expected ISO 2026-04-01T12:00..., got ${out}`);
});

test('parseDate: handles natural language via chrono', () => {
  const out = parseDate('3 days ago');
  assert.ok(out, 'should return non-null for "3 days ago"');
  const parsed = new Date(out);
  const now = new Date();
  const diffDays = (now - parsed) / 86400000;
  assert.ok(diffDays >= 2.5 && diffDays <= 3.5, `expected ~3 days ago, got ${diffDays}`);
});

test('parseDate: returns null for unparseable input', () => {
  assert.strictEqual(parseDate('not a date'), null);
});

test('parseDate: returns null for null/undefined', () => {
  assert.strictEqual(parseDate(null), null);
  assert.strictEqual(parseDate(undefined), null);
});

test('isStale: true for date older than cutoff days', () => {
  const now = new Date('2026-05-07T00:00:00Z');
  const old = new Date('2026-04-01T00:00:00Z').toISOString(); // ~36 days old
  assert.strictEqual(isStale(old, now, 14), true);
});

test('isStale: false for date within cutoff days', () => {
  const now = new Date('2026-05-07T00:00:00Z');
  const fresh = new Date('2026-05-01T00:00:00Z').toISOString(); // 6 days old
  assert.strictEqual(isStale(fresh, now, 14), false);
});

test('isStale: false for null published_at (cannot determine staleness)', () => {
  const now = new Date('2026-05-07T00:00:00Z');
  assert.strictEqual(isStale(null, now, 14), false);
});
