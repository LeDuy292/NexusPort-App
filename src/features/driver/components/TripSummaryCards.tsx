import { Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import type { TripSummary } from '../services/tripService';

export function TripSummaryCards({ summary, unavailable = false }: { summary: TripSummary | null; unavailable?: boolean }) {
  const cards = [
    { key: 'total' as const, label: 'Tổng chuyến', filter: 'all', color: '#334155' },
    { key: 'unfinished' as const, label: 'Chưa hoàn tất', filter: 'active', color: '#c2410c' },
    { key: 'completed' as const, label: 'Hoàn thành', filter: 'COMPLETED', color: '#15803d' },
    { key: 'cancelled' as const, label: 'Đã hủy', filter: 'CANCELLED', color: '#64748b' },
  ];
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
    {cards.map(card => <TouchableOpacity key={card.key} accessibilityRole="button" accessibilityLabel={`Xem chuyến ${card.label.toLowerCase()}`} onPress={() => router.push({ pathname: '/(driver)/trips', params: { status: card.filter } })} style={{ width: '48%', flexGrow: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0', padding: 16, borderRadius: 16, gap: 4 }}>
      <Text style={{ color: '#64748b', fontSize: 12, fontWeight: '600' }}>{card.label}</Text>
      <Text style={{ color: card.color, fontSize: 28, fontWeight: '800' }}>{summary && !unavailable ? summary[card.key].toLocaleString('vi-VN') : '—'}</Text>
    </TouchableOpacity>)}
  </View>;
}
