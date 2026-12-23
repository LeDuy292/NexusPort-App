import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../../auth/AuthProvider';
import { useBookings } from '../../bookings/BookingProvider';
import { BookingFeedState, ui } from '../../bookings/components/BookingUI';
import { DriverArrivalCard } from '../../bookings/components/DriverArrivalCard';
import { bookingTime, bookingTypeLabel } from '../../bookings/bookingPresentation';
import { JOURNEY_STAGES, bookingJourneyNotice, currentJourneyStage, journeyStageState, preferredJourneyBooking, stageTimestamp, type JourneyStage } from '../journeyPresentation';
import { useDriverJourney } from '../useDriverJourney';
import { arriveAtDestination } from '../services/smartRouteService';
import { YardRouteMap } from './YardRouteMap';
import { VehicleDwellStatus } from './VehicleDwellStatus';
import { JourneyLoadingState } from './JourneyLoadingState';

export default function DriverJourneyScreen() {
  const params = useLocalSearchParams<{ bookingId?: string; containerId?: string }>();
  const { user } = useAuth();
  const { feed, loading: feedLoading, error: feedError, reload: reloadBookings, journeyCache } = useBookings();
  const [bookingId, setBookingId] = useState(params.bookingId || '');
  const [containerId, setContainerId] = useState(params.containerId || '');
  const [viewStage, setViewStage] = useState<JourneyStage | null>(null);
  const [modal, setModal] = useState<'details' | 'arrive' | 'map' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const actionPending = useRef(false);
  const timeline = useRef<ScrollView>(null);
  const bookings = feed?.bookings || [];
  const booking = bookings.find(item => item.id === bookingId) || (!bookingId ? preferredJourneyBooking(bookings) : undefined);
  const container = booking?.containers.find(item => item.id === containerId) || (!containerId ? booking?.containers[0] : undefined);
  const journey = useDriverJourney(booking?.id, container?.id, journeyCache, `${booking?.status}:${booking?.gateEntryOrder?.status}`);
  const route = journey.route;
  const progress = route?.journey;
  const notice = booking ? bookingJourneyNotice(booking) : null;
  const current = currentJourneyStage(booking, route);
  const selected = viewStage || current;
  const step = JOURNEY_STAGES.find(item => item.id === selected)!;
  const stepState = notice ? 'pending' : journeyStageState(selected, current);
  const currentIndex = JOURNEY_STAGES.findIndex(item => item.id === current);
  const needsRoute = !!booking && !notice && !booking.administrativelyCompletedAt && currentIndex >= 2;
  const routeMissing = needsRoute && !journey.loading && !route?.journey;
  const pagePending = !feed || (!!booking && !notice && !booking.administrativelyCompletedAt && journey.loading) || routeMissing;
  const loadError = feedError || journey.error || (routeMissing ? 'Chưa tìm thấy tiến độ chuyến đã vào cảng. Vui lòng cập nhật lại hoặc liên hệ điều phối.' : null);
  const selectedTime = stageTimestamp(selected, booking, route);
  const fresh = !notice && !feedError && !journey.error && !journey.loading && !journey.validating && !acting;
  const canCoordinate = !notice && !feedError && !feedLoading && !acting;
  const isCurrent = !notice && selected === current;
  const destination = route?.target;
  const target = destination && destination.type === 'slot' && destination.block
    && destination.bay != null && destination.row != null && destination.tier != null
    ? `${destination.block}.${String(destination.bay).padStart(2, '0')}.${String(destination.row).padStart(2, '0')}.${destination.tier}`
    : destination?.location;
  const previousStage = useRef(current);
  const refresh = async () => {
    setPullRefreshing(true);
    try { await Promise.all([reloadBookings(), journey.reload(), journey.reloadMap()]); }
    finally { setPullRefreshing(false); }
  };

  useEffect(() => {
    if (!bookingId && bookings.length) {
      const next = preferredJourneyBooking(bookings)!;
      setBookingId(next.id);
    }
  }, [bookings, bookingId]);
  useEffect(() => {
    if (params.bookingId) { setBookingId(params.bookingId); setContainerId(params.containerId || ''); }
  }, [params.bookingId, params.containerId]);
  useEffect(() => { setViewStage(null); setActionError(null); setModal(null); }, [bookingId, container?.id]);
  useEffect(() => {
    const previous = previousStage.current;
    setViewStage(value => value === previous ? current : value);
    previousStage.current = current;
    timeline.current?.scrollTo({ x: Math.max(0, (currentIndex - 1) * 96), animated: true });
  }, [current, currentIndex]);
  useEffect(() => {
    if (!acting && modal === 'arrive' && !progress?.canArrive) setModal(null);
  }, [modal, acting, progress?.canArrive]);

  const execute = async () => {
    if (!route || !fresh || !isCurrent || actionPending.current || !progress?.canArrive) return;
    actionPending.current = true; setActing(true); setActionError(null);
    try {
      await journey.mutate(() => arriveAtDestination(route));
      setModal(null);
      await reloadBookings();
    } catch (err) { setActionError(err instanceof Error ? err.message : 'Chưa cập nhật được. Thử lại.'); }
    finally { actionPending.current = false; setActing(false); }
  };

  const button = (label: string, onPress: () => void, disabled = false) => <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.primary, disabled && { opacity: .45 }]}>
    <Text style={styles.primaryText}>{acting ? 'Đang cập nhật…' : label}</Text>
  </TouchableOpacity>;
  const map = <YardRouteMap route={current === 'completed' ? null : route} map={journey.map} stale={!!journey.error || !!feedError || !!journey.mapWarning} />;

  return <View style={ui.page}>
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        <Text style={styles.eyebrow}>NEXUSPORT / TÀI XẾ</Text>
        <Text style={styles.heading}>Hành trình</Text>
        <Text style={ui.muted}>Xin chào, {feed?.profile?.fullName || user?.fullName || user?.username}</Text>
      </View>
      <TouchableOpacity accessibilityLabel="Báo sự cố SOS" onPress={() => router.push('/(driver)/incident' as any)} style={[styles.iconButton, { backgroundColor: '#fee2e2' }]}>
        <Ionicons name="warning-outline" size={20} color="#dc2626" />
      </TouchableOpacity>
      <TouchableOpacity accessibilityLabel="Thông báo" onPress={() => router.push('/(driver)/notifications' as any)} style={styles.iconButton}>
        <Ionicons name="notifications-outline" size={20} color="#172b3a" />
      </TouchableOpacity>
    </View>
    {pagePending ? <JourneyLoadingState error={pullRefreshing ? null : loadError} onRetry={() => void refresh()} /> : <ScrollView contentContainerStyle={[ui.content, { paddingTop: 8 }]} refreshControl={<RefreshControl refreshing={pullRefreshing} onRefresh={() => void refresh()} tintColor="#1d6c56" />}>
      <BookingFeedState />
      {feed && !booking && <View style={ui.card}><Text style={ui.title}>{bookingId ? 'Không tìm thấy booking được chọn' : 'Chưa có hành trình được giao'}</Text><Text style={ui.text}>Chọn lịch hẹn để xem hành trình.</Text>{button('Lịch hẹn được giao', () => router.push('/(driver)/bookings'))}</View>}
      {bookings.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {bookings.map(item => <TouchableOpacity key={item.id} disabled={acting} accessibilityRole="button" accessibilityState={{ selected: item.id === bookingId }} onPress={() => { setBookingId(item.id); setContainerId(''); }} style={[styles.chip, item.id === bookingId && styles.selectedChip]}><Text style={{ color: item.id === bookingId ? '#145540' : '#64748b', fontWeight: '700', fontSize: 12 }}>{item.bookingCode}</Text></TouchableOpacity>)}
      </ScrollView>}
      {booking && <>
        <View style={styles.summary}>
          <View style={ui.row}><Text style={styles.eyebrow}>{bookingTypeLabel(booking.bookingType).toUpperCase()}</Text><TouchableOpacity onPress={() => router.push({ pathname: '/(driver)/booking-detail', params: { id: booking.id } })}><Text style={styles.link}>Chi tiết ↗</Text></TouchableOpacity></View>
          <Text style={styles.bookingCode}>{booking.bookingCode}</Text>
          <Text style={ui.text}>{booking.truckPlate || 'Chưa gán xe'} · {container?.containerNo || 'Chưa có container'}</Text>
          {!booking?.administrativelyCompletedAt && progress?.vehicleDwell && <VehicleDwellStatus key={route?.gateTransactionId} visit={progress.vehicleDwell} />}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: journey.error || feedError ? '#b45309' : '#1d6c56' }} /><Text style={ui.muted}>{journey.error || feedError ? 'Chưa cập nhật' : journey.validating ? 'Đang cập nhật…' : journey.connected ? 'Trực tuyến' : 'Đã cập nhật'}{journey.updatedAt ? ` · ${new Date(journey.updatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : ''}</Text>{journey.validating && <ActivityIndicator size="small" color="#1d6c56" />}</View>
        </View>
        {notice && <View style={styles.note}><Text style={ui.text}>{notice}</Text></View>}
        {!notice && <>
        {booking.containers.length > 1 && <View style={{ gap: 8 }}><Text style={ui.muted}>Container đang theo dõi · {booking.containers.length} container trong booking</Text><ScrollView horizontal contentContainerStyle={{ gap: 8 }}>{booking.containers.map(item => (
          <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityState={{ selected: item.id === container?.id }} disabled={acting} onPress={() => setContainerId(item.id)} style={[styles.chip, item.id === container?.id && styles.selectedChip]}><Text style={ui.text}>{item.containerNo}</Text></TouchableOpacity>
        ))}</ScrollView></View>}
        <View style={ui.row}><Text style={ui.title}>Các chặng hành trình</Text><Text style={ui.muted}>{notice ? 'Chưa bắt đầu' : current === 'completed' ? 'Đã hoàn tất' : `${currentIndex + 1} / ${JOURNEY_STAGES.length}`}</Text></View>
        <ScrollView ref={timeline} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 4 }}>
          {JOURNEY_STAGES.map((item, index) => {
            const status = notice ? 'pending' : journeyStageState(item.id, current);
            const color = status === 'done' ? '#1d6c56' : status === 'active' ? '#a16207' : '#94a3b8';
            return <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityLabel={`${item.title}, ${status === 'done' ? 'hoàn tất' : status === 'active' ? 'đang thực hiện' : 'chưa đến'}`} accessibilityState={{ selected: selected === item.id }} onPress={() => setViewStage(item.id)} style={{ width: 96, alignItems: 'center', gap: 7 }}>
              <View style={{ width: '100%', alignItems: 'center' }}>{index < JOURNEY_STAGES.length - 1 && <View style={{ position: 'absolute', height: 2, left: 48, right: -48, top: 21, backgroundColor: status === 'done' ? '#82b4a2' : '#dce3e9' }} />}<View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: status === 'done' ? '#e7f3ed' : status === 'active' ? '#fef3c7' : '#edf1f5', borderWidth: selected === item.id ? 2 : 1, borderColor: selected === item.id ? color : 'transparent', alignItems: 'center', justifyContent: 'center' }}><Ionicons name={status === 'done' ? 'checkmark' : item.icon as any} size={20} color={color} /></View></View>
              <Text numberOfLines={2} style={{ color: status === 'pending' ? '#64748b' : '#172b3a', fontSize: 11, fontWeight: selected === item.id ? '800' : '600', textAlign: 'center', minHeight: 32 }}>{item.title}</Text>
              <Text style={{ color, fontSize: 9 }}>{status === 'done' ? 'Hoàn tất' : status === 'active' ? 'Đang thực hiện' : 'Sắp tới'}</Text>
            </TouchableOpacity>;
          })}
        </ScrollView>
        <View style={[ui.card, { borderColor: isCurrent && current !== 'completed' ? '#e7cf83' : '#dce5e5' }]}>
          <View style={ui.row}><Text style={[styles.eyebrow, { color: stepState === 'active' ? '#a16207' : '#1d6c56' }]}>{stepState === 'done' ? 'ĐÃ HOÀN TẤT' : stepState === 'active' ? 'ĐANG THỰC HIỆN' : 'CHẶNG SẮP TỚI'}</Text><TouchableOpacity accessibilityLabel={`Chi tiết ${step.title}`} onPress={() => setModal('details')}><Ionicons name="information-circle-outline" size={22} color="#64748b" /></TouchableOpacity></View>
          <Text style={styles.stepTitle}>{step.title}</Text><Text style={ui.text}>{selected === 'completed' && booking?.administrativelyCompletedAt ? 'Chuyến đã được đóng bởi điều độ.' : step.description}</Text>
          {selectedTime && <Text style={ui.muted}>Ghi nhận: {bookingTime(selectedTime)}</Text>}
          {!isCurrent && <TouchableOpacity onPress={() => setViewStage(current)} style={styles.note}><Text style={styles.link}>Chặng hiện tại →</Text></TouchableOpacity>}
          {isCurrent && selected === 'ready' && <DriverArrivalCard booking={booking} disabled={!canCoordinate} />}
          {isCurrent && selected === 'gate_in' && <View style={styles.note}>
            <Text style={ui.text}>Đến GATE-01 với xe {booking.truckPlate}. Chờ hệ thống cổng quét xe, xác minh và ghi nhận check-in. Ứng dụng tự cập nhật sau khi cổng xác nhận.</Text>
            <Text style={ui.muted}>Lệnh có hiệu lực đến {bookingTime(booking.gateEntryOrder?.validUntil)}.</Text>
          </View>}
          {isCurrent && selected === 'to_yard' && <>
            <Text style={ui.text}>{target ? `Đang trên đường tới ${target}. ` : route ? 'Đang chờ phân công điểm giao nhận.' : 'Đã vào cảng. Đang cập nhật lộ trình.'}</Text>
            {route?.navigation?.status === 'available' && route.navigation.distanceMeters!=null && route.navigation.estimatedSeconds!=null && <Text style={ui.muted}>{Math.round(route.navigation.distanceMeters || 0)} m · khoảng {Math.max(1, Math.ceil((route.navigation.estimatedSeconds || 0) / 60))} phút</Text>}
            {progress?.canArrive ? button('Xác nhận đến điểm giao nhận', () => setModal('arrive'), !fresh) : <Text style={ui.muted}>Chờ phân công lộ trình.</Text>}
          </>}
          {isCurrent && selected === 'handover' && <>
            <Text style={ui.text}>Vị trí: {target || route?.navigation?.origin?.label || 'Điểm giao nhận được phân công'}</Text>
          </>}
          {isCurrent && selected === 'gate_out' && <View style={styles.note}><Text style={ui.text}>Bãi đã hoàn tất giao nhận. Di chuyển theo tuyến đến {progress?.exitGateCode || 'cổng ra được phân công'} và chờ cổng quét, kiểm tra và ghi nhận check-out.</Text><Text style={ui.muted}>Chuyến chỉ hoàn thành sau khi hệ thống cổng xác nhận xe đã ra.</Text></View>}
          {actionError && <Text accessibilityRole="alert" style={styles.error}>{actionError}</Text>}
        </View>
        {(journey.error || feedError) && <View accessibilityRole="alert" style={[ui.card, { backgroundColor: '#fff7ed' }]}><Text style={styles.error}>{journey.error || feedError}</Text><Text style={ui.text}>Tạm khóa xác nhận khi chưa cập nhật được hành trình.</Text><TouchableOpacity onPress={() => void refresh()}><Text style={styles.link}>Cập nhật lại</Text></TouchableOpacity></View>}
        <View style={ui.row}><View><Text style={ui.title}>Sơ đồ cảng</Text><Text style={ui.muted}>Vị trí đã xác nhận</Text></View><TouchableOpacity accessibilityLabel="Mở rộng bản đồ" onPress={() => setModal('map')} style={styles.iconButton}><Ionicons name="expand-outline" size={20} color="#172b3a" /></TouchableOpacity></View>
        {map}
        {journey.mapWarning && <View style={styles.note}><Text style={styles.error}>{journey.mapWarning}</Text><TouchableOpacity accessibilityRole="button" onPress={() => void journey.reloadMap()}><Text style={styles.link}>Thử tải lại bản đồ</Text></TouchableOpacity></View>}
        {(current === 'to_yard' || current === 'gate_out') && route?.navigation?.status !== 'available' && route?.navigation?.message && <Text style={ui.muted}>{route.navigation.message}</Text>}
        {isCurrent && (current === 'to_yard' || current === 'gate_out') && route?.navigation?.status === 'available' && !journey.error && <View style={ui.card}><Text style={ui.title}>Hướng dẫn đến {route.navigation.destinationNode?.label}</Text>{route.navigation.directions.map((line, index) => <Text key={`${index}:${line}`} style={ui.text}>{index + 1}. {line}</Text>)}</View>}
        </>}
      </>}
    </ScrollView>}
    <Modal visible={!pagePending && !!modal} transparent animationType="slide" onRequestClose={() => { if (!acting) setModal(null); }}>
      <View style={styles.backdrop}><View accessibilityViewIsModal style={styles.sheet}>
        <View style={ui.row}><Text style={ui.title}>{modal === 'arrive' ? 'Xác nhận đã đến' : modal === 'map' ? 'Sơ đồ cảng hiện tại' : step.title}</Text><TouchableOpacity accessibilityLabel="Đóng chi tiết" disabled={acting} onPress={() => setModal(null)} style={styles.iconButton}><Ionicons name="close" size={24} color="#172b3a" /></TouchableOpacity></View>
        <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 16 }} keyboardShouldPersistTaps="handled">
          {modal === 'map' ? map : modal === 'details' ? <><Text style={ui.text}>{step.description}</Text><Text style={ui.text}>Booking: {booking?.bookingCode}</Text><Text style={ui.text}>Xe: {booking?.truckPlate || 'Chưa gán'}</Text><Text style={ui.text}>Container: {container?.containerNo || 'Chưa gán'}</Text><Text style={ui.text}>Điểm đến hiện tại: {target || 'Chưa có'}</Text><Text style={ui.muted}>Thời điểm hoàn tất chặng: {bookingTime(selectedTime)}</Text></> : modal === 'arrive' ? <><Text style={ui.text}>Xe đã dừng đúng tại {target || route?.navigation?.destinationNode?.label}? </Text>{button('Xác nhận đã đến', () => void execute(), !fresh)}</> : null}
          {actionError && <Text accessibilityRole="alert" style={styles.error}>{actionError}</Text>}
        </ScrollView>
      </View></View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  header: { paddingTop: 54, paddingBottom: 16, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.5, color: '#64748b' },
  heading: { color: '#0f172a', fontSize: 24, fontWeight: '800', marginVertical: 4 },
  summary: { borderRadius: 20, padding: 20, gap: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0', shadowColor: '#0f172a', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 8, elevation: 2 },
  bookingCode: { fontSize: 23, fontWeight: '800', color: '#172b3a' },
  chip: { padding: 12, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  selectedChip: { backgroundColor: '#fff7ed', borderColor: '#fed7aa' },
  link: { color: '#ff682c', fontSize: 12, fontWeight: '700', lineHeight: 20 },
  iconButton: { padding: 10, borderRadius: 12, backgroundColor: '#edf1f5' },
  stepTitle: { fontSize: 22, fontWeight: '800', color: '#172b3a' },
  note: { borderRadius: 12, backgroundColor: '#f8fafb', padding: 12, gap: 8 },
  primary: { backgroundColor: '#ff682c', borderRadius: 14, padding: 16, alignItems: 'center', shadowColor: '#ff682c', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.28, shadowRadius: 10, elevation: 4 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 14, textAlign: 'center' },
  error: { color: '#b45309', fontSize: 13, lineHeight: 21 },
  backdrop: { flex: 1, justifyContent: 'flex-end', padding: 12, backgroundColor: '#0f172a88' },
  sheet: { maxHeight: '88%', width: '100%', maxWidth: 760, alignSelf: 'center', backgroundColor: '#fff', padding: 20, borderRadius: 24, gap: 18 },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 12, padding: 14, color: '#172b3a', minHeight: 92, textAlignVertical: 'top', backgroundColor: '#f8fafb' },
});
