import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { SmartRoute, YardMap } from "./services/smartRouteService";
import { JourneyCache, type CachedJourney } from "./journeyCache";
import { subscribeYardRealtime } from "./services/realtimeService";
import { getDriverYardMap } from "./services/smartRouteService";

export function useDriverJourney(bookingId?: string, containerId?: string, sharedCache?: JourneyCache, refreshKey?: string) {
  const ownCache = useRef<JourneyCache | null>(null);
  if (!ownCache.current) ownCache.current = sharedCache || new JourneyCache();
  const cache = sharedCache || ownCache.current;
  const [snapshot, setSnapshot] = useState<CachedJourney | null>(null);
  const [validatedKey, setValidatedKey] = useState<string | null>(null);
  const [map, setMap] = useState<YardMap | null>(null);
  const [mapWarning, setMapWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [connected, setConnected] = useState(false);
  const scope = `${bookingId || ""}:${containerId || ""}`;
  const verificationScope = `${scope}:${refreshKey || ''}`;
  const visible = snapshot?.key === scope ? snapshot : cache.peek(bookingId, containerId);
  const current = useRef(scope);
  current.current = scope;
  const mounted = useRef(true);
  const busy = useRef<string | null>(null);
  const requestSequence = useRef(0);
  const requested = useRef(false);
  const mutation = useRef(0);
  const mutating = useRef(false);
  const latest = useRef<() => Promise<void>>(async () => {});
  const mapBusy = useRef(false);

  const reloadMap = useCallback(async () => {
    if (mapBusy.current) return;
    mapBusy.current = true;
    try {
      const result = await getDriverYardMap();
      if (mounted.current) {
        if (result.map) setMap(result.map);
        setMapWarning(result.map ? null : "Chưa tải được sơ đồ bãi đã duyệt.");
      }
    } catch (err) {
      if (mounted.current) setMapWarning(err instanceof Error ? err.message : "Không tải được sơ đồ bãi.");
    } finally {
      mapBusy.current = false;
    }
  }, []);

  const reload = useCallback(async (reuseRecent = false) => {
    if (!bookingId || !containerId) return;
    if (busy.current === scope || mutating.current) {
      requested.current = true;
      return;
    }
    const revision = mutation.current;
    const requestId = ++requestSequence.current;
    busy.current = scope;
    setRefreshing(true);
    try {
      const result = await cache.load(bookingId, containerId, reuseRecent ? 5000 : 0);
      if (
        !mounted.current ||
        requestId !== requestSequence.current ||
        current.current !== scope ||
        revision !== mutation.current
      )
        return;
      if (result.map) setMap(result.map);
      if (!result.error) {
        setSnapshot(result);
        setValidatedKey(verificationScope);
      }
      setError(result.error);
    } catch (err) {
      if (
        mounted.current &&
        requestId === requestSequence.current &&
        current.current === scope &&
        revision === mutation.current
      )
        setError(
          err instanceof Error
            ? err.message
            : "Không cập nhật được hành trình.",
        );
    } finally {
      if (requestId === requestSequence.current) busy.current = null;
      if (mounted.current && requestId === requestSequence.current) {
        setRefreshing(false);
        if (requested.current || current.current !== scope) {
          requested.current = false;
          void latest.current();
        }
      }
    }
  }, [scope, bookingId, containerId, cache, verificationScope]);
  latest.current = reload;

  useEffect(() => {
    mounted.current = true;
    setError(null);
    void reload(!snapshot && !validatedKey);
    return () => {
      mounted.current = false;
    };
  }, [reload]);

  useEffect(() => {
    if (!cache.peek(bookingId, containerId)?.map) void reloadMap();
  }, [reloadMap, cache]);

  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | undefined;
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void latest.current();
    }, 15000);
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") void latest.current();
    });
    void subscribeYardRealtime(
      () => {
        if (!disposed) void latest.current();
      },
      (value) => {
        if (!disposed) setConnected(value);
      },
    )
      .then((fn) => {
        if (disposed) fn();
        else cleanup = fn;
      })
      .catch(() => {
        if (!disposed) setConnected(false);
      });
    return () => {
      disposed = true;
      clearInterval(timer);
      app.remove();
      cleanup?.();
    };
  }, []);

  const mutate = async (operation: () => Promise<SmartRoute>) => {
    if (mutating.current) throw new Error("Đang cập nhật hành trình.");
    mutating.current = true;
    mutation.current++;
    try {
      const route = await operation();
      mutation.current++;
      const confirmed = cache.remember(route);
      if (mounted.current && current.current === scope) {
        setSnapshot(confirmed);
        setValidatedKey(verificationScope);
        if (route.navigation?.map) {
          setMap(route.navigation.map);
          setMapWarning(null);
        }
        setError(null);
      }
      return route;
    } finally {
      mutating.current = false;
      if (mounted.current) void latest.current();
    }
  };

  return {
    route: visible?.route || null,
    routes: visible?.routes || [],
    map: visible?.map || map,
    mapWarning: (visible?.map || map) ? null : mapWarning,
    updatedAt: visible?.at || null,
    loading: !visible,
    validating: validatedKey !== verificationScope || refreshing,
    refreshing,
    error,
    connected,
    reload,
    reloadMap,
    mutate,
  };
}
