import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';
import { buildRows, displayStatus, ReviewPanel, WorkPanel } from '../shared/PerformanceRecords';
import '../hr/EmployeePerformance.css';

const tabs = { reviews: 'Reviews', work: 'Work', goals: 'Goals' };

export default function EmployeePerformance() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState('reviews');
  const load = async () => {
    setLoading(true);
    try {
      const [person, goals, reviews, tasks] = await Promise.all([
        api.get('/employees/my_profile/').catch(failure => {
          if (failure.response?.status === 404) return null;
          throw failure;
        }), getAllPages('/performance/goals/'),
        getAllPages('/performance/reviews/'), getAllPages('/tasks/'),
      ]);
      setData({ person, goals, reviews, tasks });
      setError('');
    } catch { setError('Could not load performance information.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, []);

  const updateProgress = async (event, goal) => {
    event.preventDefault();
    try {
      await api.post(`/performance/goals/${goal.id}/update_progress/`, { progress_value: event.currentTarget.elements.progress.value });
      toast.success('Progress updated.');
      await load();
    } catch { toast.error('Could not update progress.'); }
  };

  const detail = data?.person ? buildRows([data.person], data.reviews, data.tasks)[0] : null;
  return <div className="employee-performance-page">
    <header className="page-header">
      <div><h1 className="page-title">My performance</h1><p>Your reviews, assigned work, and development goals.</p></div>
      <button className="btn btn-secondary" disabled={loading} onClick={load}>{loading ? 'Refreshing…' : 'Refresh'}</button>
    </header>
    {error && <p role="alert">{error}</p>}
    {!data && loading && <p role="status">Loading performance…</p>}
    {data && <section className="employee-performance-profile" aria-label="My performance records">
      {!detail ? <p className="employee-performance-empty">No employee profile is linked to this account.</p> : <>
        <dl className="employee-performance-stats compact">
          <div><dt>Latest recorded rating</dt><dd>{detail.latest ? `${Number(detail.latest.overall_rating).toFixed(1)} / 5` : 'Unrated'}</dd></div>
          <div><dt>Work completed</dt><dd>{detail.completed.length} / {detail.assigned.length}</dd></div>
          <div><dt>Overdue work</dt><dd>{detail.overdue.length}</dd></div>
        </dl>
        <nav className="employee-performance-tabs" aria-label="My performance sections">
          {Object.entries(tabs).map(([id, label]) => <button type="button" key={id}
            aria-pressed={panel === id} onClick={() => setPanel(id)}>{label}</button>)}
        </nav>
        {panel === 'reviews' && <ReviewPanel row={detail} />}
        {panel === 'work' && <WorkPanel row={detail} />}
        {panel === 'goals' && <div className="employee-performance-records">
          {data.goals.length ? data.goals.map(goal => <article key={goal.id}>
            <div><strong>{goal.title}</strong><span className="employee-status">{displayStatus(goal.status)}</span></div>
            {goal.description && <p>{goal.description}</p>}
            <small>{goal.progress_value}{goal.target_value != null && ` / ${goal.target_value}`} {goal.unit}</small>
            <form className="employee-goal-form" onSubmit={event => updateProgress(event, goal)}>
              <label>Update progress<input className="form-control" name="progress" type="number" min="0" step="any" defaultValue={goal.progress_value} required /></label>
              <button className="btn btn-primary">Save</button>
            </form>
          </article>) : <p className="employee-performance-empty">No goals assigned.</p>}
        </div>}
      </>}
    </section>}
  </div>;
}
