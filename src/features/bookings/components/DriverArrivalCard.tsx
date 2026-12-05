import { useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import { useBookings } from "../BookingProvider";
import { confirmPassedGate, updateBookingArrival } from "../bookingService";
import { ARRIVAL_ACTION_LABEL, arrivalBlockNotice, bookingDispatchLabel, bookingTime, isApproved } from "../bookingPresentation";
import type { DriverBooking } from "../types";
import { ui } from "./BookingUI";

export function DriverArrivalCard({ booking, disabled = false }: { booking: DriverBooking; disabled?: boolean }) {
  const { reload, feed, error: feedError } = useBookings();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!isApproved(booking.status)) return null;
  const dispatch = booking.dispatch?.status === "withdrawn" ? null : booking.dispatch;
  const blockedArrival = !dispatch ? arrivalBlockNotice(booking, feed?.serverTime) : null;
  const action = async (name: "arrive" | "ready" | "not-ready" | "acknowledge") => {
    if (busy || disabled || feedError) return;
    setBusy(true); setError(null);
    try { await updateBookingArrival(booking, name); await reload(); }
    catch (err) { setError(err instanceof Error ? err.message : "Không gửi được xác nhận."); await reload(); }
    finally { setBusy(false); }
  };
  const passedGate = async () => {
    if (busy || disabled || feedError) return;
    setBusy(true); setError(null);
    try { await confirmPassedGate(booking); await reload(); }
    catch (err) { setError(err instanceof Error ? err.message : "Không ghi nhận được. Thử lại hoặc báo nhân viên cổng."); await reload(); }
    finally { setBusy(false); }
  };
  const button = (title: string, name: Parameters<typeof action>[0], unavailable = false, secondary = false) =>
    <TouchableOpacity accessibilityRole="button" disabled={busy || disabled || !!feedError || unavailable} onPress={() => void action(name)}
      style={{ padding: 14, borderRadius: 12, backgroundColor: secondary ? "#e2e8f0" : "#c45b22", opacity: busy || disabled || feedError || unavailable ? 0.45 : 1 }}>
      <Text style={{ color: secondary ? "#334155" : "white", textAlign: "center", fontWeight: "700" }}>{title}</Text>
    </TouchableOpacity>;
  return <View style={[ui.card, { borderColor: dispatch?.status === "called" ? "#ed6026" : "#395d47" }]}>
    <Text style={ui.title}>Điều phối vào cảng</Text>
    {dispatch && <Text style={ui.text}>{bookingDispatchLabel(dispatch)}</Text>}
    {dispatch && <Text style={ui.muted}>Đã đến lúc {bookingTime(dispatch.arrivedAt)}{booking.coordination?.isLate ? " · Sau giờ hẹn" : ""}</Text>}
    {booking.dispatch?.status === "withdrawn" && <Text style={{ color: "#a16207" }}>Lịch hẹn hoặc phân công xe đã thay đổi. Kiểm tra thông tin trước khi xác nhận đến cổng.</Text>}
    {dispatch?.message && <Text style={ui.text}>{dispatch.message}</Text>}
    {booking.gateEntryOrder?.status === "active" && <Text style={{ color: "#15803d" }}>Xe {booking.gateEntryOrder.vehiclePlate} qua cổng trước {bookingTime(booking.gateEntryOrder.validUntil)}.</Text>}
    {booking.gateEntryOrder?.status === "expired" && <Text style={{ color: "#a16207" }}>Lệnh vào cổng đã hết hiệu lực. Chờ điều độ cấp lệnh mới.</Text>}
    {dispatch?.holdUntil && booking.coordination?.isHeld && <Text style={{ color: "#a16207" }}>Điều độ yêu cầu chờ đến {bookingTime(dispatch.holdUntil)}.</Text>}
    {!dispatch && <>
      {blockedArrival ? (
        <View accessibilityLiveRegion="polite" style={{ backgroundColor: "#fffbeb", borderColor: "#fde68a", borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 }}>
          <Text style={{ color: "#92400e", fontWeight: "700" }}>{blockedArrival.title}</Text>
          <Text style={[ui.text, { color: "#78350f" }]}>{blockedArrival.detail}</Text>
        </View>
      ) : <Text style={ui.muted}>Xác nhận khi xe đã đến khu vực chờ và sẵn sàng vào cảng.</Text>}
      {button(ARRIVAL_ACTION_LABEL, "arrive", Boolean(blockedArrival))}
    </>}
    {dispatch?.status === "ready" && button("Báo chưa sẵn sàng", "not-ready", false, true)}
    {dispatch?.status === "arrived" && button("Xác nhận sẵn sàng vào cổng", "ready")}
    {booking.gateEntryOrder?.status === "active" && !["checked_in", "completed"].includes(String(booking.status || "").toLowerCase()) &&
      <TouchableOpacity accessibilityRole="button" disabled={busy || disabled || !!feedError} onPress={() => void passedGate()}
        style={{ padding: 14, borderRadius: 12, backgroundColor: "#15803d", opacity: busy || disabled || feedError ? 0.45 : 1 }}>
        <Text style={{ color: "white", textAlign: "center", fontWeight: "700" }}>Xác nhận đã qua cổng vào</Text>
      </TouchableOpacity>}
    {dispatch?.status === "called" && <>
      <Text style={{ color: "#9a3412" }}>Xác nhận lệnh trước {bookingTime(dispatch.callExpiresAt)}.</Text>
      {button("Xác nhận lệnh vào cổng", "acknowledge", !booking.coordination?.canAcknowledge)}
    </>}
    {busy && <ActivityIndicator color="#ff682c" />}
    {error && <Text accessibilityRole="alert" style={{ color: "#b91c1c" }}>{error}</Text>}
  </View>;
}
