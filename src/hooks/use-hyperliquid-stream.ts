import { useEffect, useState } from 'react';
import { HL_WS, parseMids } from '@/lib/hyperliquid';

export function useHyperliquidStream() {
  const [mids, setMids] = useState<Record<string, string>>({});
  const [state, setState] = useState<'connecting' | 'live' | 'offline'>('connecting');
  useEffect(() => {
    let disposed = false;
    let socket: WebSocket | null = null;
    let reconnect: ReturnType<typeof setTimeout> | undefined;
    let lastAt = 0;
    const open = () => {
      if (disposed) return;
      setState('connecting');
      socket = new WebSocket(HL_WS);
      socket.onopen = () => socket?.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'allMids' } }));
      socket.onmessage = (event) => {
        try {
          const data = parseMids(JSON.parse(String(event.data)));
          if (data) { lastAt = Date.now(); setMids(data); setState('live'); }
        } catch { /* Ignore non-market frames; never fabricate a quote. */ }
      };
      socket.onerror = () => socket?.close();
      socket.onclose = () => {
        if (disposed) return;
        setState('offline'); setMids({});
        reconnect = setTimeout(open, 5000);
      };
    };
    open();
    const heartbeat = setInterval(() => {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ method: 'ping' }));
      if (lastAt && Date.now() - lastAt > 15000) { setState('offline'); setMids({}); socket?.close(); }
    }, 5000);
    return () => { disposed = true; clearTimeout(reconnect); clearInterval(heartbeat); socket?.close(); };
  }, []);
  return { mids, state };
}