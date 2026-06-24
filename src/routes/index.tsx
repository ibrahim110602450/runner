import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useWallet } from "@solana/wallet-adapter-react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { getSpeedrunBalance } from "@/lib/solana.functions";
import { MIN_HOLD, PUMP_FUN_URL, TOKEN_CA } from "@/lib/constants";
import { SiteHeader } from "@/components/SiteHeader";
import { PixelCharacter } from "@/components/PixelCharacter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TokenStats } from "@/components/TokenStats";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Speedrun To IB — Connect Wallet" },
      { name: "description", content: "Hold 100,000 $SPEEDRUN to enter the play-to-earn endless runner." },
    ],
  }),
  component: Home,
});

function Home() {
  const { publicKey, connected } = useWallet();
  const wallet = publicKey?.toBase58();
  const fetchBalance = useServerFn(getSpeedrunBalance);
  const navigate = useNavigate();

  const balanceQ = useQuery({
    queryKey: ["balance", wallet],
    queryFn: () => fetchBalance({ data: { wallet: wallet! } }),
    enabled: !!wallet,
    staleTime: 30_000,
  });

  const balance = balanceQ.data?.balance ?? 0;
  const canPlay = balance >= MIN_HOLD;

  useEffect(() => {
    if (!connected) return;
    // Prefetch only; no auto-redirect.
  }, [connected]);

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-10">
        <section className="grid grid-cols-1 gap-10 md:grid-cols-2 md:items-center">
          <div>
            <p className="mono text-xs uppercase tracking-[0.3em] text-accent">Play · Earn · Repeat</p>
            <h1 className="mt-3 text-4xl font-extrabold leading-tight sm:text-6xl">
              SPEEDRUN
              <br />
              <span className="text-primary">TO IB</span>
            </h1>
            <p className="mt-4 max-w-md text-muted-foreground">
              A pixel endless runner on Solana. Hold at least{" "}
              <span className="mono text-foreground">{formatNumber(MIN_HOLD)} $SPEEDRUN</span>,
              dodge rocks and birds, and collect coins you can sell for SOL.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {!connected ? (
                <p className="mono text-sm text-muted-foreground">
                  Connect a wallet above to check your balance.
                </p>
              ) : balanceQ.isLoading ? (
                <p className="mono text-sm text-muted-foreground">Checking $SPEEDRUN balance…</p>
              ) : canPlay ? (
                <Button size="lg" className="font-bold tracking-wide" onClick={() => navigate({ to: "/game" })}>
                  ▶ Play Now
                </Button>
              ) : (
                <div className="rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                  You need at least <span className="mono font-bold">{formatNumber(MIN_HOLD)} $SPEEDRUN</span> to play.
                </div>
              )}
              <a href={PUMP_FUN_URL} target="_blank" rel="noreferrer">
                <Button variant="outline" size="lg">Buy $SPEEDRUN</Button>
              </a>
            </div>

            {connected && (
              <Card className="mt-6 max-w-md p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">Your balance</p>
                    <p className="mono text-2xl font-bold">{formatNumber(balance, 2)} <span className="text-sm text-muted-foreground">$SPEEDRUN</span></p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">Required</p>
                    <p className="mono text-lg">{formatNumber(MIN_HOLD)}</p>
                  </div>
                </div>
                <p className="mono mt-3 truncate text-[10px] text-muted-foreground">CA: {TOKEN_CA}</p>
                <p className="mono mt-1 truncate text-[10px] text-muted-foreground">Wallet: {wallet}</p>
                {balanceQ.data?.error && (
                  <p className="mono mt-1 text-[10px] text-destructive">
                    DEBUG ERROR: {balanceQ.data.error}
                    {balanceQ.data.debug ? ` — ${balanceQ.data.debug}` : ""}
                  </p>
                )}
                {balanceQ.error && (
                  <p className="mono mt-1 text-[10px] text-destructive">
                    DEBUG QUERY ERROR: {String(balanceQ.error)}
                  </p>
                )}
                <div className="mt-3 flex gap-3 text-sm">
                  <Link to="/inventory" className="text-accent hover:underline">Inventory →</Link>
                </div>
              </Card>
            )}
          </div>

          <div className="flex items-center justify-center">
            <div className="relative rounded-xl border border-border bg-card p-8">
              <div className="absolute inset-x-0 -top-3 mx-auto w-fit rounded-full bg-primary px-3 py-1 text-xs font-bold uppercase tracking-widest text-primary-foreground">
                The Runner
              </div>
              <PixelCharacter scale={5} />
            </div>
          </div>
        </section>

        <section className="mt-16 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            { t: "Hold to play", d: `${formatNumber(MIN_HOLD)} $SPEEDRUN minimum, checked live via Helius.` },
            { t: "Run & collect", d: "Dodge obstacles, grab green coins, survive longer for bigger payouts." },
            { t: "Cash out", d: "Convert coins to SOL — admin sends payout after approval." },
          ].map((f) => (
            <Card key={t(f.t)} className="p-5">
              <p className="mono text-xs uppercase tracking-widest text-accent">{f.t}</p>
              <p className="mt-2 text-sm text-muted-foreground">{f.d}</p>
            </Card>
          ))}
        </section>

        <TokenStats />
      </main>
    </div>
  );
}

function formatNumber(value: number, maximumFractionDigits = 0) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits }).format(value);
}

function t(s: string) { return s; }
