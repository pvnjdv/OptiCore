import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowPathIcon, BeakerIcon, ChevronRightIcon, ClipboardDocumentListIcon, UsersIcon, StarIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { buildRows, displayStatus, employeeName, ReviewPanel, WorkPanel } from '../shared/PerformanceRecords';
import { getAllPages } from '../../services/pagination';
import './EmployeePerformance.css';

const emptyGoal = { title: '', description: '', target_value: '', unit: '', due_date: '' };
const panels = { reviews: 'Reviews', work: 'Work', goals: 'Goals' };
const sampleIndicators = '/performance/sample-indicators/';

function GoalsPanel({ owner }) {
  const [goals, setGoals] = useState(null);
  const [form, setForm] = useState(emptyGoal);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const load = () => getAllPages('/performance/goals/');
  useEffect(() => {
    let current = true;
    load().then(records => {
      if (current) setGoals(records.filter(goal => goal.owner === owner));
    }).catch(() => { if (current) setError('Could not load goals.'); });
    return () => { current = false; };
  }, [owner]);

  const save = async event => {
    event.preventDefault();
    setSaving(true);
    try {
      const goal = await api.post('/performance/goals/', {
        ...form, owner, target_value: form.target_value || null, due_date: form.due_date || null,
      });
      setGoals(current => [goal, ...(current || [])]);
      setEditing(false);
      setForm(emptyGoal);
      toast.success('Goal assigned.');
    } catch { toast.error('Could not assign the goal.'); }
    finally { setSaving(false); }
  };

  return <>
    <div className="employee-performance-section-heading">
      <h3>Development goals</h3>
      <button type="button" className="btn btn-secondary" onClick={() => setEditing(!editing)} aria-expanded={editing}>
        {editing ? 'Cancel' : 'Assign goal'}
      </button>
    </div>
    {editing && <form className="employee-goal-form" onSubmit={save}>
      {[['title', 'Goal', 'text', true], ['description', 'Description', 'text', false],
        ['target_value', 'Target', 'number', false], ['unit', 'Unit', 'text', false],
        ['due_date', 'Due date', 'date', false]].map(([name, label, type, required]) => (
        <label key={name}>{label}<input className="form-control" type={type} required={required}
          min={type === 'number' ? 0 : undefined} step={type === 'number' ? 'any' : undefined}
          value={form[name]} onChange={event => setForm(current => ({ ...current, [name]: event.target.value }))} /></label>
      ))}
      <button className="btn btn-primary" disabled={saving}>{saving ? 'Assigning…' : 'Assign goal'}</button>
    </form>}
    {error ? <p role="alert">{error}</p> : goals === null ? <p role="status">Loading goals…</p> :
      goals.length ? <div className="employee-performance-records">
        {goals.map(goal => <article key={goal.id}>
          <div><strong>{goal.title}</strong><span className="employee-status">{displayStatus(goal.status)}</span></div>
          {goal.description && <p>{goal.description}</p>}
          <small>{goal.progress_value}{goal.target_value != null && ` / ${goal.target_value}`} {goal.unit}{goal.due_date && ` · Due ${goal.due_date}`}</small>
        </article>)}
      </div> : <p className="employee-performance-empty">No development goals assigned.</p>}
  </>;
}

