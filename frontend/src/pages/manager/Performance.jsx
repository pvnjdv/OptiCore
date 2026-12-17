import { PerformanceOverview } from '../../components/analytics/Overview';
import React, { useEffect, useState } from 'react';
import { getAllPages } from '../../services/pagination';
import { useSelector } from 'react-redux';
import api from '../../services/api';
import toast from 'react-hot-toast';

export default function ManagerPerformance() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [team, setTeam] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ employee: '', period_start: '', period_end: '', summary: '', overall_rating: '' });
  const { user } = useSelector(state => state.auth);
  const load = async () => {
    try { const [goals, reviews, members] = await Promise.all([getAllPages('/performance/goals/'), getAllPages('/performance/reviews/'), getAllPages('/employees/subordinates/')]); setData({ goals, reviews }); setTeam(members); setError(''); }
    catch { setError('Could not load team performance.'); }
  };
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, []);
  const save = async event => {
    event.preventDefault();
    if (form.period_end < form.period_start) { toast.error('End date must be on or after start date.'); return; }
    try {
      const review = await api.post('/performance/reviews/', { ...form, employee: Number(form.employee), reviewer: user.id, review_type: 'MANAGER', overall_rating: form.overall_rating || null });
      await api.post(`/performance/reviews/${review.id}/submit/`);
      setOpen(false); setForm({ employee: '', period_start: '', period_end: '', summary: '', overall_rating: '' }); toast.success('Review submitted.'); await load();
    } catch { toast.error('Could not submit the review.'); }
  };
  return <div className="overview-page"><div className="page-header"><div><h1 className="page-title">Team performance</h1><p className="overview-subtitle">Goals and reviews for your direct reports.</p></div><div className="flex gap-2"><button className="btn btn-secondary" onClick={load}>Refresh</button><button className="btn btn-primary" onClick={() => setOpen(true)}>Create review</button></div></div>
    <div className="page-content">{error ? <p role="alert">{error}</p> : !data ? <p>Loading…</p> : <>
      <PerformanceOverview goals={data.goals} reviews={data.reviews} /><h2 className="overview-section-title">Team goals</h2>{data.goals.length ? <div className="overview-goal-list">{data.goals.map(goal => <article className="department-tile" key={goal.id}><h3>{goal.title}</h3><p>{goal.owner_name}</p><small>Progress: {goal.progress_value}{goal.target_value ? ` / ${goal.target_value}` : ''} {goal.unit}</small></article>)}</div> : <p>No team goals available.</p>}
      <h2 className="overview-section-title">Team reviews</h2>{data.reviews.length ? <div className="overview-goal-list">{data.reviews.map(review => <article className="department-tile" key={review.id}><h3>{review.employee_name}</h3><p>{review.summary || 'No summary provided.'}</p><small>{review.status} · {review.period_start} – {review.period_end}</small></article>)}</div> : <p>No team reviews available.</p>}
    </>}</div>
    {open && <div className="modal-overlay"><div className="modal-content" role="dialog" aria-modal="true" aria-label="Create review"><div className="modal-header"><h2>Create review</h2><button className="modal-close" type="button" onClick={() => setOpen(false)} aria-label="Close">×</button></div><form onSubmit={save}>
      <div className="form-group"><label className="form-label" htmlFor="review-employee">Team member</label><select id="review-employee" className="form-control" required value={form.employee} onChange={e => setForm({ ...form, employee: e.target.value })}><option value="">Select team member</option>{team.map(person => <option key={person.id} value={person.user}>{person.user_details?.full_name}</option>)}</select></div>
      {[['period_start', 'Period start', 'date'], ['period_end', 'Period end', 'date'], ['overall_rating', 'Rating (1–5)', 'number']].map(([name, label, type]) => <div className="form-group" key={name}><label className="form-label" htmlFor={`review-${name}`}>{label}</label><input id={`review-${name}`} className="form-control" type={type} required={name !== 'overall_rating'} min={type === 'number' ? 1 : undefined} max={type === 'number' ? 5 : undefined} step={type === 'number' ? '0.1' : undefined} value={form[name]} onChange={e => setForm({ ...form, [name]: e.target.value })} /></div>)}
      <div className="form-group"><label className="form-label" htmlFor="review-summary">Summary</label><textarea id="review-summary" className="form-control" rows="4" value={form.summary} onChange={e => setForm({ ...form, summary: e.target.value })} /></div>
      <div className="modal-actions"><button className="btn btn-secondary" type="button" onClick={() => setOpen(false)}>Cancel</button><button className="btn btn-primary" type="submit">Submit review</button></div>
    </form></div></div>}
  </div>;
}
