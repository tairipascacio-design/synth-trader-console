import { describe, expect, it, vi, afterEach } from 'vitest';
import { addressSchema, agentAuthorization, loadAccount, parseMarkets, parseMids } from '@/lib/hyperliquid';

const master = '0x1111111111111111111111111111111111111111';
const agentAddress = '0x2222222222222222222222222222222222222222';
afterEach(() => vi.unstubAllGlobals());
describe('Hyperliquid account and API Wallet safety', () => {
  it('rejects private keys and seed phrases as account addresses', () => {
    expect(addressSchema.safeParse('0x' + '1'.repeat(64)).success).toBe(false);
    expect(addressSchema.safeParse('word '.repeat(12)).success).toBe(false);
  });
  it('queries the master address for balances, agents and orders; never the agent address', async () => {
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>; bodies.push(body);
      const payload = body['type'] === 'clearinghouseState' ? { marginSummary: { accountValue: '10', totalMarginUsed: '0', totalNtlPos: '0' }, withdrawable: '10', assetPositions: [] } : [];
      return new Response(JSON.stringify(payload), { status: 200 });
    }));
    await loadAccount(master);
    expect(bodies).toHaveLength(3);
    expect(bodies.map((body) => body['user'])).toEqual([master, master, master]);
    expect(bodies.some((body) => body['user'] === agentAddress)).toBe(false);
  });
  it('rejects expired or unapproved API Wallets', () => {
    const agents = [{ address: agentAddress, validUntil: 2000 }];
    expect(agentAuthorization(agents, agentAddress, 1999)?.address).toBe(agentAddress);
    expect(agentAuthorization(agents, agentAddress, 2000)).toBeNull();
    expect(agentAuthorization(agents, master, 1000)).toBeNull();
  });
  it('preserves exchange asset indices when removing delisted perps', () => {
    const context = { markPx: '10', prevDayPx: '8', dayNtlVlm: '1000', funding: '0.0001', openInterest: '10' };
    const markets = parseMarkets([{ universe: [{ name: 'OLD', maxLeverage: 1, szDecimals: 2, isDelisted: true }, { name: 'BTC', maxLeverage: 40, szDecimals: 5 }] }, [context, context]]);
    expect(markets.map((m) => [m.name, m.assetIndex])).toEqual([['BTC', 1]]);
  });
  it('accepts only the allMids subscription payload', () => {
    expect(parseMids({ channel: 'allMids', data: { mids: { BTC: '90000' } } })).toEqual({ BTC: '90000' });
    expect(parseMids({ channel: 'subscriptionResponse', data: {} })).toBeNull();
  });
});