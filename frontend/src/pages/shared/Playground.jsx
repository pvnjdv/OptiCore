import React, { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import api from '../../services/api';
import AgentConnections from './AgentConnections';
import './Messages.css';
import './Playground.css';

const views = { general: 'General', teams: 'Teams', own: 'Own' };

function AgentTile({ agent, contacts, selected, onSelect }) {
  return <button type="button" className="agent-tile" aria-pressed={selected} onClick={onSelect}>
    <h3>{agent.agent_name}</h3>
    <small>{[agent.name, agent.employee_id, agent.department].filter(Boolean).join(' · ')}</small>
    <p>{contacts.length ? `${contacts.length} connected agent${contacts.length === 1 ? '' : 's'}` : 'No recorded connections'}</p>
    {contacts.length > 0 && <small>{contacts.slice(0, 3).map(contact => contact.agent_name).join(', ')}{contacts.length > 3 && ` +${contacts.length - 3}`}</small>}
    {agent.activity && <p>{agent.activity.running ? `${agent.activity.running} running` : 'Idle'} · {agent.activity.completed} completed · {agent.activity.failed} failed</p>}
  </button>;
}

function AgentLogs({ agentId }) {
  const [state, setState] = useState({ id: null, logs: [], error: false });

  useEffect(() => {
    let current = true;
    const load = () => api.get(`/ai/agent-activity/${agentId}/logs/`).then(logs => {
      if (current) setState({ id: agentId, logs, error: false });
    }).catch(() => {
      if (current) setState({ id: agentId, logs: [], error: true });
    });
    load();
    const timer = window.setInterval(load, 2500);
    return () => { current = false; window.clearInterval(timer); };
  }, [agentId]);

  if (state.id !== agentId) return <p role="status">Loading agent logs…</p>;
  if (state.error) return <p role="alert">Could not load agent logs.</p>;
  if (!state.logs.length) return <p>No activity is recorded for this agent within your access.</p>;
  return <ActivityTable logs={state.logs} />;
}

function ActivityTable({ logs }) {
  return <div className="agent-log-scroll">
    <table className="agent-log">
      <caption className="sr-only">Recent agent activity</caption>
      <thead><tr><th>Started</th><th>Operation</th><th>From</th><th>To</th><th>Status</th></tr></thead>
      <tbody>{logs.map(log => <tr key={log.id}>
        <td>{new Date(log.started_at).toLocaleString()}</td>
        <td>{log.operation}{log.topic && <small> · {log.topic}</small>}</td>
        <td>{log.requester ? (log.operation === 'Agent consultation' ? log.requester.agent_name : log.requester.name) : '—'}</td>
        <td>{log.agent.agent_name}</td>
        <td>{log.status}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

function AllAgentLogs() {
  const [pages, setPages] = useState({ logs: [], next: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  async function load(before) {
    setLoading(true);
    setError('');
    try {
      const page = await api.get('/ai/agent-activity/logs/', { params: { before } });
      setPages(current => ({ logs: before ? [...current.logs, ...page.logs] : page.logs, next: page.next }));
    } catch { setError('Could not load activity logs.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  return <section className="agent-detail" aria-label="All agent activity">
    <div className="agent-detail-header">
      <h2>All agent activity</h2>
      <button className="btn btn-secondary" disabled={loading} onClick={() => load()}>Refresh</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {pages.logs.length > 0 && <ActivityTable logs={pages.logs} />}
    {loading && <p role="status">Loading logs…</p>}
    {!loading && !error && !pages.logs.length && <p>No activity recorded yet.</p>}
    {pages.next && <button className="btn btn-secondary mt-4" disabled={loading} onClick={() => load(pages.next)}>Load older logs</button>}
  </section>;
}

export default function Playground() {
  const user = useSelector(state => state.auth.user);
  const canRun = ['ADMIN_HR', 'MANAGER'].includes(user?.role);
  const admin = user?.role === 'ADMIN_HR';
  const [view, setView] = useState('general');
  const [search, setSearch] = useState('');
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [selectedAgent, setSelectedAgent] = useState(null);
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
    const timer = window.setInterval(load, 2500);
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

  const byId = useMemo(() => new Map(agents.map(agent => [agent.id, agent])), [agents]);
  const teams = useMemo(() => {
    const grouped = new Map();
    for (const agent of agents) {
      const team = agent.department || 'Unassigned';
      if (!grouped.has(team)) grouped.set(team, []);
      grouped.get(team).push(agent);
    }
    return grouped;
  }, [agents]);
  const query = search.trim().toLowerCase();
  const matches = agent => [agent.agent_name, agent.name, agent.employee_id, agent.department]
    .some(value => value?.toLowerCase().includes(query));
  const contactsFor = agent => agent.connections.map(id => byId.get(id)).filter(Boolean);
  const ownAgent = byId.get(user?.id);
  const detail = byId.get(selectedAgent);
  const teamMembers = teams.get(selectedTeam) || [];
  const visible = (view === 'own' ? [ownAgent].filter(Boolean) : view === 'teams' ? teamMembers : agents).filter(matches);

  const openView = name => {
    setView(name);
    setSearch('');
    setSelectedTeam(null);
    setSelectedAgent(name === 'own' ? user?.id : null);
  };

  return <div className="playground-page">
    <div className="page-header">
      <h1 className="page-title">Agent playground</h1>
      <div className="playground-tabs" aria-label="Playground view">
        {Object.entries(views).map(([id, label]) => <button key={id} type="button" className="btn btn-secondary"
          aria-pressed={view === id} onClick={() => openView(id)}>{label}</button>)}
        {admin && <button type="button" className="btn btn-secondary" aria-pressed={view === 'logs'}
          onClick={() => openView('logs')}>Logs</button>}
      </div>
    </div>
    <div className="page-content">
      {view === 'logs' && admin ? <AllAgentLogs /> : <>
      <label htmlFor="playground-search" className="sr-only">Search agents or teams</label>
      <input className="form-control playground-search" id="playground-search" type="search"
        placeholder={view === 'teams' && !selectedTeam ? 'Search teams or agents' : 'Search agents'}
        value={search} onChange={event => setSearch(event.target.value)} />
      {activityError && <p role="alert">{activityError}</p>}
      {loading && <p role="status">Loading agents…</p>}
      {!loading && view === 'teams' && !selectedTeam && <section className="agent-directory" aria-label="Teams">
        {[...teams].filter(([name, members]) => name.toLowerCase().includes(query) || members.some(matches))
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([name, members]) => {
            const membersById = new Set(members.map(member => member.id));
            const connections = members.flatMap(member => member.connections.filter(id => id > member.id && membersById.has(id))).length;
            return <button className="agent-tile" type="button" key={name} onClick={() => { setSelectedTeam(name); setSearch(''); }}>
              <h3>{name}</h3>
              <p>{members.length} agents · {connections} team connections</p>
              <small>{members.slice(0, 3).map(member => member.agent_name).join(', ')}{members.length > 3 && ` +${members.length - 3}`}</small>
            </button>;
          })}
        {![...teams].some(([name, members]) => name.toLowerCase().includes(query) || members.some(matches)) && <p>No teams match your search.</p>}
      </section>}
      {view === 'teams' && selectedTeam && <section className="agent-detail" aria-label="Team graph">
        <div className="agent-detail-header">
          <h2>{selectedTeam} connections</h2>
          <button type="button" className="btn btn-secondary" onClick={() => { setSelectedTeam(null); setSelectedAgent(null); setSearch(''); }}>All teams</button>
        </div>
        <AgentConnections agents={teamMembers} onInspect={setSelectedAgent} />
      </section>}
      {!loading && view === 'general' && visible.length > 0 && <section className="agent-detail" aria-label="Workspace connection graph">
        <h2>Workspace connections</h2>
        <AgentConnections agents={visible} focusId={selectedAgent} onInspect={setSelectedAgent} overview />
      </section>}
      {!loading && (view !== 'teams' || selectedTeam) && <section className="agent-directory" aria-label="Workspace agents">
        {visible.map(agent => <AgentTile agent={agent} contacts={contactsFor(agent)} key={agent.id}
          selected={agent.id === selectedAgent} onSelect={() => setSelectedAgent(agent.id)} />)}
        {!visible.length && <p>No agents match your search.</p>}
      </section>}
      {detail && <section className="agent-detail" aria-label={`${detail.agent_name} activity`}>
        <div className="agent-detail-header">
          <div><h2>{detail.agent_name}</h2><p>{[detail.name, detail.employee_id, detail.department].filter(Boolean).join(' · ')}</p></div>
          <button type="button" className="btn btn-secondary" onClick={() => setSelectedAgent(null)}>Close details</button>
        </div>
        {view === 'own' && <AgentConnections agents={[detail, ...contactsFor(detail)]} focusId={detail.id} onInspect={setSelectedAgent} />}
        <h3>Activity log</h3>
        <AgentLogs agentId={detail.id} />
      </section>}
      {canRun && view === 'general' && <section className="agent-operations" aria-label="Run an operation">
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
      </>}
    </div>
  </div>;
}
