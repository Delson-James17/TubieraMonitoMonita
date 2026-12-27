import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/useAuth';

type Contest = { id: string; title: string; slug: string; created_at: string };
type Prize = { id: string; label: string; color: string; position: number };
type Person = { id: string; name: string; access_token: string };
type Assignment = { person_id: string; attempt_no: number; prize_id: string };
type Spin = { id: string; person_id: string; prize_id: string; spun_at: string; assignment: { attempt_no: number }; person: { name: string }; prize: { label: string } };

const palette = ['#e9bc68', '#dc8067', '#83b998', '#7d9de0', '#c08ad5', '#65bac0', '#e29a54', '#9ab96d'];
export default function RouletteAdminPage() {
  const { user } = useAuth();
  const [contests, setContests] = useState<Contest[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [spins, setSpins] = useState<Spin[]>([]);
  const [title, setTitle] = useState('Ninong Roulette');
  const [names, setNames] = useState('');
  const [prizeText, setPrizeText] = useState('₱10\n₱50\n₱100\n₱1,000');
  const [attempts, setAttempts] = useState(3);
  const [newPersonName, setNewPersonName] = useState('');
  const [newPrizeLabel, setNewPrizeLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadContests = async () => {
    if (!user) return;
    const { data, error: loadError } = await supabase.from('roulette_contests').select('id,title,slug,created_at').eq('created_by', user.id).order('created_at', { ascending: false });
    if (loadError) setError('Could not load roulette contests. Run the Ninong Roulette database setup first.');
    else { setContests(data ?? []); if (!selectedId && data?.[0]) setSelectedId(data[0].id); }
    setLoading(false);
  };
  useEffect(() => { void loadContests(); }, [user]);
  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    const load = async () => {
      const [prizeResult, peopleResult, assignmentResult, spinResult] = await Promise.all([
        supabase.from('roulette_prizes').select('id,label,color,position').eq('contest_id', selectedId).order('position'),
        supabase.from('roulette_people').select('id,name,access_token').eq('contest_id', selectedId).order('name'),
        supabase.from('roulette_assignments').select('person_id,attempt_no,prize_id').eq('contest_id', selectedId).order('attempt_no'),
        supabase.from('roulette_spins').select('id,person_id,prize_id,spun_at,assignment:roulette_assignments(attempt_no),person:roulette_people(name),prize:roulette_prizes(label)').order('spun_at', { ascending: false }),
      ]);
      if (!active) return;
      const issue = prizeResult.error || peopleResult.error || assignmentResult.error || spinResult.error;
      if (issue) setError('Could not load roulette setup or results.');
      setPrizes(prizeResult.data ?? []); setPeople(peopleResult.data ?? []); setAssignments(assignmentResult.data ?? []);
      setSpins(((spinResult.data ?? []) as unknown as Spin[]).filter(spin => (peopleResult.data ?? []).some(person => person.id === spin.person_id)));
    };
    void load(); return () => { active = false; };
  }, [selectedId]);

  const createContest = async (event: FormEvent) => {
    event.preventDefault(); if (!user || busy) return;
    const personNames = [...new Set(names.split('\n').map(value => value.trim()).filter(Boolean))];
    const labels = prizeText.split('\n').map(value => value.trim()).filter(Boolean);
    if (!personNames.length || labels.length < 2) { setError('Add at least one participant and two prize entries.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const { data: contest, error: contestError } = await supabase.from('roulette_contests').insert({ title: title.trim(), created_by: user.id }).select('id,title,slug,created_at').single();
      if (contestError || !contest) throw contestError ?? new Error('Could not create contest.');
      const { data: savedPrizes, error: prizeError } = await supabase.from('roulette_prizes').insert(labels.map((label, position) => ({ contest_id: contest.id, label, position, color: palette[position % palette.length] }))).select('id,label,color,position').order('position');
      if (prizeError || !savedPrizes) throw prizeError ?? new Error('Could not save prizes.');
      const { data: savedPeople, error: peopleError } = await supabase.from('roulette_people').insert(personNames.map(name => ({ contest_id: contest.id, name }))).select('id,name,access_token');
      if (peopleError || !savedPeople) throw peopleError ?? new Error('Could not save participants.');
      const rows = savedPeople.flatMap((person, personIndex) => Array.from({ length: attempts }, (_, index) => ({ contest_id: contest.id, person_id: person.id, attempt_no: index + 1, prize_id: savedPrizes[(personIndex + index) % savedPrizes.length].id })));
      const { error: assignmentError } = await supabase.from('roulette_assignments').insert(rows);
      if (assignmentError) throw assignmentError;
      setContests(current => [contest, ...current]); setSelectedId(contest.id); setPrizes(savedPrizes); setPeople(savedPeople); setAssignments(rows); setNotice('Contest created. Review each assigned prize below before sharing the links.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create roulette contest.'); }
    finally { setBusy(false); }
  };
  const assignPrize = async (personId: string, attemptNo: number, prizeId: string) => {
    const contest = contests.find(item => item.id === selectedId); if (!contest || busy) return;
    setBusy(true); setError(''); setNotice('');
    const { data, error: saveError } = await supabase.from('roulette_assignments').upsert({ contest_id: selectedId, person_id: personId, attempt_no: attemptNo, prize_id: prizeId }, { onConflict: 'person_id,attempt_no' }).select('person_id,attempt_no,prize_id').single();
    if (saveError || !data) setError('Could not update the assigned prize.'); else { setAssignments(current => [...current.filter(row => row.person_id !== personId || row.attempt_no !== attemptNo), data]); setNotice('Prize assignment saved.'); }
    setBusy(false);
  };
  const addPerson = async (event: FormEvent) => {
    event.preventDefault(); const name = newPersonName.trim();
    if (!selected || !name || busy) return;
    setBusy(true); setError('');
    const { data: person, error: personError } = await supabase.from('roulette_people').insert({ contest_id: selected.id, name }).select('id,name,access_token').single();
    if (personError || !person) { setError('Could not add participant. Check that their name is unique.'); setBusy(false); return; }
    const rows = Array.from({ length: Math.max(1, ...assignments.map(row => row.attempt_no)) }, (_, index) => ({ contest_id: selected.id, person_id: person.id, attempt_no: index + 1, prize_id: prizes[index % prizes.length].id }));
    const { error: rowsError } = await supabase.from('roulette_assignments').insert(rows);
    if (rowsError) setError('Participant was added, but their assignments need review.');
    else setAssignments(current => [...current, ...rows]);
    setPeople(current => [...current, person].sort((a, b) => a.name.localeCompare(b.name))); setNewPersonName(''); setBusy(false);
  };
  const addPrize = async (event: FormEvent) => {
    event.preventDefault(); const label = newPrizeLabel.trim();
    if (!selected || !label || busy) return;
    setBusy(true); setError('');
    const { data, error: prizeError } = await supabase.from('roulette_prizes').insert({ contest_id: selected.id, label, position: prizes.length, color: palette[prizes.length % palette.length] }).select('id,label,color,position').single();
    if (prizeError || !data) setError('Could not add prize entry.'); else { setPrizes(current => [...current, data]); setNewPrizeLabel(''); setNotice('Prize entry added to the wheel.'); }
    setBusy(false);
  };
  const addAttempt = async () => {
    if (!selected || busy || !people.length || !prizes.length) return;
    const attemptNo = Math.max(0, ...assignments.map(row => row.attempt_no)) + 1;
    if (attemptNo > 20) { setError('A contest can have up to 20 attempts per participant.'); return; }
    setBusy(true); setError('');
    const rows = people.map((person, index) => ({ contest_id: selected.id, person_id: person.id, attempt_no: attemptNo, prize_id: prizes[index % prizes.length].id }));
    const { error: saveError } = await supabase.from('roulette_assignments').insert(rows);
    if (saveError) setError('Could not add an attempt for every participant.'); else { setAssignments(current => [...current, ...rows]); setNotice(`Attempt ${attemptNo} added for every participant. Review assigned prizes before sharing.`); }
    setBusy(false);
  };
  const copy = async (url: string, message: string) => { try { await navigator.clipboard.writeText(url); setNotice(message); setError(''); } catch { setError('Copy is unavailable. Select and copy the link directly.'); } };
  const selected = contests.find(contest => contest.id === selectedId);
  const baseUrl = selected ? `${window.location.origin}/roulette/${selected.slug}` : '';
  const resultCount = (personId: string) => spins.filter(spin => spin.person_id === personId).length;

  return <main className="auth-root"><section className="auth-box roulette-admin" style={{ maxWidth: 1080 }}>
    <p className="eyebrow">Admin · Predetermined prizes</p><h1 className="auth-title">Ninong Roulette 🎡</h1><p className="intro">Create a wheel, set every participant’s result, and share their private spin links.</p>
    {error && <p className="auth-error" role="alert">{error}</p>}{notice && <p className="notice" role="status">{notice}</p>}
    <div className="roulette-admin-grid"><aside><h2 className="roulette-section-title">Your contests</h2>{loading ? <p role="status">Loading…</p> : contests.length ? <div className="participant-list">{contests.map(contest => <button key={contest.id} className={`roulette-contest-choice ${selectedId === contest.id ? 'selected-event' : ''}`} onClick={() => { setSelectedId(contest.id); setError(''); setNotice(''); }}>{contest.title}<small>{new Date(contest.created_at).toLocaleDateString()}</small></button>)}</div> : <p className="empty">Create your first roulette.</p>}
      <form className="auth-form roulette-create" onSubmit={event => void createContest(event)}><h2 className="roulette-section-title">New contest</h2><label className="auth-field">Contest name<input required maxLength={120} value={title} onChange={event => setTitle(event.target.value)} /></label><label className="auth-field">Participants, one per line<textarea required rows={4} value={names} onChange={event => setNames(event.target.value)} placeholder={'Delson\nHazel\nJames'} /></label><label className="auth-field">Wheel prize entries, one per line<textarea required rows={4} value={prizeText} onChange={event => setPrizeText(event.target.value)} /></label><label className="auth-field">Attempts per participant<input type="number" min={1} max={20} value={attempts} onChange={event => setAttempts(Number(event.target.value))} /></label><button className="auth-button" disabled={busy}>{busy ? 'Creating…' : 'Create roulette'}</button></form></aside>
      <section>{selected ? <><h2 className="roulette-section-title">{selected.title}</h2><p className="helper">{prizes.length} wheel entries · {people.length} participants · {spins.length} spins recorded</p><div className="roulette-share"><p><strong>Contest link</strong><br /><span>{baseUrl}</span></p><button className="auth-button secondary" onClick={() => void copy(baseUrl, 'Contest URL copied. Each participant still needs their private link.')}>Copy URL</button></div><p className="helper">Share each participant’s private link. The wheel result is selected by the saved assignment and recorded securely.</p>
      <div className="roulette-manage-forms"><form onSubmit={event => void addPerson(event)}><label className="auth-field">Add participant<input required maxLength={80} value={newPersonName} onChange={event => setNewPersonName(event.target.value)} placeholder="Participant name" /></label><button className="auth-button secondary" disabled={busy}>Add participant</button></form><form onSubmit={event => void addPrize(event)}><label className="auth-field">Add wheel entry<input required maxLength={80} value={newPrizeLabel} onChange={event => setNewPrizeLabel(event.target.value)} placeholder="Prize label" /></label><button className="auth-button secondary" disabled={busy}>Add prize</button></form></div><button className="auth-button secondary" disabled={busy || people.length === 0 || Math.max(0, ...assignments.map(row => row.attempt_no)) >= 20} onClick={() => void addAttempt()}>+ Add one attempt for everyone</button>
      <div className="roulette-table-wrap"><table className="roulette-table"><thead><tr><th>Participant</th>{Array.from({ length: Math.max(0, ...assignments.map(row => row.attempt_no)) }, (_, index) => <th key={index}>Try {index + 1}</th>)}<th>Progress</th><th>Private link</th></tr></thead><tbody>{people.map(person => <tr key={person.id}><th scope="row">{person.name}</th>{assignments.filter(row => row.person_id === person.id).sort((a, b) => a.attempt_no - b.attempt_no).map(row => <td key={row.attempt_no}><select aria-label={`${person.name} attempt ${row.attempt_no} prize`} value={row.prize_id} disabled={busy || spins.some(spin => spin.person_id === person.id && (spin.assignment as unknown as { attempt_no: number }).attempt_no === row.attempt_no)} onChange={event => void assignPrize(person.id, row.attempt_no, event.target.value)}>{prizes.map(prize => <option key={prize.id} value={prize.id}>{prize.label}</option>)}</select></td>)}<td>{resultCount(person.id)} / {assignments.filter(row => row.person_id === person.id).length}</td><td><button className="auth-button secondary" onClick={() => void copy(`${baseUrl}?participant=${person.access_token}`, `Private roulette link copied for ${person.name}.`)}>Copy link</button></td></tr>)}</tbody></table></div>
      <h2 className="roulette-section-title roulette-results-title">Spin history</h2>{spins.length ? <div className="roulette-history">{spins.map(spin => <div className="roulette-history-row" key={spin.id}><strong>{spin.person.name}</strong><span>Attempt {spin.assignment.attempt_no}</span><span>{spin.prize.label}</span><time>{new Date(spin.spun_at).toLocaleString()}</time></div>)}</div> : <p className="empty">Spin results will appear here.</p>}
      </> : <p className="empty">Choose a contest or create a new one.</p>}</section></div><p className="roulette-back"><Link to="/admin">← Back to My events</Link></p>
  </section></main>;
}
