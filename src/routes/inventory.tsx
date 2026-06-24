import { createFileRoute } from "@tanstack/react-router";
import { useWallet } from "@solana/wallet-adapter-react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { getSpeedrunBalance } from "@/lib/solana.functions";
import { createSellRequest, getPlayerCoins, listSellRequests } from "@/lib/game.functions";
import { MIN_COINS_TO_SELL, SOL_PER_COIN } from "@/lib/constants";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export const Route = createFileRoute("/inventory")({
  head: () => ({ meta: [{ title: "Speedrun To IB — Inventory" }] }),
  component: InventoryPage,
});

function InventoryPage() {
  const { publicKey, connected } = useWallet();
  const wallet = publicKey?.toBase58();
  const qc = useQueryClient();

  const fetchBalance = useServerFn(getSpeedrunBalance);
  const fetchCoins = useServerFn(getPlayerCoins);
  const fetchRequests = useServerFn(listSellRequests);
  const submitSell = useServerFn(createSellRequest);

  const balanceQ = useQuery({
    queryKey: ["balance", wallet],
    queryFn: () => fetchBalance({ data: { wallet: wallet! } }),
    enabled: !!wallet,
  });
  const coinsQ = useQuery({
    queryKey: ["coins", wallet],
    queryFn: () => fetchCoins({ data: { wallet: wallet! } }),
    enabled: !!wallet,
  });
  const reqQ = useQuery({
    queryKey: ["sellRequests", wallet],
    queryFn: () => fetchRequests({ data: { wallet: wallet! } }),
    enabled: !!wallet,
  });

  const [amount, setAmount] = useState<string>(String(MIN_COINS_TO_SELL));
  const num = Math.max(0, Math.floor(Number(amount) || 0));
  const total = coinsQ.data?.totalCoins ?? 0;
  const estSol = +(num * SOL_PER_COIN).toFixed(6);
  const canSubmit = num >= MIN_COINS_TO_SELL && num <= total;

  const sell = useMutation({
    mutationFn: () => submitSell({ data: { wallet: wallet!, coins: num } }),
    onSuccess: () => {
      toast.success("Sell request submitted");
      qc.invalidateQueries({ queryKey: ["coins", wallet] });
      qc.invalidateQueries({ queryKey: ["sellRequests", wallet] });
    },
    onError: (e) => toast.error((e as Error).message ?? "Failed"),
  });

  if (!connected) {
    return (
      <div className="min-h-screen">
        <SiteHeader />
        <main className="mx-auto max-w-4xl px-4 py-16 text-center text-muted-foreground">
          Connect a wallet to view your inventory.
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Wallet</p>
            <p className="mono mt-1 truncate text-sm">{wallet}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">$SPEEDRUN</p>
            <p className="mono mt-1 text-2xl font-bold">
              {balanceQ.data?.balance.toLocaleString(undefined, { maximumFractionDigits: 2 }) ?? "—"}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">In-game coins</p>
            <p className="mono mt-1 text-2xl font-bold text-accent">{total}</p>
          </Card>
        </div>

        <Card className="p-5">
          <h2 className="mono text-sm uppercase tracking-widest">Sell coins</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Minimum {MIN_COINS_TO_SELL} coins · payout rate {SOL_PER_COIN} SOL per coin.
          </p>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <div>
              <label className="mono text-xs text-muted-foreground">Amount (coins)</label>
              <Input
                type="number"
                min={MIN_COINS_TO_SELL}
                max={total}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mono w-40"
              />
            </div>
            <div>
              <p className="mono text-xs text-muted-foreground">Estimated payout</p>
              <p className="mono text-xl text-accent">{estSol} SOL</p>
            </div>
            <Button disabled={!canSubmit || sell.isPending} onClick={() => sell.mutate()}>
              {sell.isPending ? "Submitting…" : "Submit sell request"}
            </Button>
          </div>
          {num > total && <p className="mt-2 text-xs text-destructive">Not enough coins.</p>}
        </Card>

        <Card className="p-5">
          <h2 className="mono text-sm uppercase tracking-widest">Your requests</h2>
          {reqQ.isLoading ? (
            <p className="mt-3 text-sm text-muted-foreground">Loading…</p>
          ) : (reqQ.data?.requests ?? []).length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No requests yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {reqQ.data!.requests.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="mono text-sm">
                      {r.coins_amount} coins → <span className="text-accent">{Number(r.estimated_sol).toFixed(5)} SOL</span>
                    </p>
                    <p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</p>
                    {r.status === "approved" && (r as { tx_hash?: string }).tx_hash && (
                      <a
                        href={`https://solscan.io/tx/${(r as { tx_hash?: string }).tx_hash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mono mt-1 block truncate text-[11px] text-primary hover:underline"
                      >
                        TX: {((r as { tx_hash?: string }).tx_hash ?? "").slice(0, 20)}...
                      </a>
                    )}
                  </div>
                  <StatusBadge status={r.status} hasTx={!!(r as { tx_hash?: string }).tx_hash} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </main>
    </div>
  );
}

function StatusBadge({ status, hasTx }: { status: string; hasTx?: boolean }) {
  const map: Record<string, { v: "default" | "secondary" | "destructive" | "outline"; label: string }> = {
    pending: { v: "secondary", label: "Pending" },
    approved: { v: "default", label: hasTx ? "✓ Paid" : "Approved" },
    rejected: { v: "destructive", label: "Rejected — coins refunded" },
  };
  const cfg = map[status] ?? { v: "outline", label: status };
  return <Badge variant={cfg.v}>{cfg.label}</Badge>;
}