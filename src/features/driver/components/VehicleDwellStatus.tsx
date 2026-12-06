import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { ui } from '../../bookings/components/BookingUI';
import type { SmartRoute } from '../services/smartRouteService';

type VehicleDwell = NonNullable<NonNullable<SmartRoute['journey']>['vehicleDwell']>;

export function VehicleDwellStatus({ visit }: { visit: VehicleDwell }) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (visit.exitedAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [visit.exitedAt]);

  const remainingMs = Date.parse(visit.deadlineAt) - now;
  const over = remainingMs < 0;
  const seconds = over ? Math.floor(-remainingMs / 1000) : Math.ceil(remainingMs / 1000);
  const duration = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const color = over ? '#b91c1c' : remainingMs <= 15 * 60_000 ? '#92400e' : '#145540';
  const fee = (visit.feeVnd ?? 0).toLocaleString('vi-VN') + ' ₫';

  return <View style={[ui.row, { marginTop: 6 }]}>
    <Text style={ui.muted}>{visit.exitedAt ? 'Phí quá giờ' : over ? 'Quá định mức' : 'Thời gian còn lại'}</Text>
    <Text style={[ui.text, { fontWeight: '700', color: visit.exitedAt ? '#172b3a' : color }]}>
      {visit.exitedAt ? fee : duration}
    </Text>
  </View>;
}
