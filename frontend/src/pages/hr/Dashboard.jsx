import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import toast from 'react-hot-toast';
import api from '../../services/api';
import NeedsAttention from '../../components/dashboard/NeedsAttention';
import { MetricGrid, Panel, StatusChart } from '../../components/analytics/Overview';

export default function HRDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = async () => {
    try { setData(await api.get('/analytics/dashboard/')); setError(''); }
    catch { setError('Could not refresh dashboard data.'); }
  };
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, []);
  const download = async format => {
    try {
      const file = await api.get('/analytics/export/employees/', { params: { file_format: format }, responseType: 'blob' });
      const url = URL.createObjectURL(file); const link = document.createElement('a'); link.href = url;
      link.download = `employees.${format === 'excel' ? 'xlsx' : 'csv'}`; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { toast.error('Could not export employees.'); }
  };
  const today = data?.attendance_trends?.at(-1) || {};
  const daily = data?.attendance_today;
  const attendanceTrend = (data?.attendance_trends || []).map(day => daily && day.date === today.date
    ? { ...day, present: daily.present, absent: daily.absent, half_day: daily.partial }
    : { ...day, present: (day.present || 0) + (day.late || 0) });
  const departments = (data?.department_distribution || []).map(item => ({ name: item.department__name || 'Unassigned', count: item.count }));
  const metrics = data && [
    { label: 'Total employees', value: data.employee_stats.total_employees, note: 'All employee profiles' },
    { label: 'Active employees', value: daily?.total ?? data.employee_stats.active_employees, note: 'Active profiles with active accounts' },
    { label: 'Present today', value: daily?.present ?? ((today.present || 0) + (today.late || 0)), note: 'Includes late and overtime records' },
    { label: 'On leave today', value: daily?.on_leave ?? data.on_leave_today, note: 'Active employees with approved leave' },
    { label: 'Recorded absent', value: daily?.absent ?? (today.absent || 0), note: 'Attendance marked absent' },
    ...(daily ? [
      { label: 'Partial day', value: daily.partial, note: 'Partial, half-day, or early-out attendance' },
      { label: 'No record today', value: daily.unrecorded, note: 'Active employees without attendance or approved leave' },
    ] : []),
    { label: 'Pending leave', value: data.leave_analytics.pending, note: 'Requests awaiting review' },
    { label: 'Open tasks', value: data.task_counts.open, note: `${data.task_counts.completed} completed` },
    { label: 'Monthly payroll', value: Number(data.payroll_summary.this_month_amount || 0).toLocaleString(), note: 'Net payslips for this month' },
  ];
  return <div className="overview-page"><div className="page-header"><div><h1 className="page-title">HR dashboard</h1><p className="overview-subtitle">An overview of your organization and outstanding work.</p></div><div className="overview-actions"><Link className="btn btn-secondary" to="/hr/assist?prompt=Summarize%20my%20workspace">Ask my assistant</Link><button className="btn btn-secondary" onClick={load}>Refresh</button><Link className="btn btn-primary" to="/hr/employees">Employees</Link></div></div>
    {error && <p className="employee-form-error" role="alert">{error}</p>}
    {!data ? <div className="overview-panel">{error ? 'Dashboard data is unavailable.' : 'Loading dashboard…'}</div> : <div className="overview-stack">
      <MetricGrid items={metrics} />
      <NeedsAttention role="ADMIN_HR" />
      <div className="overview-chart-grid"><Panel title="Attendance trend" description="Last 30 days. Present includes late and overtime records.">
        {attendanceTrend.some(day => day.present || day.absent || day.half_day) ? <div className="overview-chart" role="img" aria-label="Daily attendance trend for present, absent, and partial-day records"><ResponsiveContainer width="100%" height="100%"><LineChart data={attendanceTrend} margin={{ top: 8, right: 12, bottom: 0, left: -20 }}><CartesianGrid stroke="var(--theme-border, #edf0f3)" vertical={false} /><XAxis dataKey="date" tickFormatter={date => date.slice(5)} tickLine={false} axisLine={false} minTickGap={32} tick={{ fill: 'var(--theme-muted, #64748b)', fontSize: 11 }} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: 'var(--theme-muted, #64748b)', fontSize: 11 }} /><Tooltip /><Legend /><Line type="monotone" dataKey="present" name="Present" stroke="var(--theme-primary, #405b72)" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="absent" name="Absent" stroke="#8b98a6" strokeWidth={2} strokeDasharray="5 4" dot={false} /><Line type="monotone" dataKey="half_day" name="Partial day" stroke="#b0bac3" strokeWidth={2} strokeDasharray="2 4" dot={false} /></LineChart></ResponsiveContainer></div> : <p className="overview-empty">No present, absent, or partial-day records in this period.</p>}
      </Panel><StatusChart title="Employees by department" description="All employee records, including inactive employees" data={departments} empty="No employee records available." /></div>
      <div className="overview-chart-grid"><Panel title="Recent notifications" description="Latest updates addressed to you">{data.recent_activity.length ? <ul className="overview-activity">{data.recent_activity.map(item => <li key={item.id}><strong>{item.title}</strong><p>{item.message}</p><time>{new Date(item.created_at).toLocaleString()}</time></li>)}</ul> : <p className="overview-empty">No recent notifications.</p>}</Panel>
      <Panel title="Quick access" description="Manage day-to-day operations"><div className="overview-actions"><Link className="btn btn-secondary" to="/hr/attendance-history">Attendance</Link><Link className="btn btn-secondary" to="/hr/leaves">Leave requests</Link><Link className="btn btn-secondary" to="/hr/reports">Reports</Link><button className="btn btn-secondary" onClick={() => download('csv')}>Export CSV</button><button className="btn btn-secondary" onClick={() => download('excel')}>Export Excel</button></div></Panel></div>
    </div>}
  </div>;
}
