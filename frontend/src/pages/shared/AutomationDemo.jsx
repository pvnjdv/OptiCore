import React, { useEffect, useState } from 'react';
import { ArrowRightIcon, PlayIcon, StopIcon } from '@heroicons/react/24/outline';
import { Link, useNavigate, useParams } from 'react-router-dom';

const scenarios = {
  'team-brief': {
    title: 'Weekly team brief', description: 'Watch a manager’s agent collect updates and deliver a brief.',
    steps: [
      { id: 'schedule', name: 'Weekly schedule', type: 'Trigger', detail: 'Monday at 09:00, the Operations team brief becomes due.', next: 'scope' },
      { id: 'scope', name: 'Find direct reports', type: 'Check', detail: 'The manager can consult Priya and Sam, the two employees in their Operations team.', next: 'consult' },
      { id: 'consult', name: 'Ask team agents', type: 'Agent exchange', detail: 'Priya’s agent: 2 completed tasks. Sam’s agent: 1 overdue task and a blocker awaiting equipment.', next: 'deliver' },
      { id: 'deliver', name: 'Deliver team brief', type: 'Messages', detail: 'Messages → Agents shows 2 completed tasks, 1 overdue task, and 1 recorded blocker, with the original exchanges visible in Playground.' },
    ],
  },
  onboarding: {
    title: 'Employee onboarding', description: 'Follow the checklist and reminders that start after an employee joins.',
    steps: [
      { id: 'employee-created', name: 'Employee added', type: 'Trigger', detail: 'HR creates EMP040 in Engineering and assigns a manager.', next: 'checklist' },
      { id: 'checklist', name: 'Build a checklist', type: 'Local records', detail: 'OptiCore adds the standard checklist and Engineering’s additional item: Request development access.', next: 'remind' },
      { id: 'remind', name: 'Notify employee and manager', type: 'Notifications', detail: 'Both accounts receive an in-app notice with the number of open checklist items.', next: 'review' },
      { id: 'review', name: 'Review remaining work', type: 'Condition', detail: 'An unfinished checklist can produce one reminder per employee per day. Completed checklists exit the reminder queue.' },
    ],
  },
  'leave-coverage': {
    title: 'Leave and coverage', description: 'Follow a leave request from coverage review to an approval decision.',
    steps: [
      { id: 'request', name: 'Leave requested', type: 'Trigger', detail: 'Priya requests leave for Thursday and Friday.', next: 'coverage' },
      { id: 'coverage', name: 'Check team coverage', type: 'Check', detail: 'The workflow finds one overlapping approved request and two of Priya’s open tasks due during the leave.', next: 'decision' },
      { id: 'decision', name: 'Manager reviews request', type: 'Decision', detail: 'Choose a sample outcome. The manager can consider the overlap and work deadlines before deciding.', choices: [{ id: 'approved', label: 'Approve sample request' }, { id: 'declined', label: 'Decline sample request' }] },
      { id: 'approved', name: 'Calendar updated', type: 'Local calendar', detail: 'Approved leave appears on the OptiCore team calendar and the manager receives an in-app notice.' },
      { id: 'declined', name: 'Request closed', type: 'Stop', detail: 'The sample request closes without adding time off to the calendar.' },
    ],
  },
  approvals: {
    title: 'Task reassignment approval', description: 'See how a proposed reassignment moves through the approval inbox.',
    steps: [
      { id: 'proposal', name: 'Propose reassignment', type: 'Trigger', detail: 'A manager proposes moving the equipment follow-up from Sam to Priya.', next: 'validate' },
      { id: 'validate', name: 'Validate access', type: 'Check', detail: 'The task must be within the reviewer’s workspace access and Priya must be an active member of the project.', next: 'decision' },
      { id: 'decision', name: 'Review proposal', type: 'Decision', detail: 'Choose a sample outcome. A change is only applied after the proposal is approved.', choices: [{ id: 'applied', label: 'Approve reassignment' }, { id: 'rejected', label: 'Reject reassignment' }] },
      { id: 'applied', name: 'Save reassignment', type: 'Local records', detail: 'Priya becomes the assignee, receives an in-app notification, and the change is recorded in task activity.' },
      { id: 'rejected', name: 'Close proposal', type: 'Stop', detail: 'The proposal is recorded as rejected and Sam remains the assignee.' },
    ],
  },
};

