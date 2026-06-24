import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { PublicKey, SystemProgram, Transaction, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { adminUpdateSellRequest, listSellRequests, verifyAdminPassword } from "@/lib/game.functions";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin" }, { name: "robots", content: "noindex" }] }),
  component: AdminPage,
});

function AdminPage() {
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(false);
  const verify = useServerFn(verifyAdminPassword);

  const tryLogin = async () => {
    const r = await verify({ data: { password } });
    if (r.ok) setAuthed(true);
    else toast.error("Wrong password");
  };

  if (!authed) {
    return (
      <div className="min-h-screen">
        <SiteHeader />
        <main className="mx-auto max-w-sm px-4 py-20">
          <Card className="space-y-3 p-6">
            <h1 className="mono text-lg uppercase tracking-widest">Admin</h1>
            <Input type="password" placeholder="Admin password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && tryLogin()} />
            <Button className="w-full" onClick={tryLogin}>Enter</Button>
          </Card>
        </main>
      </div>
    );
  }

  return <AdminDashboard password={password} />;
}

type SellRequest = {
  id: string;
  wallet_address: string;
  coins_amount: number;
  estimated_sol: number | string;
  status: string;
  created_at: string;
};

function AdminDashboard({ password }: { password: string }) {
  const list = useServerFn(listSellRequests);
  const update = useServerFn(adminUpdateSellRequest);
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"all" | "pending" | "approved" | "rejected">("pending");
  const [approveTarget, setApproveTarget] = useState<SellRequest | null>(null);
  const [sending, setSending] = useState(false);

  const { publicKey, sendTransaction } = useWallet();
  const { connection } = useConnection();

  const q = useQuery({
    queryKey: ["adminSellRequests"],
    queryFn: () => list({ data: {} }),
    refetchInterval: 10_000,
  });

  const m = useMutation({
    mutationFn: (v: { id: string; status: "approved" | "rejected"; tx_hash?: string }) =>
      update({ data: { ...v, password } }),
    onSuccess: () => {
      toast.success("Updated");
      qc.invalidateQueries({ queryKey: ["adminSellRequests"] });
      setApproveTarget(null);
    },
    onError: (e) => toast.error((e as Error).message ?? "Failed"),
  });

  const handleApprove = async (req: SellRequest) => {
    if (!publicKey) {
      toast.error("Connect wallet admin dulu");
      return;
    }
    setSending(true);
    try {
      const lamports = Math.round(Number(req.estimated_sol) * LAMPORTS_PER_SOL);
      const tx = new Transaction().add(
        SystemProgram.transfer({
          fromPubkey: publicKey,
          toPubkey: new PublicKey(req.wallet_address),
          lamports,
        })
      );
      const { blockhash } = await connection.getLatestBlockhash();
      tx.recentBlockhash = blockhash;
      tx.feePayer = publicKey;

      const sig = await sendTransaction(tx, connection);
      toast.info("Menunggu konfirmasi...");

      await connection.confirmTransaction(sig, "confirmed");
      toast.success(`TX confirmed: ${sig.slice(0, 8)}...`);

      // Setelah tx confirmed, update status di DB
      await m.mutateAsync({ id: req.id, status: "approved", tx_hash: sig });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Transaction gagal";
      toast.error(msg);
    } finally {
      setSending(false);
    }
  };

  const requests = q.data?.requests ?? [];
  const filtered = filter === "all" ? requests : requests.filter((r) => r.status === filter);
  const pending = requests.filter((r) => r.status === "pending");
  const approved = requests.filter((r) => r.status === "approved");
  const totalSol = approved.reduce((s, r) => s + Number(r.estimated_sol), 0);

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Stat label="Pending" value={String(pending.length)} />
          <Stat label="Approved" value={String(approved.length)} />
          <Stat label="Total SOL dispatched" value={totalSol.toFixed(4)} />
        </div>

        <div className="flex gap-2">
          {(["all", "pending", "approved", "rejected"] as const).map((f) => (
            <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)}>
              {f}
            </Button>
          ))}
        </div>

        <Card className="overflow-x-auto p-0">
          <table className="w-full mono text-sm">
            <thead className="bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="p-3 text-left">Wallet</th>
                <th className="p-3 text-right">Coins</th>
                <th className="p-3 text-right">SOL</th>
                <th className="p-3 text-left">Status</th>
                <th className="p-3 text-left">When</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="max-w-[180px] truncate p-3" title={r.wallet_address}>{r.wallet_address}</td>
                  <td className="p-3 text-right">{r.coins_amount}</td>
                  <td className="p-3 text-right text-accent">{Number(r.estimated_sol).toFixed(5)}</td>
                  <td className="p-3">
                    <Badge variant={r.status === "approved" ? "default" : r.status === "rejected" ? "destructive" : "secondary"}>
                      {r.status}
                    </Badge>
                  </td>
                  <td className="p-3 text-muted-foreground">{new Date(r.created_at).toLocaleString()}</td>
                  <td className="p-3 text-right">
                    {r.status === "pending" ? (
                      <div className="flex justify-end gap-2">
                        <Button size="sm" disabled={sending || m.isPending} onClick={() => setApproveTarget(r)}>
                          Approve
                        </Button>
                        <Button size="sm" variant="destructive" disabled={sending || m.isPending} onClick={() => m.mutate({ id: r.id, status: "rejected" })}>
                          Reject
                        </Button>
                      </div>
                    ) : <span className="text-muted-foreground">—</span>}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No requests.</td></tr>
              )}
            </tbody>
          </table>
        </Card>
      </main>

      {/* Approve Confirm Modal */}
      {approveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <Card className="w-full max-w-md space-y-4 p-6">
            <h2 className="mono text-base font-bold uppercase tracking-widest text-accent">Konfirmasi Kirim SOL</h2>

            <div className="space-y-2 rounded-md bg-secondary/30 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Wallet player</span>
                <span className="mono max-w-[200px] truncate text-right" title={approveTarget.wallet_address}>
                  {approveTarget.wallet_address.slice(0, 8)}...{approveTarget.wallet_address.slice(-6)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Coins</span>
                <span className="mono font-bold">{approveTarget.coins_amount}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">SOL dikirim</span>
                <span className="mono text-lg font-bold text-accent">{Number(approveTarget.estimated_sol).toFixed(5)} SOL</span>
              </div>
            </div>

            {!publicKey && (
              <p className="text-xs text-destructive">⚠ Connect wallet admin dulu via tombol di header</p>
            )}

            <div className="flex gap-2">
              <Button
                className="flex-1"
                disabled={sending || !publicKey}
                onClick={() => handleApprove(approveTarget)}
              >
                {sending ? "Mengirim..." : "Kirim SOL via Phantom"}
              </Button>
              <Button variant="outline" disabled={sending} onClick={() => setApproveTarget(null)}>
                Batal
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mono mt-1 text-2xl font-bold">{value}</p>
    </Card>
  );
}