import React, { useEffect, useState } from 'react';
import { PencilSquareIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import api from '../../services/api';

export default function Departments() {
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', description: '' });
  const load = async () => {
    try { const response = await api.get('/departments/'); setDepartments(response.results || response); }
    catch { toast.error('Could not load departments.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  const showForm = department => {
    setEditing(department);
    setForm({ name: department?.name || '', description: department?.description || '' });
    setOpen(true);
  };
  const save = async event => {
    event.preventDefault();
    try {
      const data = { name: form.name.trim(), description: form.description.trim() };
      if (editing) await api.patch(`/departments/${editing.id}/`, data);
      else await api.post('/departments/', data);
      setOpen(false); toast.success(editing ? 'Department updated.' : 'Department created.'); await load();
    } catch { toast.error('Could not save department.'); }
  };
  const remove = async department => {
    if (!window.confirm(`Delete ${department.name}? Employees will no longer be assigned to it.`)) return;
    try { await api.delete(`/departments/${department.id}/`); toast.success('Department deleted.'); await load(); }
    catch { toast.error('Could not delete department.'); }
  };
  return <div>
    <div className="page-header"><h1 className="page-title">Departments</h1><button className="btn btn-primary" onClick={() => showForm(null)}>Create department</button></div>
    <div className="page-content">
      {loading ? <p>Loading departments…</p> : !departments.length ? <p>No departments yet.</p> :
        <div className="department-grid">{departments.map(department => <article className="department-tile" key={department.id}>
          <h2>{department.name}</h2><p>{department.description || 'No description provided.'}</p>
          <small>{department.employee_count} employees</small><div className="department-actions">
            <button className="icon-action" aria-label={`Edit ${department.name}`} title="Edit department" onClick={() => showForm(department)}><PencilSquareIcon /></button>
            <button className="btn btn-secondary" onClick={() => remove(department)}>Delete</button>
          </div>
        </article>)}</div>}
    </div>
    {open && <div className="modal-overlay" role="presentation"><div className="modal-content" role="dialog" aria-modal="true" aria-labelledby="department-form-title">
      <div className="modal-header"><h2 id="department-form-title">{editing ? 'Edit department' : 'Create department'}</h2><button type="button" className="modal-close" onClick={() => setOpen(false)} aria-label="Close">×</button></div>
      <form onSubmit={save}><label className="form-label" htmlFor="department-name">Department name *</label><input id="department-name" className="form-control" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required maxLength={100} />
        <label className="form-label department-description-label" htmlFor="department-description">Description</label><textarea id="department-description" className="form-control" rows="4" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
        <div className="modal-actions"><button className="btn btn-secondary" type="button" onClick={() => setOpen(false)}>Cancel</button><button className="btn btn-primary" type="submit">{editing ? 'Save changes' : 'Create department'}</button></div>
      </form>
    </div></div>}
  </div>;
}
