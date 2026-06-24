import { createServerFn } from "@tanstack/react-start";
import { DAILY_PLAY_LIMIT, MIN_COINS_TO_SELL, PLAY_WINDOW_HOURS, SOL_PER_COIN } from "./constants";

function validateWallet(addr: unknown): string {
  if (typeof addr !== "string") throw new Error("Invalid wallet");
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr)) throw new Error("Invalid wallet address");
  return addr;
}

export const getPlayerCoins = createServerFn({ method: "POST" })
  .validator((data: { wallet: string }) => ({ wallet: validateWallet(data.wallet) }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin
      .from("player_coins")
      .select("total_coins")
      .eq("wallet_address", data.wallet)
      .maybeSingle();
    return { totalCoins: row?.total_coins ?? 0 };
  });

async function getPlayQuotaFor(wallet: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - PLAY_WINDOW_HOURS * 3600 * 1000).toISOString();
  const { data: rows, error } = await supabaseAdmin
    .from("game_sessions")
    .select("created_at")
    .eq("wallet_address", wallet)
    .gte("created_at", since)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  const used = rows?.length ?? 0;
  const remaining = Math.max(0, DAILY_PLAY_LIMIT - used);
  const oldest = rows?.[0]?.created_at;
  const resetAt = oldest
    ? new Date(new Date(oldest).getTime() + PLAY_WINDOW_HOURS * 3600 * 1000).toISOString()
    : null;
  return { used, remaining, limit: DAILY_PLAY_LIMIT, resetAt };
}

export const getPlayQuota = createServerFn({ method: "POST" })
  .validator((data: { wallet: string }) => ({ wallet: validateWallet(data.wallet) }))
  .handler(async ({ data }) => getPlayQuotaFor(data.wallet));

export const submitGameSession = createServerFn({ method: "POST" })
  .validator((data: { wallet: string; coins: number; distance: number }) => ({
    wallet: validateWallet(data.wallet),
    coins: Math.max(0, Math.min(100_000, Math.floor(Number(data.coins) || 0))),
    distance: Math.max(0, Math.min(10_000_000, Math.floor(Number(data.distance) || 0))),
  }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const quota = await getPlayQuotaFor(data.wallet);
    if (quota.remaining <= 0) {
      throw new Error(`Daily play limit reached (${DAILY_PLAY_LIMIT}/24h). Try again later.`);
    }

    const MIN_DISTANCE = 300;
    const creditable =
      data.distance < MIN_DISTANCE
        ? 0
        : Math.min(data.coins, Math.floor(data.distance / 5));

    const { error: sessionErr } = await supabaseAdmin.from("game_sessions").insert({
      wallet_address: data.wallet,
      coins_earned: creditable,
      distance_meters: data.distance,
    });
    if (sessionErr) throw new Error(sessionErr.message);

    let newTotal = 0;
    if (creditable > 0) {
      const { data: total, error } = await supabaseAdmin.rpc("add_player_coins", {
        p_wallet: data.wallet,
        p_amount: creditable,
      });
      if (error) throw new Error(error.message);
      newTotal = Number(total);
    } else {
      const { data: row } = await supabaseAdmin
        .from("player_coins")
        .select("total_coins")
        .eq("wallet_address", data.wallet)
        .maybeSingle();
      newTotal = row?.total_coins ?? 0;
    }
    return { totalCoins: newTotal, creditedCoins: creditable };
  });

export const createSellRequest = createServerFn({ method: "POST" })
  .validator((data: { wallet: string; coins: number }) => ({
    wallet: validateWallet(data.wallet),
    coins: Math.floor(Number(data.coins) || 0),
  }))
  .handler(async ({ data }) => {
    if (data.coins < MIN_COINS_TO_SELL) {
      throw new Error(`Minimum ${MIN_COINS_TO_SELL} coins to sell`);
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { error: dedErr } = await supabaseAdmin.rpc("deduct_player_coins", {
      p_wallet: data.wallet,
      p_amount: data.coins,
    });
    if (dedErr) throw new Error(dedErr.message);

    const estimatedSol = +(data.coins * SOL_PER_COIN).toFixed(6);
    const { data: req, error } = await supabaseAdmin
      .from("sell_requests")
      .insert({
        wallet_address: data.wallet,
        coins_amount: data.coins,
        estimated_sol: estimatedSol,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { request: req };
  });

export const listSellRequests = createServerFn({ method: "POST" })
  .validator((data: { wallet?: string } | undefined) => ({
    wallet: data?.wallet ? validateWallet(data.wallet) : undefined,
  }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = supabaseAdmin
      .from("sell_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (data.wallet) q = q.eq("wallet_address", data.wallet);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return { requests: rows ?? [] };
  });

export const adminUpdateSellRequest = createServerFn({ method: "POST" })
  .validator((data: { password: string; id: string; status: "approved" | "rejected"; tx_hash?: string }) => {
    if (typeof data.password !== "string") throw new Error("Password required");
    if (!/^[0-9a-f-]{36}$/i.test(data.id)) throw new Error("Invalid id");
    if (data.status !== "approved" && data.status !== "rejected") throw new Error("Invalid status");
    return data;
  })
  .handler(async ({ data }) => {
    const expected = process.env.ADMIN_PASSWORD;
    if (!expected) throw new Error("ADMIN_PASSWORD not configured");
    if (data.password !== expected) throw new Error("Unauthorized");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from("sell_requests")
      .select("*")
      .eq("id", data.id)
      .single();
    if (fetchErr || !existing) throw new Error("Request not found");
    if (existing.status !== "pending") throw new Error("Already processed");

    if (data.status === "rejected") {
      const { error: refundErr } = await supabaseAdmin.rpc("add_player_coins", {
        p_wallet: existing.wallet_address,
        p_amount: existing.coins_amount,
      });
      if (refundErr) throw new Error(refundErr.message);
    }

    const updatePayload: { status: string; tx_hash?: string } = { status: data.status };
    if (data.tx_hash) updatePayload.tx_hash = data.tx_hash;

    const { data: updated, error } = await supabaseAdmin
      .from("sell_requests")
      .update(updatePayload as never)
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { request: updated };
  });

export const verifyAdminPassword = createServerFn({ method: "POST" })
  .validator((data: { password: string }) => data)
  .handler(async ({ data }) => {
    const expected = process.env.ADMIN_PASSWORD;
    if (!expected) return { ok: false };
    return { ok: data.password === expected };
  });