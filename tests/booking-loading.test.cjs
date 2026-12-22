const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('./helpers/loadTypeScript.cjs');

test('booking data and journey prefetch become available while trip statistics are still loading', async () => {
  const slots = [];
  const effects = [];
  const cleanups = [];
  let cursor = 0;
  let mounted = false;
  const react = {
    createContext: () => ({ Provider: 'mock-provider' }),
    useContext: () => null,
    useState(initial) {
      const index = cursor++;
      if (!slots[index]) slots[index] = { value: initial };
      return [slots[index].value, value => { slots[index].value = typeof value === 'function' ? value(slots[index].value) : value; }];
    },
    useRef(initial) { return slots[cursor++] ||= { current: initial }; },
    useCallback(fn) { return fn; },
    useEffect(effect) { if (!mounted) effects.push(effect); },
  };
  let finishSummary;
  const summary = new Promise(resolve => { finishSummary = resolve; });
  const prefetches = [];
  const booking = { id: 'booking', status: 'checked_in', containers: [{ id: 'reefer' }] };
  const feed = { bookings: [booking], notifications: [] };
  const h = createHarness(() => { throw new Error('unexpected request'); }, { modules: {
    react, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } },
    './bookingService': { getBookingFeed: async () => feed, markBookingNotificationRead: async () => {} },
    '../driver/services/tripService': { getTripSummary: () => summary },
    '../driver/services/realtimeService': { subscribeDriverRealtime: async () => () => {}, subscribeYardRealtime: async () => () => {} },
    '../driver/journeyCache': { JourneyCache: class { peek() { return null; } async load(...args) { prefetches.push(args); } } },
  } });
  const Provider = h.load('src/features/bookings/BookingProvider.tsx').BookingProvider;
  function render() {
    cursor = 0;
    const result = Provider({ children: null }).props.value;
    if (!mounted) {
      mounted = true;
      effects.forEach(effect => cleanups.push(effect()));
    }
    return result;
  }
  try {
    render();
    await new Promise(resolve => setImmediate(resolve));
    const value = render();
    assert.equal(value.feed, feed);
    assert.equal(value.loading, false);
    assert.equal(value.tripSummary, null);
    assert.deepEqual(prefetches, [['booking', 'reefer']]);
    finishSummary({ total: 8 });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(render().tripSummary.total, 8);
  } finally { finishSummary({ total: 8 }); cleanups.forEach(cleanup => cleanup?.()); }
});
