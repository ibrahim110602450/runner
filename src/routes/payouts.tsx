import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { listSellRequests } from "@/lib/game.functions";
import { SiteHeader } from "@/components/SiteHeader";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/payouts")({
  head: () => ({ meta: [{ title: "Payouts — Speedrun To IB" }] }),
  component: PayoutsPage,
});

function PayoutsPage() {
  const list = useServerFn(listSellRequests);

  const q = useQuery({
    queryKey: ["payouts"],
    queryFn: () => list({ data: {} }),
    refetchInterval: 30_000,
  });

  const requests = q.data?.requests ?? [];
  const approved = requests.filter((r) => r.status === "approved");
  const totalSol = approved.reduce((s, r) => s + Number(r.estimated_sol), 0);
  const totalPlayers = new Set(approved.map((r) => r.wallet_address)).size;

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-4xl space-y-8 px-4 py-10">
        <div>
          <h1 className="mono text-3xl font-extrabold uppercase tracking-widest">Payouts</h1>
          <p className="mt-1 text-sm text-muted-foreground">All approved SOL payouts sent to players.</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Total Paid Out</p>
            <p className="mono mt-1 text-2xl font-bold text-accent">{totalSol.toFixed(4)} SOL</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Payouts</p>
            <p className="mono mt-1 text-2xl font-bold">{approved.length}</p>
          </Card>
          <Card className="p-4 col-span-2 sm:col-span-1">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Unique Players</p>
            <p className="mono mt-1 text-2xl font-bold">{totalPlayers}</p>
          </Card>
        </div>

        {/* Payout list */}
        <Card className="overflow-x-auto p-0">
          <table className="w-full mono text-sm">
            <thead className="bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="p-3 text-left">Wallet</th>
                <th className="p-3 text-right">Coins</th>
                <th className="p-3 text-right">SOL</th>
                <th className="p-3 text-left">TX</th>
                <th className="p-3 text-left">Date</th>
              </tr>
            </thead>
            <tbody>
              {approved.length === 0 && !q.isLoading && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-muted-foreground">No payouts yet.</td>
                </tr>
              )}
              {q.isLoading && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-muted-foreground">Loading...</td>
                </tr>
              )}
              {approved.map((r) => (
                <tr key={r.id} className="border-t border-border hover:bg-secondary/10 transition-colors">
                  <td className="p-3">
                    <a
                      href={`https://solscan.io/account/${r.wallet_address}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline"
                      title={r.wallet_address}
                    >
                      {r.wallet_address.slice(0, 6)}...{r.wallet_address.slice(-4)}
                    </a>
                  </td>
                  <td className="p-3 text-right">{r.coins_amount}</td>
                  <td className="p-3 text-right font-bold text-accent">
                    +{Number(r.estimated_sol).toFixed(5)} SOL
                  </td>
                  <td className="p-3">
                    {(r as { tx_hash?: string }).tx_hash ? (
                      <a
                        href={`https://solscan.io/tx/${(r as { tx_hash?: string }).tx_hash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-muted-foreground hover:text-primary hover:underline"
                      >
                        {((r as { tx_hash?: string }).tx_hash ?? "").slice(0, 8)}...
                      </a>
                    ) : (
                      <Badge variant="secondary" className="text-[10px]">no hash</Badge>
                    )}
                  </td>
                  <td className="p-3 text-xs text-muted-foreground">
                    {new Date(r.updated_at ?? r.created_at).toLocaleDateString("en-US", {
                      month: "short", day: "numeric", year: "numeric",
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </main>
    </div>
  );
}