import type { DriverBooking } from '../bookings/types';
import type { SmartRoute } from './services/smartRouteService';

export type JourneyStage = 'ready' | 'gate_in' | 'to_yard' | 'handover' | 'to_exit' | 'gate_out' | 'completed';
export const JOURNEY_STAGES: { id: JourneyStage; title: string; icon: string; description: string }[] = [
  { id: 'ready', title: 'Đến khu vực chờ', icon: 'checkmark-circle-outline', description: 'Xác nhận đã đến khu vực chờ để điều độ sắp xếp xe vào cảng.' },
  { id: 'gate_in', title: 'Qua cổng vào', icon: 'enter-outline', description: 'Cổng vào đối soát biển số xe và lệnh vào cảng.' },
  { id: 'to_yard', title: 'Đến điểm giao nhận', icon: 'navigate-outline', description: 'Xác nhận khi xe đã dừng đúng điểm giao nhận được chỉ định.' },
  { id: 'handover', title: 'Giao nhận container', icon: 'cube-outline', description: 'Kiểm tra container và xác nhận giao nhận sau khi nhân viên bãi hoàn tất thao tác.' },
  { id: 'gate_out', title: 'Qua cổng ra', icon: 'exit-outline', description: 'Cổng ra đối soát lượt vào cảng và kết quả giao nhận.' },
  { id: 'completed', title: 'Hoàn tất chuyến', icon: 'flag-outline', description: 'Đã xác nhận giao nhận container và ghi nhận xe qua cổng ra.' },
];

export function currentJourneyStage(booking?: DriverBooking | null, route?: SmartRoute | null): JourneyStage {
  const journey = route?.journey;
  // Chỉ coi là hoàn thành khi có cả giờ ra cổng LẪN xác nhận giao/nhận container của bãi.
  // Thiếu xác nhận thì giữ ở chặng giao/nhận hàng để không đánh dấu nhầm "Hoàn tất" mọi chặng.
  if (journey?.gateOutAt || journey?.phase === 'exited') return journey?.containerConfirmedAt ? 'completed' : 'handover';
  if (journey?.phase === 'ready_for_gate_out') return 'gate_out';
  if (journey?.phase === 'at_yard') return 'handover';
  if (journey?.gateInAt || route?.gateTransactionId) return 'to_yard';
  // A consumed permission means entry was persisted even if route loading is
  // temporarily delayed. Never send an inside driver back to readiness actions.
  if (booking?.gateEntryOrder?.status === 'consumed' || ['checked_in', 'checkedin', 'completed'].includes(booking?.status.toLowerCase() || '')) return 'to_yard';
  if (booking?.gateEntryOrder?.status === 'active') return 'gate_in';
  return 'ready';
}

export function stageTimestamp(stage: JourneyStage, booking?: DriverBooking | null, route?: SmartRoute | null): string | null {
  const journey = route?.journey;
  return ({ ready: booking?.dispatch?.readyAt, gate_in: journey?.gateInAt,
    to_yard: journey?.arrivedAt, handover: journey?.containerConfirmedAt,
    to_exit: journey?.gateOutAt, gate_out: journey?.gateOutAt, completed: journey?.gateOutAt })[stage] || null;
}

export function journeyStageState(stage: JourneyStage, current: JourneyStage): 'done' | 'active' | 'pending' {
  const index = JOURNEY_STAGES.findIndex(item => item.id === stage);
  const active = JOURNEY_STAGES.findIndex(item => item.id === current);
  return current === 'completed' || index < active ? 'done' : index === active ? 'active' : 'pending';
}

export function containerProgress(booking: DriverBooking, routes: SmartRoute[]) {
  const confirmed = new Set(routes.filter(route => route.bookingId === booking.id && !!route.journey?.containerConfirmedAt).map(route => route.containerId));
  return { total: booking.containers.length,
    confirmed: booking.containers.filter(container => confirmed.has(container.id)).length,
    next: booking.containers.find(container => !confirmed.has(container.id)) || null };
}

export function bookingJourneyNotice(booking: DriverBooking): string | null {
  const status = booking.status.toLowerCase();
  if (status === 'pending') return 'Lịch hẹn đang chờ duyệt. Các thao tác được mở sau khi lịch hẹn được phê duyệt.';
  if (['canceled', 'cancelled', 'rejected', 'expired'].includes(status)) return 'Lịch hẹn này không còn hiệu lực. Hãy chọn lịch hẹn khác để tiếp tục.';
  return null;
}
