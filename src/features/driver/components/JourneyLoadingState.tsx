import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export function JourneyLoadingState({ error, onRetry }: { error?: string | null; onRetry: () => void }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, [error]);
  return <View style={styles.page} accessibilityRole={error ? 'alert' : 'progressbar'} accessibilityLabel={error ? 'Chưa tải được hành trình' : 'Đang tải hành trình'}>
    <View style={styles.icon}><Ionicons name={error ? 'cloud-offline-outline' : 'navigate-outline'} size={34} color="#f47735" /></View>
    <Text style={styles.title}>{error ? 'Chưa tải được hành trình' : 'Đang tải hành trình'}</Text>
    <Text style={styles.description}>{error || (slow ? 'Kết nối đang chậm. Bạn có thể thử tải lại.' : 'Đang lấy tiến độ mới nhất của chuyến xe…')}</Text>
    {!error && <ActivityIndicator size="large" color="#f47735" style={styles.spinner} />}
    {(error || slow) && <TouchableOpacity accessibilityRole="button" onPress={onRetry} style={styles.retry}><Text style={styles.retryText}>Thử tải lại</Text></TouchableOpacity>}
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32, paddingBottom: 72, backgroundColor: '#f8fafc' },
  icon: { width: 84, height: 84, borderRadius: 28, backgroundColor: '#fff0e7', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  title: { fontSize: 21, fontWeight: '800', color: '#172b3a', textAlign: 'center' },
  description: { fontSize: 14, lineHeight: 22, color: '#64748b', textAlign: 'center', marginTop: 10, maxWidth: 300 },
  spinner: { marginTop: 28 },
  retry: { paddingHorizontal: 24, paddingVertical: 14, backgroundColor: '#fff0e7', borderRadius: 14, marginTop: 24 },
  retryText: { color: '#c45118', fontWeight: '700', fontSize: 14 },
});
