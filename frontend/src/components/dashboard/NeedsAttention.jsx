import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getAllPages } from '../../services/pagination';

export default function NeedsAttention({ role }) {
  const [counts, setCounts] = useState(null);
  const [error, setError] = useState(false);
  const base = role === 'ADMIN_HR' ? '/hr' : '/manager';
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [leaves, tasks, corrections, reviews] = await Promise.all([
          getAllPages('/leaves/leave-requests/?status=PENDING'), getAllPages('/tasks/'), getAllPages('/attendance-corrections/'), getAllPages('/performance/reviews/')
        ]);
        const today = new Date(); today.setHours(0, 0, 0, 0);
        if (active) { setCounts({ leaves: leaves.length, overdue: tasks.filter(t => t.due_date && new Date(`${t.due_date}T00:00:00`) < today && !['COMPLETED', 'CANCELLED'].includes(t.status)).length, corrections: corrections.filter(c => c.status === 'PENDING' && c.can_review).length, reviews: reviews.filter(r => r.status === (role === 'ADMIN_HR' ? 'SUBMITTED' : 'DRAFT')).length }); setError(false); }
      } catch { if (active) setError(true); }
    };
    load(); const timer = setInterval(load, 30000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  return <section className="overview-panel overview-attention"><h2 className="overview-section-title">Needs attention</h2>
    {error ? <p>Could not load action items.</p> : !counts ? <p>Loading action items…</p> : <div className="overview-attention-links">
      <Link to={`${base}/leaves`}>{counts.leaves} pending leave requests</Link><Link to={`${base}/tasks`}>{counts.overdue} overdue tasks</Link><Link to={`${base}/attendance-history`}>{counts.corrections} attendance corrections</Link><Link to={`${base}/performance`}>{counts.reviews} {role === 'ADMIN_HR' ? 'submitted' : 'draft'} reviews</Link>
    </div>}</section>;
}
