import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';
import { MetricGrid, Panel, StatusChart, countStatuses } from '../../components/analytics/Overview';

export default function EmployeeDashboard() {
  const [data, setData] = useState(null);
  const [attendance, setAttendance] = useState(null);
  const [error, setError] = useState('');
  const [attendanceError, setAttendanceError] = useState('');
  const [saving, setSaving] = useState(false);
  const load = async () => {
    try { const [summary, tasks] = await Promise.all([api.get('/dashboard/employee/'), getAllPages('/tasks/')]); setData({ summary, tasks }); setError(''); }
    catch { setError('Could not refresh dashboard data.'); }
    try { const result = await api.get('/current-status/'); setAttendance(result.data); setAttendanceError(''); }
    catch { setAttendanceError('Could not load today’s attendance.'); }
  };
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, []);
  const clock = async () => {
    setSaving(true);
    try { await api.post(attendance?.is_clocked_in ? '/clock-out/' : '/clock-in/', {}); toast.success(attendance?.is_clocked_in ? 'Clocked out.' : 'Clocked in.'); await load(); }
    catch { toast.error('Could not update attendance.'); }
    finally { setSaving(false); }
  };
  const summary = data?.summary;
  const metrics = summary && [
    { label: 'My tasks', value: summary.tasks.total, note: `${summary.tasks.completed} completed` },
    { label: 'Leave balance', value: summary.leave_balance, note: 'Days remaining this year' },
    { label: 'Days present', value: summary.present_days, note: 'Recorded this month' },
    { label: 'Unread notifications', value: summary.unread_notifications, note: 'Updates awaiting your review' },
  ];
  return <div className="overview-page"><div className="page-header"><div><h1 className="page-title">My dashboard</h1><p className="overview-subtitle">Your tasks, attendance and leave at a glance.</p></div><div className="overview-actions"><Link className="btn btn-secondary" to="/employee/assist?prompt=Summarize%20my%20workspace">Ask my assistant</Link><button className="btn btn-secondary" onClick={load}>Refresh</button><Link className="btn btn-primary" to="/employee/tasks">My tasks</Link></div></div>
    {error && <p className="employee-form-error" role="alert">{error}</p>}
    {!data ? <div className="overview-panel">{error ? 'Dashboard data is unavailable.' : 'Loading dashboard…'}</div> : <div className="overview-stack"><MetricGrid items={metrics} />
      <Panel title="Today’s attendance" description="Record the start and end of your workday"><div className="overview-clock"><div>{attendanceError ? <p role="alert">{attendanceError}</p> : !attendance ? 'Loading attendance…' : attendance.is_clocked_in ? `Clocked in${attendance.clock_in_time ? ` at ${new Date(attendance.clock_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}` : attendance.clock_out_time ? 'Clocked out for today' : 'Not clocked in'}</div><div className="overview-actions"><Link className="btn btn-secondary" to="/employee/attendance-history">History & corrections</Link><button className="btn btn-primary" onClick={clock} disabled={saving || !attendance || !!attendanceError || !!attendance?.clock_out_time}>{saving ? 'Saving…' : attendance?.is_clocked_in ? 'Clock out' : attendance?.clock_out_time ? 'Clocked out' : 'Clock in'}</button></div></div></Panel>
      <div className="overview-chart-grid"><StatusChart title="My tasks by status" description="Current status of your assigned tasks" data={countStatuses(data.tasks, ['TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED', 'CANCELLED'])} /><Panel title="Quick access" description="Your employee workspace"><div className="overview-actions"><Link className="btn btn-secondary" to="/employee/leaves">Request leave</Link><Link className="btn btn-secondary" to="/employee/performance">My performance</Link><Link className="btn btn-secondary" to="/employee/payslip">Payslips</Link><Link className="btn btn-secondary" to="/employee/profile">Profile</Link></div></Panel></div>
    </div>}
  </div>;
}
