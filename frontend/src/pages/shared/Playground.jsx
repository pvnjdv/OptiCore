import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import api from '../../services/api';
import './Messages.css';

export default function Playground() {
  const canRun = useSelector(state => ['ADMIN_HR', 'MANAGER'].includes(state.auth.user?.role));
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activityError, setActivityError] = useState('');
  const [tools, setTools] = useState([]);
  const [tool, setTool] = useState('overview');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    const load = () => api.get('/ai/agent-activity/').then(items => {
      if (current) { setAgents(items); setActivityError(''); }
    }).catch(() => {
      if (current) setActivityError('Could not load agent activity.');
    }).finally(() => { if (current) setLoading(false); });
    load();
    const timer = window.setInterval(load, 5000);
    return () => { current = false; window.clearInterval(timer); };
  }, []);
  useEffect(() => {
    if (canRun) api.get('/ai/playground/').then(data => setTools(data.tools)).catch(() => setError('Could not load available operations.'));
  }, [canRun]);

  const run = async event => {
    event.preventDefault();
    setBusy(true);
    try {
      setResult(await api.post('/ai/playground/', { tool }));
      setError('');
    } catch { setError('Could not run this operation.'); }
    finally { setBusy(false); }
  };

  return <div>
    <div className="page-header"><h1 className="page-title">Agent playground</h1></div>
    <div className="page-content">
      {activityError && <p role="alert">{activityError}</p>}
      {loading && <p role="status">Loading agents…</p>}
      <section className="agent-directory" aria-label="Workspace agents">
        {agents.map(agent => <article className="agent-tile" key={agent.id}>
          <h3>{agent.agent_name}</h3>
          <small>{[agent.name, agent.employee_id].filter(Boolean).join(' · ')}</small>
          {agent.activity && <>
            <p>{agent.activity.running ? `${agent.activity.running} in progress` : 'Idle'}</p>
            <p>{agent.activity.completed} completed · {agent.activity.failed} failed</p>
            {agent.activity.latest_operation && <p>{agent.activity.latest_operation}<br />
              <small>{new Date(agent.activity.latest_at).toLocaleString()}</small></p>}
          </>}
        </article>)}
      </section>
      {canRun && <section aria-label="Run an operation">
        {error && <p role="alert">{error}</p>}
        <form onSubmit={run}>
          <label className="form-label" htmlFor="agent-operation">Operation</label>
          <select id="agent-operation" className="form-control" value={tool} onChange={event => setTool(event.target.value)}>
            {tools.map(item => <option key={item.id} value={item.id}>{item.description}</option>)}
          </select>
          <button className="btn btn-primary mt-4" disabled={busy || !tools.length}>{busy ? 'Running…' : 'Run operation'}</button>
        </form>
        {result && <section className="mt-6">
          <h2 className="font-semibold">Execution steps</h2>
          <ol>{result.trace?.map(step => <li key={step}>{step}</li>)}</ol>
          <h2 className="font-semibold mt-4">Result</h2>
          <p style={{ whiteSpace: 'pre-wrap' }}>{result.response}</p>
        </section>}
      </section>}
    </div>
  </div>;
}
