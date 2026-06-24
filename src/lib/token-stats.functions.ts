import { createServerFn } from "@tanstack/react-start";
import { TOKEN_CA } from "./constants";

export type TokenStats = {
  priceUsd: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  holders: number | null;
  poolAddress: string | null;
};

export const getTokenStats = createServerFn({ method: "GET" }).handler(
  async (): Promise<TokenStats> => {
    const out: TokenStats = {
      priceUsd: null,
      marketCapUsd: null,
      volume24hUsd: null,
      holders: null,
      poolAddress: null,
    };

    // GeckoTerminal: token data + top pool
    try {
      const r = await fetch(
        `https://api.geckoterminal.com/api/v2/networks/solana/tokens/${TOKEN_CA}?include=top_pools`,
        { headers: { accept: "application/json" } },
      );
      if (r.ok) {
        const j = (await r.json()) as {
          data?: {
            attributes?: {
              price_usd?: string | null;
              fdv_usd?: string | null;
              market_cap_usd?: string | null;
              volume_usd?: { h24?: string | null };
            };
            relationships?: { top_pools?: { data?: Array<{ id?: string }> } };
          };
          included?: Array<{ id?: string; type?: string }>;
        };
        const a = j.data?.attributes;
        if (a) {
          out.priceUsd = a.price_usd != null ? Number(a.price_usd) : null;
          out.marketCapUsd =
            a.market_cap_usd != null
              ? Number(a.market_cap_usd)
              : a.fdv_usd != null
                ? Number(a.fdv_usd)
                : null;
          out.volume24hUsd = a.volume_usd?.h24 != null ? Number(a.volume_usd.h24) : null;
        }
        const poolId = j.data?.relationships?.top_pools?.data?.[0]?.id;
        if (poolId) out.poolAddress = poolId.replace(/^solana_/, "");
      }
    } catch (e) {
      console.error("geckoterminal token fetch failed", e);
    }

    // Holders via Solscan public API (best effort)
    try {
      const r = await fetch(
        `https://public-api.solscan.io/token/holders?tokenAddress=${TOKEN_CA}&limit=1&offset=0`,
        { headers: { accept: "application/json" } },
      );
      if (r.ok) {
        const j = (await r.json()) as { total?: number };
        if (typeof j.total === "number") out.holders = j.total;
      }
    } catch (e) {
      console.error("solscan holders fetch failed", e);
    }

    return out;
  },
);