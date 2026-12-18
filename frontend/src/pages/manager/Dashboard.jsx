import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';
import NeedsAttention from '../../components/dashboard/NeedsAttention';
import { MetricGrid, Panel, StatusChart, countStatuses } from '../../components/analytics/Overview';

export default function ManagerDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = async () => {
    try { const [summary, tasks] = await Promise.all([api.get('/dashboard/manager/'), getAllPages('/tasks/')]); setData({ summary, tasks }); setError(''); }
    catch { setError('Could not refresh team data.'); }
  };
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, []);
  const summary = data?.summary;
  const daily = summary?.attendance_today;
  const metrics = summary && [
    { label: 'Team members', value: summary.team_members, note: 'Active direct reports' },
    { label: 'Present today', value: summary.present_today, note: 'Includes late and overtime records' },
    ...(daily ? [
      { label: 'On leave today', value: daily.on_leave, note: 'Approved leave' },
      { label: 'Recorded absent', value: daily.absent, note: 'Attendance marked absent' },
      { label: 'Partial day', value: daily.partial, note: 'Partial, half-day, or early-out attendance' },
      { label: 'No record today', value: daily.unrecorded, note: 'No attendance or approved leave' },
    ] : []),
    { label: 'Pending leave', value: summary.pending_leaves, note: 'Direct-report requests awaiting review' },
    { label: 'Active projects', value: summary.active_projects, note: 'In progress' },
    { label: 'Open tasks', value: summary.open_tasks, note: `${summary.completed_tasks} completed` },
  ];
  return <div className="overview-page"><div className="page-header"><div><h1 className="page-title">Manager dashboard</h1><p className="overview-subtitle">Your team, projects and items needing attention.</p></div><div className="overview-actions"><Link className="btn btn-secondary" to="/manager/assist?prompt=Summarize%20my%20workspace">Ask my assistant</Link><button className="btn btn-secondary" onClick={load}>Refresh</button><Link className="btn btn-primary" to="/manager/tasks">Manage tasks</Link></div></div>
    {error && <p className="employee-form-error" role="alert">{error}</p>}
    {!data ? <div className="overview-panel">{error ? 'Team data is unavailable.' : 'Loading team data…'}</div> : <div className="overview-stack"><MetricGrid items={metrics} /><NeedsAttention role="MANAGER" /><div className="overview-chart-grid"><StatusChart title="Team tasks by status" description="Tasks assigned on projects you manage" data={countStatuses(data.tasks, ['TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED', 'CANCELLED'])} /><Panel title="Quick access" description="Review and manage your direct reports"><div className="overview-actions"><Link className="btn btn-secondary" to="/manager/leaves">Leave requests</Link><Link className="btn btn-secondary" to="/manager/attendance-history">Attendance</Link><Link className="btn btn-secondary" to="/manager/employees">My team</Link><Link className="btn btn-secondary" to="/manager/performance">Performance</Link></div></Panel></div></div>}
  </div>;
}
