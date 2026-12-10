import { useRelayStats, type RelayStatus } from "@/hooks/useRelayStats";

// One-row strip of relay status pills: a status dot, then the relay host (and
// its software, from 768px up) and its READ/WRITE/GRASP roles as solid joined
// segments, the same shell as pls's RelayBadge.

type Props = {
  urls: readonly string[];
  filter: Record<string, unknown>;
  // Whether this site reads events from these relays (controls READ tag +
  // event count). Default true.
  readable?: boolean;
  // Whether the user can publish from this site (controls the WRITE tag).
  // Default true.
  writable?: boolean;
  // Lay the pills out in a row and move the event count into the tooltip —
  // used by the compact hero, where the stats chips already show the total.
  inline?: boolean;
  className?: string;
};

// Header pill segments: solid tinted blocks joined by a 2px gap that shows the
// card behind them (ndisc's library bar uses the same shell). One bold 12px
// size throughout, so the whole header reads at a glance on a small screen.
// The tints come from the theme: coral and amber on upleb, greys on nfunc.
const SEG = "flex items-center h-[22px] px-2.5 font-sans font-bold text-[12px] leading-none whitespace-nowrap";
const GROUP = "inline-flex shrink-0 gap-[2px] rounded overflow-hidden";

function statusColor(s: RelayStatus): string {
  switch (s) {
    case "live":
      return "bg-emerald-400";
    case "eose":
      return "bg-emerald-400/50";
    case "connecting":
      return "bg-yellow-400 animate-pulse";
    case "error":
      return "bg-red-400";
    default:
      return "bg-muted-foreground/20";
  }
}

function statusLabel(s: RelayStatus): string {
  switch (s) {
    case "live":
      return "live";
    case "eose":
      return "ready";
    case "connecting":
      return "connecting…";
    case "error":
      return "error";
    default:
      return "idle";
  }
}

export default function RelayStats({
  urls,
  filter,
  readable = true,
  writable = true,
  inline = false,
  className = "",
}: Props) {
  const stats = useRelayStats(urls, filter);

  return (
    <div className={`flex ${inline ? "flex-wrap items-center" : "flex-col"} gap-x-3 gap-y-1.5 ${className}`}>
      {urls.map((url) => {
        const s = stats.get(url);
        const status = s?.status ?? "idle";
        const count = s?.eventCount ?? 0;
        const info = s?.info;
        const domain = url.replace(/^wss?:\/\//, "").split("/")[0];
        const grasp = info?.supported_nips?.includes(34);
        const software = info?.software
          ? `${info.software.split("/").pop()}${info.version ? ` v${info.version}` : ""}`
          : "";
        return (
          <div
            key={url}
            title={`${url} — ${statusLabel(status)}${inline && readable ? ` · ${count} events` : ""}${software ? ` · ${software}` : ""}`}
            className="flex items-center gap-2 min-w-0"
          >
            <span
              className={`inline-block w-2.5 h-2.5 rounded-full shrink-0 ${statusColor(status)}`}
              aria-label={statusLabel(status)}
            />
            <span className={GROUP}>
              <span className={`${SEG} bg-primary/20 text-foreground uppercase tracking-wide`}>{domain}</span>
              {software && (
                <span className={`${SEG} hidden md:flex bg-primary/10 text-foreground/75 font-semibold`}>{software}</span>
              )}
            </span>
            {(readable || writable || grasp) && (
              <span className={GROUP}>
                {readable && <span className={`${SEG} bg-primary/20 text-primary`}>READ</span>}
                {writable && <span className={`${SEG} bg-accent/20 text-accent`}>WRITE</span>}
                {grasp && (
                  <span
                    title="GRASP — relay accepts NIP-34 git events"
                    className={`${SEG} bg-accent/30 text-accent tracking-wider`}
                  >
                    GRASP
                  </span>
                )}
                {readable && !inline && (
                  <span className={`${SEG} bg-foreground/10 text-foreground tabular-nums`}>{count}</span>
                )}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
