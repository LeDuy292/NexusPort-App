const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('./helpers/loadTypeScript.cjs');
const model = () => createHarness(() => {}).load('src/features/driver/journeyPresentation.ts');
const booking = (status = 'approved', entry = 'active') => ({ status, gateEntryOrder: { status: entry }, dispatch: { readyAt: '2026-10-18T01:00:00Z' } });
const route = (phase, extra = {}) => ({ gateTransactionId: 'gate-in', journey: { phase, gateInAt: '2026-10-18T02:00:00Z', ...extra } });

test('timeline uses dispatch permission and canonical Gate In rather than a local timer', () => {
  const { currentJourneyStage } = model();
  assert.equal(currentJourneyStage(booking('approved', 'pending_ack')), 'ready');
  assert.equal(currentJourneyStage(booking()), 'gate_in');
  assert.equal(currentJourneyStage(booking(), route('to_yard')), 'to_yard');
  assert.equal(currentJourneyStage(booking('approved', 'expired')), 'ready');
});

test('inside drivers never receive readiness actions while route details are temporarily missing', () => {
  const { currentJourneyStage } = model();
  assert.equal(currentJourneyStage(booking('checked_in', 'consumed')), 'to_yard');
  assert.equal(currentJourneyStage(booking('completed', 'consumed')), 'to_yard');
});

test('arrival, handover, exit road and completion use server evidence', () => {
  const { currentJourneyStage } = model();
  assert.equal(currentJourneyStage(booking(), route('at_yard')), 'handover');
  assert.equal(currentJourneyStage(booking(), route('ready_for_gate_out', { exitGateCode: 'GATE-02' })), 'gate_out');
  assert.equal(currentJourneyStage(booking(), { ...route('ready_for_gate_out', { exitGateCode: 'GATE-02' }), navigation: { origin: { gateCode: 'GATE-02' } } }), 'gate_out');
  assert.equal(currentJourneyStage(booking(), route('exited', { gateOutAt: '2026-10-18T03:00:00Z' })), 'completed', 'the gate exit completes the journey without any driver confirmation');
});

test('past stages stay complete, the active stage is distinct, and future stages stay pending', () => {
  const { journeyStageState, stageTimestamp } = model();
  assert.equal(journeyStageState('gate_in', 'handover'), 'done');
  assert.equal(journeyStageState('handover', 'handover'), 'active');
  assert.equal(journeyStageState('gate_out', 'handover'), 'pending');
  assert.equal(journeyStageState('completed', 'completed'), 'done');
  assert.equal(stageTimestamp('gate_out', booking(), route('handover')), null);
});

test('the pre-entry map endpoint uses the signed-in Driver session', async () => {
  const h = createHarness(async () => new Response(JSON.stringify({ success: true, data: { map: { version: 'approved-map' } } }), { status: 200 }));
  h.values.set('user', JSON.stringify({ id: 'driver-account', username: 'driver', token: 'driver-token', role: 'Driver', isActive: true }));
  const result = await h.load('src/features/driver/services/smartRouteService.ts').getDriverYardMap();
  assert.equal(result.map.version, 'approved-map');
  assert.equal(h.requests[0].url, 'http://localhost:4000/api/v1/drivers/me/yard-map');
  assert.equal(h.requests[0].options.headers.get('Authorization'), 'Bearer driver-token');
});

test('pending and closed booking notices do not change cancellation policy or invent gate passage', () => {
  const { bookingJourneyNotice, currentJourneyStage } = model();
  assert.match(bookingJourneyNotice(booking('pending')), /chờ duyệt/);
  assert.match(bookingJourneyNotice(booking('canceled')), /không còn/);
  assert.equal(bookingJourneyNotice(booking('checked_in')), null);
  assert.notEqual(currentJourneyStage(booking('completed', 'consumed')), 'completed');
});

const snapshotHarness = handler => {
  const h = createHarness(handler);
  h.values.set('user', JSON.stringify({ id: 'account', username: 'driver', token: 'token', role: 'Driver', isActive: true }));
  return h;
};
const response = (data, status = 200) => new Response(JSON.stringify({ success: status === 200, data, message: 'Dịch vụ tạm gián đoạn' }), { status });

