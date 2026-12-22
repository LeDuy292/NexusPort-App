import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBookings } from '../../bookings/BookingProvider';
import { ui } from '../../bookings/components/BookingUI';
import { getTransportOrderDetail, type Trip, type TripDetail, type TripContainerDetail } from '../services/tripService';
import { STATUS_CONFIG } from '../tripFlow';

const time = (value?: string) => value && !Number.isNaN(Date.parse(value)) ? new Date(value).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
function Field({ label, value }: { label: string; value?: string | null }) {
  return <View style={{ flexDirection: 'row', gap: 12 }}><Text style={[ui.muted, { width: 100 }]}>{label}</Text><Text style={[ui.text, { flex: 1, textAlign: 'right', fontSize: 13 }]}>{value || '—'}</Text></View>;
}
export function TripInfoSheet({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const { feed } = useBookings(); const insets = useSafeAreaInsets();
  const [detail, setDetail] = useState<TripDetail | null>(null);
  const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const request = useRef(0);
  const load = useCallback(async () => {
    const id = ++request.current; setLoading(true);
    try { const result = await getTransportOrderDetail(trip.id); if (id === request.current) { setDetail(result); setError(''); } }
    catch (e) { if (id === request.current) setError(e instanceof Error ? e.message : 'Không tải được thông tin chuyến.'); }
    finally { if (id === request.current) setLoading(false); }
  }, [trip.id]);
  useEffect(() => { void load(); return () => { request.current++; }; }, [load, feed?.serverTime]);
  const booking = feed?.bookings.find(b => b.id === detail?.bookingId);
  const containers: TripContainerDetail[] = detail?.containers || booking?.containers.map(c => ({ ...c, currentYardLocation: null })) || [];
  const cfg = detail ? STATUS_CONFIG[detail.status] : undefined;
  const closed = detail && ['Completed', 'Cancelled', 'Gate Out Completed', 'Vehicle Returned'].includes(detail.status);
  return <Modal visible transparent animationType="slide" onRequestClose={onClose}>
    <View style={{ flex: 1, backgroundColor: '#0f172a77', justifyContent: 'flex-end' }}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Đóng thông tin chuyến" onPress={onClose} style={{ flex: 1, minHeight: 40 }} />
      <View accessibilityViewIsModal style={{ maxHeight: '86%', backgroundColor: '#f8fafc', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: Math.max(insets.bottom, 12) }}>
        <View style={[ui.row, { padding: 20 }]}><View style={{ flex: 1 }}><Text style={ui.title}>Thông tin chuyến</Text><Text style={ui.muted}>{trip.tripCode}</Text></View><TouchableOpacity accessibilityRole="button" accessibilityLabel="Đóng" onPress={onClose} style={{ padding: 8 }}><Ionicons name="close" size={24} color="#334155" /></TouchableOpacity></View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 0, gap: 12 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}>
          {error && <View accessibilityRole="alert" style={ui.card}><Text style={{ color: '#b45309' }}>{error}</Text><TouchableOpacity onPress={() => void load()}><Text style={{ color: '#c2410c', fontWeight: '700' }}>Thử lại</Text></TouchableOpacity></View>}
          {loading && !detail && <ActivityIndicator color="#ff682c" style={{ padding: 24 }} />}
          {detail && <>
            <View style={ui.card}><Text style={{ color: cfg?.color || '#475569', fontWeight: '700' }}>{cfg?.label || 'Chưa xác định'}</Text><Field label="Booking" value={detail.bookingCode} /><Field label="Nghiệp vụ" value={String(detail.bookingType).toLowerCase() === 'pickup' ? 'Nhận container' : String(detail.bookingType).toLowerCase() === 'dropoff' ? 'Giao container' : null} /><Field label="Biển số xe" value={detail.truckPlate} /><Field label="Lịch hẹn" value={time(detail.appointmentStart)} /><Field label="Hết khung giờ" value={time(detail.appointmentEnd)} />{detail.eirNo && <Field label="Số EIR" value={detail.eirNo} />}</View>
            <Text style={ui.title}>Container · Hàng hóa</Text>
            {containers.map(c => <View key={c.id} style={ui.card}><Text style={{ color: '#0f172a', fontWeight: '800', fontSize: 16 }}>{c.containerNo}</Text><Field label="Cỡ loại" value={c.containerType} /><Field label="Loại hàng" value={c.cargoType} /><Field label="Trạng thái hàng" value={c.loadStatus === 'full' ? 'Có hàng' : c.loadStatus === 'empty' ? 'Rỗng' : null} /><Field label="Trọng lượng" value={c.grossWeightKg != null ? `${Number(c.grossWeightKg).toLocaleString('vi-VN')} kg` : null} /><Field label="Số seal" value={c.sealNumber} />{!closed && <Field label="Vị trí thực tế" value={!error ? c.currentYardLocation : 'Chưa cập nhật'} />}</View>)}
            {!containers.length && <View style={ui.card}><Field label="Container" value={detail.containerNo} /><Field label="Cỡ loại" value={detail.containerType} /><Field label="Loại hàng" value={detail.cargoType} /><Field label="Số seal" value={detail.sealNo} /></View>}
          </>}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}
