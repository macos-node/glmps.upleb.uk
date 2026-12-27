import { useEffect, useMemo, useRef, useState } from "react";

// Minimal per-relay check: connection state and a one-shot NIP-11 info doc.
// Pass a filter with a small limit: it only proves that the relay answers. Opens its own passive WebSocket per
// URL so the badge doesn't depend on (or interfere with) the data-fetch pool
// — same pattern as blst.upleb.uk's GraspBadge probe.

export type RelayStatus = "idle" | "connecting" | "eose" | "error";

export type RelayInfo = {
  name?: string;
  software?: string;
  version?: string;
  supported_nips?: number[];
  limitation?: { restricted_writes?: boolean };
};

export type RelayStat = {
  status: RelayStatus;
  info?: RelayInfo;
};

type Filter = Record<string, unknown>;

const ANSWER_MS = 10_000; // no answer by then counts as down
const RETRY_MS = 15_000; // between checks while down

export function useRelayStats(
  urls: readonly string[],
  filter: Filter,
  // Change this to drop the sockets and test the connection again.
  attempt = 0,
): Map<string, RelayStat> {
  const [stats, setStats] = useState<Map<string, RelayStat>>(() => new Map());
  const filterKey = useMemo(() => JSON.stringify(filter), [filter]);
  const urlsKey = useMemo(() => urls.join("|"), [urls]);
  const statsRef = useRef<Map<string, RelayStat>>(new Map());

  useEffect(() => {
    const next = new Map<string, RelayStat>();
    // Keep a known info doc, so a repeat test doesn't blank the details.
    for (const u of urls)
      next.set(u, {
        status: "idle",
        info: statsRef.current.get(u)?.info,
      });
    statsRef.current = next;
    setStats(new Map(next));

    const abort = new AbortController();
    // Closing a socket fires its onclose later, after the next run has started;
    // a replaced run must not write over the new one's state.
    let disposed = false;
    const parsedFilter = JSON.parse(filterKey) as Filter;

    const patch = (url: string, p: Partial<RelayStat>) => {
      if (disposed) return;
      const cur = statsRef.current.get(url) ?? {
        status: "idle" as RelayStatus,
      };
      const merged = { ...cur, ...p };
      statsRef.current.set(url, merged);
      setStats(new Map(statsRef.current));
    };

    // One open check per relay, and the timer for its next step.
    const sockets = new Map<string, WebSocket>();
    const timers = new Map<string, ReturnType<typeof setTimeout>>();

    const drop = (url: string) => {
      clearTimeout(timers.get(url));
      const ws = sockets.get(url);
      sockets.delete(url); // first, so its onclose is ignored
      ws?.close();
    };
    const fail = (url: string) => {
      if (disposed) return;
      drop(url);
      patch(url, { status: "error" });
      timers.set(url, setTimeout(() => connect(url), RETRY_MS));
    };

    // One small request; its EOSE is the proof that the relay answers. The
    // socket then stays open, so a relay that goes away is noticed.
    const connect = (url: string) => {
      if (disposed) return;
      drop(url);
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        fail(url);
        return;
      }
      sockets.set(url, ws);
      // A silent re-check keeps the last known state until it has a result.
      if (statsRef.current.get(url)?.status === "idle")
        patch(url, { status: "connecting" });
      timers.set(url, setTimeout(() => fail(url), ANSWER_MS));

      const subId = `stats-${Math.random().toString(36).slice(2, 10)}`;
      const openedAt = Date.now();
      let answered = false;

      ws.onopen = () => ws.send(JSON.stringify(["REQ", subId, parsedFilter]));
      ws.onmessage = (e) => {
        if (sockets.get(url) !== ws) return;
        try {
          const msg = JSON.parse(e.data);
          if (!Array.isArray(msg)) return;
          if (msg[0] === "EOSE" && msg[1] === subId) {
            answered = true;
            clearTimeout(timers.get(url));
            patch(url, { status: "eose" });
          }
        } catch {
          /* ignore */
        }
      };
      // An error is always followed by a close, so onclose covers both.
      ws.onclose = () => {
        if (sockets.get(url) !== ws) return; // replaced or dropped
        if (!answered) return fail(url);
        // It answered, then hung up. Some relays do that by design, so check
        // again before calling it down: soon if the connection had lasted.
        const lasted = Date.now() - openedAt > RETRY_MS;
        timers.set(url, setTimeout(() => connect(url), lasted ? 1000 : RETRY_MS));
      };
    };

    for (const url of urls) {
      // NIP-11 info doc (HTTP). Fire-and-forget; failures are non-fatal.
      const httpUrl = url.replace(/^wss:\/\//, "https://").replace(/^ws:\/\//, "http://");
      fetch(httpUrl, {
        headers: { Accept: "application/nostr+json" },
        signal: abort.signal,
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: RelayInfo | null) => {
          if (!j) return;
          patch(url, { info: j });
        })
        .catch(() => {});

      connect(url);
    }

    // No network at all: say so now, and check again the moment it is back.
    const onOffline = () => urls.forEach(fail);
    const onOnline = () => urls.forEach(connect);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);

    return () => {
      disposed = true;
      abort.abort();
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      urls.forEach(drop);
    };
  }, [urlsKey, filterKey, attempt]);

  return stats;
}