test('Android release restores handover and exit from the working Node Core despite stale device configuration', async () => {
  for (const phase of ['at_yard', 'ready_for_gate_out', 'exited']) {
    const base = 'https://node-core-production-dad3b405.up.railway.app';
    const canonical = { ...route(phase), bookingId: 'booking', containerId: 'reefer-container' };
    const h = createHarness(async (url, options) => {
      assert.ok(url.startsWith(`${base}/api/v1/drivers/me/`));
      assert.equal(options.headers.get('Authorization'), 'Bearer token');
      return response(canonical);
    }, { platform: 'android', dev: false, env: { EXPO_PUBLIC_NODE_CORE_URL: 'http://localhost:4000' } });
    h.values.set('user', JSON.stringify({ id: 'account', username: 'driver', token: 'token', role: 'Driver', isActive: true }));
    h.values.set('node_core_base_url', 'https://node-core-production.up.railway.app');
    const snapshot = await h.load('src/features/driver/journeySnapshot.ts').loadJourneySnapshot('booking', 'reefer-container');
    assert.equal(snapshot.error, null);
    assert.equal(snapshot.route.journey.phase, phase);
    assert.equal(h.load('src/features/driver/journeyPresentation.ts').currentJourneyStage(booking('checked_in', 'consumed'), snapshot.route),
      { at_yard: 'handover', ready_for_gate_out: 'gate_out', exited: 'completed' }[phase]);
  }
});

test('the selected booking loads without a map request or unrelated route history', async () => {
  const canonical = { ...route('at_yard'), bookingId: 'current', containerId: 'same', navigation: { map: { version: 'approved-route-map' } } };
  const h = snapshotHarness(async url => {
    assert.equal(url, 'http://localhost:4000/api/v1/drivers/me/routes/same?bookingId=current');
    return response(canonical);
  });
  const result = await h.load('src/features/driver/journeySnapshot.ts').loadJourneySnapshot('current', 'same');
  assert.equal(result.route.bookingId, 'current');
  assert.equal(result.map.version, 'approved-route-map');
  assert.equal(result.error, null);
  assert.equal(h.requests.length, 1);
});

test('missing map data never delays canonical handover progress', async () => {
  const h = snapshotHarness(async url => {
    if (url.endsWith('/yard-map')) return new Promise(() => {});
    return response({ ...route('at_yard'), bookingId: 'booking', containerId: 'container' });
  });
  const result = await h.load('src/features/driver/journeySnapshot.ts').loadJourneySnapshot('booking', 'container');
  assert.equal(result.route.journey.phase, 'at_yard');
  assert.equal(result.map, null);
  assert.equal(result.error, null);
  assert.equal(h.requests.length, 1);
});

test('selection must be ready before requesting a journey', async () => {
  const h = snapshotHarness(() => { throw new Error('unexpected request'); });
  const load = h.load('src/features/driver/journeySnapshot.ts').loadJourneySnapshot;
  for (const selection of [[], ['booking'], [undefined, 'container']]) {
    const result = await load(...selection);
    assert.equal(result.error, null);
    assert.equal(result.route, null);
  }
  assert.equal(h.requests.length, 0);
});

test('only a canonical missing gate visit is treated as pre-entry; outages remain visible', async () => {
  for (const [payload, expected] of [
    [{ error: { code: 'DRIVER_ROUTE_NOT_FOUND', message: 'Chưa qua cổng' } }, null],
    [{ message: 'Application not found' }, 'Application not found'],
    [{ error: { code: 'UNAUTHORIZED', message: 'Cần đăng nhập' } }, 'Cần đăng nhập'],
  ]) {
    const h = snapshotHarness(async () => new Response(JSON.stringify(payload), { status: 404 }));
    const result = await h.load('src/features/driver/journeySnapshot.ts').loadJourneySnapshot('booking', 'container');
    assert.equal(result.route, null);
    assert.equal(result.error, expected);
  }
});

test('administrative closure ends a stale journey without inventing physical handover or gate timestamps',()=>{
 const {currentJourneyStage,stageTimestamp}=model();
 const closed={...booking('completed','consumed'),administrativelyCompletedAt:'2026-12-07T00:00:00Z'};
 assert.equal(currentJourneyStage(closed,route('at_yard')),'completed');
 assert.equal(currentJourneyStage(closed,null),'completed');
 assert.equal(stageTimestamp('completed',closed,null),closed.administrativelyCompletedAt);
 assert.equal(stageTimestamp('gate_out',closed,null),null);
});

