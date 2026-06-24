import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getTokenStats } from "@/lib/token-stats.functions";
import { Card } from "@/components/ui/card";
import { TOKEN_CA } from "@/lib/constants";

function fmtUsd(n: number | null, opts?: { compact?: boolean; digits?: number }) {
  if (n == null || !Number.isFinite(n)) return "—";
  const compact = opts?.compact ?? false;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: opts?.digits ?? (compact ? 2 : n < 0.01 ? 8 : 4),
  }).format(n);
}

function fmtInt(n: number | null) {
  if (n == null) return "—";
  return new Intl.NumberFormat("en-US").format(n);
}

export function TokenStats() {
  const fetchStats = useServerFn(getTokenStats);
  const q = useQuery({
    queryKey: ["token-stats"],
    queryFn: () => fetchStats(),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  const s = q.data;
  const stats = [
    { label: "Price", value: fmtUsd(s?.priceUsd ?? null) },
    { label: "Market Cap", value: fmtUsd(s?.marketCapUsd ?? null, { compact: true }) },
    { label: "24h Volume", value: fmtUsd(s?.volume24hUsd ?? null, { compact: true }) },
    { label: "Holders", value: fmtInt(s?.holders ?? null) },
  ];

  const embedSrc = s?.poolAddress
    ? `https://www.geckoterminal.com/solana/pools/${s.poolAddress}?embed=1&info=0&swaps=0&grayscale=0&light_chart=0`
    : `https://dexscreener.com/solana/${TOKEN_CA}?embed=1&theme=dark&trades=0&info=0`;

  return (
    <section className="mt-16">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="mono text-xs uppercase tracking-[0.3em] text-accent">Live market</p>
          <h2 className="mt-1 text-2xl font-extrabold sm:text-3xl">$SPEEDRUN chart</h2>
        </div>
        <p className="mono text-xs text-muted-foreground">Auto-refresh · 60s</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((st) => (
          <Card key={st.label} className="p-4">
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{st.label}</p>
            <p className="mono mt-1 truncate text-lg font-bold sm:text-xl">
              {q.isLoading ? "…" : st.value}
            </p>
          </Card>
        ))}
      </div>

      <Card className="mt-4 overflow-hidden p-0">
        <div className="relative w-full" style={{ aspectRatio: "16 / 10" }}>
          <iframe
            title="$SPEEDRUN price chart"
            src={embedSrc}
            className="absolute inset-0 h-full w-full border-0"
            allow="clipboard-write"
            allowFullScreen
          />
        </div>
      </Card>
    </section>
  );
}