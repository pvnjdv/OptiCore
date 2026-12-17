import React, { useEffect, useState } from 'react';
import { PencilSquareIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';

export default function LeaveTypeSettings({ onClose }) {
  const [types, setTypes] = useState([]);
  const [form, setForm] = useState({ name: '', description: '', days_allowed_per_year: 1 });
  const [editing, setEditing] = useState(null);
  const load = async () => { try { setTypes(await getAllPages('/leaves/leave-types/')); } catch { toast.error('Could not load leave settings.'); } };
  useEffect(() => { load(); }, []);
  const save = async event => {
    event.preventDefault();
    try {
      const payload = { ...form, days_allowed_per_year: Number(form.days_allowed_per_year) };
      if (editing) await api.patch(`/leaves/leave-types/${editing}/`, payload);
      else await api.post('/leaves/leave-types/', payload);
      setEditing(null); setForm({ name: '', description: '', days_allowed_per_year: 1 }); toast.success(editing ? 'Leave type updated.' : 'Leave type created.'); await load();
    }
    catch { toast.error('Could not save leave type.'); }
  };
  const toggle = async type => { try { await api.patch(`/leaves/leave-types/${type.id}/`, { is_active: !type.is_active }); await load(); } catch { toast.error('Could not update leave type.'); } };
  return <div className="modal-overlay"><div className="modal-content" role="dialog" aria-modal="true" aria-label="Leave settings">
    <div className="modal-header"><h2>Leave settings</h2><button type="button" className="modal-close" onClick={onClose} aria-label="Close">×</button></div>
    <p className="mb-4">Configure leave types and annual days. The employee dashboard shows their combined allowance.</p>
    <form onSubmit={save} className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {[['name', 'Name', 'text'], ['days_allowed_per_year', 'Days per year', 'number'], ['description', 'Description', 'text']].map(([name, label, type]) => <div className="form-group" key={name}><label className="form-label" htmlFor={`leave-setting-${name}`}>{label}</label><input className="form-control" id={`leave-setting-${name}`} type={type} min={type === 'number' ? 1 : undefined} required={name !== 'description'} value={form[name]} onChange={event => setForm({ ...form, [name]: event.target.value })} /></div>)}
      <div className="flex items-end gap-2"><button className="btn btn-primary" type="submit">{editing ? 'Save changes' : 'Add leave type'}</button>{editing && <button className="btn btn-secondary" type="button" onClick={() => { setEditing(null); setForm({ name: '', description: '', days_allowed_per_year: 1 }); }}>Cancel</button>}</div>
    </form>
    <h3 className="text-lg font-semibold mt-6 mb-4">Configured types</h3>
    {types.length ? types.map(type => <div className="settings-list-row" key={type.id}><span>{type.name} · {type.days_allowed_per_year} days · {type.is_active ? 'Active' : 'Inactive'}</span><div className="row-actions"><button type="button" className="icon-action" aria-label={`Edit ${type.name}`} title="Edit leave type" onClick={() => { setEditing(type.id); setForm({ name: type.name, description: type.description || '', days_allowed_per_year: type.days_allowed_per_year }); }}><PencilSquareIcon /></button><button type="button" className="btn btn-secondary" onClick={() => toggle(type)}>{type.is_active ? 'Deactivate' : 'Activate'}</button></div></div>) : <p>No leave types configured.</p>}
  </div></div>;
}
