import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, NavLink, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { BoltIcon, CalendarDaysIcon, CheckBadgeIcon, ClockIcon, PlayIcon, RectangleGroupIcon } from '@heroicons/react/24/outline';
import Markdown from 'react-markdown';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';
import AutomationDemo from './AutomationDemo';
import './Automations.css';

const root = '/automations/';
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const descriptions = {
  weekly_brief: 'Collect team agent updates and deliver a weekly brief in Messages.',
  onboarding: 'Add department checklist items and remind people about open onboarding work.',
  leave_coverage: 'Summarize potential coverage gaps and add approved availability to the team calendar.',
};
const label = value => value?.replaceAll('_', ' ');
const emptyProposal = { kind: 'task_reassignment', title: '', task_id: '', employee_id: '', weekday: '0', time: '09:00', message: '' };

function WorkflowCard({ workflow, timezone, departments, act }) {
  const [weekday, setWeekday] = useState(workflow.weekday);
  const [time, setTime] = useState(workflow.run_time);
  const [department, setDepartment] = useState('');
  const [checklists, setChecklists] = useState(workflow.department_checklists);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const weekly = workflow.kind === 'weekly_brief';
  const onboarding = workflow.kind === 'onboarding';
  const endpoint = `${root}workflows/${workflow.kind}/`;

  async function perform(request, message) {
    setBusy(true);
    try { return await act(request, message); }
    finally { setBusy(false); }
  }

  const save = enabled => perform(() => api.patch(endpoint, {
    enabled,
    ...(weekly ? { weekday: Number(weekday), run_time: time } : {}),
    ...(onboarding ? {
      department_checklists: Object.fromEntries(Object.entries(checklists)
        .map(([id, items]) => [id, items.map(item => item.trim()).filter(Boolean)])),
    } : {}),
  }), enabled ? 'Workflow enabled.' : 'Workflow paused.');

  return <article className="automation-card">
    <header><div><h2>{workflow.name}</h2><p>{descriptions[workflow.kind]}</p></div>
      <span className="automation-status" data-status={workflow.enabled ? 'completed' : 'paused'}>{workflow.enabled ? 'Enabled' : 'Paused'}</span>
    </header>
    {weekly && <div className="automation-fields">
      <label>Run on<select className="form-control" value={weekday} onChange={event => setWeekday(event.target.value)}>
        {days.map((day, i) => <option key={day} value={i}>{day}</option>)}
      </select></label>
      <label>Time ({timezone})<input className="form-control" type="time" value={time} onChange={event => setTime(event.target.value)} /></label>
      {workflow.next_run_at && <p>Next run {new Date(workflow.next_run_at).toLocaleString()}</p>}
    </div>}
    {onboarding && <div className="automation-fields">
      <label>Department<select className="form-control" value={department} onChange={event => setDepartment(event.target.value)}>
        <option value="">Choose a department</option>
        {departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      {department && <label className="automation-span">Extra checklist items, one per line
        <textarea className="form-control" rows={3} value={(checklists[department] || []).join('\n')}
          onChange={event => setChecklists(current => ({ ...current, [department]: event.target.value.split('\n') }))} />
      </label>}
    </div>}
    <footer>
      <button type="button" className="btn btn-secondary" disabled={busy} onClick={async () => {
        const result = await perform(() => api.post(`${endpoint}preview/`));
        if (result) setPreview(result.result);
      }}>Preview</button>
      {workflow.enabled && (weekly || onboarding) && <button type="button" className="btn btn-secondary"
        disabled={busy || (weekly && !time)} onClick={() => save(true)}>Save settings</button>}
      {workflow.enabled && weekly && <button type="button" className="btn btn-secondary" disabled={busy}
        onClick={() => perform(() => api.post(`${endpoint}run/`), 'Run processed. See History for the result.')}>Run now</button>}
      <button type="button" className="btn btn-primary" disabled={busy || (weekly && !time)}
        onClick={() => save(!workflow.enabled)}>{workflow.enabled ? 'Pause' : 'Enable'}</button>
    </footer>
    {preview && <section aria-label="Workflow preview" className="automation-preview">
      <div><strong>Preview</strong><button type="button" onClick={() => setPreview('')} aria-label="Close preview">×</button></div>
      <div className="automation-markdown"><Markdown skipHtml>{preview}</Markdown></div>
    </section>}
  </article>;
}

function ApprovalInbox({ data, tasks, employees, act }) {
  const [form, setForm] = useState(emptyProposal);
  const [busy, setBusy] = useState(false);
  const [decisionId, setDecisionId] = useState(null);
  const set = event => setForm(current => ({ ...current, [event.target.name]: event.target.value }));
  const weekly = data.workflows.find(item => item.kind === 'weekly_brief');
  async function propose(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const payload = { kind: form.kind, title: form.title };
      if (form.kind === 'task_reassignment') Object.assign(payload, { task_id: Number(form.task_id), employee_id: Number(form.employee_id) });
      if (form.kind === 'schedule_change') Object.assign(payload, { workflow_id: weekly.id, weekday: Number(form.weekday), time: form.time });
      if (form.kind === 'announcement') payload.message = form.message;
      if (await act(() => api.post(`${root}approvals/`, payload), 'Approval requested.')) setForm(emptyProposal);
    } finally { setBusy(false); }
  }

  const details = item => {
    const payload = item.payload;
    if (item.kind === 'task_reassignment') {
      const task = tasks.find(task => task.id === payload.task_id);
      const person = employees.find(employee => employee.id === payload.employee_id);
      return `${task?.title || 'Task #' + payload.task_id} → ${person?.user_details?.full_name || 'Employee #' + payload.employee_id}`;
    }
    if (item.kind === 'schedule_change') return `Weekly on ${days[payload.weekday]} at ${payload.time} (${data.timezone})`;
    return payload.message;
  };

  return <div className="automation-split">
    <section className="automation-card" aria-label="Approval inbox">
      <header><div><h2>Approval inbox</h2><p>Review proposed changes and announcements.</p></div></header>
      {data.approvals.length ? data.approvals.map(item => <article className="automation-record" key={item.id}>
        <div><strong>{item.title}</strong><small>{label(item.kind)} · {item.requester}</small><p>{details(item)}</p></div>
        <span className="automation-status" data-status={item.status}>{item.status}</span>
        {item.status === 'pending' &&
          <div className="automation-actions">
            {['rejected', 'approved'].map(decision => <button key={decision} type="button"
              disabled={decisionId === item.id} className={`btn ${decision === 'approved' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={async () => {
                setDecisionId(item.id);
                try { await act(() => api.post(`${root}approvals/${item.id}/decision/`, { decision }), 'Approval updated.'); }
                finally { setDecisionId(null); }
              }}>{decision === 'approved' ? 'Approve' : 'Reject'}</button>)}
          </div>}
      </article>) : <p>No proposals yet.</p>}
    </section>
    <form className="automation-card" onSubmit={propose}>
      <header><div><h2>Request approval</h2><p>Confirm the proposed change before it is applied.</p></div></header>
      <label>Action<select className="form-control" name="kind" value={form.kind} onChange={set}>
        <option value="task_reassignment">Task reassignment</option>
        <option value="schedule_change" disabled={!weekly?.id}>Weekly schedule change</option>
        <option value="announcement">Announcement</option>
      </select></label>
      <label>Title<input className="form-control" name="title" maxLength={160} required value={form.title} onChange={set} /></label>
      {form.kind === 'task_reassignment' && <>
        <label>Task<select className="form-control" name="task_id" value={form.task_id} onChange={set} required>
          <option value="">Select task</option>{tasks.map(task => <option key={task.id} value={task.id}>{task.title}</option>)}
        </select></label>
        <label>New assignee<select className="form-control" name="employee_id" value={form.employee_id} onChange={set} required>
          <option value="">Select employee</option>{employees.map(person => <option key={person.id} value={person.id}>{person.user_details?.full_name || person.employee_id}</option>)}
        </select></label>
      </>}
      {form.kind === 'schedule_change' && <>
        <label>Day<select className="form-control" name="weekday" value={form.weekday} onChange={set}>{days.map((day, i) => <option key={day} value={i}>{day}</option>)}</select></label>
        <label>Time ({data.timezone})<input className="form-control" name="time" type="time" required value={form.time} onChange={set} /></label>
      </>}
      {form.kind === 'announcement' && <label>Message<textarea className="form-control" name="message" required maxLength={2000} value={form.message} onChange={set} /></label>}
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Submitting…' : 'Request approval'}</button>
    </form>
  </div>;
}

function WorkflowIndex({ workflows, base }) {
  return <section className="automation-grid" aria-label="Workflows">
    {workflows.map(workflow => <article className="automation-card" key={workflow.kind}>
      <header><div><h2>{workflow.name}</h2><p>{descriptions[workflow.kind]}</p></div>
        <span className="automation-status" data-status={workflow.enabled ? 'completed' : 'paused'}>
          {workflow.enabled ? 'Enabled' : 'Paused'}
        </span>
      </header>
      <footer><Link className="btn btn-primary" to={`${base}/workflows/${workflow.kind}`}>Open workflow</Link></footer>
    </article>)}
  </section>;
}

function WorkflowDetail({ data, departments, act, base }) {
  const { kind } = useParams();
  const workflow = data.workflows.find(item => item.kind === kind);
  return <>
    <Link className="automation-back" to={`${base}/workflows`}>All workflows</Link>
    {workflow
      ? <WorkflowCard key={kind} workflow={workflow} timezone={data.timezone} departments={departments} act={act} />
      : <p role="alert">This workflow is unavailable for your role.</p>}
  </>;
}

function Overview({ data, base }) {
  const enabled = data.workflows.filter(workflow => workflow.enabled).length;
  const pending = data.approvals.filter(item => item.status === 'pending').length;
  return <section className="automation-grid" aria-label="Automation overview">
    <article className="automation-card">
      <h2>Workflows</h2><p>{enabled} of {data.workflows.length} enabled</p>
      <footer><Link className="btn btn-secondary" to={`${base}/workflows`}>Manage workflows</Link></footer>
    </article>
    <article className="automation-card">
      <h2>Approval inbox</h2><p>{pending} pending</p>
      <footer><Link className="btn btn-secondary" to={`${base}/approvals`}>Review requests</Link></footer>
    </article>
    <article className="automation-card">
      <h2>Run history</h2><p>{data.runs.length} recent runs</p>
      <footer><Link className="btn btn-secondary" to={`${base}/history`}>View history</Link></footer>
    </article>
    <article className="automation-card">
      <h2>Workflow demos</h2><p>Explore triggers, checks, and outcomes using sample data.</p>
      <footer><Link className="btn btn-primary" to={`${base}/demo`}>Open demos</Link></footer>
    </article>
  </section>;
}

export default function Automations() {
  const user = useSelector(state => state.auth.user);
  const admin = user?.role === 'ADMIN_HR';
  const base = admin ? '/hr/automations' : '/manager/automations';
  const { pathname } = useLocation();
  const inDemo = pathname === `${base}/demo` || pathname.startsWith(`${base}/demo/`);
  const inApprovals = pathname === `${base}/approvals`;
  const inWorkflow = pathname.startsWith(`${base}/workflows/`);
  const [data, setData] = useState(null);
  const [reference, setReference] = useState({ tasks: [], employees: [], departments: [] });
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [retrying, setRetrying] = useState(null);

  async function load() {
    try { setData(await api.get(root)); setError(''); }
    catch { setError('Could not load Automations.'); }
  }

  useEffect(() => { if (!inDemo) load(); }, [inDemo]);
  useEffect(() => {
    let active = true;
    const get = path => getAllPages(path).catch(() => []);
    Promise.all([
      inApprovals ? get('/tasks/') : [],
      inApprovals ? get('/employees/') : [],
      inWorkflow && admin ? get('/departments/') : [],
    ]).then(([tasks, employees, departments]) => {
      if (active) setReference({ tasks, employees, departments });
    });
    return () => { active = false; };
  }, [admin, inApprovals, inWorkflow]);

  async function act(request, message) {
    try {
      const result = await request();
      if (message) { toast.success(message); await load(); }
      return result;
    } catch (failure) {
      const detail = failure.response?.data;
      toast.error(detail?.detail || (Array.isArray(detail) ? detail[0] : null) || 'Could not complete the automation action.');
      return null;
    }
  }

  const pages = [
    ['', 'Overview', RectangleGroupIcon],
    ['workflows', 'Workflows', BoltIcon],
    ['approvals', 'Approvals', CheckBadgeIcon],
    ['history', 'History', ClockIcon],
    ['demo', 'Demos', PlayIcon],
  ];
  const history = data && <section className="automation-card">
    <header><div><h2>Run history</h2><p>Recent workflow activity and results.</p></div>
      {admin && <button type="button" className="btn btn-secondary" disabled={processing} onClick={async () => {
        setProcessing(true);
        try { await act(() => api.post(`${root}process/`), 'Pending jobs checked.'); }
        finally { setProcessing(false); }
      }}><CalendarDaysIcon aria-hidden="true" />{processing ? 'Processing…' : 'Process pending'}</button>}
    </header>
    {data.runs.length ? data.runs.map(run => <article className="automation-record" key={run.id}>
      <div><strong>{label(run.kind)}</strong><small>{new Date(run.started_at || run.available_at).toLocaleString()} · {run.attempts} attempts</small>
        {run.result && <details><summary>View result</summary><div className="automation-markdown"><Markdown skipHtml>{run.result}</Markdown></div></details>}
      </div>
      <span className="automation-status" data-status={run.status}>{run.status}</span>
      {run.status === 'failed' && <button type="button" className="btn btn-secondary" disabled={retrying === run.id} onClick={async () => {
        setRetrying(run.id);
        try { await act(() => api.post(`${root}runs/${run.id}/retry/`), 'Retry processed.'); }
        finally { setRetrying(null); }
      }}>Retry</button>}
    </article>) : <p>No workflow runs yet.</p>}
  </section>;
  return <div className="automation-page">
    <header className="page-header"><div><h1 className="page-title">Automations</h1><p>Configure local workflows, review changes, and explore demos.</p></div>
      {!inDemo && <button type="button" className="btn btn-secondary" onClick={load}>Refresh</button>}
    </header>
    <nav className="automation-tabs" aria-label="Automation pages">
      {pages.map(([id, name, Icon]) => (
        <NavLink key={id} end={!id} to={id ? `${base}/${id}` : base}><Icon aria-hidden="true" />{name}</NavLink>
      ))}
    </nav>
    {!inDemo && error && <p role="alert">{error}</p>}
    {!inDemo && !data && !error && <p role="status">Loading automations…</p>}
    {(inDemo || data) && <Routes>
      <Route index element={data ? <Overview data={data} base={base} /> : null} />
      <Route path="workflows" element={data ? <WorkflowIndex workflows={data.workflows} base={base} /> : null} />
      <Route path="workflows/:kind" element={data ? <WorkflowDetail data={data} departments={reference.departments} act={act} base={base} /> : null} />
      <Route path="approvals" element={data ? <ApprovalInbox data={data} tasks={reference.tasks} employees={reference.employees} act={act} /> : null} />
      <Route path="history" element={history} />
      <Route path="demo/:scenario?/:node?" element={<AutomationDemo base={base} />} />
      <Route path="*" element={<p role="alert">Automation page unavailable.</p>} />
    </Routes>}
  </div>;
}
