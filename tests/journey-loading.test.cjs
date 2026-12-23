const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('./helpers/loadTypeScript.cjs');

const deferred = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
};
const reply = data => new Response(JSON.stringify({ success: true, data }), { status: 200 });
const tick = () => new Promise(resolve => setImmediate(resolve));

// Minimal hook lifecycle: run the real hook, preserve state/refs and effect cleanup.
function journeyHarness(fetchHandler) {
  const slots = [];
  let cursor = 0;
  let pending = [];
  const changed = (previous, deps) => !previous || deps.some((value, index) => value !== previous[index]);
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!slots[index]) slots[index] = { value: initial };
      return [slots[index].value, value => { slots[index].value = typeof value === 'function' ? value(slots[index].value) : value; }];
    },
    useRef(initial) {
      const index = cursor++;
      return slots[index] ||= { current: initial };
    },
    useCallback(fn, deps) {
      const index = cursor++;
      if (changed(slots[index]?.deps, deps)) slots[index] = { value: fn, deps };
      return slots[index].value;
    },
    useEffect(effect, deps) {
      const index = cursor++;
      if (changed(slots[index]?.deps, deps)) pending.push(() => {
        slots[index]?.cleanup?.();
        slots[index] = { deps, cleanup: effect() };
      });
    },
  };
  const h = createHarness(fetchHandler, { modules: {
    react,
    'react-native': { Platform: { OS: 'web' }, AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } },
    './services/realtimeService': { subscribeYardRealtime: async () => () => {} },
  } });
  h.values.set('user', JSON.stringify({ id: 'driver', username: 'driver', token: 'token', role: 'Driver', isActive: true }));
  const journeyCache = new (h.load('src/features/driver/journeyCache.ts').JourneyCache)();
  const hook = h.load('src/features/driver/useDriverJourney.ts').useDriverJourney;
  return {
    ...h,
    journeyCache,
    render(bookingId, containerId, refreshKey) {
      cursor = 0;
      const result = hook(bookingId, containerId, journeyCache, refreshKey);
      const effects = pending;
      pending = [];
      effects.forEach(effect => effect());
      return result;
    },
    close() { slots.forEach(slot => slot?.cleanup?.()); },
    remount() { this.close(); slots.length = 0; cursor = 0; pending = []; },
  };
}

test('an unresolved overview map and initial empty selection do not hold up handover', async () => {
  const map = deferred();
  const h = journeyHarness(async url => url.endsWith('/yard-map') ? map.promise : reply({
    bookingId: 'booking', containerId: 'reefer', journey: { phase: 'at_yard' },
  }));
  try {
    h.render();
    await tick();
    assert.equal(h.requests.filter(request => request.url.includes('/routes')).length, 0);
    h.render('booking', 'reefer');
    await tick();
    const result = h.render('booking', 'reefer');
    assert.equal(result.route.journey.phase, 'at_yard');
    assert.equal(result.loading, false);
    assert.equal(result.refreshing, false);
    assert.equal(h.requests.filter(request => request.url.includes('/routes')).length, 1);
  } finally { map.resolve(reply({ map: null })); await tick(); h.close(); }
});

test('switching visits starts immediately and late responses cannot replace the selected visit', async () => {
  const first = deferred();
  const h = journeyHarness(async url => {
    if (url.endsWith('/yard-map')) return reply({ map: null });
    if (url.includes('bookingId=old')) return first.promise;
    return reply({ bookingId: 'new', containerId: 'same', journey: { phase: 'ready_for_gate_out' } });
  });
  try {
    h.render('old', 'same');
    await tick();
    h.render('new', 'same');
    await tick();
    assert.equal(h.render('new', 'same').route.bookingId, 'new');
    first.resolve(reply({ bookingId: 'old', containerId: 'same', journey: { phase: 'to_yard' } }));
    await tick();
    const result = h.render('new', 'same');
    assert.equal(result.route.bookingId, 'new');
    assert.equal(result.route.journey.phase, 'ready_for_gate_out');
    assert.equal(result.refreshing, false);
  } finally { h.close(); }
});

test('a prefetched visit renders immediately and does not repeat a just-completed request', async () => {
  const h = journeyHarness(async url => reply(url.endsWith('/yard-map') ? { map: null } : {
    bookingId: 'booking', containerId: 'reefer', journey: { phase: 'at_yard' },
  }));
  try {
    await h.journeyCache.load('booking', 'reefer');
    const initial = h.render('booking', 'reefer');
    assert.equal(initial.loading, false);
    assert.equal(initial.route.journey.phase, 'at_yard');
    await tick();
    assert.equal(h.requests.filter(request => request.url.includes('/routes')).length, 1);
    assert.equal(h.render('booking', 'reefer').validating, false);
    h.remount();
    assert.equal(h.render('booking', 'reefer').route.journey.phase, 'at_yard');
    await tick();
    assert.equal(h.requests.filter(request => request.url.includes('/routes')).length, 1);
  } finally { h.close(); }
});

test('a new gate status forces revalidation of a recent prefetched visit', async () => {
  let phase = 'to_yard';
  const h = journeyHarness(async url => reply(url.endsWith('/yard-map') ? { map: null } : {
    bookingId: 'booking', containerId: 'reefer', journey: { phase },
  }));
  try {
    h.render('booking', 'reefer', 'approved:active');
    await tick();
    phase = 'at_yard';
    const changed = h.render('booking', 'reefer', 'checked_in:consumed');
    assert.equal(changed.validating, true);
    await tick();
    const current = h.render('booking', 'reefer', 'checked_in:consumed');
    assert.equal(current.route.journey.phase, 'at_yard');
    assert.equal(current.validating, false);
    assert.equal(h.requests.filter(request => request.url.includes('/routes')).length, 2);
  } finally { h.close(); }
});
