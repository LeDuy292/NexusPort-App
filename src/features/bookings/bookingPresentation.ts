import type { BookingDispatch, DriverBooking } from "./types";

export const ARRIVAL_ACTION_LABEL = "Xác nhận đến cổng và sẵn sàng";
// Matches the dispatch API's 72-hour window. canArrive still controls the action.
const ARRIVAL_WINDOW_MS = 72 * 60 * 60 * 1000;

export const BOOKING_STATUS: Record<string, { label: string; color: string }> = {
  pending: { label: "Chờ duyệt", color: "#a16207" },
  approved: { label: "Đã duyệt", color: "#15803d" },
  ready: { label: "Sẵn sàng vào cổng", color: "#0369a1" },
  checked_in: { label: "Đã vào cổng", color: "#7c3aed" },
  completed: { label: "Xong giao nhận", color: "#15803d" },
  rejected: { label: "Bị từ chối", color: "#b91c1c" },
  canceled: { label: "Đã hủy", color: "#b91c1c" },
  expired: { label: "Hết hạn", color: "#64748b" },
};

export const isApproved = (status: string) => ["approved", "ready"].includes(status.toLowerCase());
// Viewing an approved schedule is distinct from permission to enter the gate.
export const canViewAppointment = (status: string) => ["approved", "ready", "checked_in", "checkedin", "completed"].includes(status.toLowerCase());
export const bookingTypeLabel = (type: string) => type.toLowerCase() === "dropoff" ? "Hạ container" : "Nhận container";

export function bookingTime(value?: string | null) {
  if (!value) return "Chưa có";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Chưa có" : date.toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}
const DISPATCH_LABELS: Record<BookingDispatch["status"], string> = {
  arrived: "Đã đến cổng · chưa sẵn sàng",
  ready: "Đã đến cổng · chờ lệnh vào cảng",
  called: "Lệnh vào cổng đang chờ xác nhận",
  acknowledged: "Đã xác nhận lệnh vào cổng",
  withdrawn: "Đã thu hồi điều phối",
};

export function bookingDispatchLabel(dispatch: BookingDispatch) {
  return dispatch.action === "gate_admitted" ? "Đã cấp lệnh tại cổng" : DISPATCH_LABELS[dispatch.status];
}

export function arrivalBlockNotice(booking: Pick<DriverBooking, "appointmentStart" | "coordination">, serverTime?: string) {
  if (booking.coordination?.canArrive) return null;

  const appointmentStart = Date.parse(booking.appointmentStart);
  if (Number.isNaN(appointmentStart)) {
    return { title: "Chưa có khung giờ hẹn", detail: "Liên hệ điều độ để kiểm tra lịch hẹn vào cảng." };
  }

  const serverNow = Date.parse(serverTime ?? "");
  const opensAt = appointmentStart - ARRIVAL_WINDOW_MS;
  if ((Number.isNaN(serverNow) ? Date.now() : serverNow) < opensAt) {
    return {
      title: "Chưa mở xác nhận đến cổng",
      detail: `Có thể xác nhận từ ${bookingTime(new Date(opensAt).toISOString())}. Giờ hẹn vào cảng ${bookingTime(booking.appointmentStart)}.`,
    };
  }

  return {
    title: "Chưa thể xác nhận đến cổng",
    detail: "Liên hệ điều độ để kiểm tra điều kiện vào cảng của lịch hẹn này.",
  };
}
