const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('./helpers/loadTypeScript.cjs');
const reply = data => new Response(JSON.stringify({ success: true, data }), { status: 200 });
const tick = () => new Promise(resolve => setImmediate(resolve));
function cacheHarness(handler) {
  const h = createHarness(handler);
  h.values.set('user', JSON.stringify({ id: 'driver', username: 'driver', token: 'token', role: 'Driver', isActive: true }));
  const Cache = h.load('src/features/driver/journeyCache.ts').JourneyCache;
  return { ...h, Cache };
}
const canonical = phase => ({ bookingId: 'booking', containerId: 'reefer', journey: { phase } });

test('prefetch and screen share one pending request for the same visit', async () => {
  let finish;
  const pending = new Promise(resolve => { finish = resolve; });
  const h = cacheHarness(() => pending);
  const cache = new h.Cache();
  const prefetch = cache.load('booking', 'reefer');
  const screen = cache.load('booking', 'reefer');
  await tick();
  assert.equal(prefetch, screen);
  assert.equal(h.requests.length, 1);
  finish(reply(canonical('at_yard')));
  await screen;
  assert.equal(cache.peek('booking', 'reefer').route.journey.phase, 'at_yard');
});

test('a cache is isolated per session, expires old views and keeps the booking scope', async () => {
  const h = cacheHarness(async () => reply(canonical('at_yard')));
  let now = Date.now();
  const cache = new h.Cache(() => now);
  await cache.load('booking', 'reefer');
  assert.equal(cache.peek('another-booking', 'reefer'), null);
  assert.equal(new h.Cache().peek('booking', 'reefer'), null);
  assert.equal(cache.peek('booking', 'reefer').route.journey.phase, 'at_yard');
  now += 120001;
  assert.equal(cache.peek('booking', 'reefer'), null);
});

test('a pending prefetch cannot overwrite successful arrival evidence', async () => {
  let finish;
  const h = cacheHarness(() => new Promise(resolve => { finish = resolve; }));
  const cache = new h.Cache();
  const pending = cache.load('booking', 'reefer');
  await tick();
  cache.remember(canonical('at_yard'));
  finish(reply(canonical('to_yard')));
  assert.equal((await pending).route.journey.phase, 'at_yard');
  assert.equal(cache.peek('booking', 'reefer').route.journey.phase, 'at_yard');
});