export default function AutomationDemo({ base }) {
  const { scenario: scenarioId, node } = useParams();
  const scenario = Object.hasOwn(scenarios, scenarioId) ? scenarios[scenarioId] : null;
  const current = scenario?.steps.find(step => step.id === node) || scenario?.steps[0];
  const navigate = useNavigate();
  const [playing, setPlaying] = useState(false);
  const demoPath = `${base}/demo`;
  const pathFor = id => `${demoPath}/${scenarioId}/${id}`;

  useEffect(() => {
    setPlaying(false);
  }, [scenarioId]);
  useEffect(() => {
    if (!playing || !current) return;
    if (!current.next) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => navigate(`${demoPath}/${scenarioId}/${current.next}`), 850);
    return () => clearTimeout(timer);
  }, [playing, current, navigate, demoPath, scenarioId]);

  if (!scenario) return <section aria-labelledby="demo-title">
    <div className="automation-area-heading">
      <h2 id="demo-title">Workflow demos</h2>
      <p>Pick a sample workflow. Open any node or play the route to see what happens.</p>
    </div>
    <div className="automation-grid">
      {Object.entries(scenarios).map(([id, item]) => <Link key={id} className="automation-card automation-demo-link"
        to={`${demoPath}/${id}/${item.steps[0].id}`}>
        <h3>{item.title} <ArrowRightIcon aria-hidden="true" /></h3><p>{item.description}</p>
        <small>{item.steps.length} nodes</small>
      </Link>)}
    </div>
  </section>;

  function play() {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (!current.next) navigate(pathFor(scenario.steps[0].id));
    setPlaying(true);
  }

  return <section aria-label={scenario.title}>
    <div className="automation-demo-header">
      <div><Link to={demoPath}>All demos</Link><h2>{scenario.title}</h2><p>{scenario.description}</p></div>
      <button type="button" className="btn btn-primary" onClick={play}>
        {playing ? <StopIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
        {playing ? 'Pause' : 'Play demo'}
      </button>
    </div>
    <div className="automation-split">
      <nav className="automation-card" aria-label="Workflow nodes">
        <h3>Workflow nodes</h3>
        <ol className="automation-node-list">
          {scenario.steps.map((step, index) => <li key={step.id}
            data-linked={Boolean(step.next && step.next === scenario.steps[index + 1]?.id)}>
            <Link to={pathFor(step.id)} onClick={() => setPlaying(false)}
              aria-current={step.id === current.id ? 'step' : undefined}>
              <span className="automation-node-index">{index + 1}</span>
              <span><strong>{step.name}</strong><small>{step.type}</small></span>
            </Link>
          </li>)}
        </ol>
      </nav>
      <article className="automation-card automation-node-detail" aria-live="polite">
        <span className="automation-status">{current.type}</span>
        <h3>{current.name}</h3>
        <p>{current.detail}</p>
        <div className="automation-actions">
          {current.choices
            ? current.choices.map(choice => <Link key={choice.id} className="btn btn-secondary"
              to={pathFor(choice.id)}>{choice.label}</Link>)
            : current.next
              ? <Link className="btn btn-primary" to={pathFor(current.next)} onClick={() => setPlaying(false)}>
                Next node <ArrowRightIcon aria-hidden="true" />
              </Link>
              : <Link className="btn btn-secondary" to={pathFor(scenario.steps[0].id)}>Restart demo</Link>}
        </div>
      </article>
    </div>
  </section>;
}
