import { PerformanceOverview } from '../../components/analytics/Overview';
import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';

const emptyGoal = { owner: '', title: '', description: '', target_value: '', unit: '', due_date: '' };
const displayStatus = value => (value || '').replaceAll('_', ' ').toLowerCase();

export default function HRPerformance() {
  const [employees, setEmployees] = useState([]);
  const [goals, setGoals] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [form, setForm] = useState(emptyGoal);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [selected, setSelected] = useState(null);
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
  const rows = useMemo(() => employees.map(employee => {
    const employeeGoals = goals.filter(goal => goal.owner === employee.user);
    const employeeReviews = reviews.filter(review => review.employee === employee.user);
    const rated = employeeReviews.filter(review => ['SUBMITTED', 'APPROVED'].includes(review.status) && review.overall_rating != null && Number.isFinite(Number(review.overall_rating)));
    const latest = [...employeeReviews].sort((a, b) => (b.period_end || '').localeCompare(a.period_end || ''))[0];
    return { employee, goals: employeeGoals, reviews: employeeReviews, achieved: employeeGoals.filter(goal => goal.status === 'ACHIEVED').length,
      rating: rated.length ? (rated.reduce((sum, review) => sum + Number(review.overall_rating), 0) / rated.length).toFixed(1) : null, latest };
  }), [employees, goals, reviews]);
  const departments = [...new Set(employees.map(employee => employee.department_name).filter(Boolean))].sort();
  const filtered = rows.filter(row => (!department || row.employee.department_name === department) && `${row.employee.user_details?.full_name || ''} ${row.employee.employee_id} ${row.employee.position || ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  const selectedRow = rows.find(row => row.employee.id === selected);
  return <div className="overview-page"><div className="page-header"><div><h1 className="page-title">Performance</h1><p className="overview-subtitle">Review employee goals and completed reviews across the organization.</p></div><div className="overview-actions"><button className="btn btn-secondary" onClick={load}>Refresh</button><button className="btn btn-primary" onClick={() => setOpen(true)}>Assign goal</button></div></div>
    <div className="page-content">{error ? <p role="alert">{error}</p> : loading ? <p>Loading performance data…</p> : <>
      <PerformanceOverview goals={goals} reviews={reviews} />
      <div className="performance-heading"><div><h2 className="overview-section-title">Employee performance</h2><p>Ratings average submitted and approved reviews. Select an employee to see their records.</p></div><div className="performance-filters"><label><span className="sr-only">Search employees</span><input className="form-control" placeholder="Search employees" value={search} onChange={event => setSearch(event.target.value)} /></label><label><span className="sr-only">Filter by department</span><select className="form-control" value={department} onChange={event => setDepartment(event.target.value)}><option value="">All departments</option>{departments.map(name => <option key={name}>{name}</option>)}</select></label></div></div>
      <div className="table-responsive"><table className="table"><thead><tr><th>Employee</th><th>Department</th><th>Goals achieved</th><th>Reviews</th><th>Average rating</th><th>Latest review period</th><th>Details</th></tr></thead><tbody>{filtered.map(({ employee, goals: personGoals, reviews: personReviews, achieved, rating, latest }) => <tr key={employee.id}><td><strong>{employee.user_details?.full_name || employee.employee_id}</strong><br /><small>{employee.position}</small></td><td>{employee.department_name || 'Unassigned'}</td><td>{achieved} / {personGoals.length}</td><td>{personReviews.length}</td><td>{rating === null ? '—' : `${rating} / 5`}</td><td>{latest ? latest.period_end : '—'}</td><td><button className="btn btn-secondary" type="button" onClick={() => setSelected(selected === employee.id ? null : employee.id)}>{selected === employee.id ? 'Close' : 'View'}</button></td></tr>)}</tbody></table>{!filtered.length && <p className="overview-empty">No active employees match these filters.</p>}</div>
      {selectedRow && <section className="performance-details" aria-label={`${selectedRow.employee.user_details?.full_name || 'Employee'} performance details`}><div className="performance-heading"><div><h2 className="overview-section-title">{selectedRow.employee.user_details?.full_name || selectedRow.employee.employee_id}</h2><p>{selectedRow.employee.position} · {selectedRow.employee.department_name || 'Unassigned'}</p></div><button className="btn btn-secondary" onClick={() => setSelected(null)}>Close details</button></div>
        <div className="overview-chart-grid"><section><h3 className="overview-section-title">Goals</h3>{selectedRow.goals.length ? <div className="performance-records">{selectedRow.goals.map(goal => <article key={goal.id}><strong>{goal.title}</strong><p>{goal.description || 'No description provided.'}</p><small>{displayStatus(goal.status)} · {goal.progress_value}{goal.target_value ? ` / ${goal.target_value}` : ''} {goal.unit || ''}{goal.due_date ? ` · Due ${goal.due_date}` : ''}</small></article>)}</div> : <p className="overview-empty">No goals assigned.</p>}</section>
        <section><h3 className="overview-section-title">Reviews</h3>{selectedRow.reviews.length ? <div className="performance-records">{selectedRow.reviews.map(review => <article key={review.id}><strong>{review.period_start} – {review.period_end}</strong><p>{review.summary || 'No summary provided.'}</p><small>{displayStatus(review.status)}{review.overall_rating != null ? ` · ${review.overall_rating} / 5` : ''}{review.reviewer_name ? ` · ${review.reviewer_name}` : ''}</small></article>)}</div> : <p className="overview-empty">No reviews available.</p>}</section></div>
      </section>}
    </>}</div>
    {open && <div className="modal-overlay"><div className="modal-content" role="dialog" aria-modal="true" aria-label="Assign goal"><div className="modal-header"><h2>Assign goal</h2><button type="button" className="modal-close" onClick={() => setOpen(false)} aria-label="Close">×</button></div>
      <form onSubmit={save}><label className="form-label" htmlFor="goal-owner">Employee</label><select id="goal-owner" className="form-control" required value={form.owner} onChange={e => setForm({ ...form, owner: e.target.value })}><option value="">Select employee</option>{employees.map(person => <option key={person.id} value={person.user}>{person.user_details?.full_name}</option>)}</select>
        {[['title', 'Goal', 'text', true], ['description', 'Description', 'text', false], ['target_value', 'Target', 'number', false], ['unit', 'Unit', 'text', false], ['due_date', 'Due date', 'date', false]].map(([name, label, type, required]) => <div className="form-group mt-4" key={name}><label className="form-label" htmlFor={`goal-${name}`}>{label}</label><input className="form-control" id={`goal-${name}`} type={type} min={type === 'number' ? 0 : undefined} step={type === 'number' ? 'any' : undefined} required={required} value={form[name]} onChange={e => setForm({ ...form, [name]: e.target.value })} /></div>)}
        <div className="modal-actions"><button className="btn btn-secondary" type="button" onClick={() => setOpen(false)}>Cancel</button><button className="btn btn-primary" type="submit">Assign goal</button></div>
      </form></div></div>}
  </div>;
}
