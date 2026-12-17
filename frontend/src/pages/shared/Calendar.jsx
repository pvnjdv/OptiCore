import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';

export default function Calendar() {
  const { user } = useSelector(state => state.auth);
  const [holidays, setHolidays] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [error, setError] = useState('');
  const [holiday, setHoliday] = useState({ name: '', date: '' });
  const load = async () => {
    try {
      const [h, l] = await Promise.all([getAllPages('/holidays/holidays/'), getAllPages('/leaves/leave-requests/?status=APPROVED')]);
      setHolidays(h); setLeaves(l); setError('');
    } catch { setError('Could not load the calendar.'); }
  };
  useEffect(() => { load(); }, []);
  const add = async event => {
    event.preventDefault();
    try { await api.post('/holidays/holidays/', holiday); setHoliday({ name: '', date: '' }); await load(); } catch { /* API displays the error. */ }
  };
  const items = [
    ...holidays.map(h => ({ id: `h${h.id}`, date: h.date, text: h.name, kind: 'Holiday', holidayId: h.id })),
    ...leaves.map(l => ({ id: `l${l.id}`, date: l.start_date, text: `${l.employee_name} · ${l.leave_type_name} (${l.start_date} to ${l.end_date})`, kind: 'Approved leave' })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  return <div><div className="page-header"><h1 className="page-title">Team calendar</h1><button className="btn btn-secondary" onClick={load}>Refresh</button></div>
    <div className="page-content">{error && <p role="alert">{error}</p>}
      {user?.role === 'ADMIN_HR' && <form className="card p-4 mb-4 flex flex-wrap gap-3 items-end" onSubmit={add}>
        <label>Holiday name<input className="form-control" required value={holiday.name} onChange={e => setHoliday({ ...holiday, name: e.target.value })} /></label>
        <label>Date<input className="form-control" type="date" required value={holiday.date} onChange={e => setHoliday({ ...holiday, date: e.target.value })} /></label>
        <button className="btn btn-primary">Add holiday</button>
      </form>}
      <p className="mb-4">Holidays and approved leave visible to your role.</p>
      <div className="card table-responsive"><table className="table"><thead><tr><th>Date</th><th>Type</th><th>Details</th>{user?.role === 'ADMIN_HR' && <th>Actions</th>}</tr></thead>
        <tbody>{items.map(item => <tr key={item.id}><td>{item.date}</td><td>{item.kind}</td><td>{item.text}</td>{user?.role === 'ADMIN_HR' && <td>{item.holidayId && <button className="btn btn-secondary" onClick={async () => { if (window.confirm('Remove this holiday?')) { await api.delete(`/holidays/holidays/${item.holidayId}/`); await load(); } }}>Remove</button>}</td>}</tr>)}</tbody></table>{!items.length && <p className="p-4">No holidays or approved leave yet.</p>}</div>
    </div></div>;
}
