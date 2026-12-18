import React, { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import {
  ArrowPathIcon, ChevronLeftIcon, ChevronRightIcon, CircleStackIcon, CommandLineIcon,
  MagnifyingGlassIcon, RectangleGroupIcon, UserCircleIcon, UsersIcon, XMarkIcon,
} from '@heroicons/react/24/outline';
import api from '../../services/api';
import AgentConnections from './AgentConnections';
import './Playground.css';

const views = [
  ['general', 'General', RectangleGroupIcon],
  ['teams', 'Teams', UsersIcon],
  ['own', 'Own', UserCircleIcon],
];

function AgentMark({ name }) {
  return <span className="playground-avatar" aria-hidden="true">
    {name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}
  </span>;
}

function AgentTile({ agent, contacts, selected, onSelect }) {
  return <button type="button" className="playground-tile" aria-pressed={selected} onClick={onSelect}>
    <span className="playground-tile-top">
      <AgentMark name={agent.name} />
      <span className="playground-identity"><strong>{agent.agent_name}</strong><small>{agent.name}</small></span>
      <ChevronRightIcon aria-hidden="true" />
    </span>
    <span className="playground-tile-meta">
      <span>{agent.department || agent.role}</span>
      <span>{contacts.length} connections</span>
    </span>
    {agent.activity && <span className="playground-tile-status">
      {agent.activity.running > 0 && <span className="playground-badge running">{agent.activity.running} active</span>}
      <span>{agent.activity.completed} completed</span>
      {agent.activity.failed > 0 && <span>{agent.activity.failed} failed</span>}
    </span>}
  </button>;
}

function ActivityTable({ logs }) {
  return <div className="playground-table-scroll">
    <table className="playground-table">
      <caption className="sr-only">Agent activity</caption>
      <thead><tr><th>Operation</th><th>Participants</th><th>Started</th><th>Status</th></tr></thead>
      <tbody>{logs.map(log => <tr key={log.id}>
        <td><strong>{log.operation}</strong>{log.topic && <small>{log.topic}</small>}</td>
        <td>{log.requester && <small>{log.operation === 'Agent consultation' ? log.requester.agent_name : log.requester.name} →</small>}{log.agent.agent_name}</td>
        <td><time dateTime={log.started_at}>{new Date(log.started_at).toLocaleString()}</time></td>
        <td><span className={`playground-badge ${log.status}`}>{log.status}</span></td>
      </tr>)}</tbody>
    </table>
  </div>;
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
    const timer = setInterval(load, 3000);
    return () => { current = false; clearInterval(timer); };
  }, [agentId]);

  if (state.id !== agentId) return <p className="playground-empty" role="status">Loading activity…</p>;
  if (state.error) return <p className="playground-empty" role="alert">Could not load agent activity.</p>;
  if (!state.logs.length) return <p className="playground-empty">No visible activity recorded.</p>;
  return <ActivityTable logs={state.logs} />;
}

function AllAgentLogs() {
  const [pages, setPages] = useState({ logs: [], next: null });
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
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
  const shown = pages.logs.filter(log => (!filter || log.status === filter) && [
    log.operation, log.topic, log.agent.agent_name, log.requester?.name, log.requester?.agent_name,
  ].some(value => value?.toLowerCase().includes(search.trim().toLowerCase())));

  return <section className="playground-panel" aria-label="All agent activity">
    <header className="playground-panel-header">
      <div><h2>Activity log</h2><p>{shown.length} of {pages.logs.length} loaded records</p></div>
      <button type="button" className="btn btn-secondary playground-action" disabled={loading} onClick={() => load()}>
        <ArrowPathIcon /> Refresh
      </button>
    </header>
    <div className="playground-toolbar">
      <Search value={search} onChange={setSearch} placeholder="Search loaded activity" />
      <select className="form-control" aria-label="Activity status" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="">All statuses</option><option value="running">Running</option><option value="completed">Completed</option>
        <option value="failed">Failed</option><option value="cancelled">Cancelled</option>
      </select>
    </div>
    {error && <p className="playground-empty" role="alert">{error}</p>}
    {shown.length > 0 && <ActivityTable logs={shown} />}
    {loading && <p className="playground-empty" role="status">Loading logs…</p>}
    {!loading && !error && !shown.length && <p className="playground-empty">No activity matches these filters.</p>}
    {pages.next && <footer className="playground-panel-footer"><button className="btn btn-secondary" disabled={loading} onClick={() => load(pages.next)}>Load older logs</button></footer>}
  </section>;
}

