import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameState, PlayerId } from '../engine';
import type { ClientMsg, RoomInfo, ServerMsg } from './protocol';

export interface Session { code: string; seat: PlayerId; token: string }

// Per-tab, so a page refresh resumes the duel while two tabs on one computer stay separate players.
const KEY = 'divawars.session';
const load = (): Session | null => {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); } catch { return null; }
};
const save = (s: Session | null) => (s ? sessionStorage.setItem(KEY, JSON.stringify(s)) : sessionStorage.removeItem(KEY));

const wsUrl = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

/** Connection to the game server with automatic reconnect + resume. */
export function useOnline() {
  const [status, setStatus] = useState<'connecting' | 'open' | 'closed'>('connecting');
  const [session, setSession] = useState<Session | null>(load);
  const [view, setView] = useState<GameState | null>(null);
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [error, setError] = useState('');
  const ws = useRef<WebSocket | null>(null);

  const reset = useCallback(() => {
    save(null);
    setSession(null);
    setView(null);
    setRoom(null);
  }, []);

  useEffect(() => {
    let stopped = false;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout>;
    const connect = () => {
      const sock = new WebSocket(wsUrl());
      ws.current = sock;
      setStatus('connecting');
      sock.onopen = () => {
        retry = 0;
        setStatus('open');
        const s = load();
        if (s) sock.send(JSON.stringify({ t: 'resume', code: s.code, token: s.token } satisfies ClientMsg));
      };
      sock.onmessage = (e) => {
        const m = JSON.parse(String(e.data)) as ServerMsg;
        if (m.t === 'joined') {
          const s = { code: m.code, seat: m.seat, token: m.token };
          save(s);
          setSession(s);
          setError('');
        } else if (m.t === 'state') setView(m.view);
        else if (m.t === 'room') setRoom(m.room);
        else if (m.t === 'error') {
          setError(m.message);
          if (m.fatal) reset();
        }
      };
      sock.onclose = () => {
        if (stopped || ws.current !== sock) return;
        setStatus('closed');
        timer = setTimeout(connect, Math.min(5000, 500 * 2 ** retry++));
      };
    };
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      ws.current?.close();
    };
  }, [reset]);

  const send = useCallback((m: ClientMsg) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify(m));
      setError('');
    } else setError('Not connected to the server — reconnecting…');
  }, []);

  const leave = useCallback(() => {
    send({ t: 'leave' });
    reset();
  }, [send, reset]);

  return { status, session, view, room, error, send, leave };
}
