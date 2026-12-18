import React, { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { getAllPages } from '../../services/pagination';
import api from '../../services/api';
import { buildRows, displayStatus, employeeName, ReviewPanel, WorkPanel } from '../shared/PerformanceRecords';
import '../hr/EmployeePerformance.css';

const emptyReview = { employee: '', period_start: '', period_end: '', summary: '', overall_rating: '' };
const tabs = { reviews: 'Reviews', work: 'Work', goals: 'Goals' };

export default function ManagerPerformance() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [panel, setPanel] = useState('reviews');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyReview);
  const [draftId, setDraftId] = useState(null);
  const user = useSelector(state => state.auth.user);
  const load = async () => {
    try {
      const [goals, reviews, members, tasks] = await Promise.all([
        getAllPages('/performance/goals/'), getAllPages('/performance/reviews/'),
        getAllPages('/employees/subordinates/'), getAllPages('/tasks/'),
      ]);
      setData({ goals, reviews, members, tasks });
      setError('');
    } catch { setError('Could not load team performance.'); }
  };
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, []);
  const rows = useMemo(() => data ? buildRows(data.members, data.reviews, data.tasks) : [], [data]);
  const detail = rows.find(row => row.person.id === selected) || rows[0];
  const assignedGoals = data?.goals.filter(goal => goal.owner === detail?.person.user) ?? [];

  async function save(event) {
    event.preventDefault();
    if (form.period_end < form.period_start) { toast.error('End date must be on or after start date.'); return; }
    setSaving(true);
    try {
      let id = draftId;
      const fields = { ...form, employee: Number(form.employee), reviewer: user.id, review_type: 'MANAGER', overall_rating: form.overall_rating || null };
      if (id) {
        await api.patch(`/performance/reviews/${id}/`, fields);
      } else {
        const review = await api.post('/performance/reviews/', fields);
        id = review.id;
        setDraftId(id);
      }
      await api.post(`/performance/reviews/${id}/submit/`);
      setOpen(false);
      setDraftId(null);
      const reviewed = rows.find(row => row.person.user === fields.employee);
      if (reviewed) setSelected(reviewed.person.id);
      setPanel('reviews');
      toast.success('Review submitted.');
      await load();
    } catch { toast.error('Could not submit the review.'); }
    finally { setSaving(false); }
  }

  return <div className="employee-performance-page">
    <header className="page-header"><div><h1 className="page-title">Team performance</h1><p>Reviews and work delivery for your direct reports.</p></div>
      <button className="btn btn-primary" disabled={!rows.length} onClick={() => {
        setDraftId(null); setForm({ ...emptyReview, employee: String(detail.person.user) }); setOpen(true);
      }}>Create review</button>
    </header>
    {error && <p role="alert">{error}</p>}
    {!data && !error && <p role="status">Loading team performance…</p>}
    {data && <div className="employee-performance-layout">
      <section className="employee-performance-directory" aria-label="Direct reports">
        <header><h2>Direct reports</h2><small>{rows.length}</small></header>
        <ul className="employee-performance-list">{rows.map(row => <li key={row.person.id}>
          <button aria-pressed={row === detail} onClick={() => { setSelected(row.person.id); setPanel('reviews'); }}>
            <span className="employee-performance-person"><strong>{employeeName(row.person)}</strong><small>{row.person.position}</small></span>
            <span className="employee-performance-indicators">{row.latest ? `${Number(row.latest.overall_rating).toFixed(1)} / 5` : 'Unrated'}</span>
          </button>
        </li>)}</ul>
        {!rows.length && <p className="employee-performance-empty">No direct reports.</p>}
      </section>
      {detail && <section className="employee-performance-profile" aria-label={`${employeeName(detail.person)} performance`}>
        <header><div><h2>{employeeName(detail.person)}</h2><p>{detail.person.position} · {detail.person.employee_id}</p></div></header>
        <nav className="employee-performance-tabs" aria-label="Team performance sections">
          {Object.entries(tabs).map(([id, label]) => <button type="button" key={id}
            aria-pressed={panel === id} onClick={() => setPanel(id)}>{label}</button>)}
        </nav>
        {panel === 'reviews' && <ReviewPanel row={detail} />}
        {panel === 'work' && <WorkPanel row={detail} />}
        {panel === 'goals' && <div className="employee-performance-records">
          {assignedGoals.length ? assignedGoals.map(goal => <article key={goal.id}>
            <div><strong>{goal.title}</strong><span className="employee-status">{displayStatus(goal.status)}</span></div>
            <small>{goal.progress_value}{goal.target_value != null && ` / ${goal.target_value}`} {goal.unit}</small>
          </article>) : <p className="employee-performance-empty">No goals assigned.</p>}
        </div>}
      </section>}
    </div>}
    {open && <div className="modal-overlay"><div className="modal-content" role="dialog" aria-modal="true" aria-label="Create review">
      <div className="modal-header"><h2>Create review</h2><button className="modal-close" type="button" onClick={() => setOpen(false)} aria-label="Close">×</button></div>
      <form onSubmit={save}>
        <label className="form-label" htmlFor="review-employee">Team member</label>
        <select id="review-employee" className="form-control" required value={form.employee} onChange={event => setForm({ ...form, employee: event.target.value })}>
          <option value="">Select team member</option>{rows.map(({ person }) => <option key={person.id} value={person.user}>{employeeName(person)}</option>)}
        </select>
        {[['period_start', 'Period start', 'date'], ['period_end', 'Period end', 'date'], ['overall_rating', 'Rating (1–5)', 'number']].map(([name, label, type]) =>
          <label className="form-group mt-4" key={name}>{label}<input className="form-control" type={type} required={name !== 'overall_rating'}
            min={type === 'number' ? 1 : undefined} max={type === 'number' ? 5 : undefined} step={type === 'number' ? '.1' : undefined}
            value={form[name]} onChange={event => setForm({ ...form, [name]: event.target.value })} /></label>)}
        <label className="form-group mt-4">Summary<textarea className="form-control" rows={4} value={form.summary}
          onChange={event => setForm({ ...form, summary: event.target.value })} /></label>
        <div className="modal-actions"><button className="btn btn-secondary" type="button" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={saving}>{saving ? 'Submitting…' : 'Submit review'}</button></div>
      </form>
    </div></div>}
  </div>;
}