function Search({ value, onChange, placeholder }) {
  return <label className="playground-search"><MagnifyingGlassIcon aria-hidden="true" />
    <input className="form-control" type="search" aria-label={placeholder}
      placeholder={placeholder} value={value} onChange={event => onChange(event.target.value)} />
  </label>;
}

function OperationPanel() {
  const [tools, setTools] = useState([]);
  const [tool, setTool] = useState('overview');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get('/ai/playground/').then(data => setTools(data.tools)).catch(() => setError('Could not load operations.'));
  }, []);

  async function run(event) {
    event.preventDefault();
    setBusy(true);
    try {
      setResult(await api.post('/ai/playground/', { tool }));
      setError('');
    } catch { setError('Could not run this operation.'); }
    finally { setBusy(false); }
  }

  return <details className="playground-panel playground-operations">
    <summary><CommandLineIcon /> Run an operation</summary>
    <div>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={run}>
        <label className="sr-only" htmlFor="agent-operation">Operation</label>
        <select id="agent-operation" className="form-control" value={tool} onChange={event => setTool(event.target.value)}>
          {tools.map(item => <option key={item.id} value={item.id}>{item.description}</option>)}
        </select>
        <button className="btn btn-primary" disabled={busy || !tools.length}>{busy ? 'Running…' : 'Run'}</button>
      </form>
      {result && <section aria-label="Operation result"><p>{result.response}</p>
        {result.trace && <ol>{result.trace.map(step => <li key={step}>{step}</li>)}</ol>}
      </section>}
    </div>
  </details>;
}

