import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { getBookingFeed, markBookingNotificationRead } from "./bookingService";
import type { BookingFeed, BookingNotification } from "./types";
import { subscribeDriverRealtime, subscribeYardRealtime } from "../driver/services/realtimeService";

import { getTripSummary, type TripSummary } from '../driver/services/tripService';
import { JourneyCache } from '../driver/journeyCache';
import { preferredJourneyBooking } from '../driver/journeyPresentation';

interface BookingContextValue {
  journeyCache: JourneyCache;
  tripSummary: TripSummary | null;
  tripSummaryError: string | null;
  feed: BookingFeed | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  banner: BookingNotification | null;
  dismissBanner: () => void;
  realtimeConnected: boolean;
}

const BookingContext = createContext<BookingContextValue | null>(null);

export function BookingProvider({ children }: { children: ReactNode }) {
  const [tripSummary, setTripSummary] = useState<TripSummary | null>(null);
  const [tripSummaryError, setTripSummaryError] = useState<string | null>(null);
  const [feed, setFeed] = useState<BookingFeed | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<BookingNotification | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const seen = useRef<Set<string> | null>(null);
  const busy = useRef(false);
  const requested = useRef(false);
  const mounted = useRef(true);
  const journeyCache = useRef(new JourneyCache()).current;
  const summaryBusy = useRef(false);

  const reloadSummary = useCallback(async () => {
    if (summaryBusy.current) return;
    summaryBusy.current = true;
    try {
      const next = await getTripSummary();
      if (mounted.current) { setTripSummary(next); setTripSummaryError(null); }
    } catch {
      if (mounted.current) setTripSummaryError('Chưa cập nhật được thống kê chuyến.');
    } finally { summaryBusy.current = false; }
  }, []);

  const reload = useCallback(async () => {
    if (busy.current) { requested.current = true; return; }
    busy.current = true;
    void reloadSummary();
    try {
      const next = await getBookingFeed();
      if (!mounted.current) return;
      const newest = seen.current && next.notifications.find((item) => !item.isRead && !seen.current!.has(item.id));
      if (newest) setBanner(newest);
      seen.current = new Set(next.notifications.map((item) => item.id));
      setFeed(next);
      setError(null);
      const selected = preferredJourneyBooking(next.bookings);
      const container = selected?.containers[0];
      if (selected && container && !journeyCache.peek(selected.id, container.id)) {
        void journeyCache.load(selected.id, container.id).catch(() => {});
      }
    } catch (err) {
      if (mounted.current) setError(err instanceof Error ? err.message : "Không tải được booking.");
    } finally {
      busy.current = false;
      if (mounted.current) setLoading(false);
      if (requested.current && mounted.current) { requested.current = false; void reload(); }
    }
  }, [journeyCache, reloadSummary]);

  useEffect(() => {
    mounted.current = true;
    void reload();
    const timer = setInterval(() => {
      if (AppState.currentState !== "background") void reload();
    }, 15000);
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    let unsubscribeYard: (() => void) | undefined;
    void subscribeDriverRealtime({
      onConnected: () => { if (!disposed) { setRealtimeConnected(true); void reload(); } },
      onDisconnected: () => { if (!disposed) setRealtimeConnected(false); },
      onConnectionError: () => { if (!disposed) setRealtimeConnected(false); },
      onBookingDispatchUpdated: () => { if (!disposed) void reload(); },
      onTripAssigned: (data) => {
        if (!disposed) {
          setBanner({
            id: `trip-assigned-${Date.now()}`,
            bookingId: data?.bookingId || '',
            tripId: data?.tripId,
            bookingCode: data?.tripCode || data?.orderCode || 'Lệnh mới',
            kind: 'assigned',
            title: 'Lệnh vận chuyển mới',
            message: `Bạn vừa được giao chuyến xe ${data?.tripCode || ''}.`,
            isRead: false,
            createdAt: new Date().toISOString(),
          });
          void reload();
        }
      },
      onTripStatusUpdated: () => {
        if (!disposed) void reload();
      },
    }).then(cleanup => { if (disposed) cleanup(); else unsubscribe = cleanup; })
      .catch(() => { if (!disposed) setRealtimeConnected(false); });
    void subscribeYardRealtime(() => { if (!disposed) void reload(); })
      .then(cleanup => { if (disposed) cleanup(); else unsubscribeYard = cleanup; }).catch(() => {});
    const subscription = AppState.addEventListener("change", (state) => { if (state === "active") void reload(); });
    return () => { disposed = true; mounted.current = false; unsubscribe?.(); unsubscribeYard?.(); clearInterval(timer); subscription.remove(); };
  }, [reload]);

  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), 7000);
    return () => clearTimeout(timer);
  }, [banner]);

  const markRead = async (id: string) => {
    await markBookingNotificationRead(id);
    setFeed((current) => current && ({
      ...current,
      unreadCount: Math.max(0, current.unreadCount - (current.notifications.some((item) => item.id === id && !item.isRead) ? 1 : 0)),
      notifications: current.notifications.map((item) => item.id === id ? { ...item, isRead: true } : item),
    }));
  };

  return <BookingContext.Provider value={{ journeyCache, feed, loading, error, reload, tripSummary, tripSummaryError, markRead, banner, realtimeConnected, dismissBanner: () => setBanner(null) }}>{children}</BookingContext.Provider>;
}

export function useBookings() {
  const value = useContext(BookingContext);
  if (!value) throw new Error("useBookings must be used inside BookingProvider");
  return value;
}
