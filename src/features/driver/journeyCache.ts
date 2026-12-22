import { loadJourneySnapshot } from "./journeySnapshot";
import type { SmartRoute } from "./services/smartRouteService";

type JourneyResult = Awaited<ReturnType<typeof loadJourneySnapshot>>;
export type CachedJourney = JourneyResult & { key: string; at: string };
type Entry = { value?: CachedJourney; pending?: Promise<CachedJourney>; revision: number };

/** Owned by the signed-in Driver layout; never persisted across sessions. */
export class JourneyCache {
  private entries = new Map<string, Entry>();
  constructor(private readonly now = () => Date.now()) {}

  peek(bookingId?: string, containerId?: string): CachedJourney | null {
    const value = this.entries.get(`${bookingId}:${containerId}`)?.value;
    return value && this.now() - Date.parse(value.at) < 120000 ? value : null;
  }

  private entry(key: string): Entry {
    let entry = this.entries.get(key);
    if (!entry) {
      // Keep only a small working set; requests already running retain their own entry.
      if (this.entries.size >= 12) this.entries.delete(this.entries.keys().next().value!);
      entry = { revision: 0 };
      this.entries.set(key, entry);
    }
    return entry;
  }

  load(bookingId: string, containerId: string, reuseForMs = 0): Promise<CachedJourney> {
    const key = `${bookingId}:${containerId}`;
    const entry = this.entry(key);
    if (entry.pending) return entry.pending;
    if (entry.value && this.now() - Date.parse(entry.value.at) < reuseForMs) return Promise.resolve(entry.value);
    const revision = entry.revision;
    entry.pending = loadJourneySnapshot(bookingId, containerId).then(result => {
      // A prefetch/poll started before a successful arrival must not undo it.
      if (entry.revision !== revision && entry.value) return entry.value;
      const value = { ...result, key, at: new Date(this.now()).toISOString() };
      if (!result.error) entry.value = value;
      return value;
    }).finally(() => { entry.pending = undefined; });
    return entry.pending;
  }

  remember(route: SmartRoute): CachedJourney {
    const key = `${route.bookingId}:${route.containerId}`;
    const entry = this.entry(key);
    entry.revision++;
    return entry.value = {
      key, at: new Date(this.now()).toISOString(), route, routes: [route],
      map: route.navigation?.map || null, error: null,
    };
  }
}
