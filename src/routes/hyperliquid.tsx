import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, Wallet, Unplug, Search, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Stat, td, th } from '@/components/ghost/Stat';
import { fmt, fmtPx } from '@/lib/ghost';
import { addressSchema, agentAuthorization, browserWallet, HL_API_WALLETS, loadAccount, loadMarkets } from '@/lib/hyperliquid';
import { useHyperliquidStream } from '@/hooks/use-hyperliquid-stream';

export const Route = createFileRoute('/hyperliquid')({
  head: () => ({ meta: [
    { title: 'Hyperliquid Perps y API Wallet — GHOST//SWEEP' },
    { name: 'description', content: 'Mercados perpetuos de Hyperliquid, posiciones reales y verificación de API Wallet.' },
    { property: 'og:title', content: 'Hyperliquid Perps y API Wallet — GHOST//SWEEP' },
    { property: 'og:description', content: 'Precios en vivo y consulta de cuenta pública en Hyperliquid.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }),
  component: HyperliquidPage,
});

function HyperliquidPage() {
  const qc = useQueryClient();
  const markets = useQuery({ queryKey: ['hl-markets'], queryFn: ({ signal }) => loadMarkets(signal), refetchInterval: 30000, retry: 1 });
  const { mids, state } = useHyperliquidStream();
  const [address, setAddress] = useState('');
  const [draft, setDraft] = useState('');
  const [agent, setAgent] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    try {
      const saved = addressSchema.safeParse(localStorage.getItem('ghost-hl-account'));
      if (saved.success) { setAddress(saved.data); setDraft(saved.data); }
      const savedAgent = addressSchema.safeParse(localStorage.getItem('ghost-hl-agent'));
      if (savedAgent.success) setAgent(savedAgent.data);
    } catch { /* Storage can be disabled; account reads still work. */ }
  }, []);
  const account = useQuery({ queryKey: ['hl-account', address], queryFn: ({ signal }) => loadAccount(address, signal), enabled: !!address, refetchInterval: 15000, retry: 1 });
  const persist = (key: string, value: string) => { try { value ? localStorage.setItem(key, value) : localStorage.removeItem(key); } catch { /* Optional persistence. */ } };
  const chooseAddress = (value: string) => {
    const parsed = addressSchema.safeParse(value);
    if (!parsed.success) { toast.error('Introduce solo la dirección pública de tu cuenta principal (0x…).'); return; }
    setAddress(parsed.data); setDraft(parsed.data); persist('ghost-hl-account', parsed.data);
  };
  const connect = async () => {
    setBusy(true);
    try {
      const provider = browserWallet();
      if (!provider) throw new Error('No se detectó una billetera. Abre esta página en el navegador de tu wallet o introduce tu dirección pública.');
      const response = await provider.request({ method: 'eth_requestAccounts' });
      if (!Array.isArray(response) || typeof response[0] !== 'string') throw new Error('La billetera no devolvió una dirección.');
      chooseAddress(response[0]);
    } catch (error) { toast.error(error instanceof Error ? error.message : 'No se pudo conectar la billetera.'); }
    finally { setBusy(false); }
  };
  const forget = () => {
    setAddress(''); setDraft(''); setAgent(''); persist('ghost-hl-account', ''); persist('ghost-hl-agent', '');
    void qc.cancelQueries({ queryKey: ['hl-account'] }); qc.removeQueries({ queryKey: ['hl-account'] });
  };
  const agentValid = addressSchema.safeParse(agent);
  const authorization = agentValid.success && account.data ? agentAuthorization(account.data.agents, agentValid.data, Date.now()) : null;
  const data = account.isError ? undefined : account.data;
  const rows = markets.isError ? [] : (markets.data ?? []).filter((m) => m.name.toLowerCase().includes(search.toLowerCase())).sort((a, b) => Number(b.dayNtlVlm) - Number(a.dayNtlVlm));

  return <main className="mx-auto max-w-[1600px] space-y-6 p-4 md:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
      <div><Link to="/" className="font-mono text-xs text-accent">GHOST//SWEEP</Link><h1 className="mt-1 text-3xl font-bold text-primary">Hyperliquid Perps</h1></div>
      <div className="flex flex-wrap items-center gap-3 text-xs"><span className="font-mono text-accent">MAINNET · USDC</span><span className={state === 'live' ? 'text-success' : 'text-warning'}>{state === 'live' ? 'PRECIOS EN VIVO' : state === 'connecting' ? 'CONECTANDO' : 'PRECIOS SIN CONEXIÓN'}</span><Button asChild variant="outline" size="sm"><Link to="/droplet">Instalar en mi servidor</Link></Button></div>
    </div>

    <section className="grid gap-6 border-b border-border pb-6 lg:grid-cols-2">
      <div className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Wallet className="size-5 text-primary" />Cuenta principal</h2>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); chooseAddress(draft); }}>
          <Input aria-label="Dirección pública de cuenta principal" placeholder="0x…" value={draft} onChange={(e) => setDraft(e.target.value)} className="min-w-0 font-mono" autoComplete="off" />
          <Button type="submit" variant="secondary">Consultar</Button>
        </form>
        <div className="flex flex-wrap gap-2"><Button onClick={connect} disabled={busy}><Wallet />{busy ? 'Conectando…' : 'Conectar wallet'}</Button>{address && <><Button variant="outline" size="icon" title="Actualizar cuenta" aria-label="Actualizar cuenta" onClick={() => void account.refetch()} disabled={account.isFetching}><RefreshCw /></Button><Button variant="ghost" onClick={forget}><Unplug />Desconectar</Button></>}</div>
        {address && <p className="break-all font-mono text-xs text-muted-foreground">Cuenta consultada: {address}</p>}
        {account.isFetching && <p className="text-xs text-muted-foreground">Consultando cuenta en Hyperliquid…</p>}
        {account.isError && <p role="alert" className="text-sm text-destructive">No se pudo consultar la cuenta. Vuelve a intentar.</p>}
      </div>
      <div className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><ShieldCheck className="size-5 text-accent" />API Wallet</h2>
        <Input aria-label="Dirección pública de API Wallet" placeholder="Dirección pública del agente: 0x…" value={agent} onChange={(e) => { setAgent(e.target.value); const value = addressSchema.safeParse(e.target.value); persist('ghost-hl-agent', value.success ? value.data : ''); }} className="font-mono" autoComplete="off" />
        <div className="flex flex-wrap items-center gap-3"><Button asChild variant="outline"><a href={HL_API_WALLETS} target="_blank" rel="noreferrer">Autorizar en Hyperliquid<ExternalLink /></a></Button><span className={authorization && !account.isError ? 'text-success text-sm' : 'text-warning text-sm'}>{!agent ? 'Sin agente seleccionado' : !agentValid.success ? 'Dirección inválida' : !address ? 'Falta la cuenta principal' : account.isError ? 'Sin verificar' : account.isFetching ? 'Verificando…' : authorization ? 'Agente autorizado' : 'No autorizado o vencido'}</span></div>
        {authorization && !account.isError && <p className="text-xs text-muted-foreground">Válido hasta {new Date(authorization.validUntil).toLocaleString('es-ES')}</p>}
        <p className="text-xs text-muted-foreground">Solo direcciones públicas. No introduzcas frases semilla ni claves privadas. La aprobación se firma en Hyperliquid; no activa el bot.</p>
      </div>
    </section>

    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label="Valor de cuenta Perps" value={data ? fmt(data.account.marginSummary.accountValue) : '—'} sub="USDC" />
      <Stat label="Disponible para retirar" value={data ? fmt(data.account.withdrawable) : '—'} sub="USDC" />
      <Stat label="Margen usado" value={data ? fmt(data.account.marginSummary.totalMarginUsed) : '—'} sub="USDC" />
      <Stat label="Órdenes abiertas" value={data ? data.orders.length : '—'} sub="Hyperliquid" />
    </div>
    <p className="border-l-2 border-warning pl-3 text-sm text-warning">Operaciones del bot bloqueadas: faltan ejecución protegida y conciliación verificadas. Conectar una wallet no envía órdenes.</p>

    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Mercados perpetuos <span className="font-mono text-xs text-muted-foreground">{markets.data?.length ?? '—'}</span></h2><div className="flex items-center gap-2"><Search className="size-4 text-muted-foreground" /><Input aria-label="Buscar mercado" placeholder="BTC, ETH, HYPE…" className="w-44" value={search} onChange={(e) => setSearch(e.target.value)} /><Button variant="outline" size="icon" title="Actualizar mercados" aria-label="Actualizar mercados" onClick={() => void markets.refetch()} disabled={markets.isFetching}><RefreshCw /></Button></div></div>
      {markets.isError && <p role="alert" className="text-destructive">Hyperliquid no respondió. No hay precios verificados.</p>}
      <div className="max-h-[520px] overflow-auto border-y border-border"><table className="w-full"><thead className="sticky top-0 bg-background"><tr>{['Perp', 'Precio medio', 'Mark', '24h', 'Volumen 24h (USDC)', 'Funding', 'Máx. apal.'].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead><tbody>{rows.map((m) => {
        const change = Number(m.prevDayPx) > 0 ? (Number(m.markPx) / Number(m.prevDayPx) - 1) * 100 : null;
        return <tr key={m.name} className="border-t border-border/50"><td className={`${td} font-semibold text-primary`}>{m.name}</td><td className={td}>{state === 'live' ? fmtPx(mids[m.name]) : '—'}</td><td className={td}>{fmtPx(m.markPx)}</td><td className={`${td} ${change !== null && change >= 0 ? 'text-success' : 'text-destructive'}`}>{change === null ? '—' : `${fmt(change)}%`}</td><td className={td}>{fmt(m.dayNtlVlm, 0)}</td><td className={td}>{fmt(Number(m.funding) * 100, 4)}%</td><td className={td}>{m.maxLeverage}x</td></tr>;
      })}{!rows.length && <tr><td colSpan={7} className={`${td} text-muted-foreground`}>{markets.isPending ? 'Cargando mercados…' : 'Sin mercados disponibles'}</td></tr>}</tbody></table></div>
    </section>
    <section className="space-y-3"><h2 className="text-lg font-semibold">Posiciones de la cuenta</h2><div className="overflow-x-auto border-y border-border"><table className="w-full"><thead><tr>{['Perp', 'Cantidad', 'Entrada', 'Apal.', 'PnL no realizado', 'Liquidación'].map((h) => <th className={th} key={h}>{h}</th>)}</tr></thead><tbody>{data?.account.assetPositions.map(({ position: p }) => <tr key={p.coin} className="border-t border-border/50"><td className={td}>{p.coin}</td><td className={td}>{p.szi}</td><td className={td}>{fmtPx(p.entryPx)}</td><td className={td}>{p.leverage.value}x</td><td className={`${td} ${Number(p.unrealizedPnl) >= 0 ? 'text-success' : 'text-destructive'}`}>{fmt(p.unrealizedPnl)}</td><td className={td}>{fmtPx(p.liquidationPx)}</td></tr>)}{!data?.account.assetPositions.length && <tr><td className={`${td} text-muted-foreground`} colSpan={6}>{data ? 'Sin posiciones abiertas en esta cuenta' : 'Cuenta sin consultar'}</td></tr>}</tbody></table></div></section>
    <a className="text-xs text-primary" href="https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/nonces-and-api-wallets" target="_blank" rel="noreferrer">Documentación oficial: API Wallets ↗</a>
  </main>;
}