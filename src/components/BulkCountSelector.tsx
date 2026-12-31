import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, Lock, Layers } from "lucide-react";
import { getBulkLinkStatusFn } from "@/lib/bulk-links.server";

const BULK_COUNTS = [1, 5, 6, 7, 8, 9, 10] as const;

export function BulkCountSelector({
  value,
  onChange,
  compact = false,
}: {
  value: number;
  onChange: (count: number) => void;
  compact?: boolean;
}) {
  const statusFn = useServerFn(getBulkLinkStatusFn);
  const { data } = useQuery({
    queryKey: ["bulk-link-status"],
    queryFn: () => statusFn(),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  if (!data) return null;

  if (!data.bulkApproved) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-600 dark:text-amber-300">
        <span className="flex items-center gap-1.5 font-medium">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          {data.isPremium
            ? "Bulk Create (5–10 links + .txt): Waiting for Admin approval"
            : "Bulk Create (5–10 links + .txt): Premium + Admin approval required"}
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-1.5 rounded-xl border border-indigo-500/25 bg-indigo-500/5 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
          <Layers className="h-3.5 w-3.5 text-indigo-500" />
          Bulk Link Count
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-indigo-500">
          <Download className="h-3 w-3" />
          {value > 1 ? `Auto-downloads .txt (${value} links)` : "Single (1 link)"}
        </span>
      </div>
      <div className={`grid ${compact ? "grid-cols-7" : "grid-cols-7"} gap-1`}>
        {BULK_COUNTS.map((n) => {
          const active = value === n;
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(n)}
              className={`h-7 rounded-lg text-xs font-bold transition ${
                active
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-background/80 text-muted-foreground border border-border/70 hover:border-indigo-500/50 hover:text-foreground"
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}
