import { useMemo, type ReactNode } from "react";
import type { Release } from "@/lib/nostr";

// ndisc's own icons for the three counts (lucide's Library, Users and Tag,
// ISC licence), drawn inline as the rest of glmps's icons are.
const ICON_PATHS: Record<"releases" | "artists" | "labels", ReactNode> = {
  releases: (
    <>
      <path d="m16 6 4 14" />
      <path d="M12 6v14" />
      <path d="M8 8v12" />
      <path d="M4 4v16" />
    </>
  ),
  artists: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  labels: (
    <>
      <path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" />
      <circle cx="7.5" cy="7.5" r=".5" fill="currentColor" />
    </>
  ),
};

type Props = {
  releases: Release[];
  className?: string;
  // When true, skip the rounded-lg/border/bg outer card styling so the stats
  // can be embedded cleanly inside an outer container (e.g. the hero card).
  bare?: boolean;
  // One row of compact chips — "2026 releases" — for the compact hero.
  inline?: boolean;
};

export default function StatsSummary({
  releases,
  className = "",
  bare = false,
  inline = false,
}: Props) {
  const stats = useMemo(
    () => ({
      artists: new Set(releases.map((r) => r.artist).filter(Boolean)).size,
      total: releases.length,
      labels: new Set(releases.map((r) => r.label).filter(Boolean)).size,
    }),
    [releases],
  );

  if (inline) {
    // The compact hero: a large bold number and ndisc's icon for each count.
    // The word moves to the tooltip and the accessible name.
    // A step smaller from 640 to 1023px, so a portrait iPad keeps one row.
    const chips = [
      { key: "releases" as const, n: stats.total, one: "release", many: "releases", cls: "text-primary" },
      { key: "artists" as const, n: stats.artists, one: "artist", many: "artists", cls: "text-accent" },
      { key: "labels" as const, n: stats.labels, one: "label", many: "labels", cls: "text-foreground" },
    ];
    return (
      <div className={`flex flex-wrap items-center gap-x-4 sm:gap-x-3 lg:gap-x-4 gap-y-1.5 ${className}`}>
        {chips.map((c) => {
          const name = `${c.n.toLocaleString()} ${c.n === 1 ? c.one : c.many}`;
          return (
            <span
              key={c.key}
              title={name}
              aria-label={name}
              className={`inline-flex items-center gap-1.5 font-sans font-bold tracking-tight tabular-nums text-[24px] sm:text-[20px] lg:text-[24px] leading-none ${c.cls}`}
            >
              {c.n.toLocaleString()}
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="w-5 h-5 sm:w-[18px] sm:h-[18px] lg:w-5 lg:h-5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.25}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {ICON_PATHS[c.key]}
              </svg>
            </span>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={`${bare ? "font-mono" : "rounded-lg border border-border/60 bg-card/30 p-3 font-mono"} ${className}`}
    >
      <div className="flex flex-col gap-1.5 text-[11px]">
        <Row
          label={stats.total === 1 ? "release" : "releases"}
          n={stats.total}
          valueClass="text-primary"
        />
        <Row
          label={stats.artists === 1 ? "artist" : "artists"}
          n={stats.artists}
          valueClass="text-accent"
        />
        <Row
          label={stats.labels === 1 ? "label" : "labels"}
          n={stats.labels}
          valueClass="text-foreground"
        />
      </div>
    </div>
  );
}

function Row({
  label,
  n,
  valueClass,
  title,
}: {
  label: string;
  n: number;
  valueClass?: string;
  title?: string;
}) {
  // Row chrome (border, padding, gap) mirrors RelayStats so the two columns
  // read as a parallel data band. The value stays visually prominent at 18px,
  // but `leading-none` keeps line-height tight so the row doesn't tower over
  // the 11px-bodied relay row beside it — heights end up roughly matched.
  return (
    <div
      className="flex items-center gap-2 text-[11px] px-2 py-1 border border-border/60 rounded bg-card/40"
      title={title}
    >
      <span className="font-mono text-foreground/70 flex-1 truncate">
        {label}
      </span>
      <span
        className={`font-sans tabular-nums font-bold tracking-tight text-[18px] leading-none shrink-0 ${
          valueClass ?? "text-primary"
        }`}
      >
        {n}
      </span>
    </div>
  );
}
