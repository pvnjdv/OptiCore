import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';

export default function AttendanceHistory() {
  const { user } = useSelector(state => state.auth);
  const [records, setRecords] = useState([]);
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ date: '', proposed_clock_in: '', proposed_clock_out: '', reason: '' });
  const load = async () => {
    try {
      const [history, corrections] = await Promise.all([getAllPages('/attendance/'), getAllPages('/attendance-corrections/')]);
      setRecords(history); setRequests(corrections); setError('');
    } catch { setError('Could not load attendance data.'); }
  };
  useEffect(() => { load(); }, []);
  const submit = async event => {
    event.preventDefault();
    try {
      const start = new Date(form.proposed_clock_in);
      await api.post('/attendance-corrections/', { ...form, proposed_clock_in: start.toISOString(), proposed_clock_out: new Date(form.proposed_clock_out).toISOString(), utc_offset_minutes: -start.getTimezoneOffset() });
      setForm({ date: '', proposed_clock_in: '', proposed_clock_out: '', reason: '' }); await load();
    } catch { /* API displays the error. */ }
  };
  const review = async (id, decision) => {
    try { await api.post(`/attendance-corrections/${id}/review/`, { decision }); await load(); } catch { /* API displays the error. */ }
  };
  return <div><div className="page-header"><h1 className="page-title">Attendance history</h1><button className="btn btn-secondary" onClick={load}>Refresh</button></div><div className="page-content">
    {error && <p role="alert">{error}</p>}
    {user?.role !== 'ADMIN_HR' && <form onSubmit={submit} className="card p-4 mb-6"><h2 className="text-lg font-semibold mb-3">Request a correction</h2><div className="flex flex-wrap gap-3 items-end">
      <label>Date<input className="form-control" type="date" required value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></label>
      <label>Clock in<input className="form-control" type="datetime-local" required value={form.proposed_clock_in} onChange={e => setForm({ ...form, proposed_clock_in: e.target.value })} /></label>
      <label>Clock out<input className="form-control" type="datetime-local" required value={form.proposed_clock_out} onChange={e => setForm({ ...form, proposed_clock_out: e.target.value })} /></label>
      <label>Reason<input className="form-control" required value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} /></label><button className="btn btn-primary">Submit request</button></div></form>}
    <h2 className="text-lg font-semibold mb-3">Correction requests</h2><div className="card table-responsive mb-6"><table className="table"><thead><tr><th>Employee</th><th>Date</th><th>Requested times</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead><tbody>
      {requests.map(item => <tr key={item.id}><td>{item.employee_name}</td><td>{item.date}</td><td>{new Date(item.proposed_clock_in).toLocaleTimeString()} – {new Date(item.proposed_clock_out).toLocaleTimeString()}</td><td>{item.reason}</td><td>{item.status}</td><td className="row-action-cell">{item.status === 'PENDING' && item.can_review && <div className="row-actions"><button className="btn btn-secondary" onClick={() => review(item.id, 'APPROVED')}>Approve</button><button className="btn btn-secondary" onClick={() => review(item.id, 'REJECTED')}>Reject</button></div>}</td></tr>)}
    </tbody></table>{!requests.length && <p className="p-4">No correction requests.</p>}</div>
    <h2 className="text-lg font-semibold mb-3">Attendance records</h2><div className="card table-responsive"><table className="table"><thead><tr><th>Employee</th><th>Date</th><th>Clock in</th><th>Clock out</th><th>Hours</th><th>Status</th></tr></thead><tbody>{records.map(record => <tr key={record.id}><td>{record.employee_name}</td><td>{record.date}</td><td>{record.clock_in_time ? new Date(record.clock_in_time).toLocaleTimeString() : '—'}</td><td>{record.clock_out_time ? new Date(record.clock_out_time).toLocaleTimeString() : '—'}</td><td>{record.total_hours ?? '—'}</td><td>{record.status}</td></tr>)}</tbody></table>{!records.length && <p className="p-4">No attendance records.</p>}</div>
  </div></div>;
}
