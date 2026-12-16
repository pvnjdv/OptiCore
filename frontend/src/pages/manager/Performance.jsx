import React, { useEffect, useState } from 'react';
import { getAllPages } from '../../services/pagination';

export default function ManagerPerformance() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = async () => {
    try { const [goals, reviews] = await Promise.all([getAllPages('/performance/goals/'), getAllPages('/performance/reviews/')]); setData({ goals, reviews }); setError(''); }
    catch { setError('Could not load team performance.'); }
  };
  useEffect(() => { load(); }, []);
  return <div><div className="page-header"><h1 className="page-title">Team performance</h1><button className="btn btn-secondary" onClick={load}>Refresh</button></div>
    <div className="page-content">{error ? <p role="alert">{error}</p> : !data ? <p>Loading…</p> : <>
      <h2 className="text-lg font-semibold mb-4">Team goals</h2>{data.goals.length ? <div className="department-grid">{data.goals.map(goal => <article className="department-tile" key={goal.id}><h3>{goal.title}</h3><p>{goal.owner_name}</p><small>Progress: {goal.progress_value}{goal.target_value ? ` / ${goal.target_value}` : ''} {goal.unit}</small></article>)}</div> : <p>No team goals available.</p>}
      <h2 className="text-lg font-semibold mt-8 mb-4">Team reviews</h2>{data.reviews.length ? <div className="department-grid">{data.reviews.map(review => <article className="department-tile" key={review.id}><h3>{review.employee_name}</h3><p>{review.summary || 'No summary provided.'}</p><small>{review.status} · {review.period_start} – {review.period_end}</small></article>)}</div> : <p>No team reviews available.</p>}
    </>}</div>
  </div>;
}
