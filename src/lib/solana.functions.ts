import { createServerFn } from "@tanstack/react-start";
import { TOKEN_CA } from "./constants";

function validateWallet(addr: unknown): string {
  if (typeof addr !== "string") throw new Error("Invalid wallet");
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr)) throw new Error("Invalid wallet address");
  return addr;
}

export const getSpeedrunBalance = createServerFn({ method: "POST" })
  .validator((data: { wallet: string }) => ({ wallet: validateWallet(data.wallet) }))
  .handler(async ({ data }) => {
    const apiKey =
      process.env.HELIUS_API_KEY ?? process.env.VITE_HELIUS_API_KEY;
    if (!apiKey) {
      console.error("Helius API key not configured (HELIUS_API_KEY / VITE_HELIUS_API_KEY)");
      return { balance: 0, error: "no_api_key" as const, debug: undefined as string | undefined };
    }

    const url = `https://mainnet.helius-rpc.com/?api-key=${apiKey}`;

    // Use getTokenAccountsByOwner — more reliable than getAssetsByOwner for SPL tokens
    // getAssetsByOwner can miss tokens if wallet has >1000 assets or if token_info is sparse
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "speedrun-balance",
        method: "getTokenAccountsByOwner",
        params: [
          data.wallet,
          { mint: TOKEN_CA },
          { encoding: "jsonParsed" },
        ],
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error("Helius error", res.status, body);
      return { balance: 0, error: "rpc_error" as const, debug: `HTTP ${res.status}: ${body}`.slice(0, 300) };
    }

    const json = (await res.json()) as {
      error?: { code?: number; message?: string };
      result?: {
        value?: Array<{
          account?: {
            data?: {
              parsed?: {
                info?: {
                  tokenAmount?: {
                    uiAmount?: number;
                    amount?: string;
                    decimals?: number;
                  };
                };
              };
            };
          };
        }>;
      };
    };

    if (json.error) {
      console.error("Helius RPC error", json.error);
      return { balance: 0, error: "rpc_json_error" as const, debug: JSON.stringify(json.error).slice(0, 300) };
    }

    const accounts = json.result?.value ?? [];
    if (accounts.length === 0) {
      return { balance: 0, error: "no_token_accounts" as const, debug: `wallet=${data.wallet} mint=${TOKEN_CA}` };
    }

    // Sum all token accounts for this mint (usually just 1, but handle edge cases)
    let total = 0;
    for (const acc of accounts) {
      const uiAmount = acc.account?.data?.parsed?.info?.tokenAmount?.uiAmount ?? 0;
      total += uiAmount;
    }

    return { balance: total, error: undefined as string | undefined, debug: undefined as string | undefined };
  });
