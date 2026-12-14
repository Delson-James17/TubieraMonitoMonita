import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
interface GiftEvent { id: string; title: string; expires_at: string | null }
export default function EventPage() {
  const { id } = useParams();
  const [event, setEvent] = useState<GiftEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true); setError('');
      try {
        const { data, error: eventError } = await supabase.from('events').select('id,title,expires_at').eq('id', id).single();
        if (eventError || !data) throw new Error('This invitation is unavailable. Check the link with your organizer.');
        if (active) setEvent(data);
      } catch (err) { if (active) setError(err instanceof Error ? err.message : 'Could not load event.'); }
      finally { if (active) setLoading(false); }
    }; void load(); return () => { active = false; };
  }, [id]);
  const expired = event?.expires_at && new Date(event.expires_at).getTime() <= Date.now();
  return <main className="auth-root"><section className="auth-box"><p className="eyebrow">A special invitation</p><h1 className="auth-title">You’re invited!</h1><div className="invitation-card"><span className="invitation-sparkle" aria-hidden="true">✦ 🎄 ✦</span><h2>{event?.title ?? 'Year End Party 2026'}</h2><p>Join us for the fun, surprises, and gift giving. Choose your name below to see your special surprise.</p></div>
    {loading ? <p role="status">Loading your exchange…</p> : error ? <p className="auth-error" role="alert">{error}</p> : expired ? <p className="notice">This event has expired. Contact your organizer.</p> : <><p>Your organizer will send each participant a private reveal link. Open only the link sent to you.</p></>}
  </section></main>;
}
