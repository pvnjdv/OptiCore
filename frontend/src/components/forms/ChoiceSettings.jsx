import React, { useEffect, useState } from 'react';
import { CheckIcon, ChevronDownIcon, PencilSquareIcon, PowerIcon, XMarkIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';

export default function ChoiceSettings() {
  const [options, setOptions] = useState([]);
  const [names, setNames] = useState({ position: '', city: '' });
  const [expanded, setExpanded] = useState({ position: false, city: false });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [editedName, setEditedName] = useState('');
  const load = async () => {
    try { setOptions(await getAllPages('/form-options/?include_inactive=true')); setError(''); }
    catch { setError('Could not load form options.'); }
  };
  useEffect(() => { load(); }, []);
  const add = async (event, category) => {
    event.preventDefault(); setBusy(category); setError('');
    try {
      await api.post('/form-options/', { category, name: names[category].trim() });
      setNames(current => ({ ...current, [category]: '' }));
      setExpanded(current => ({ ...current, [category]: true }));
      await load(); toast.success('Option added.');
    } catch (err) { setError(err.response?.data?.name?.[0] || 'Could not add this option.'); }
    finally { setBusy(''); }
  };
  const toggle = async item => {
    try { await api.patch(`/form-options/${item.id}/`, { is_active: !item.is_active }); await load(); }
    catch { setError('Could not update this option.'); }
  };
  const saveName = async item => {
    try { await api.patch(`/form-options/${item.id}/`, { name: editedName.trim() }); setEditing(null); await load(); }
    catch (err) { setError(err.response?.data?.name?.[0] || 'Could not update this option.'); }
  };
  return <>
    {error && <div className="settings-error" role="alert">{error}</div>}
    {[{ category: 'position', label: 'Positions' }, { category: 'city', label: 'Cities' }].map(({ category, label }) => {
      const items = options.filter(item => item.category === category);
      return <section className="page-content branding-settings settings-tile choice-tile" key={category}>
        <div className="choice-heading"><h2>{label}</h2><p>Manage the {category} options shown in employee forms.</p></div>
        <form onSubmit={event => add(event, category)} className="settings-add-form">
          <label className="sr-only" htmlFor={`new-${category}`}>New {category}</label>
          <input className="form-control" id={`new-${category}`} maxLength={100} required placeholder={`Add ${category}`} value={names[category]} onChange={event => setNames(current => ({ ...current, [category]: event.target.value }))} />
          <button className="btn btn-primary" disabled={!!busy}>{busy === category ? 'Adding…' : 'Add'}</button>
        </form>
        <button type="button" className="choice-toggle" aria-expanded={expanded[category]} aria-controls={`choice-list-${category}`} onClick={() => setExpanded(current => ({ ...current, [category]: !current[category] }))}>
          <span>Manage {label.toLowerCase()} ({items.length})</span><ChevronDownIcon className={expanded[category] ? 'choice-chevron open' : 'choice-chevron'} />
        </button>
        <div id={`choice-list-${category}`} className="choice-list" hidden={!expanded[category]} tabIndex={expanded[category] ? 0 : undefined} aria-label={`${label} options`}>
          {items.length ? items.map(item => <div className="choice-option-row" key={item.id}>
            <div className="choice-option-name">{editing === item.id ? <input aria-label={`Edit ${item.name}`} className="form-control" value={editedName} maxLength={100} onChange={event => setEditedName(event.target.value)} /> : <><span title={item.name}>{item.name}</span><small>{item.is_active ? 'Active' : 'Inactive'}</small></>}</div>
            <div className="row-actions">{editing === item.id ? <><button type="button" className="icon-action" aria-label={`Save ${item.name}`} title="Save" onClick={() => saveName(item)}><CheckIcon /></button><button type="button" className="icon-action" aria-label={`Cancel editing ${item.name}`} title="Cancel" onClick={() => setEditing(null)}><XMarkIcon /></button></> : <button type="button" className="icon-action" aria-label={`Edit ${item.name}`} title="Edit" onClick={() => { setEditing(item.id); setEditedName(item.name); }}><PencilSquareIcon /></button>}
              <button type="button" className="icon-action" onClick={() => toggle(item)} aria-label={`${item.is_active ? 'Deactivate' : 'Reactivate'} ${item.name}`} title={item.is_active ? 'Deactivate' : 'Reactivate'}><PowerIcon /></button>
            </div>
          </div>) : <p className="choice-empty">No {category} options yet.</p>}
        </div>
        <small className="choice-help">Existing employee values are not renamed.</small>
      </section>;
    })}
  </>;
}
