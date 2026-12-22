import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { TripSummary } from '../services/tripService';

export function TripSummaryCards({ summary, unavailable = false }: { summary: TripSummary | null; unavailable?: boolean }) {
  const count = (key: keyof TripSummary) => summary && !unavailable ? summary[key].toLocaleString('vi-VN') : '—';
  const open = (status: string) => router.push({ pathname: '/(driver)/trips', params: { status } });
  return <View style={styles.panel}>
    <View style={styles.primary}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Xem tổng chuyến" onPress={() => open('all')} style={styles.total}>
        <Text style={styles.primaryLabel}>Tổng chuyến</Text><Text style={styles.totalValue}>{count('total')}</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Xem chuyến chưa hoàn tất" onPress={() => open('active')} style={styles.active}>
        <View style={styles.activeHeading}><View style={styles.dot} /><Text style={styles.primaryLabel}>Chưa hoàn tất</Text></View>
        <View style={styles.activeValueRow}><Text style={styles.activeValue}>{count('unfinished')}</Text><Ionicons name="arrow-forward" size={18} color="#fdba74" /></View>
      </TouchableOpacity>
    </View>
    <View style={styles.secondary}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Xem chuyến đã hoàn thành" onPress={() => open('COMPLETED')} style={styles.metric}>
        <Ionicons name="checkmark-circle-outline" size={18} color="#15803d" />
        <View style={styles.metricText}><Text style={styles.label}>Đã hoàn thành</Text><Text style={[styles.value, { color: '#15803d' }]}>{count('completed')}</Text></View>
      </TouchableOpacity>
      <View style={styles.divider} />
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Xem chuyến đã hủy" onPress={() => open('CANCELLED')} style={styles.metric}>
        <Ionicons name="close-circle-outline" size={18} color="#64748b" />
        <View style={styles.metricText}><Text style={styles.label}>Đã hủy</Text><Text style={styles.value}>{count('cancelled')}</Text></View>
      </TouchableOpacity>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  panel: { backgroundColor: '#fff', borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: '#e2e8f0' },
  primary: { flexDirection: 'row', alignItems: 'stretch', backgroundColor: '#14283f', padding: 20, gap: 16 },
  total: { flex: 1, gap: 6, justifyContent: 'center' },
  primaryLabel: { color: '#dbe4ee', fontSize: 12, fontWeight: '600', flexShrink: 1 },
  totalValue: { color: '#fff', fontSize: 42, lineHeight: 50, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -1 },
  active: { flex: 1, backgroundColor: '#22374e', borderRadius: 14, padding: 14, gap: 8, justifyContent: 'center' },
  activeHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fb923c' },
  activeValueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  activeValue: { color: '#fdba74', fontSize: 30, fontWeight: '800', fontVariant: ['tabular-nums'], flexShrink: 1 },
  secondary: { flexDirection: 'row', alignItems: 'center', padding: 18, gap: 14 },
  metric: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  metricText: { flex: 1, gap: 4 },
  label: { color: '#64748b', fontSize: 12, fontWeight: '500' },
  value: { color: '#475569', fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  divider: { width: 1, alignSelf: 'stretch', backgroundColor: '#e2e8f0' },
});
