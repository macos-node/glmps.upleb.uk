import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useKeepOnScreen } from "@/hooks/useKeepOnScreen";
import { usePopover } from "@/hooks/usePopover";
import {
  useRelayStats,
  type RelayStat,
  type RelayStatus,
} from "@/hooks/useRelayStats";

// One chip per relay: the host, on a background that shows whether the relay
// answers. Tapping it opens the rest — status, event kind, read, write — in
// plain text, with a button that runs the connection test again.

type Props = {
  urls: readonly string[];
  // The event kind this site reads, and whose events they are.
  kind: number;
  author: string;
};

// Green once the relay has answered, yellow while connecting, red when it
// can't be reached.
function statusChip(s: RelayStatus): string {
  switch (s) {
    case "live":
    case "eose":
      return "bg-emerald-500/40";
    case "connecting":
      return "bg-yellow-500/40 animate-pulse";
    case "error":
      return "bg-red-500/50";
    default:
      return "bg-muted-foreground/20";
  }
}

function statusLabel(s: RelayStatus): string {
  switch (s) {
    case "live":
    case "eose":
      return "online";
    case "connecting":
      return "connecting…";
    case "error":
      return "can't be reached";
    default:
      return "not connected";
  }
}

export default function RelayStats({ urls, kind, author }: Props) {
  const [attempt, setAttempt] = useState(0);
  const stats = useRelayStats(urls, { kinds: [kind], authors: [author] }, attempt);

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      {urls.map((url) => (
        <RelayChip
          key={url}
          url={url}
          kind={kind}
          stat={stats.get(url)}
          onTest={() => setAttempt((n) => n + 1)}
        />
      ))}
    </div>
  );
}

function RelayChip({
  url,
  kind,
  stat,
  onTest,
}: {
  url: string;
  kind: number;
  stat?: RelayStat;
  onTest: () => void;
}) {
  const { open, toggle, ref } = usePopover<HTMLDivElement>();
  const panelRef = useKeepOnScreen<HTMLDivElement>(open, stat);
  const status = stat?.status ?? "idle";
  const info = stat?.info;
  const domain = url.replace(/^wss?:\/\//, "").split("/")[0];
  const software = info?.software
    ? `${info.software.split("/").pop()}${info.version ? ` ${info.version}` : ""}`
    : "";

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={`${domain}: ${statusLabel(status)}. Tap for details`}
        className={cn(
          "flex items-center gap-1.5 h-[22px] px-2.5 rounded font-sans font-bold text-[12px] leading-none uppercase tracking-wide whitespace-nowrap text-foreground transition-colors",
          statusChip(status),
        )}
      >
        {domain}
        <span className="sr-only">{statusLabel(status)}</span>
        <svg
          className={cn(
            "h-3 w-3 shrink-0 opacity-60 transition-transform",
            open && "rotate-180",
          )}
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          aria-hidden="true"
        >
          <path d="M3 5l3 3 3-3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={`${domain} details`}
          className="absolute z-30 mt-1 left-0 w-[17rem] max-w-[calc(100vw-2rem)] rounded-md border border-border bg-card shadow-lg p-3 font-mono text-[12px]"
        >
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <Detail label="status">{statusLabel(status)}</Detail>
            <Detail label="kind">{kind}</Detail>
            <Detail label="read">
              yes · {(stat?.eventCount ?? 0).toLocaleString()} events
            </Detail>
            <Detail label="write">
              {info?.limitation?.restricted_writes
                ? "approved keys only"
                : "with a Nostr login"}
            </Detail>
            {software && <Detail label="runs">{software}</Detail>}
          </dl>
          <button
            type="button"
            onClick={onTest}
            disabled={status === "connecting"}
            className="mt-3 w-full px-2 py-1 border border-border rounded text-[11px] text-primary hover:border-primary/50 disabled:opacity-50 transition-colors"
          >
            {status === "connecting" ? "testing…" : "test again"}
          </button>
        </div>
      )}
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-foreground min-w-0 break-words">{children}</dd>
    </>
  );
}