export default function HRPerformance() {
  const [records, setRecords] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [selected, setSelected] = useState(null);
  const [panel, setPanel] = useState('reviews');
  const [modelEnabled, setModelEnabled] = useState(false);
  const [modelLoading, setModelLoading] = useState(false);
  const [modelResult, setModelResult] = useState(null);
  const [modelError, setModelError] = useState('');

  const load = React.useCallback(async () => {
    setRefreshing(true);
    try {
      const [employees, reviews, tasks] = await Promise.all([
        getAllPages('/employees/'), getAllPages('/performance/reviews/'), getAllPages('/tasks/'),
      ]);
      setRecords({ employees: employees.filter(person => person.status === 'ACTIVE'), reviews, tasks });
      setError('');
    } catch { setError('Could not load employee performance.'); }
    finally { setRefreshing(false); }
  }, []);
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, [load]);
  useEffect(() => {
    const controller = new AbortController();
    api.get(sampleIndicators, { signal: controller.signal })
      .then(({ enabled }) => setModelEnabled(enabled))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const runModel = async () => {
    setModelLoading(true);
    setModelError('');
    try {
      const data = await api.post(sampleIndicators);
      setModelResult({
        threshold: data.threshold,
        high_threshold: data.high_threshold,
        byEmployee: new Map(data.employees.map(item => [item.employee_id, item])),
      });
    } catch (requestError) {
      setModelError(requestError.response?.data?.detail || 'Could not run the sample performance model.');
    } finally {
      setModelLoading(false);
    }
  };

  const rows = useMemo(() => records ? buildRows(records.employees, records.reviews, records.tasks) : [], [records]);
  const departments = [...new Set(rows.map(({ person }) => person.department_name).filter(Boolean))].sort();
  const shown = rows.filter(row => {
    const person = row.person;
    const estimate = modelResult?.byEmployee.get(person.id);
    const keywords = [employeeName(person), person.employee_id, person.position].join(' ').toLowerCase();
    return keywords.includes(search.trim().toLowerCase())
      && (!department || person.department_name === department)
      && (followUp !== 'overdue' || row.overdue.length)
      && (followUp !== 'unreviewed' || !row.latest)
      && (followUp !== 'low-score' || estimate?.needs_review)
      && (followUp !== 'high-score' || estimate?.score >= modelResult?.high_threshold);
  });
  const detail = shown.find(row => row.person.id === selected) || shown[0];
  const detailEstimate = modelResult?.byEmployee.get(detail?.person.id);
  const estimates = rows.map(row => modelResult?.byEmployee.get(row.person.id)).filter(Boolean);
  const lowScoreCount = estimates.filter(item => item.needs_review).length;
  const highScoreCount = modelResult ? estimates.filter(item => item.score >= modelResult.high_threshold).length : 0;
  const summaries = [
    { label: 'Active employees', value: rows.length, icon: UsersIcon },
    { label: 'Employees with ratings', value: rows.filter(row => row.latest).length, icon: StarIcon },
    { label: 'Employees with overdue work', value: rows.filter(row => row.overdue.length).length, icon: ClipboardDocumentListIcon },
    ...(modelResult ? [
      { label: 'Low model scores', value: lowScoreCount, icon: BeakerIcon },
      { label: 'High model scores', value: highScoreCount, icon: BeakerIcon },
    ] : []),
  ];

  return <div className="employee-performance-page">
    <header className="page-header">
      <div><h1 className="page-title">Employee performance</h1><p>Review employee ratings, feedback, and work delivery.</p></div>
      <div className="employee-performance-actions">
        <button type="button" className="btn btn-secondary employee-performance-refresh" disabled={refreshing} onClick={load}>
          <ArrowPathIcon /> {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
        {modelEnabled && <button type="button" className="btn btn-primary" disabled={modelLoading || !records} onClick={runModel}>
          {modelLoading ? 'Running model…' : 'Run performance model'}
        </button>}
      </div>
    </header>
    {modelError && <p className="employee-performance-empty" role="alert">{modelError}</p>}
    {modelResult && <p className="employee-performance-model-status" role="status">
      {estimates.length
        ? `${estimates.length} sample profiles scored using synthetic inputs. Low scores are below ${modelResult.threshold} / 5. High scores start at ${modelResult.high_threshold} / 5.`
        : 'No active employees with sample model inputs were found.'}
    </p>}
    {error && <p className="employee-performance-empty" role="alert">{error}</p>}
    {!records && !error && <p role="status">Loading employee performance…</p>}
    {records && <>
      <dl className={`employee-performance-stats${modelResult ? ' model-counts' : ''}`}>
        {summaries.map(({ label, value, icon: Icon }) => <div key={label}><Icon aria-hidden="true" /><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <div className="employee-performance-layout">
        <section className="employee-performance-directory" aria-label="Employee directory">
          <header><h2>Employees</h2><small>{shown.length} of {rows.length}</small></header>
          <div className="employee-performance-filters">
            <input aria-label="Search employees" type="search" className="form-control"
              placeholder="Search employees" value={search} onChange={event => setSearch(event.target.value)} />
            <select aria-label="Department" className="form-control" value={department} onChange={event => setDepartment(event.target.value)}>
              <option value="">All departments</option>
              {departments.map(name => <option key={name}>{name}</option>)}
            </select>
            <select aria-label="Performance follow-up" className="form-control" value={followUp} onChange={event => setFollowUp(event.target.value)}>
              <option value="">All employees</option><option value="overdue">Overdue work</option><option value="unreviewed">No recorded rating</option>
              {modelResult && <><option value="low-score">Low model score</option>
                <option value="high-score">High model score</option></>}
            </select>
          </div>
          {!shown.length && <p className="employee-performance-empty">No employees match these filters.</p>}
          <ul className="employee-performance-list">
            {shown.map(row => <li key={row.person.id}>
              <button type="button" aria-pressed={row === detail} onClick={() => { setSelected(row.person.id); setPanel('reviews'); }}>
                <span className="employee-performance-person"><strong>{employeeName(row.person)}</strong>
                  <small>{row.person.department_name || 'Unassigned'} · {row.person.employee_id}</small>
                  {modelResult?.byEmployee.get(row.person.id)?.label &&
                    <span className="employee-performance-model-tag">{modelResult.byEmployee.get(row.person.id).label}</span>}
                </span>
                <span className="employee-performance-indicators">
                  <span>{row.latest ? `${Number(row.latest.overall_rating).toFixed(1)} / 5` : 'Unrated'}</span>
                  {row.overdue.length > 0 && <small>{row.overdue.length} overdue</small>}
                </span>
                <ChevronRightIcon aria-hidden="true" />
              </button>
            </li>)}
          </ul>
        </section>
        {detail && <section className="employee-performance-profile" aria-label={`${employeeName(detail.person)} performance`}>
          <header>
            <div><h2>{employeeName(detail.person)}</h2><p>{[detail.person.position, detail.person.department_name, detail.person.employee_id].filter(Boolean).join(' · ')}</p></div>
            <Link className="btn btn-secondary" to={`/hr/employees/${detail.person.id}`}>Employee profile</Link>
          </header>
          <dl className={`employee-performance-stats compact${modelEnabled ? ' with-model' : ''}`}>
            <div><dt>Latest recorded rating</dt><dd>{detail.latest ? `${Number(detail.latest.overall_rating).toFixed(1)} / 5` : 'Unrated'}</dd></div>
            <div><dt>Work completed</dt><dd>{detail.completed.length} / {detail.assigned.length}</dd></div>
            <div><dt>Overdue work</dt><dd>{detail.overdue.length}</dd></div>
            {modelEnabled && <div className="employee-performance-model-tile">
              <dt><BeakerIcon aria-hidden="true" /> Model score</dt>
              <dd>
                {detailEstimate
                  ? <span className="employee-performance-model-tag">{detailEstimate.score.toFixed(2)} / 5</span>
                  : <small>{modelResult ? 'No sample inputs' : 'Awaiting model run'}</small>}
              </dd>
              {detailEstimate?.label && <dd><span className="employee-performance-model-tag">{detailEstimate.label}</span></dd>}
            </div>}
          </dl>
          <nav className="employee-performance-tabs" aria-label="Employee performance sections">
            {Object.entries(panels).map(([id, label]) => <button type="button" key={id}
              onClick={() => setPanel(id)} aria-pressed={panel === id}>{label}</button>)}
          </nav>
          {panel === 'reviews' && <ReviewPanel row={detail} />}
          {panel === 'work' && <WorkPanel row={detail} />}
          {panel === 'goals' && <GoalsPanel key={detail.person.id} owner={detail.person.user} />}
        </section>}
      </div>
    </>}
  </div>;
}
