import { ApiError } from "../../lib/apiClient";
import { getSmartRoute, type SmartRoute, type YardMap } from "./services/smartRouteService";

/** Load only the selected visit. The overview map loads independently in the hook. */
export async function loadJourneySnapshot(
  bookingId?: string,
  containerId?: string,
): Promise<{
  route: SmartRoute | null;
  routes: SmartRoute[];
  map: YardMap | null;
  error: string | null;
}> {
  const empty = { route: null, routes: [], map: null, error: null };
  if (!bookingId || !containerId) return empty;
  try {
    const route = await getSmartRoute(containerId, bookingId);
    return { route, routes: [route], map: route.navigation?.map || null, error: null };
  } catch (error) {
    // A pre-entry booking has no gate visit yet. Infrastructure 404s must remain errors.
    if (error instanceof ApiError && error.code === "DRIVER_ROUTE_NOT_FOUND") return empty;
    return { ...empty, error: error instanceof Error ? error.message : "Không cập nhật được hành trình." };
  }
}
