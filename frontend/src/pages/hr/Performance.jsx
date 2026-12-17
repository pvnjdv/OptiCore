import { PerformanceOverview } from '../../components/analytics/Overview';
import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';

const emptyGoal = { owner: '', title: '', description: '', target_value: '', unit: '', due_date: '' };

export default function HRPerformance() {
  const [employees, setEmployees] = useState([]);
  const [goals, setGoals] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [form, setForm] = useState(emptyGoal);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = async () => {
    try {
      const [people, goalData, reviewData] = await Promise.all([getAllPages('/employees/'), getAllPages('/performance/goals/'), getAllPages('/performance/reviews/')]);
      setEmployees(people.filter(person => person.status === 'ACTIVE')); setGoals(goalData); setReviews(reviewData); setError('');
    } catch { setError('Could not load performance data.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, []);
  const save = async event => {
    event.preventDefault();
    try {
      await api.post('/performance/goals/', { ...form, owner: Number(form.owner), target_value: form.target_value || null, due_date: form.due_date || null });
      setOpen(false); setForm(emptyGoal); toast.success('Goal assigned.'); await load();
    } catch { toast.error('Could not assign the goal.'); }
  };
  return <div className="overview-page"><div className="page-header"><div><h1 className="page-title">Performance</h1><p className="overview-subtitle">Goals and reviews across the organization.</p></div><button className="btn btn-primary" onClick={() => setOpen(true)}>Assign goal</button></div>
    <div className="page-content">{error ? <p role="alert">{error}</p> : loading ? <p>Loading performance data…</p> : <>
      <PerformanceOverview goals={goals} reviews={reviews} /><h2 className="overview-section-title">Employee goals</h2>{goals.length ? <div className="overview-goal-list">{goals.map(goal => <article className="department-tile" key={goal.id}><h3>{goal.title}</h3><p>{goal.owner_name}</p><small>Progress: {goal.progress_value}{goal.target_value ? ` / ${goal.target_value}` : ''} {goal.unit}</small></article>)}</div> : <p>No goals assigned.</p>}
      <h2 className="overview-section-title">Reviews</h2>{reviews.length ? <div className="overview-goal-list">{reviews.map(review => <article className="department-tile" key={review.id}><h3>{review.employee_name}</h3><p>{review.summary || 'No summary provided.'}</p><small>{review.status} · {review.period_start} – {review.period_end}</small></article>)}</div> : <p>No reviews available.</p>}
    </>}</div>
    {open && <div className="modal-overlay"><div className="modal-content" role="dialog" aria-modal="true" aria-label="Assign goal"><div className="modal-header"><h2>Assign goal</h2><button type="button" className="modal-close" onClick={() => setOpen(false)} aria-label="Close">×</button></div>
      <form onSubmit={save}><label className="form-label" htmlFor="goal-owner">Employee</label><select id="goal-owner" className="form-control" required value={form.owner} onChange={e => setForm({ ...form, owner: e.target.value })}><option value="">Select employee</option>{employees.map(person => <option key={person.id} value={person.user}>{person.user_details?.full_name}</option>)}</select>
        {[['title', 'Goal', 'text', true], ['description', 'Description', 'text', false], ['target_value', 'Target', 'number', false], ['unit', 'Unit', 'text', false], ['due_date', 'Due date', 'date', false]].map(([name, label, type, required]) => <div className="form-group mt-4" key={name}><label className="form-label" htmlFor={`goal-${name}`}>{label}</label><input className="form-control" id={`goal-${name}`} type={type} min={type === 'number' ? 0 : undefined} step={type === 'number' ? 'any' : undefined} required={required} value={form[name]} onChange={e => setForm({ ...form, [name]: e.target.value })} /></div>)}
        <div className="modal-actions"><button className="btn btn-secondary" type="button" onClick={() => setOpen(false)}>Cancel</button><button className="btn btn-primary" type="submit">Assign goal</button></div>
      </form>
    </div></div>}
  </div>;
}
