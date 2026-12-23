import type { DriverBooking } from '../bookings/types';
import type { SmartRoute } from './services/smartRouteService';

export type JourneyStage = 'ready' | 'gate_in' | 'to_yard' | 'handover' | 'gate_out' | 'completed';

export function preferredJourneyBooking(bookings: DriverBooking[]): DriverBooking | undefined {
  return bookings.find(item => ['checked_in', 'checkedin'].includes(item.status.toLowerCase()))
    || bookings.find(item => ['approved', 'ready'].includes(item.status.toLowerCase())) || bookings[0];
}
export const JOURNEY_STAGES: { id: JourneyStage; title: string; icon: string; description: string }[] = [
  { id: 'ready', title: 'Sẵn sàng', icon: 'checkmark-circle-outline', description: 'Xác nhận sẵn sàng tại khu chờ.' },
  { id: 'gate_in', title: 'Cổng vào', icon: 'enter-outline', description: 'Chờ xác nhận qua cổng vào.' },
  { id: 'to_yard', title: 'Đến điểm nhận', icon: 'navigate-outline', description: 'Di chuyển đến điểm giao nhận được phân công.' },
  { id: 'handover', title: 'Giao / nhận hàng', icon: 'cube-outline', description: 'Chờ bãi hoàn tất giao nhận container.' },
  { id: 'gate_out', title: 'Qua cổng ra', icon: 'exit-outline', description: 'Chờ xác nhận qua cổng ra.' },
  { id: 'completed', title: 'Hoàn thành', icon: 'flag-outline', description: 'Chuyến đã hoàn thành.' },
];

export function currentJourneyStage(booking?: DriverBooking | null, route?: SmartRoute | null): JourneyStage {
  if (booking?.administrativelyCompletedAt) return 'completed';
  const journey = route?.journey;
  // Hoàn thành khi cổng ghi nhận xe ra: booking tự hoàn tất lúc này, tài xế không phải xác nhận thêm.
  if (journey?.gateOutAt || journey?.phase === 'exited') return 'completed';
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
  if (stage === 'completed' && booking?.administrativelyCompletedAt) return booking.administrativelyCompletedAt;
  const journey = route?.journey;
  return ({ ready: booking?.dispatch?.readyAt, gate_in: journey?.gateInAt,
    to_yard: journey?.arrivedAt, handover: undefined,
    gate_out: journey?.gateOutAt, completed: journey?.gateOutAt })[stage] || null;
}

export function journeyStageState(stage: JourneyStage, current: JourneyStage): 'done' | 'active' | 'pending' {
  const index = JOURNEY_STAGES.findIndex(item => item.id === stage);
  const active = JOURNEY_STAGES.findIndex(item => item.id === current);
  return current === 'completed' || index < active ? 'done' : index === active ? 'active' : 'pending';
}

export function bookingJourneyNotice(booking: DriverBooking): string | null {
  const status = booking.status.toLowerCase();
  if (status === 'pending') return 'Booking đang chờ duyệt. Chưa thể bắt đầu hành trình hoặc xác nhận đến cổng.';
  if (['canceled', 'cancelled', 'rejected', 'expired'].includes(status)) return 'Lịch hẹn không còn hiệu lực.';
  return null;
}
