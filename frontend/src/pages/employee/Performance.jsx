import { PerformanceOverview } from '../../components/analytics/Overview';
import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';

export default function EmployeePerformance() {
  const [goals, setGoals] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = async () => {
    try {
      const [goalData, reviewData] = await Promise.all([getAllPages('/performance/goals/'), getAllPages('/performance/reviews/')]);
      setGoals(goalData); setReviews(reviewData); setError('');
    } catch { setError('Could not load performance information.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, []);
  const updateProgress = async (event, goal) => {
    event.preventDefault();
    const value = event.currentTarget.elements.progress.value;
    try { await api.post(`/performance/goals/${goal.id}/update_progress/`, { progress_value: value }); toast.success('Progress updated.'); await load(); }
    catch { toast.error('Could not update progress.'); }
  };
  return <div className="overview-page"><div className="page-header"><div><h1 className="page-title">My performance</h1><p className="overview-subtitle">Your goals and reviews.</p></div><button className="btn btn-secondary" onClick={load}>Refresh</button></div>
    <div className="page-content">{!loading && !error && <PerformanceOverview goals={goals} reviews={reviews} />}<h2 className="overview-section-title">My goals</h2>
      {loading ? <p>Loading…</p> : error ? <p role="alert">{error}</p> : !goals.length ? <p>No goals assigned.</p> :
        <div className="space-y-4">{goals.map(goal => <article className="department-tile" key={goal.id}><h3>{goal.title}</h3><p>{goal.description}</p><p>Progress: {goal.progress_value} {goal.unit || ''}{goal.target_value ? ` / ${goal.target_value} ${goal.unit || ''}` : ''}</p>
          <form className="flex flex-wrap gap-2 items-center" onSubmit={event => updateProgress(event, goal)}><label htmlFor={`goal-${goal.id}`}>Update progress</label><input className="form-control" style={{ width: '10rem' }} id={`goal-${goal.id}`} name="progress" type="number" min="0" step="any" defaultValue={goal.progress_value} required /><button className="btn btn-primary" type="submit">Save</button></form>
        </article>)}</div>}
      <h2 className="overview-section-title">My reviews</h2>
      {!loading && !error && (!reviews.length ? <p>No reviews available.</p> : <div className="space-y-4">{reviews.map(review => <article className="department-tile" key={review.id}><h3>{review.review_type} review</h3><p>{review.period_start} – {review.period_end}</p><p>{review.summary || 'No summary provided.'}</p><small>Status: {review.status}{review.overall_rating != null ? ` · Rating: ${review.overall_rating}` : ''}</small></article>)}</div>)}
    </div>
  </div>;
}
