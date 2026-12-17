import { PerformanceOverview } from '../../components/analytics/Overview';
import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import './WorkspacePages.css';
import { getAllPages } from '../../services/pagination';

const emptyGoal = { owner: '', title: '', description: '', target_value: '', unit: '', due_date: '' };
const groupBy = (records, field) => records.reduce((groups, record) => {
  const key = record[field];
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(record);
  return groups;
}, new Map());
const displayStatus = value => (value || '').replaceAll('_', ' ').toLowerCase();

export default function HRPerformance() {
  const [employees, setEmployees] = useState([]);
  const [goals, setGoals] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [followUp, setFollowUp] = useState('');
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
      const [people, goalData, reviewData, taskData] = await Promise.all([getAllPages('/employees/'), getAllPages('/performance/goals/'), getAllPages('/performance/reviews/'), getAllPages('/tasks/')]);
      setEmployees(people.filter(person => person.status === 'ACTIVE')); setGoals(goalData); setReviews(reviewData); setTasks(taskData); setError('');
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
  const rows = useMemo(() => {
    const local = new Date();
    const today = `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}-${String(local.getDate()).padStart(2, '0')}`;
    const goalsByOwner = groupBy(goals, 'owner');
    const reviewsByEmployee = groupBy(reviews, 'employee');
    const tasksByEmployee = groupBy(tasks, 'assigned_to');
    return employees.map(employee => {
      const employeeGoals = goalsByOwner.get(employee.user) || [];
      const employeeReviews = reviewsByEmployee.get(employee.user) || [];
      const employeeTasks = tasksByEmployee.get(employee.id) || [];
      const rated = employeeReviews
        .filter(review => ['SUBMITTED', 'APPROVED'].includes(review.status) && review.overall_rating != null)
        .sort((a, b) => b.period_end.localeCompare(a.period_end) || b.id - a.id);
      const overdueGoals = employeeGoals.filter(goal => goal.due_date && goal.due_date < today
        && ['OPEN', 'IN_PROGRESS'].includes(goal.status));
      const overdueTasks = employeeTasks.filter(task => task.due_date && task.due_date < today
        && !['COMPLETED', 'CANCELLED'].includes(task.status));
      return {
        employee, goals: employeeGoals, reviews: employeeReviews, tasks: employeeTasks,
        achieved: employeeGoals.filter(goal => goal.status === 'ACHIEVED').length,
        completed: employeeTasks.filter(task => task.status === 'COMPLETED').length,
        rating: rated.length ? (rated.reduce((sum, review) => sum + Number(review.overall_rating), 0) / rated.length).toFixed(1) : null,
        latest: rated[0], overdueGoals, overdueTasks,
      };
    });
  }, [employees, goals, reviews, tasks]);
  const departments = [...new Set(employees.map(employee => employee.department_name).filter(Boolean))].sort();
  const matchesFollowUp = row => {
    if (followUp === 'overdue') return row.overdueGoals.length + row.overdueTasks.length > 0;
    if (followUp === 'unreviewed') return !row.latest;
    return true;
  };
  const filtered = rows.filter(row => matchesFollowUp(row) && (!department || row.employee.department_name === department) && `${row.employee.user_details?.full_name || ''} ${row.employee.employee_id} ${row.employee.position || ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  if (followUp === 'overdue') filtered.sort((a, b) =>
    (b.overdueGoals.length + b.overdueTasks.length) - (a.overdueGoals.length + a.overdueTasks.length));
  const overdueCount = rows.filter(row => row.overdueGoals.length || row.overdueTasks.length).length;
  const reviewedCount = rows.filter(row => row.latest).length;
  const selectedRow = rows.find(row => row.employee.id === selected);
  return <div className="overview-page"><div className="page-header"><div><h1 className="page-title">Performance</h1><p className="overview-subtitle">Review employee goals and completed reviews across the organization.</p></div><div className="overview-actions"><button className="btn btn-secondary" onClick={load}>Refresh</button><button className="btn btn-primary" onClick={() => setOpen(true)}>Assign goal</button></div></div>
    <div className="page-content">{error ? <p role="alert">{error}</p> : loading ? <p>Loading performance data…</p> : <>
      <dl className="workspace-panel workspace-details p-4 mb-4">
        <div><dt>Active employees</dt><dd>{rows.length}</dd></div>
        <div><dt>With a recorded rating</dt><dd>{reviewedCount} / {rows.length}</dd></div>
        <div><dt>With overdue goals or tasks</dt><dd>{overdueCount}</dd></div>
      </dl>
      <PerformanceOverview goals={goals} reviews={reviews} />
      <div className="performance-heading"><div><h2 className="overview-section-title">Employee performance</h2><p>Follow-up is based on overdue goals and tasks. Review coverage is shown separately.</p></div><div className="performance-filters"><label><span className="sr-only">Search employees</span><input className="form-control" placeholder="Search employees" value={search} onChange={event => setSearch(event.target.value)} /></label><label><span className="sr-only">Filter by department</span><select className="form-control" value={department} onChange={event => setDepartment(event.target.value)}><option value="">All departments</option>{departments.map(name => <option key={name}>{name}</option>)}</select></label>
        <label><span className="sr-only">Follow-up filter</span><select className="form-control" value={followUp} onChange={event => setFollowUp(event.target.value)}>
          <option value="">All records</option><option value="overdue">Overdue goals or tasks</option><option value="unreviewed">No recorded rating</option>
        </select></label></div></div>
      <div className="table-responsive"><table className="table"><thead><tr><th>Employee</th><th>Department</th><th>Goals achieved</th><th>Tasks completed</th><th>Overdue</th><th>Average rating</th><th>Latest review period</th><th>Details</th></tr></thead><tbody>{filtered.map(({ employee, goals: personGoals, tasks: personTasks, achieved, completed, overdueGoals, overdueTasks, rating, latest }) => <tr key={employee.id}><td><strong>{employee.user_details?.full_name || employee.employee_id}</strong><br /><small>{employee.position}</small></td><td>{employee.department_name || 'Unassigned'}</td><td>{achieved} / {personGoals.length}</td><td>{completed} / {personTasks.length}</td><td>{overdueGoals.length} goals · {overdueTasks.length} tasks</td><td>{rating === null ? '—' : `${rating} / 5`}</td><td>{latest ? latest.period_end : '—'}</td><td><button className="btn btn-secondary" type="button" onClick={() => setSelected(selected === employee.id ? null : employee.id)}>{selected === employee.id ? 'Close' : 'View'}</button></td></tr>)}</tbody></table>{!filtered.length && <p className="overview-empty">No active employees match these filters.</p>}</div>
      {selectedRow && <section className="performance-details" aria-label={`${selectedRow.employee.user_details?.full_name || 'Employee'} performance details`}><div className="performance-heading"><div><h2 className="overview-section-title">{selectedRow.employee.user_details?.full_name || selectedRow.employee.employee_id}</h2><p>{selectedRow.employee.position} · {selectedRow.employee.department_name || 'Unassigned'}</p></div><button className="btn btn-secondary" onClick={() => setSelected(null)}>Close details</button></div>
        <div className="overview-chart-grid"><section><h3 className="overview-section-title">Goals</h3>{selectedRow.goals.length ? <div className="performance-records">{selectedRow.goals.map(goal => <article key={goal.id}><strong>{goal.title}</strong><p>{goal.description || 'No description provided.'}</p><small>{displayStatus(goal.status)} · {goal.progress_value}{goal.target_value ? ` / ${goal.target_value}` : ''} {goal.unit || ''}{goal.due_date ? ` · Due ${goal.due_date}` : ''}</small></article>)}</div> : <p className="overview-empty">No goals assigned.</p>}</section>
        <section><h3 className="overview-section-title">Reviews</h3>{selectedRow.reviews.length ? <div className="performance-records">{selectedRow.reviews.map(review => <article key={review.id}><strong>{review.period_start} – {review.period_end}</strong><p>{review.summary || 'No summary provided.'}</p><small>{displayStatus(review.status)}{review.overall_rating != null ? ` · ${review.overall_rating} / 5` : ''}{review.reviewer_name ? ` · ${review.reviewer_name}` : ''}</small></article>)}</div> : <p className="overview-empty">No reviews available.</p>}</section></div>
        <section className="performance-records mt-4">
          <h3 className="overview-section-title">Overdue tasks</h3>
          {selectedRow.overdueTasks.length ? selectedRow.overdueTasks.map(task => <article key={task.id}>
            <strong>{task.title}</strong><p>Due {task.due_date} · {displayStatus(task.status)}</p>
          </article>) : <p>No overdue tasks recorded.</p>}
        </section>
      </section>}
    </>}</div>
    {open && <div className="modal-overlay"><div className="modal-content" role="dialog" aria-modal="true" aria-label="Assign goal"><div className="modal-header"><h2>Assign goal</h2><button type="button" className="modal-close" onClick={() => setOpen(false)} aria-label="Close">×</button></div>
      <form onSubmit={save}><label className="form-label" htmlFor="goal-owner">Employee</label><select id="goal-owner" className="form-control" required value={form.owner} onChange={e => setForm({ ...form, owner: e.target.value })}><option value="">Select employee</option>{employees.map(person => <option key={person.id} value={person.user}>{person.user_details?.full_name}</option>)}</select>
        {[['title', 'Goal', 'text', true], ['description', 'Description', 'text', false], ['target_value', 'Target', 'number', false], ['unit', 'Unit', 'text', false], ['due_date', 'Due date', 'date', false]].map(([name, label, type, required]) => <div className="form-group mt-4" key={name}><label className="form-label" htmlFor={`goal-${name}`}>{label}</label><input className="form-control" id={`goal-${name}`} type={type} min={type === 'number' ? 0 : undefined} step={type === 'number' ? 'any' : undefined} required={required} value={form[name]} onChange={e => setForm({ ...form, [name]: e.target.value })} /></div>)}
        <div className="modal-actions"><button className="btn btn-secondary" type="button" onClick={() => setOpen(false)}>Cancel</button><button className="btn btn-primary" type="submit">Assign goal</button></div>
      </form></div></div>}
  </div>;
}
