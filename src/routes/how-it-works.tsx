import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  DAILY_PLAY_LIMIT,
  MIN_COINS_TO_SELL,
  MIN_HOLD,
  PLAY_WINDOW_HOURS,
  PUMP_FUN_URL,
  SOL_PER_COIN,
  TOKEN_CA,
} from "@/lib/constants";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How It Works — Speedrun To IB" },
      {
        name: "description",
        content:
          "Step-by-step guide to Speedrun To IB: hold $SPEEDRUN, play the endless runner, collect coins, and cash out to SOL.",
      },
      { property: "og:title", content: "How It Works — Speedrun To IB" },
      {
        property: "og:description",
        content:
          "Full breakdown of the play-to-earn loop: token gating, daily energy, anti-farm rules, and SOL payouts.",
      },
    ],
  }),
  component: HowItWorksPage,
});

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(n);

const STEPS = [
  {
    n: 1,
    t: "Connect your Solana wallet",
    d: "Click the wallet button in the header and connect Phantom, Solflare, or any Solana wallet adapter compatible wallet. Your public address is used as your in-game identity — no email, no password, no signup form.",
  },
  {
    n: 2,
    t: `Hold at least ${fmt(MIN_HOLD)} $SPEEDRUN`,
    d: `Your $SPEEDRUN balance is checked live on-chain through Helius RPC. If your balance is below ${fmt(
      MIN_HOLD,
    )} tokens, the Play button is disabled. Buy $SPEEDRUN on pump.fun, then refresh.`,
  },
  {
    n: 3,
    t: `You get ${DAILY_PLAY_LIMIT} energy every ${PLAY_WINDOW_HOURS} hours`,
    d: `Each run consumes 1 energy. Energy is tracked per wallet. When you reach 0, the Start button is locked and a countdown shows the exact time until your next energy refills (sliding ${PLAY_WINDOW_HOURS}h window — the oldest run drops off first).`,
  },
  {
    n: 4,
    t: "Run, jump, survive",
    d: "Press SPACE / Arrow Up on desktop, or tap the canvas on mobile, to jump. You can double-jump in mid-air. Avoid rocks on the ground and birds in the sky. You start with 3 lives — each hit costs one life and triggers a brief invulnerability flash with a damage sound.",
  },
  {
    n: 5,
    t: "Collect green coins",
    d: "Coins appear along the track. The further you run, the faster the game gets and the denser the obstacles become. There is no max distance — your score is how far you make it before losing all 3 lives.",
  },
  {
    n: 6,
    t: "Anti-farm rules (server-side)",
    d: "To stop bots and rage-restart farming, two rules are enforced when your session is submitted: (a) you must survive at least 300 meters before ANY coins count, and (b) credited coins are capped at 1 coin per 5 meters of distance. So a 500m run can credit at most 100 coins, no matter what.",
  },
  {
    n: 7,
    t: "Coins are saved to your wallet",
    d: "When you game-over, the session (distance, coins) is sent to the backend, validated against the anti-farm rules, and the creditable amount is added to your total in the database (keyed by wallet address). You'll see your new total on the Game Over screen.",
  },
  {
    n: 8,
    t: `Sell coins for SOL (min ${MIN_COINS_TO_SELL})`,
    d: `Open Inventory. Each coin is worth ${SOL_PER_COIN} SOL. Minimum to sell is ${MIN_COINS_TO_SELL} coins. Submitting a sell request atomically deducts the coins from your balance and creates a pending payout entry.`,
  },
  {
    n: 9,
    t: "Admin reviews and pays out",
    d: "An admin reviews pending sell requests. Approved → SOL is sent manually to your wallet. Rejected → the coins are refunded back to your in-game balance automatically. You can track the status of every request in your Inventory.",
  },
];

const RULES = [
  { k: "Min hold", v: `${fmt(MIN_HOLD)} $SPEEDRUN` },
  { k: "Daily energy", v: `${DAILY_PLAY_LIMIT} runs / ${PLAY_WINDOW_HOURS}h` },
  { k: "Lives per run", v: "3" },
  { k: "Min distance for payout", v: "300 m" },
  { k: "Coin cap", v: "1 coin / 5 m" },
  { k: "Rate", v: `1 coin = ${SOL_PER_COIN} SOL` },
  { k: "Min sell", v: `${MIN_COINS_TO_SELL} coins` },
];

function HowItWorksPage() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 py-10">
        <header className="mb-8">
          <p className="mono text-xs uppercase tracking-[0.3em] text-accent">Guide</p>
          <h1 className="mt-2 text-4xl font-extrabold sm:text-5xl">How It Works</h1>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            Speedrun To IB is a token-gated play-to-earn endless runner on Solana. Here is exactly
            how every part of the loop works — from connecting your wallet to receiving SOL.
          </p>
        </header>

        <Card className="mb-8 p-5">
          <h2 className="mono text-sm uppercase tracking-widest text-accent">Quick rules</h2>
          <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {RULES.map((r) => (
              <div key={r.k} className="flex justify-between border-b border-border/50 py-1 text-sm">
                <dt className="text-muted-foreground">{r.k}</dt>
                <dd className="mono font-bold">{r.v}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <ol className="space-y-4">
          {STEPS.map((s) => (
            <li key={s.n}>
              <Card className="p-5">
                <div className="flex gap-4">
                  <div className="mono flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary font-bold text-primary-foreground">
                    {s.n}
                  </div>
                  <div>
                    <h3 className="text-lg font-bold">{s.t}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{s.d}</p>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ol>

        <Card className="mt-10 p-5">
          <h2 className="mono text-sm uppercase tracking-widest text-accent">FAQ</h2>
          <div className="mt-3 space-y-4 text-sm">
            <div>
              <p className="font-bold">Why did I earn 0 coins after a run?</p>
              <p className="text-muted-foreground">
                You died before 300 m. The first 300 m is a warm-up — no coins are credited
                regardless of how many you grabbed. This stops players from restarting forever to
                farm easy coins at low speed.
              </p>
            </div>
            <div>
              <p className="font-bold">Why are some of my coins missing on the result screen?</p>
              <p className="text-muted-foreground">
                The server caps credited coins at 1 per 5 meters. If you collected more visually
                than the distance allows, the extras are not credited. This is anti-cheat.
              </p>
            </div>
            <div>
              <p className="font-bold">My energy is empty. When does it refill?</p>
              <p className="text-muted-foreground">
                Energy uses a sliding {PLAY_WINDOW_HOURS}-hour window. Each run individually
                expires {PLAY_WINDOW_HOURS}h after it was played. The Game Over and Ready screens
                show a live countdown to your next refill.
              </p>
            </div>
            <div>
              <p className="font-bold">Is selling coins instant?</p>
              <p className="text-muted-foreground">
                No. Sell requests are queued and reviewed by an admin who sends SOL manually. If
                rejected, your coins are refunded automatically.
              </p>
            </div>
            <div>
              <p className="font-bold">Token contract</p>
              <p className="mono break-all text-muted-foreground">{TOKEN_CA}</p>
            </div>
          </div>
        </Card>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link to="/">
            <Button variant="outline">← Back to home</Button>
          </Link>
          <Link to="/game">
            <Button>▶ Go to Game</Button>
          </Link>
          <a href={PUMP_FUN_URL} target="_blank" rel="noreferrer">
            <Button variant="outline">Buy $SPEEDRUN</Button>
          </a>
        </div>
      </main>
    </div>
  );
}
