import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';

export default function ChoiceSettings() {
  const [options, setOptions] = useState([]);
  const [category, setCategory] = useState('position');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [editedName, setEditedName] = useState('');
  const load = async () => {
    try { setOptions(await getAllPages('/form-options/?include_inactive=true')); setError(''); }
    catch { setError('Could not load form options.'); }
  };
  useEffect(() => { load(); }, []);
  const add = async event => {
    event.preventDefault(); setBusy(true);
    try { await api.post('/form-options/', { category, name: name.trim() }); setName(''); await load(); toast.success('Option added.'); }
    catch (err) { setError(err.response?.data?.name?.[0] || 'Could not add this option.'); }
    finally { setBusy(false); }
  };
  const toggle = async item => {
    try { await api.patch(`/form-options/${item.id}/`, { is_active: !item.is_active }); await load(); }
    catch { setError('Could not update this option.'); }
  };
  const saveName = async item => {
    try { await api.patch(`/form-options/${item.id}/`, { name: editedName.trim() }); setEditing(null); await load(); }
    catch (err) { setError(err.response?.data?.name?.[0] || 'Could not update this option.'); }
  };
  return <section className="page-content branding-settings mt-6"><h2>Form dropdown options</h2><p>Manage the positions and cities available in employee forms. Deactivating an option keeps existing employee records unchanged.</p>
    {error && <p role="alert">{error}</p>}
    <form onSubmit={add} className="flex flex-wrap gap-3 items-end mb-4"><label>Field<select className="form-control" value={category} onChange={event => setCategory(event.target.value)}><option value="position">Position</option><option value="city">City</option></select></label><label>Option<input className="form-control" maxLength={100} required value={name} onChange={event => setName(event.target.value)} /></label><button className="btn btn-primary" disabled={busy}>Add option</button></form>
    <div className="table-responsive"><table className="table"><thead><tr><th>Field</th><th>Option</th><th>Status</th><th>Action</th></tr></thead><tbody>{options.map(item => <tr key={item.id}><td>{item.category === 'position' ? 'Position' : 'City'}</td><td>{editing === item.id ? <input aria-label={`Edit ${item.name}`} className="form-control" value={editedName} maxLength={100} onChange={event => setEditedName(event.target.value)} /> : item.name}</td><td>{item.is_active ? 'Active' : 'Inactive'}</td><td><div className="flex flex-wrap gap-2">{editing === item.id ? <><button className="btn btn-secondary" onClick={() => saveName(item)}>Save</button><button className="btn btn-secondary" onClick={() => setEditing(null)}>Cancel</button></> : <button className="btn btn-secondary" onClick={() => { setEditing(item.id); setEditedName(item.name); }}>Edit</button>}<button className="btn btn-secondary" onClick={() => toggle(item)}>{item.is_active ? 'Deactivate' : 'Reactivate'}</button></div></td></tr>)}</tbody></table>{!options.length && <p>No options yet. Add one above.</p>}</div><small>Editing an option does not rename existing employee values.</small>
  </section>;
}
