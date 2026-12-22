import { useState } from 'react';
import { Modal, RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../../src/features/auth/AuthProvider';
import { useBookings } from '../../src/features/bookings/BookingProvider';
import { BookingCard, BookingFeedState, ui } from '../../src/features/bookings/components/BookingUI';
import { isApproved } from '../../src/features/bookings/bookingPresentation';
import { TripSummaryCards } from '../../src/features/driver/components/TripSummaryCards';

const ACTIONS = [
  { label: 'Chuyến vận chuyển', icon: 'truck-fast-outline', route: '/(driver)/trips' },
  { label: 'Hành trình', icon: 'map-marker-path', route: '/(driver)/yard-navigation' },
  { label: 'Lịch hẹn', icon: 'clipboard-list-outline', route: '/(driver)/bookings' },
  { label: 'Lịch cảng', icon: 'calendar-clock', route: '/(driver)/appointments' },
  { label: 'Báo sự cố', icon: 'alert-circle-outline', route: '/(driver)/incident' },
  { label: 'Tài khoản', icon: 'card-account-details-outline', route: '/(driver)/account' },
] as const;

export default function DriverHome() {
  const { user, signOut } = useAuth();
  const { feed, loading, reload, tripSummary, tripSummaryError } = useBookings();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const bookings = feed?.bookings || [];
  const next = bookings.filter(b => isApproved(b.status) && Date.parse(b.appointmentEnd) >= Date.now())
    .sort((a, b) => Date.parse(a.appointmentStart) - Date.parse(b.appointmentStart))[0];
  const logout = async () => {
    if (signingOut) return;
    setSigningOut(true); setLogoutError('');
    try { await signOut(); } catch { setLogoutError('Không thể đăng xuất. Thử lại.'); }
    finally { setSigningOut(false); }
  };
  return <View style={ui.page}>
    <View style={{ paddingTop: 54, paddingHorizontal: 20, paddingBottom: 20, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', gap: 16 }}>
      <View style={ui.row}>
        <View style={{ flex: 1 }}><Text style={{ fontSize: 23, fontWeight: '800', color: '#0f172a' }}>NexusPort<Text style={{ color: '#ff682c' }}>.</Text></Text><Text style={ui.muted}>Tài xế</Text></View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Thông báo" onPress={() => router.push('/(driver)/notifications')} style={{ padding: 10, backgroundColor: '#f8fafc', borderRadius: 12 }}>
          <Ionicons name="notifications-outline" size={23} color="#334155" />
          {!!feed?.unreadCount && <View style={{ position: 'absolute', right: 0, top: 0, backgroundColor: '#ff682c', borderRadius: 9, minWidth: 18, paddingHorizontal: 4 }}><Text style={{ color: '#fff', fontSize: 10, textAlign: 'center', fontWeight: '700' }}>{feed.unreadCount > 99 ? '99+' : feed.unreadCount}</Text></View>}
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Đăng xuất" onPress={() => setConfirmLogout(true)} style={{ padding: 10 }}><Ionicons name="log-out-outline" size={23} color="#64748b" /></TouchableOpacity>
      </View>
      <View><Text style={{ color: '#0f172a', fontSize: 19, fontWeight: '700' }}>{feed?.profile?.fullName || user?.fullName || user?.username}</Text><Text numberOfLines={1} style={ui.muted}>{feed?.profile?.carrierName || 'Tài xế vận tải'}</Text></View>
    </View>
    <ScrollView contentContainerStyle={ui.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} tintColor="#ff682c" />}>
      <BookingFeedState />
      <View style={ui.row}><Text style={ui.title}>Chuyến được giao</Text><Text style={ui.muted}>Toàn bộ</Text></View>
      <TripSummaryCards summary={tripSummary} unavailable={!!tripSummaryError} />
      {tripSummaryError && <TouchableOpacity onPress={() => void reload()} accessibilityRole="button"><Text style={{ color: '#b45309', fontSize: 12 }}>Chưa tải được thống kê · Thử lại</Text></TouchableOpacity>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {ACTIONS.map(action => <TouchableOpacity key={action.route} accessibilityRole="button" onPress={() => router.push(action.route as any)} style={{ width: '48%', flexGrow: 1, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#fff', padding: 16, borderRadius: 16, gap: 12 }}>
          <MaterialCommunityIcons name={action.icon} size={25} color="#ed6026" /><Text style={{ color: '#0f172a', fontSize: 13, fontWeight: '700' }}>{action.label}</Text>
        </TouchableOpacity>)}
      </View>
      {next && <View style={{ gap: 10 }}><Text style={ui.title}>Lịch hẹn tiếp theo</Text><BookingCard booking={next} /></View>}
      <View style={ui.row}><Text style={ui.title}>Lịch hẹn gần đây</Text><TouchableOpacity onPress={() => router.push('/(driver)/bookings')}><Text style={{ color: '#ed6026', fontWeight: '700', fontSize: 12 }}>Xem tất cả</Text></TouchableOpacity></View>
      {bookings.slice(0, 3).map(b => <BookingCard key={b.id} booking={b} />)}
      {feed && !bookings.length && <View style={ui.card}><Text style={ui.muted}>Chưa có lịch hẹn được giao.</Text></View>}
    </ScrollView>
    <Modal visible={confirmLogout} transparent animationType="fade" onRequestClose={() => { if (!signingOut) setConfirmLogout(false); }}>
      <View style={{ flex: 1, backgroundColor: '#0f172a88', justifyContent: 'center', padding: 24 }}><View style={[ui.card, { gap: 18 }]}>
        <Text style={ui.title}>Đăng xuất tài khoản?</Text>
        {!!logoutError && <Text accessibilityRole="alert" style={{ color: '#b91c1c' }}>{logoutError}</Text>}
        <View style={ui.row}><TouchableOpacity disabled={signingOut} onPress={() => setConfirmLogout(false)} style={[ui.btnSecondary, { flex: 1 }]}><Text style={ui.btnSecondaryText}>Quay lại</Text></TouchableOpacity><TouchableOpacity disabled={signingOut} onPress={() => void logout()} style={[ui.btnPrimary, { flex: 1 }]}><Text style={ui.btnPrimaryText}>{signingOut ? 'Đang thoát…' : 'Đăng xuất'}</Text></TouchableOpacity></View>
      </View></View>
    </Modal>
  </View>;
}
