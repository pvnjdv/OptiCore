import React, { useEffect, useState } from 'react';
import api from '../../services/api';
export default function AgentSettings() {
  const [agent, setAgent] = useState(null);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => { api.get('/ai/settings/').then(data => { setAgent(data); setName(data.name); }).catch(() => setMessage('Could not load agent settings.')); }, []);
  const save = async (event, reset = false) => { event?.preventDefault(); try { const data = await api.patch('/ai/settings/', { name: reset ? '' : name }); setAgent(data); setName(data.name); setMessage('Agent name saved.'); window.dispatchEvent(new Event('agent-name-updated')); } catch { setMessage('Could not save the name.'); } };
  return <section className="page-content branding-settings mt-6"><h2>My AI agent</h2><p>Choose your personal assistant name. Its owner identity always uses your employee record.</p>{agent && <form onSubmit={save}><label className="form-label" htmlFor="agent-name">Agent name</label><input id="agent-name" className="form-control" maxLength={80} value={name} onChange={e => setName(e.target.value)} /><div className="branding-actions mt-4"><button className="btn btn-primary">Save name</button><button type="button" className="btn btn-secondary" onClick={e => save(e, true)}>Use default</button></div><small>Default: {agent.default_name}</small></form>}{message && <p role="status">{message}</p>}</section>;
}
