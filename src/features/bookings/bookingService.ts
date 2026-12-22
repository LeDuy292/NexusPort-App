import { apiRequest } from "../../lib/apiClient";
import type { BookingFeed, DriverBooking } from "./types";
import { isApproved } from "./bookingPresentation";

function requireApprovedBooking(booking: DriverBooking) {
  if (!isApproved(booking.status)) throw new Error('Booking chưa được duyệt. Chưa thể bắt đầu hành trình hoặc xác nhận đến cổng.');
}

export async function getBookingFeed() {
  const response = await apiRequest<{ data: BookingFeed }>("/api/driver-bookings/feed");
  return response.data;
}

export async function getBooking(id: string) {
  const response = await apiRequest<{ data: { booking: DriverBooking } }>(`/api/driver-bookings/${encodeURIComponent(id)}`);
  return response.data.booking;
}

export async function markBookingNotificationRead(id: string) {
  await apiRequest(`/api/driver-bookings/notifications/${encodeURIComponent(id)}/read`, { method: "POST" });
}

// Tài xế tự xác nhận đã qua cổng vào (khi cổng chưa tự ghi nhận)
export async function confirmPassedGate(booking: DriverBooking) {
  requireApprovedBooking(booking);
  await apiRequest<{ data: unknown }>("/api/driver-bookings/" + encodeURIComponent(booking.id) + "/passed-gate", { method: "POST", body: JSON.stringify({}) });
}

export async function updateBookingArrival(booking: DriverBooking, action: "arrive" | "ready" | "not-ready" | "acknowledge") {
  requireApprovedBooking(booking);
  const response = await apiRequest<{ data: { booking: DriverBooking } }>(
    "/api/booking-dispatch/" + encodeURIComponent(booking.id) + "/" + action,
    { method: "POST", body: JSON.stringify({ expectedVersion: booking.dispatch?.version || 0 }) },
  );
  return response.data.booking;
}
