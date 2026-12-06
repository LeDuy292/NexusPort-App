import type { SmartRoute } from "../services/smartRouteService";

export function resolveYardRoute(
  navigation: SmartRoute["navigation"] | null | undefined,
  target: SmartRoute["target"],
): SmartRoute["navigation"] | null | undefined;
