import { z } from 'zod';

export const HL_INFO = 'https://api.hyperliquid.xyz/info';
export const HL_WS = 'wss://api.hyperliquid.xyz/ws';
export const HL_API_WALLETS = 'https://app.hyperliquid.xyz/API';
export const addressSchema = z.string().trim().regex(/^0x[0-9a-fA-F]{40}$/, 'Introduce una dirección 0x de 42 caracteres.');

const assetSchema = z.object({ name: z.string(), maxLeverage: z.number(), szDecimals: z.number(), isDelisted: z.boolean().optional() });
const contextSchema = z.object({ markPx: z.string(), midPx: z.string().nullable().optional(), prevDayPx: z.string(), dayNtlVlm: z.string(), funding: z.string(), openInterest: z.string() });
const marketSchema = z.tuple([z.object({ universe: z.array(assetSchema) }), z.array(contextSchema)]);
export const accountSchema = z.object({
  marginSummary: z.object({ accountValue: z.string(), totalMarginUsed: z.string(), totalNtlPos: z.string() }),
  withdrawable: z.string(),
  assetPositions: z.array(z.object({ position: z.object({ coin: z.string(), szi: z.string(), entryPx: z.string().nullable(), unrealizedPnl: z.string(), liquidationPx: z.string().nullable(), leverage: z.object({ value: z.number() }) }) })),
});
export const agentsSchema = z.array(z.object({ address: addressSchema, name: z.string().nullable().optional(), validUntil: z.number() }));
const ordersSchema = z.array(z.object({ coin: z.string(), oid: z.number(), side: z.string(), limitPx: z.string(), sz: z.string() }));
export type Agent = z.infer<typeof agentsSchema>[number];

export async function hyperliquidInfo(body: Record<string, unknown>, signal?: AbortSignal) {
  const response = await fetch(HL_INFO, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    signal: signal ?? AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Hyperliquid no disponible (${response.status}). Inténtalo más tarde.`);
  return response.json() as Promise<unknown>;
}

export function parseMarkets(input: unknown) {
  const [meta, contexts] = marketSchema.parse(input);
  return meta.universe.flatMap((asset, assetIndex) => {
    const context = contexts[assetIndex];
    if (!context || asset.isDelisted) return [];
    return [{ ...asset, ...context, assetIndex }];
  });
}
export const loadMarkets = async (signal?: AbortSignal) => parseMarkets(await hyperliquidInfo({ type: 'metaAndAssetCtxs' }, signal));
export async function loadAccount(masterAddress: string, signal?: AbortSignal) {
  const user = addressSchema.parse(masterAddress);
  const [account, agents, orders] = await Promise.all([
    hyperliquidInfo({ type: 'clearinghouseState', user }, signal),
    hyperliquidInfo({ type: 'extraAgents', user }, signal),
    hyperliquidInfo({ type: 'openOrders', user }, signal),
  ]);
  return { account: accountSchema.parse(account), agents: agentsSchema.parse(agents), orders: ordersSchema.parse(orders) };
}
export function agentAuthorization(agents: Agent[], agentAddress: string, now: number) {
  const address = addressSchema.parse(agentAddress);
  const agent = agents.find((a) => a.address.toLowerCase() === address.toLowerCase());
  return agent && agent.validUntil > now ? agent : null;
}

const midsSchema = z.object({ channel: z.literal('allMids'), data: z.object({ mids: z.record(z.string()) }) });
export function parseMids(input: unknown) {
  const parsed = midsSchema.safeParse(input);
  return parsed.success ? parsed.data.data.mids : null;
}

export type WalletProvider = { request: (args: { method: string }) => Promise<unknown> };
export function browserWallet(): WalletProvider | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { ethereum?: WalletProvider }).ethereum;
  return candidate && typeof candidate.request === 'function' ? candidate : null;
}