export default function Playground() {
  const user = useSelector(state => state.auth.user);
  const admin = user?.role === 'ADMIN_HR';
  const canRun = admin || user?.role === 'MANAGER';
  const [view, setView] = useState('general');
  const [search, setSearch] = useState('');
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (view === 'logs') return;
    let current = true;
    let busy = false;
    const load = async () => {
      if (busy) return;
      busy = true;
      try {
        const items = await api.get('/ai/agent-activity/');
        if (current) { setAgents(items); setError(''); }
      } catch { if (current) setError('Could not load agent connections.'); }
      finally { busy = false; if (current) setLoading(false); }
    };
    load();
    const timer = setInterval(load, 2500);
    return () => { current = false; clearInterval(timer); };
  }, [view]);

  const byId = useMemo(() => new Map(agents.map(agent => [agent.id, agent])), [agents]);
  const teams = useMemo(() => {
    const grouped = new Map();
    for (const agent of agents) {
      const team = agent.department || 'Unassigned';
      if (!grouped.has(team)) grouped.set(team, []);
      grouped.get(team).push(agent);
    }
    return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [agents]);

  const query = search.trim().toLowerCase();
  const matches = agent => [agent.agent_name, agent.name, agent.employee_id, agent.department]
    .some(value => value?.toLowerCase().includes(query));
  const contactsFor = agent => agent.connections.map(id => byId.get(id)).filter(Boolean);
  const ownAgent = byId.get(user?.id);
  const detail = byId.get(selectedAgent);
  const teamMembers = teams.find(([name]) => name === selectedTeam)?.[1] || [];
  const visible = (view === 'teams' ? teamMembers : agents).filter(matches);
  const teamCards = teams.filter(([name, members]) => name.toLowerCase().includes(query) || members.some(matches));
  const graph = view === 'own' ? (ownAgent ? [ownAgent, ...contactsFor(ownAgent)] : []) : visible;
  const showTeams = view === 'teams' && !selectedTeam;
  const totalConnections = agents.reduce((sum, agent) => sum + agent.connections.length, 0) / 2;
  const liveConnections = agents.reduce((sum, agent) => sum + agent.connections.filter(id => agent.connection_kinds?.[id]?.includes('live')).length, 0) / 2;

  function openView(name) {
    setView(name);
    setSearch('');
    setSelectedTeam(null);
    setSelectedAgent(name === 'own' ? user?.id : null);
  }

  return <div className="playground-page">
    <header className="page-header">
      <div><h1 className="page-title">Agent playground</h1><p>Explore agents, connections, and workspace activity.</p></div>
      <nav className="playground-tabs" aria-label="Playground view">
        {[...views, ...(admin ? [['logs', 'Logs', CircleStackIcon]] : [])].map(([id, label, Icon]) =>
          <button type="button" key={id} aria-pressed={view === id} onClick={() => openView(id)}><Icon />{label}</button>)}
      </nav>
    </header>
    {view === 'logs' ? <AllAgentLogs /> : <>
      {error && <p className="playground-empty" role="alert">{error}</p>}
      {loading && <p className="playground-empty" role="status">Loading agents…</p>}
      {!loading && <>
        {view === 'general' && <dl className="playground-stats">
          <div><dt>Workspace agents</dt><dd>{agents.length}</dd></div>
          <div><dt>Visible connections</dt><dd>{totalConnections}</dd></div>
          <div><dt>Live exchanges</dt><dd>{liveConnections}</dd></div>
        </dl>}
        {view === 'own' && ownAgent && <section className="playground-panel playground-own">
          <AgentMark name={ownAgent.name} />
          <div><h2>{ownAgent.agent_name}</h2><p>{ownAgent.name} · {ownAgent.employee_id || ownAgent.role}</p></div>
          {ownAgent.activity && <dl>
            <div><dt>Completed</dt><dd>{ownAgent.activity.completed}</dd></div>
            <div><dt>Running</dt><dd>{ownAgent.activity.running}</dd></div>
            <div><dt>Failed</dt><dd>{ownAgent.activity.failed}</dd></div>
          </dl>}
        </section>}
        {view !== 'own' && <div className="playground-toolbar">
          {view === 'teams' && selectedTeam && <button type="button" className="btn btn-secondary playground-action"
            onClick={() => { setSelectedTeam(null); setSelectedAgent(null); setSearch(''); }}><ChevronLeftIcon /> All teams</button>}
          <Search value={search} onChange={setSearch} placeholder={showTeams ? 'Search teams or agents' : 'Search agents'} />
        </div>}
        {showTeams ? <section className="playground-directory" aria-label="Teams">
          {teamCards.map(([name, members]) => {
            const ids = new Set(members.map(member => member.id));
            const connections = members.reduce((sum, member) => sum + member.connections.filter(id => id > member.id && ids.has(id)).length, 0);
            return <button type="button" className="playground-tile" key={name} onClick={() => { setSelectedTeam(name); setSearch(''); }}>
              <span className="playground-tile-top"><span className="playground-avatar"><UsersIcon /></span>
                <span className="playground-identity"><strong>{name}</strong><small>{members.length} agents</small></span><ChevronRightIcon /></span>
              <span className="playground-tile-meta">{connections} team connections</span>
            </button>;
          })}
          {!teamCards.length && <p className="playground-empty">No teams match your search.</p>}
        </section> : <>
          <div className={`playground-inspection${detail ? ' has-detail' : ''}`}>
            <section className="playground-panel playground-network">
              <header className="playground-panel-header">
                <div><h2>{view === 'own' ? 'Your agent network' : selectedTeam || 'Workspace connections'}</h2>
                  <p>{graph.length} agents in view</p></div>
              </header>
              <AgentConnections agents={graph} focusId={view === 'own' ? ownAgent?.id : detail?.id}
                onInspect={setSelectedAgent} overview={view === 'general'} />
            </section>
            {detail && <section className="playground-panel playground-inspector" aria-label={`${detail.agent_name} activity`}>
              <header className="playground-panel-header">
                <div><h2>{detail.agent_name}</h2><p>{detail.name} · {detail.department || detail.role}</p></div>
                <button type="button" className="playground-close" aria-label="Close agent activity" onClick={() => setSelectedAgent(null)}><XMarkIcon /></button>
              </header>
              <AgentLogs agentId={detail.id} />
            </section>}
          </div>
          {view !== 'own' && <section aria-label="Agent directory">
            <h2 className="playground-directory-heading">{selectedTeam ? 'Team agents' : 'Agent directory'}</h2>
            <div className="playground-directory">
              {visible.map(agent => <AgentTile key={agent.id} agent={agent} contacts={contactsFor(agent)}
                selected={selectedAgent === agent.id} onSelect={() => setSelectedAgent(agent.id)} />)}
              {!visible.length && <p className="playground-empty">No agents match your search.</p>}
            </div>
          </section>}
        </>}
        {canRun && view === 'general' && <OperationPanel />}
      </>}
    </>}
  </div>;
}
