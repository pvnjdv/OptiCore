import NeedsAttention from '../../components/dashboard/NeedsAttention';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../services/api';

export default function ManagerDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = async () => {
    try { setData(await api.get('/dashboard/manager/')); setError(''); }
    catch { setError('Could not load team data.'); }
  };
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, []);
  const metrics = data && [
    ['Team members', data.team_members], ['Present today', data.present_today],
    ['Pending leaves', data.pending_leaves], ['Active projects', data.active_projects],
    ['Open tasks', data.open_tasks], ['Completed tasks', data.completed_tasks],
  ];
  return <div><div className="page-header"><h1 className="page-title">Manager dashboard</h1><button className="btn btn-secondary" onClick={load}>Refresh</button></div>
    <div className="page-content">{error ? <p role="alert">{error}</p> : !data ? <p>Loading team data…</p> : <>
      <NeedsAttention role="MANAGER" /><div className="department-grid">{metrics.map(([label, value]) => <div className="department-tile" key={label}><p>{label}</p><strong className="text-2xl">{value}</strong></div>)}</div>
      <div className="flex flex-wrap gap-3 mt-6"><Link className="btn btn-primary" to="/manager/tasks">Manage tasks</Link><Link className="btn btn-secondary" to="/manager/leaves">Review leave</Link><Link className="btn btn-secondary" to="/manager/attendance-history">Attendance history & corrections</Link><Link className="btn btn-secondary" to="/manager/employees">View team</Link></div>
    </>}</div>
  </div>;
}
