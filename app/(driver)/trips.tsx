import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { getTransportOrders, type Trip, type TripSummary } from '../../src/features/driver/services/tripService';
import { subscribeDriverRealtime } from '../../src/features/driver/services/realtimeService';
import { useBookings } from '../../src/features/bookings/BookingProvider';
import { STATUS_CONFIG, buildTripFlow, dispatchBadge } from '../../src/features/driver/tripFlow';
import { TripInfoSheet } from '../../src/features/driver/components/TripInfoSheet';
import { BookingHeader, ui } from '../../src/features/bookings/components/BookingUI';

const FILTERS = [
  { key: 'active', label: 'Chưa hoàn tất', count: 'unfinished' },
  { key: 'IN_PROGRESS', label: 'Đang thực hiện', count: 'inProgress' },
  { key: 'ASSIGNED', label: 'Chờ thực hiện', count: 'assigned' },
  { key: 'COMPLETED', label: 'Hoàn thành', count: 'completed' },
  { key: 'CANCELLED', label: 'Đã hủy', count: 'cancelled' },
  { key: 'all', label: 'Tất cả', count: 'total' },
] as const;
const validFilter = (value?: string) => FILTERS.some(f => f.key === value) ? value! : 'active';
const date = (iso?: string) => iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

export default function TripsList() {
  const { status } = useLocalSearchParams<{ status?: string }>();
  const { feed, tripSummary, tripSummaryError } = useBookings();
  const [filter, setFilter] = useState(validFilter(status));
  const [page, setPage] = useState(1);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [infoTrip, setInfoTrip] = useState<Trip | null>(null);
  const request = useRef(0);
  useEffect(() => { setFilter(validFilter(status)); setPage(1); }, [status]);
  const load = useCallback(async (silent = false) => {
    const current = ++request.current;
    if (!silent) setLoading(true);
    try {
      const result = await getTransportOrders({ status: filter, page, limit: 20 });
      if (current !== request.current) return;
      const maxPage = Math.max(1, result.totalPages);
      if (page > maxPage) { setPage(maxPage); return; }
      setTrips(result.orders || result.trips || []); setTotal(result.total); setPages(maxPage); setError('');
    } catch (e) {
      if (current === request.current) setError(e instanceof Error ? e.message : 'Không tải được chuyến.');
    } finally {
      if (current === request.current) { setLoading(false); setRefreshing(false); }
    }
  }, [filter, page]);
  useFocusEffect(useCallback(() => {
    let disposed = false; let unsubscribe: (() => void) | undefined;
    void load();
    const refresh = () => { if (!disposed && AppState.currentState !== 'background') void load(true); };
    const timer = setInterval(refresh, 15000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    void subscribeDriverRealtime({ onConnected: refresh, onTripAssigned: refresh, onTripStatusUpdated: refresh, onBookingDispatchUpdated: refresh })
      .then(fn => { if (disposed) fn(); else unsubscribe = fn; }).catch(() => {});
    return () => { disposed = true; request.current++; clearInterval(timer); subscription.remove(); unsubscribe?.(); };
  }, [load]));
  const refresh = () => { setRefreshing(true); void load(true); };
  const summary: TripSummary | null = tripSummaryError ? null : tripSummary;
  return <View style={ui.page}>
    <BookingHeader title="Chuyến vận chuyển" />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, backgroundColor: '#fff' }} contentContainerStyle={{ padding: 12, gap: 8 }}>
      {FILTERS.map(tab => <TouchableOpacity key={tab.key} accessibilityRole="tab" accessibilityState={{ selected: filter === tab.key }} onPress={() => { setFilter(tab.key); setPage(1); }} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, backgroundColor: filter === tab.key ? '#ff682c' : '#f1f5f9' }}><Text style={{ color: filter === tab.key ? '#fff' : '#475569', fontWeight: '700', fontSize: 12 }}>{tab.label}{summary ? ` (${summary[tab.count]})` : ''}</Text></TouchableOpacity>)}
    </ScrollView>
    <ScrollView contentContainerStyle={[ui.content, { flexGrow: 1 }]} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#ff682c" />}>
      {error && <View accessibilityRole="alert" style={[ui.card, { borderColor: '#fed7aa' }]}><Text style={{ color: '#b45309' }}>{error}</Text><TouchableOpacity onPress={() => void load()}><Text style={{ color: '#c2410c', fontWeight: '700' }}>Thử lại</Text></TouchableOpacity></View>}
      {loading ? <ActivityIndicator color="#ff682c" style={{ marginTop: 30 }} /> : <>
        <Text style={ui.muted}>{total.toLocaleString('vi-VN')} chuyến · Trang {page}/{pages}</Text>
        {!trips.length && !error && <View style={[ui.card, { alignItems: 'center', padding: 32 }]}><MaterialCommunityIcons name="truck-outline" size={36} color="#94a3b8" /><Text style={ui.muted}>Chưa có chuyến trong nhóm này.</Text></View>}
        {trips.map(trip => {
          const cfg = STATUS_CONFIG[trip.status] || { label: 'Chưa xác định', color: '#64748b', icon: 'information-outline' };
          const active = !['Completed', 'Gate Out Completed', 'Vehicle Returned', 'Cancelled'].includes(trip.status);
          const booking = feed?.bookings.find(b => b.id === trip.bookingId);
          const flow = active ? buildTripFlow(trip, booking) : null;
          const dispatch = active ? dispatchBadge(trip, booking) : null;
          return <View key={trip.id} style={[ui.card, { padding: 0, overflow: 'hidden' }]}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Hành trình ${trip.tripCode}`} onPress={() => router.push({ pathname: '/(driver)/trip-detail', params: { id: trip.id } })} style={{ padding: 16, gap: 10 }}>
              <View style={ui.row}><View style={{ flex: 1 }}><Text style={{ color: '#0f172a', fontSize: 16, fontWeight: '800' }}>{trip.containerNo || trip.tripCode}</Text><Text numberOfLines={1} style={ui.muted}>{trip.tripCode}</Text></View><View style={{ backgroundColor: `${cfg.color}15`, borderRadius: 9, padding: 7 }}><Text style={{ color: cfg.color, fontSize: 11, fontWeight: '700' }}>{cfg.label}</Text></View></View>
              <View style={ui.row}><Text style={ui.text}>{trip.truckPlate || 'Chưa gán xe'}</Text><Text style={ui.muted}>{String(trip.bookingType).toLowerCase() === 'pickup' ? 'Nhận container' : String(trip.bookingType).toLowerCase() === 'dropoff' ? 'Giao container' : '—'}</Text></View>
              <Text style={ui.muted}>Lịch hẹn: {date(trip.appointmentStart)}</Text>
              {active && dispatch && <Text style={{ color: dispatch.color, fontSize: 12 }}>{dispatch.label}</Text>}
              {active && flow?.current && <Text numberOfLines={2} style={{ color: '#c2410c', fontSize: 12, fontWeight: '600' }}>Tiếp theo: {flow.current.label}</Text>}
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Thông tin chuyến ${trip.tripCode}`} onPress={() => setInfoTrip(trip)} style={{ padding: 12, borderTopWidth: 1, borderTopColor: '#f1f5f9', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}><Ionicons name="information-circle-outline" size={18} color="#475569" /><Text style={{ color: '#475569', fontSize: 12, fontWeight: '700' }}>Thông tin</Text></TouchableOpacity>
          </View>;
        })}
        {pages > 1 && <View style={ui.row}><TouchableOpacity accessibilityRole="button" disabled={page <= 1 || refreshing} onPress={() => setPage(p => p - 1)} style={[ui.btnSecondary, { opacity: page <= 1 ? .4 : 1 }]}><Text style={ui.btnSecondaryText}>Trước</Text></TouchableOpacity><Text style={ui.muted}>{page}/{pages}</Text><TouchableOpacity accessibilityRole="button" disabled={page >= pages || refreshing} onPress={() => setPage(p => p + 1)} style={[ui.btnSecondary, { opacity: page >= pages ? .4 : 1 }]}><Text style={ui.btnSecondaryText}>Sau</Text></TouchableOpacity></View>}
      </>}
    </ScrollView>
    {infoTrip && <TripInfoSheet key={infoTrip.id} trip={infoTrip} onClose={() => setInfoTrip(null)} />}
  </View>;
}
