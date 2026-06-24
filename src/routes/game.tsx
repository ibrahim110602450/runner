import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useWallet } from "@solana/wallet-adapter-react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSpeedrunBalance } from "@/lib/solana.functions";
import { getPlayQuota, submitGameSession } from "@/lib/game.functions";
import { DAILY_PLAY_LIMIT, MIN_HOLD } from "@/lib/constants";
import { Runner, type GameState } from "@/game/runner";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import musicAsset from "@/assets/mus_boss2.ogg.asset.json";
import { setSfxMuted } from "@/game/sfx";
import { Volume2, VolumeX } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";

export const Route = createFileRoute("/game")({
  head: () => ({ meta: [{ title: "Speedrun To IB — Game" }] }),
  component: GamePage,
});

const GAME_W = 640;
const GAME_H = 200;

function GamePage() {
  const { publicKey, connected } = useWallet();
  const isMobile = useIsMobile();
  const wallet = publicKey?.toBase58();
  const fetchBalance = useServerFn(getSpeedrunBalance);
  const saveSession = useServerFn(submitGameSession);
  const fetchQuota = useServerFn(getPlayQuota);
  const navigate = useNavigate();

  const balanceQ = useQuery({
    queryKey: ["balance", wallet],
    queryFn: () => fetchBalance({ data: { wallet: wallet! } }),
    enabled: !!wallet,
  });

  const quotaQ = useQuery({
    queryKey: ["quota", wallet],
    queryFn: () => fetchQuota({ data: { wallet: wallet! } }),
    enabled: !!wallet,
    refetchInterval: 60_000,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runnerRef = useRef<Runner | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState<GameState>({ running: false, gameOver: false, coins: 0, distance: 0, lives: 3, speed: 5 });
  const [savedTotal, setSavedTotal] = useState<number | null>(null);
  const [scale, setScale] = useState(1);
  const [isLandscape, setIsLandscape] = useState(false);

  // Lock scroll only while game is actually running
  const gameActive = hud.running && !hud.gameOver;

  useEffect(() => {
    if (!gameActive) return;
    // Prevent body scroll while playing
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [gameActive]);

  useEffect(() => {
    const compute = () => {
      if (!wrapperRef.current) return;
      const w = wrapperRef.current.clientWidth;
      const h = wrapperRef.current.clientHeight;
      const landscape = w > h;
      setIsLandscape(landscape);
      setScale(landscape ? h / GAME_H : w / GAME_W);
    };
    compute();
    const ro = new ResizeObserver(compute);
    if (wrapperRef.current) ro.observe(wrapperRef.current);
    return () => ro.disconnect();
  }, []);

  const handleGameOver = useCallback(
    async (final: GameState) => {
      setHud(final);
      const a = audioRef.current;
      if (a) { a.pause(); a.currentTime = 0; }
      if (!wallet) return;
      try {
        const res = await saveSession({ data: { wallet, coins: final.coins, distance: final.distance } });
        setSavedTotal(res.totalCoins);
        if (final.coins > 0 && res.creditedCoins === 0) {
          toast.warning("Run too short — survive at least 300m to earn coins.");
        } else if (res.creditedCoins < final.coins) {
          toast.info(`Only ${res.creditedCoins}/${final.coins} coins credited (distance cap).`);
        }
      } catch (e) {
        toast.error((e as Error).message ?? "Failed to save session");
      }
      quotaQ.refetch();
    },
    [wallet, saveSession, quotaQ],
  );

  const handleGameOverRef = useRef(handleGameOver);
  useEffect(() => { handleGameOverRef.current = handleGameOver; }, [handleGameOver]);

  useEffect(() => {
    if (!canvasRef.current) return;
    const r = new Runner(canvasRef.current, {
      onUpdate: setHud,
      onGameOver: (s) => handleGameOverRef.current(s),
    });
    runnerRef.current = r;
    return () => {
      r.stop();
      audioRef.current?.pause();
    };
    // Recreate when the layout swaps (desktop ↔ mobile) so the Runner
    // always targets the canvas that is actually visible.
  }, [isMobile]);

  useEffect(() => {
    if (!connected) return;
    if (balanceQ.data && balanceQ.data.balance < MIN_HOLD) {
      toast.error("Insufficient $SPEEDRUN balance.");
      navigate({ to: "/" });
    }
  }, [balanceQ.data, connected, navigate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp") {
        e.preventDefault();
        runnerRef.current?.jump();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const remaining = quotaQ.data?.remaining ?? DAILY_PLAY_LIMIT;
  const resetAt = quotaQ.data?.resetAt ?? null;

  const start = () => {
    if (remaining <= 0) {
      toast.error("wait 24 hours to play again. Tunggu sampai energi terisi kembali.");
      return;
    }
    setSavedTotal(null);
    runnerRef.current?.start();
    const a = audioRef.current;
    if (a) {
      a.currentTime = 0;
      a.volume = 0.5;
      a.muted = muted;
      a.play().catch(() => {});
    }
  };

  const toggleMute = () => {
    setMuted((m) => {
      const next = !m;
      if (audioRef.current) audioRef.current.muted = next;
      setSfxMuted(next);
      return next;
    });
  };

  const handleTap = (e: React.PointerEvent) => {
    // Only prevent default (scroll) when game is running
    if (gameActive) e.preventDefault();
    runnerRef.current?.jump();
  };

  if (!connected) {
    return (
      <div className="min-h-screen">
        <SiteHeader />
        <main className="mx-auto max-w-4xl px-4 py-16 text-center">
          <p className="text-muted-foreground">Connect a wallet to play.</p>
        </main>
      </div>
    );
  }

  return (
    <>
      <audio ref={audioRef} src={musicAsset.url} loop preload="auto" />
      {/* ── Desktop layout ── */}
      {!isMobile && (
      <div className="min-h-screen">
        <SiteHeader />
        <main className="mx-auto max-w-4xl px-4 py-8">
          <div className="overflow-hidden rounded-xl border border-border bg-card p-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 mono text-sm">
              <div className="flex flex-wrap gap-4">
                <span>🟢 <span className="font-bold">{hud.coins}</span> coins</span>
                <span className="text-muted-foreground">{hud.distance} m</span>
                <span className="text-muted-foreground">spd {hud.speed.toFixed(1)}</span>
                <span title="Daily energy">⚡ <span className="font-bold">{remaining}</span><span className="text-muted-foreground">/{DAILY_PLAY_LIMIT}</span></span>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={toggleMute} className="rounded p-1 text-muted-foreground hover:text-foreground" aria-label={muted ? "Unmute" : "Mute"}>
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                {Array.from({ length: 3 }).map((_, i) => (
                  <span key={i} className={i < hud.lives ? "text-destructive" : "text-muted-foreground/30"}>♥</span>
                ))}
              </div>
            </div>
            <div className="relative w-full overflow-hidden rounded-md bg-[#1a1a2e]" onPointerDown={handleTap}>
              <canvas ref={canvasRef} className="pixel block h-auto w-full touch-none select-none" style={{ aspectRatio: "640 / 200" }} />
              {!hud.running && !hud.gameOver && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/70 text-center">
                  <h2 className="mono text-2xl font-bold">Ready?</h2>
                  <p className="mt-2 text-sm text-muted-foreground">SPACE / tap to jump · double-jump allowed</p>
                  <p className="mt-1 text-xs text-muted-foreground">Energy: {remaining}/{DAILY_PLAY_LIMIT}{remaining <= 0 && resetAt && <> · refill in <ResetCountdown iso={resetAt} /></>}</p>
                  <Button className="mt-4" onClick={(e) => { e.stopPropagation(); start(); }} disabled={remaining <= 0}>{remaining <= 0 ? "wait 24 hours to play again" : "▶ Start Run"}</Button>
                </div>
              )}
              {hud.gameOver && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/85 text-center">
                  <h2 className="mono text-3xl font-bold text-destructive">GAME OVER</h2>
                  <div className="mt-3 mono text-lg"><span className="text-accent">{hud.coins}</span> coins · {hud.distance} m</div>
                  {savedTotal !== null && <p className="mt-1 text-sm text-muted-foreground">Total: <span className="mono">{savedTotal}</span> coins</p>}
                  <p className="mt-1 text-xs text-muted-foreground">Energy: {remaining}/{DAILY_PLAY_LIMIT}{remaining <= 0 && resetAt && <> · refill in <ResetCountdown iso={resetAt} /></>}</p>
                  <div className="mt-4 flex gap-2">
                    <Button onClick={(e) => { e.stopPropagation(); start(); }} disabled={remaining <= 0}>{remaining <= 0 ? "wait 24 hours to play again" : "Run again"}</Button>
                    <Button variant="outline" onClick={() => navigate({ to: "/inventory" })}>Inventory</Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
      )}

      {/* ── Mobile layout ── */}
      {isMobile && (
      <div
        className="fixed inset-0 flex flex-col bg-[#0d0d1a]"
        style={{ height: "100dvh" }}
      >



        {/* Portrait HUD bar */}
        {!isLandscape && (
          <div className="flex items-center justify-between px-3 py-2 bg-background/95 border-b border-border/40 shrink-0" style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}>
            <div className="flex items-center gap-3 mono text-xs font-bold">
              <span className="flex items-center gap-1">
                <span className="inline-block w-2 h-2 rounded-full bg-accent shrink-0" />
                <span>{hud.coins}</span>
              </span>
              <span className="text-muted-foreground">{hud.distance}m</span>
              <span className="text-muted-foreground">spd {hud.speed.toFixed(1)}</span>
              <span className="flex items-center gap-0.5">⚡<span>{remaining}</span><span className="text-muted-foreground font-normal">/{DAILY_PLAY_LIMIT}</span></span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button type="button" onClick={toggleMute} className="rounded p-1 text-muted-foreground" aria-label={muted ? "Unmute" : "Mute"}>
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <div className="flex gap-0.5">
                {Array.from({ length: 3 }).map((_, i) => (
                  <span key={i} className={`text-base leading-none ${i < hud.lives ? "text-destructive" : "text-muted-foreground/25"}`}>♥</span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Canvas zone */}
        <div
          ref={wrapperRef}
          className="relative flex-1 flex flex-col items-center justify-center overflow-hidden bg-[#0d0d1a]"
          // Only block touch/scroll when actively playing
          style={{ touchAction: gameActive ? "none" : "auto" }}
          onPointerDown={handleTap}
        >
          {/* Landscape HUD overlay */}
          {isLandscape && (
            <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-3 py-1 bg-black/60 mono text-xs font-bold pointer-events-none">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1"><span className="inline-block w-1.5 h-1.5 rounded-full bg-accent" /><span>{hud.coins}</span></span>
                <span className="text-muted-foreground">{hud.distance}m</span>
                <span className="text-muted-foreground">spd {hud.speed.toFixed(1)}</span>
                <span>⚡{remaining}<span className="text-muted-foreground font-normal">/{DAILY_PLAY_LIMIT}</span></span>
              </div>
              <div className="flex items-center gap-2 pointer-events-auto">
                <button type="button" onClick={toggleMute} className="rounded p-0.5 text-muted-foreground" aria-label={muted ? "Unmute" : "Mute"}>
                  {muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                </button>
                <div className="flex gap-0.5">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <span key={i} className={`text-sm ${i < hud.lives ? "text-destructive" : "text-muted-foreground/25"}`}>♥</span>
                  ))}
                </div>
              </div>
            </div>
          )}

          <canvas
            ref={canvasRef}
            className="touch-none select-none shrink-0"
            style={{
              width: `${GAME_W * scale}px`,
              height: `${GAME_H * scale}px`,
              imageRendering: "pixelated",
              display: "block",
            }}
          />

          {/* Jump button — visible only while running */}
          {gameActive && (
            <button
              type="button"
              onPointerDown={(e) => { e.preventDefault(); runnerRef.current?.jump(); }}
              className={`select-none bg-primary font-mono font-bold uppercase tracking-widest text-primary-foreground active:brightness-125 ${
                isLandscape
                  ? "absolute bottom-0 left-0 right-0 text-sm py-2"
                  : "w-full shrink-0 text-base py-4"
              }`}
              aria-label="Jump"
            >
              ▲ TAP TO JUMP
            </button>
          )}

          {/* Ready overlay */}
          {!hud.running && !hud.gameOver && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/75 text-center px-6">
              <h2 className="mono text-3xl font-bold">Ready?</h2>
              <p className="mt-3 text-sm text-muted-foreground">Tap anywhere to jump · double-jump allowed</p>
              <p className="mt-2 text-xs text-muted-foreground">
                Energy: {remaining}/{DAILY_PLAY_LIMIT}
                {remaining <= 0 && resetAt && <> · refill in <ResetCountdown iso={resetAt} /></>}
              </p>
              <Button
                className="mt-6 h-14 w-52 text-lg font-bold"
                onClick={(e) => { e.stopPropagation(); start(); }}
                disabled={remaining <= 0}
              >
                {remaining <= 0 ? "wait 24 hours to play again" : "▶ Start Run"}
              </Button>
            </div>
          )}

          {/* Game Over overlay */}
          {hud.gameOver && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/85 text-center px-6">
              <h2 className="mono text-4xl font-bold text-destructive">GAME OVER</h2>
              <div className="mt-4 mono text-2xl">
                <span className="text-accent">{hud.coins}</span> coins · {hud.distance} m
              </div>
              {savedTotal !== null && (
                <p className="mt-1 text-sm text-muted-foreground">Total: <span className="mono">{savedTotal}</span> coins</p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                Energy: {remaining}/{DAILY_PLAY_LIMIT}
                {remaining <= 0 && resetAt && <> · refill in <ResetCountdown iso={resetAt} /></>}
              </p>
              <div className="mt-6 flex gap-3">
                <Button className="h-12 px-8 text-base" onClick={(e) => { e.stopPropagation(); start(); }} disabled={remaining <= 0}>
                  {remaining <= 0 ? "wait 24 hours to play again" : "Run again"}
                </Button>
                <Button variant="outline" className="h-12 px-6 text-base" onClick={(e) => { e.stopPropagation(); navigate({ to: "/inventory" }); }}>
                  Inventory
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
      )}
    </>
  );
}

function ResetCountdown({ iso }: { iso: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const ms = Math.max(0, new Date(iso).getTime() - now);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return <span className="mono">{h}h {m}m {s}s</span>;
}