import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';

type Prize = { id: string; label: string; color: string; position: number };
type HistoryItem = { attempt: number; label: string; spun_at: string };
type WheelState = { title: string; name: string; prizes: Prize[]; history: HistoryItem[]; remaining: number };
type SpinResult = { name: string; attempt: number; prize: string; prize_id: string; position: number };

export default function RoulettePage() {
  const [search] = useSearchParams();
  const token = search.get('participant') ?? '';
  const [state, setState] = useState<WheelState | null>(null);
  const [loading, setLoading] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [winner, setWinner] = useState<SpinResult | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!token) { setError('Open the private roulette link shared by your organizer.'); setLoading(false); return; }
    setLoading(true); setError('');
    const { data, error: rpcError } = await supabase.rpc('roulette_public_state', { participant_token: token });
    if (rpcError || !data) setError('This private roulette link is invalid or unavailable. Ask your organizer for a fresh link.');
    else setState(data as WheelState);
    setLoading(false);
  }, [token]);
  useEffect(() => { void load(); }, [load]);
  const spin = async () => {
    if (spinning || !state?.remaining) return;
    setSpinning(true); setWinner(null); setError('');
    const { data, error: spinError } = await supabase.rpc('roulette_spin', { participant_token: token });
    if (spinError || !data) { setError(spinError?.message || 'Could not record your spin.'); setSpinning(false); void load(); return; }
    const result = data as SpinResult;
    const target = (360 - ((result.position + 0.5) * 360 / state.prizes.length) % 360 + 360) % 360;
    setRotation(current => current + 6 * 360 + ((target - current % 360 + 360) % 360));
    await new Promise(resolve => window.setTimeout(resolve, 5700));
    setWinner(result); setSpinning(false);
    setState(current => current ? { ...current, remaining: Math.max(0, current.remaining - 1), history: [...current.history, { attempt: result.attempt, label: result.prize, spun_at: new Date().toISOString() }] } : current);
  };
  const segment = state?.prizes.length ? 360 / state.prizes.length : 360;
  const wheelBackground = state?.prizes.length ? `conic-gradient(${state.prizes.map((prize, index) => `${prize.color} ${index * segment}deg ${(index + 1) * segment}deg`).join(',')})` : '#35483d';
  return <main className="auth-root"><section className="auth-box roulette-player text-center">
    <p className="eyebrow">A little spin, a lovely surprise</p><h1 className="auth-title">Ninong Roulette 🎡</h1>
    {loading ? <p role="status">Setting up your wheel…</p> : error && !state ? <p className="auth-error" role="alert">{error}</p> : state ? <>
      <p className="intro">{state.title}<br /><strong className="roulette-player-name">Hi, {state.name}!</strong></p>
      <div className={`roulette-wheel-frame ${spinning ? 'roulette-is-spinning' : ''}`}><span className="roulette-pointer" aria-hidden="true">▼</span><div className="roulette-wheel" style={{ background: wheelBackground, transform: `rotate(${rotation}deg)` }}><div className="roulette-wheel-labels">{state.prizes.map((prize, index) => <span key={prize.id} style={{ transform: `rotate(${index * segment + segment / 2}deg) translateY(-clamp(72px, 17vw, 116px)) rotate(90deg)` }}>{prize.label}</span>)}</div><div className="roulette-wheel-hub">🎁</div></div></div>
      <section className="roulette-prize-list" aria-label="Prizes on the wheel"><h2>Prizes on the wheel</h2><div>{state.prizes.map(prize => <span className="roulette-prize-chip" key={prize.id}><i style={{ backgroundColor: prize.color }} aria-hidden="true" />{prize.label}</span>)}</div></section>
      {error && <p className="auth-error" role="alert">{error}</p>}
      {winner && <div className="roulette-winner" role="status" aria-live="polite"><span aria-hidden="true">✨</span><h2>Congratulations, {winner.name}!</h2><p>You won <strong>{winner.prize}</strong> on attempt {winner.attempt}!</p></div>}
      <button className="auth-button roulette-spin-button" disabled={spinning || state.remaining === 0} onClick={() => void spin()}>{spinning ? 'Spinning…' : state.remaining ? 'SPIN' : 'No attempts left'}</button>
      <p className="helper">{state.remaining} {state.remaining === 1 ? 'attempt' : 'attempts'} remaining</p>
      {state.history.length > 0 && <section className="roulette-player-history"><h2 className="roulette-section-title">Your results</h2>{state.history.map(item => <div className="roulette-history-row" key={item.attempt}><strong>Attempt {item.attempt}</strong><span>{item.label}</span><time>{new Date(item.spun_at).toLocaleDateString()}</time></div>)}</section>}
    </> : null}
    <p className="roulette-back"><Link to="/">Monito Monita</Link></p>
  </section></main>;
}
