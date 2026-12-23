const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { createHarness } = require('./helpers/loadTypeScript.cjs');
const primitive = tag => React.forwardRef(({ children, accessibilityRole, accessibilityLabel }, ref) =>
  React.createElement(tag, { 'data-role': accessibilityRole, 'aria-label': accessibilityLabel }, children));

function renderJourney(state = {}, feed = { bookings: [{
  id: 'booking', bookingCode: 'BK-REEFER', bookingType: 'pickup', status: 'checked_in',
  gateEntryOrder: { status: 'consumed' }, containers: [{ id: 'reefer', containerNo: 'CMAU7701100' }],
}], profile: null }) {
  const journey = { route: null, routes: [], map: null, mapWarning: null, updatedAt: null,
    loading: true, validating: true, error: null, reload: async () => {}, reloadMap: async () => {}, ...state };
  const loadingModule = {};
  const h = createHarness(() => { throw new Error('unexpected network'); }, { modules: {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { View: primitive('div'), Text: primitive('span'), TouchableOpacity: primitive('button'),
      ScrollView: primitive('section'), ActivityIndicator: () => React.createElement('i', null, 'SPINNER'),
      Modal: () => null, RefreshControl: () => null, StyleSheet: { create: value => value } },
    'expo-router': { router: {}, useLocalSearchParams: () => ({}) },
    '@expo/vector-icons': { Ionicons: () => null, MaterialCommunityIcons: () => null },
    '../../auth/AuthProvider': { useAuth: () => ({ user: { id: 'driver', username: 'driver' } }) },
    '../../bookings/BookingProvider': { useBookings: () => ({ feed, loading: !feed, error: null, reload: async () => {}, journeyCache: {} }) },
    '../../bookings/components/BookingUI': { BookingFeedState: () => null, ui: {} },
    '../../bookings/components/DriverArrivalCard': { DriverArrivalCard: () => null },
    '../useDriverJourney': { useDriverJourney: () => journey },
    '../services/smartRouteService': { arriveAtDestination: async () => {} },
    './YardRouteMap': { YardRouteMap: () => React.createElement('div', null, 'YARD_MAP') },
    './VehicleDwellStatus': { VehicleDwellStatus: () => null },
    './JourneyLoadingState': loadingModule,
  } });
  Object.assign(loadingModule, h.load('src/features/driver/components/JourneyLoadingState.tsx'));
  const Screen = h.load('src/features/driver/components/DriverJourneyScreen.tsx').default;
  return renderToStaticMarkup(React.createElement(Screen));
}

test('first load shows a dedicated loading screen without any temporary journey stage or map', () => {
  for (const feed of [undefined, null]) {
    const markup = feed === null ? renderJourney({}, null) : renderJourney();
    assert.match(markup, /Đang tải hành trình/);
    assert.match(markup, /SPINNER/);
    assert.doesNotMatch(markup, /Đến điểm nhận|Chờ phân công|Các chặng hành trình|YARD_MAP|BK-REEFER/);
  }
});

test('a failed initial request shows retry without pretending the driver returned to the yard road', () => {
  const markup = renderJourney({ error: 'Không kết nối được máy chủ' });
  assert.match(markup, /Không kết nối được máy chủ/);
  assert.match(markup, /Thử tải lại/);
  assert.doesNotMatch(markup, /Đến điểm nhận|YARD_MAP/);
});

test('cached handover remains visible while refreshing in the background', () => {
  const markup = renderJourney({ loading: false, route: {
    bookingId: 'booking', containerId: 'reefer', journey: { phase: 'at_yard' },
  } });
  assert.ok(markup.includes('Giao / nhận hàng'));
  assert.match(markup, /Đang cập nhật/);
  assert.match(markup, /YARD_MAP/);
  assert.doesNotMatch(markup, /Đang lấy tiến độ mới nhất/);
});

test('exit phase displays assigned route and waits for gate check-out', () => {
 const markup = renderJourney({ loading: false, validating: false, route: {
  bookingId: 'booking', containerId: 'reefer', journey: { phase: 'ready_for_gate_out', exitGateCode: 'GATE-02' },
  navigation: { status: 'available', destinationNode: { label: 'GATE-02' }, directions: ['Theo tuyến ra cổng số 2'] },
 } });
 assert.match(markup, /GATE-02/); assert.match(markup, /Theo tuyến ra cổng số 2/);
 assert.match(markup, /Chuyến chỉ hoàn thành sau khi hệ thống cổng xác nhận xe đã ra/);
 assert.doesNotMatch(markup, /Tôi đã qua cổng|Xác nhận đến điểm giao nhận/);
});
