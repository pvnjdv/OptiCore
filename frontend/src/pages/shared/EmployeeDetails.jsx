import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';
import { downloadDocument } from './Documents';

export default function EmployeeDetails() {
  const { id } = useParams();
  const { user } = useSelector(state => state.auth);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    Promise.all([api.get(`/employees/${id}/`), getAllPages(`/employee-documents/?employee=${id}`), getAllPages('/tasks/'), getAllPages('/leaves/leave-requests/'), api.get(`/employees/${id}/onboarding/`)])
      .then(([employee, documents, tasks, leaves, onboarding]) => setData({ employee, documents, onboarding, tasks: tasks.filter(t => String(t.assigned_to) === id), leaves: leaves.filter(l => String(l.employee) === id) }))
      .catch(() => setError('Could not load employee details.'));
  }, [id]);
  const reset = async e => { e.preventDefault(); try { await api.post(`/employees/${id}/reset_password/`, { temporary_password: password }); setPassword(''); setMessage('Temporary password set. Share it securely with the employee.'); } catch (err) { setMessage(err.response?.data?.detail || 'Could not reset the password.'); } };
  const updateOnboarding = async payload => {
    try { const onboarding = await api.post(`/employees/${id}/onboarding/`, payload); setData(current => ({ ...current, onboarding })); }
    catch { setMessage('Could not update onboarding.'); }
  };
  const e = data?.employee;
  return <div><div className="page-header"><h1 className="page-title">Employee details</h1></div><div className="page-content">{error ? <p role="alert">{error}</p> : !e ? <p>Loading…</p> : <>
    <div className="card p-4 mb-6"><h2 className="text-xl font-semibold">{e.user_details?.full_name}</h2><p>{e.position} · {e.department_name || 'No department'}</p><p>{e.user_details?.email} · {e.employee_id} · {e.status}</p><p>Manager: {e.manager_name || 'Not assigned'} · Hired: {e.hire_date}</p><p>Account: {e.user_details?.must_change_password ? 'Password change required' : 'Password set'}</p></div>
    <div className="card p-4 mb-6"><h2 className="font-semibold">Onboarding checklist</h2>{data.onboarding.length ? data.onboarding.map(item => <label className="block my-2" key={item.id}><input type="checkbox" checked={item.completed} disabled={user?.role !== 'ADMIN_HR'} onChange={event => updateOnboarding({ id: item.id, completed: event.target.checked })} /> {item.title}{item.updated_by && <small> · Updated by {item.updated_by}</small>}</label>) : user?.role === 'ADMIN_HR' ? <button className="btn btn-secondary mt-2" onClick={() => updateOnboarding({ initialize: true })}>Create checklist</button> : <p>No checklist created.</p>}</div>
    {user?.role === 'ADMIN_HR' && <form className="card p-4 mb-6" onSubmit={reset}><h2 className="font-semibold">Set temporary password</h2><p>This signs out existing sessions and requires the employee to change their password.</p><label>Temporary password<input className="form-control" type="password" required value={password} onChange={event => setPassword(event.target.value)} /></label><button className="btn btn-primary mt-3">Set password</button>{message && <p role="status">{message}</p>}</form>}
    <div className="card p-4 mb-6"><h2 className="font-semibold">Documents</h2>{data.documents.length ? data.documents.map(doc => <p key={doc.id}>{doc.title} <button className="btn btn-secondary" onClick={() => downloadDocument(doc)}>Download</button></p>) : <p>No documents.</p>}</div>
    <div className="card p-4 mb-6"><h2 className="font-semibold">Tasks</h2>{data.tasks.length ? data.tasks.map(t => <p key={t.id}>{t.title} · {t.status.replaceAll('_', ' ')} · {t.due_date || 'No due date'}</p>) : <p>No assigned tasks.</p>}</div>
    <div className="card p-4"><h2 className="font-semibold">Leave requests</h2>{data.leaves.length ? data.leaves.map(l => <p key={l.id}>{l.leave_type_name} · {l.start_date} to {l.end_date} · {l.status}</p>) : <p>No leave requests.</p>}</div>
  </>}</div></div>;
}
