import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/useAuth';
import { generateDerangement } from '../utils/derangement';
interface GiftEvent { id: string; title: string; created_at: string; expires_at: string | null }
interface Participant { id: string; name: string; assigned_to: string | null; reveal_token: string }
export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<GiftEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingPeople, setLoadingPeople] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [assignmentsUnlocked, setAssignmentsUnlocked] = useState(false);
  const [organizerPassword, setOrganizerPassword] = useState('');
  const [deletingEventId, setDeletingEventId] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  useEffect(() => {
    let active = true;
    if (!user) return;
    void supabase.from('events').select('id,title,created_at,expires_at').eq('created_by', user.id).order('created_at', { ascending: false }).then(({ data, error }) => {
      if (!active) return;
      if (error) setError('Could not load your events. Refresh to try again.');
      else { setEvents(data ?? []); setSelectedEventId(data?.[0]?.id ?? ''); }
      setLoadingEvents(false);
    }); return () => { active = false; };
  }, [user]);
  useEffect(() => {
    let active = true;
    if (!selectedEventId) return;
    void supabase.from('participants').select('id,name,assigned_to,reveal_token').eq('event_id', selectedEventId).order('name').then(({ data, error }) => {
      if (!active) return;
      if (error) setError('Could not load participants. Select the event again to retry.');
      else setParticipants(data ?? []);
      setLoadingPeople(false);
    }); return () => { active = false; };
  }, [selectedEventId]);
  const selected = events.find(e => e.id === selectedEventId);
  const expired = !!selected?.expires_at && new Date(selected.expires_at).getTime() <= Date.now();
  const hasDraw = participants.some(p => p.assigned_to);
  const duplicateRecipients = Object.entries(participants.reduce<Record<string, number>>((counts, p) => {
    if (p.assigned_to) counts[p.assigned_to] = (counts[p.assigned_to] ?? 0) + 1;
    return counts;
  }, {})).filter(([, count]) => count > 1);
  const saveEventTitle = async () => {
    const title = titleDraft.trim();
    if (!selected || !user || !title || busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const { data, error: updateError } = await supabase.from('events').update({ title }).eq('id', selected.id).eq('created_by', user.id).select('id,title').single();
      if (updateError || !data) throw updateError ?? new Error('Event label could not be updated.');
      setEvents(current => current.map(event => event.id === data.id ? { ...event, title: data.title } : event));
      setTitleDraft(data.title);
      setEditingTitle(false);
      setNotice('Event label updated. Participants will see it on their invitation links.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update the event label.'); }
    finally { setBusy(false); }
  };
  const runDraw = async () => {
    if (busy || loadingPeople || participants.length < 2 || expired) return;
    if (hasDraw && !window.confirm('Run a new draw? This will change existing recipients, including those already revealed.')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const assignments = generateDerangement(participants.map(p => p.name));
      for (let i = 0; i < participants.length; i++) {
        const { data, error } = await supabase.from('participants').update({ assigned_to: assignments[i] }).eq('id', participants[i].id).eq('event_id', selectedEventId).select('id');
        if (error || !data?.length) throw new Error('Draw could not be completed. Some assignments may have changed. Run the draw again before sharing results.');
      }
      setParticipants(participants.map((p, i) => ({ ...p, assigned_to: assignments[i] })));
      const recipientCounts = assignments.reduce<Record<string, number>>((counts, recipient) => {
        counts[recipient] = (counts[recipient] ?? 0) + 1;
        return counts;
      }, {});
      const duplicates = Object.entries(recipientCounts).filter(([, count]) => count > 1);
      setNotice(duplicates.length
        ? `May magkakapareho: ${duplicates.map(([recipient, count]) => `${recipient} (${count} beses)`).join(', ')}.`
        : 'Magkakaiba lahat! Walang naulit na nabunot.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not complete the draw. Please try again.'); }
    finally { setBusy(false); }
  };
  const unlockAssignments = async () => {
    if (!user || !organizerPassword || busy) return;
    setBusy(true); setError('');
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email: user.email!, password: organizerPassword });
      if (authError) throw new Error('Incorrect password. Try again.');
      setAssignmentsUnlocked(true);
      setOrganizerPassword('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not unlock assignments.'); }
    finally { setBusy(false); }
  };
  const deleteEvent = async (event: GiftEvent) => {
    if (busy || deletingEventId) return;
    if (!window.confirm(`Delete “${event.title}” and all of its participants? This cannot be undone.`)) return;
    setBusy(true); setDeletingEventId(event.id); setError(''); setNotice('');
    try {
      const { error: peopleError } = await supabase.from('participants').delete().eq('event_id', event.id);
      if (peopleError) throw peopleError;
      const { error: eventError } = await supabase.from('events').delete().eq('id', event.id).eq('created_by', user!.id);
      if (eventError) throw eventError;
      const remaining = events.filter(item => item.id !== event.id);
      setEvents(remaining);
      setSelectedEventId(remaining[0]?.id ?? '');
      setParticipants([]);
      setAssignmentsUnlocked(false);
      setEditingTitle(false);
      setNotice('Event deleted.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not delete this event. Please try again.'); }
    finally { setBusy(false); setDeletingEventId(''); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/event/${selectedEventId}`); setNotice('Invite link copied!'); }
    catch { setError('Copy is unavailable. Open the event and copy its address.'); }
  };
  const copyParticipantLink = async (participant: Participant) => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/reveal/${selectedEventId}/${participant.reveal_token}`); setNotice(`Private link copied for ${participant.name}. Send it only to them.`); }
    catch { setError('Copy is unavailable.'); }
  };
  return <main className="auth-root"><section className="auth-box" style={{ maxWidth: 1040 }}><p className="eyebrow">The joy starts here</p><h1 className="auth-title">Your gift exchanges</h1><p className="intro">Manage your people, make the draw, and share a little magic.</p>
    {error && <p className="auth-error" role="alert">{error}</p>}{notice && <p className="notice" role="status">{notice}</p>}
    <div className="dashboard-grid"><aside><div className="actions"><Link className="button" to="/create">+ New exchange</Link></div>{loadingEvents ? <p role="status">Loading events…</p> : events.length === 0 ? <p className="empty">Your first exchange is waiting to happen.</p> : <div className="participant-list">{events.map(e => <div className={`participant-row event-card ${selectedEventId === e.id ? 'selected-event' : ''}`} key={e.id}><button className="event-select" disabled={busy} aria-pressed={selectedEventId === e.id} onClick={() => { if (selectedEventId === e.id) return; setLoadingPeople(true); setParticipants([]); setSelectedEventId(e.id); setAssignmentsUnlocked(false); setEditingTitle(false); setError(''); setNotice(''); }}><span>{e.title}</span><small>{new Date(e.created_at).toLocaleDateString()} · {e.expires_at && new Date(e.expires_at).getTime() <= Date.now() ? 'Expired' : 'Open'}</small></button><button type="button" className="delete-event" disabled={busy} onClick={() => void deleteEvent(e)}>{deletingEventId === e.id ? 'Deleting…' : 'Delete'}</button></div>)}</div>}</aside>
    <div>{selected ? <><div className="event-title-heading"><h2>{selected.title}</h2><button className="auth-button secondary edit-title-button" disabled={busy} onClick={() => { setTitleDraft(selected.title); setEditingTitle(true); }}>Edit label</button></div>{editingTitle && <form className="edit-title-form" onSubmit={e => { e.preventDefault(); void saveEventTitle(); }}><label htmlFor="event-title">Event label</label><input id="event-title" maxLength={120} required autoFocus value={titleDraft} onChange={e => setTitleDraft(e.target.value)} /><div className="actions"><button className="auth-button" disabled={busy || !titleDraft.trim()}>{busy ? 'Saving…' : 'Save label'}</button><button type="button" className="auth-button secondary" disabled={busy} onClick={() => setEditingTitle(false)}>Cancel</button></div></form>}<p className="helper">{participants.length} participants · {expired ? 'Event expired' : hasDraw ? 'Assignments available' : 'Ready for a draw'}</p><div className="actions"><button className="auth-button" onClick={runDraw} disabled={busy || loadingPeople || participants.length < 2 || expired}>{busy ? 'Drawing…' : hasDraw ? 'Re-draw names' : 'Run the draw'}</button><button className="auth-button secondary" disabled={busy} onClick={copy}>Copy invite</button><Link className="button secondary" to={`/event/${selectedEventId}`}>Open event</Link></div>{duplicateRecipients.length > 0 && <p className="auth-error" role="status">May magkakapareho: {duplicateRecipients.map(([recipient, count]) => `${recipient} (${count} beses)`).join(', ')}.</p>}{hasDraw && duplicateRecipients.length === 0 && <p className="notice" role="status">Magkakaiba lahat! Walang naulit na nabunot.</p>}<div className="organizer-lock"><div className="d-flex justify-content-between align-items-center gap-2"><div><strong>Organizer assignments</strong><p className="helper">{assignmentsUnlocked ? 'Names are visible.' : 'Names are hidden. Enter your account password to check them.'}</p></div>{assignmentsUnlocked && <button className="auth-button secondary" onClick={() => setAssignmentsUnlocked(false)}>🔒 Lock names</button>}</div>{!assignmentsUnlocked && <form className="unlock-form" onSubmit={e => { e.preventDefault(); void unlockAssignments(); }}><label className="sr-only" htmlFor="organizer-password">Account password</label><input id="organizer-password" type="password" autoComplete="current-password" value={organizerPassword} onChange={e => setOrganizerPassword(e.target.value)} placeholder="Organizer account password" required /><button className="auth-button" disabled={busy || !organizerPassword}>{busy ? 'Checking…' : '🔓 Unlock names'}</button></form>}</div>{loadingPeople ? <p role="status">Loading participants…</p> : <div className="participant-list">{participants.map(p => <div className="participant-row" key={p.id}><span>{p.name}</span><strong>{assignmentsUnlocked ? p.assigned_to ?? 'Not drawn' : hasDraw ? '🔒 Hidden' : 'Not drawn'}</strong>{assignmentsUnlocked && <button className="auth-button secondary" onClick={() => void copyParticipantLink(p)}>Copy private link</button>}</div>)}{participants.length === 0 && <p className="empty">No participants in this event.</p>}</div>}</> : <p className="empty">Create an exchange to get started.</p>}</div></div>
  </section></main>;
}
