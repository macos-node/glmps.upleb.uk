import { useEffect, useRef, useState } from "react";
import { SimplePool, type Event as NostrEvent } from "nostr-tools";
import { isNewerReplaceable, parseRelease, type Release } from "@/lib/nostr";
import { POOL_MAX_WAIT, trackLoad } from "@/lib/trackLoad";
import { DEFAULT_RELAYS } from "@/config";

export type AddrQuery = {
  pubkey: string;
  kind: number;
  identifier: string;
  relays?: string[];
};

export function useReleaseByAddr(query: AddrQuery | null) {
  const [state, setState] = useState<{
    release: Release | null;
    loading: boolean;
    eose: boolean;
    failed: boolean; // see useReleases.ts
  }>({ release: null, loading: true, eose: false, failed: false });
  const [attempt, setAttempt] = useState(0);
  const loadedFor = useRef<string>();

  useEffect(() => {
    if (!query) {
      setState({ release: null, loading: false, eose: true, failed: false });
      return;
    }

    const pool = new SimplePool();
    // Relays named in the link are asked too, but only ours decide whether the
    // release was found: a link can name a relay that no longer exists.
    const own: string[] = [...DEFAULT_RELAYS];
    const hinted = (query.relays ?? []).filter((r) => !own.includes(r));
    const relays = [...own, ...hinted];
    const targetCoord = `${query.kind}:${query.pubkey}:${query.identifier}`;
    // A retry keeps whatever already arrived.
    if (loadedFor.current !== targetCoord) {
      loadedFor.current = targetCoord;
      setState({ release: null, loading: true, eose: false, failed: false });
    }
    let latest: NostrEvent | undefined;
    const deletedIds = new Set<string>();
    // Newest `a`-tag deletion on targetCoord. NOT a permanent tombstone: the
    // coordinate is reused on every republish, so a deletion only kills events
    // created at or before it (strict NIP-09). See useReleases.ts.
    let addrDeletedAt: number | undefined;

    const apply = () => {
      if (!latest) return;
      const killed =
        deletedIds.has(latest.id) ||
        (addrDeletedAt !== undefined && latest.created_at <= addrDeletedAt);
      setState((s) => ({ ...s, release: killed ? null : parseRelease(latest!) }));
    };

    const load = trackLoad({
      onDone: () =>
        setState((s) => ({ ...s, loading: false, eose: true, failed: false })),
      onFail: () => setState((s) => ({ ...s, loading: false, failed: true })),
      onRetry: () => setAttempt((n) => n + 1),
    });

    const filter = {
      kinds: [query.kind],
      authors: [query.pubkey],
      "#d": [query.identifier],
    };
    const onevent = (ev: NostrEvent) => {
      if (!isNewerReplaceable(latest, ev)) return;
      latest = ev;
      apply();
    };

    const hints = hinted.length
      ? pool.subscribeMany(hinted, filter, { onevent })
      : null;
    const main = pool.subscribeMany(
      own,
      filter,
      {
        onevent,
        oneose: load.oneose,
        onclose: load.onclose,
        maxWait: POOL_MAX_WAIT,
      },
    );

    const deletes = pool.subscribeMany(
      relays,
      { kinds: [5], authors: [query.pubkey] },
      {
        onevent(ev) {
          let touched = false;
          for (const t of ev.tags) {
            if (t[0] === "e" && t[1] && !deletedIds.has(t[1])) {
              deletedIds.add(t[1]);
              touched = true;
            } else if (
              t[0] === "a" &&
              t[1] === targetCoord &&
              (addrDeletedAt === undefined || ev.created_at > addrDeletedAt)
            ) {
              addrDeletedAt = ev.created_at;
              touched = true;
            }
          }
          if (touched) apply();
        },
      },
    );

    return () => {
      load.dispose();
      hints?.close();
      main.close();
      deletes.close();
      pool.close(relays);
    };
  }, [query?.pubkey, query?.kind, query?.identifier, query?.relays?.join(","), attempt]);

  return state;
}
