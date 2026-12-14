import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/useAuth';
import { generateDerangement } from '../utils/derangement';

export default function CreateEventPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [title, setTitle] = useState('Year End Party 2026');
  const [names, setNames] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rollingName, setRollingName] = useState('');
  const participantList = names.split('\n').map(n => n.trim()).filter(Boolean);
  useEffect(() => {
    if (!loading || participantList.length === 0) return;
    let index = 0;
    setRollingName(participantList[0]);
    const timer = window.setInterval(() => {
      index = (index + 1) % participantList.length;
      setRollingName(participantList[index]);
    }, 100);
    return () => window.clearInterval(timer);
  }, [loading, names]);
  const createEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || loading) return;
    setError('');
    if (participantList.length < 2) return setError('Add at least two participants.');
    if (new Set(participantList.map(n => n.toLocaleLowerCase())).size !== participantList.length) return setError('Each participant needs a unique name. Add a surname or initial for names that repeat.');
    if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) return setError('Choose an expiration date in the future.');
    setLoading(true);
    const startedAt = Date.now();
    try {
      const assignments = generateDerangement(participantList);
      const { data: event, error: eventError } = await supabase.from('events').insert({ title: title.trim(), created_by: user.id, expires_at: expiresAt ? new Date(expiresAt).toISOString() : null }).select('id').single();
      if (eventError) throw eventError;
      const { error: participantsError } = await supabase.from('participants').insert(participantList.map((name, index) => ({ event_id: event.id, name, assigned_to: assignments[index], reveal_token: crypto.randomUUID() })));
      if (participantsError) {
        const { error: cleanupError } = await supabase.from('events').delete().eq('id', event.id);
        if (cleanupError) throw new Error('Participants could not be saved. An empty event remains in My events.');
        throw participantsError;
      }
      await new Promise(resolve => window.setTimeout(resolve, Math.max(0, 1400 - (Date.now() - startedAt))));
      navigate(`/event/${event.id}`);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create your event. Please try again.'); }
    finally { setLoading(false); }
  };
  return <main className="auth-root"><section className="auth-box" style={{ maxWidth: 620 }}>
    <p className="eyebrow">A little mystery. A lot of joy.</p>
    <h1 className="auth-title">Bring your people together 🎁</h1>
    <p className="intro">Create a Monito Monita exchange, invite your group, and let the surprises begin.</p>
    {error && <p className="auth-error" role="alert">{error}</p>}
    <form className="auth-form" onSubmit={createEvent}>
      <div className="auth-field"><label htmlFor="title">What’s the occasion?</label><input id="title" required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} placeholder="The Tubiera family gift exchange" /></div>
      <div className="auth-field"><label htmlFor="expires">Link expiration <span className="helper">(optional)</span></label><input id="expires" type="datetime-local" value={expiresAt} onChange={e => setExpiresAt(e.target.value)} /><p className="helper">Uses your local time. Leave empty to keep the event open.</p></div>
      <div className="auth-field"><label htmlFor="names">Who’s joining? <span className="badge">{participantList.length} participants</span></label><textarea id="names" required rows={6} value={names} onChange={e => setNames(e.target.value)} placeholder={'Delson\nJames\nHazel\nAira'} aria-describedby="names-help" /><p id="names-help" className="helper">One unique name per line. Names will be drawn as soon as your exchange is created.</p></div>
      {loading && <div className="draw-animation" role="status" aria-live="polite"><span className="draw-animation-icon" aria-hidden="true">🎁</span><strong>Shuffling names…</strong><span className="rolling-name">{rollingName}</span></div>}
      <button className="auth-button" disabled={loading}>{loading ? 'Drawing names…' : 'Create gift exchange →'}</button>
    </form>
  </section></main>;
}
