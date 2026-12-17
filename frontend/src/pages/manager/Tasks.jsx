import TaskDetails from '../../components/tasks/TaskDetails';
import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';

const emptyTask = { title: '', description: '', project: '', assigned_to: '', priority: 'MEDIUM', due_date: '' };
const emptyProject = { name: '', description: '', start_date: '', status: 'IN_PROGRESS' };

export default function ManagerTasks() {
  const [team, setTeam] = useState([]);
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [profile, setProfile] = useState(null);
  const [modal, setModal] = useState('');
  const [task, setTask] = useState(emptyTask);
  const [project, setProject] = useState(emptyProject);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const load = async () => {
    try {
      const [members, projectData, taskData, me] = await Promise.all([getAllPages('/employees/subordinates/'), getAllPages('/projects/'), getAllPages('/tasks/'), api.get('/employees/my_profile/')]);
      setTeam(members); setProjects(projectData); setTasks(taskData); setProfile(me); setError('');
    } catch { setError('Could not load your projects and team. A manager employee profile is required.'); }
  };
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, []);
  const submit = async event => {
    event.preventDefault(); setSaving(true);
    try {
      if (modal === 'project') {
        await api.post('/projects/', { ...project, manager: profile.id });
        setProject(emptyProject); toast.success('Project created.');
      } else {
        await api.post('/tasks/', { ...task, project: Number(task.project), assigned_to: Number(task.assigned_to), due_date: task.due_date || null });
        setTask(emptyTask); toast.success('Task assigned.');
      }
      setModal(''); await load();
    } catch { toast.error('Could not save. Check the details and try again.'); }
    finally { setSaving(false); }
  };
  const input = (object, setter, name, label, type = 'text', required = false) => <div className="form-group"><label className="form-label" htmlFor={`manager-${name}`}>{label}</label><input className="form-control" id={`manager-${name}`} type={type} required={required} value={object[name]} onChange={event => setter({ ...object, [name]: event.target.value })} /></div>;
  return <div><div className="page-header"><h1 className="page-title">Projects and tasks</h1><div className="flex flex-wrap gap-2"><button className="btn btn-secondary" onClick={() => setModal('project')}>Create project</button><button className="btn btn-primary" onClick={() => setModal('task')}>Assign task</button></div></div>
    <div className="page-content">{error && <p role="alert">{error}</p>}<h2 className="text-lg font-semibold mb-4">Projects</h2>
      {!projects.length ? <p>No projects yet.</p> : <div className="department-grid">{projects.map(item => <article className="department-tile" key={item.id}><h3>{item.name}</h3><p>{item.description || 'No description provided.'}</p><small>{item.status.replaceAll('_', ' ')}</small></article>)}</div>}
      <h2 className="text-lg font-semibold mt-8 mb-4">Assigned tasks</h2>{!tasks.length ? <p>No tasks assigned.</p> : <div className="table-responsive"><table className="table"><thead><tr><th>Task</th><th>Project</th><th>Employee</th><th>Due</th><th>Status</th></tr></thead><tbody>{tasks.map(item => <tr key={item.id}><td><TaskDetails task={item} /></td><td>{item.project_name}</td><td>{item.assigned_to_name}</td><td>{item.due_date || '—'}</td><td>{item.status.replaceAll('_', ' ')}</td></tr>)}</tbody></table></div>}
    </div>
    {modal && <div className="modal-overlay"><div className="modal-content" role="dialog" aria-modal="true" aria-label={modal === 'project' ? 'Create project' : 'Assign task'}><div className="modal-header"><h2>{modal === 'project' ? 'Create project' : 'Assign task'}</h2><button className="modal-close" type="button" onClick={() => setModal('')} aria-label="Close">×</button></div>
      <form onSubmit={submit}>
        {modal === 'project' ? <>{input(project, setProject, 'name', 'Project name', 'text', true)}{input(project, setProject, 'description', 'Description')}{input(project, setProject, 'start_date', 'Start date', 'date', true)}</> : <>
          {input(task, setTask, 'title', 'Task title', 'text', true)}{input(task, setTask, 'description', 'Description')}
          <div className="form-group"><label className="form-label" htmlFor="task-project">Project</label><select className="form-control" id="task-project" required value={task.project} onChange={event => setTask({ ...task, project: event.target.value })}><option value="">Select project</option>{projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{!projects.length && <small>Create a project first.</small>}</div>
          <div className="form-group"><label className="form-label" htmlFor="task-employee">Team member</label><select className="form-control" id="task-employee" required value={task.assigned_to} onChange={event => setTask({ ...task, assigned_to: event.target.value })}><option value="">Select employee</option>{team.map(item => <option key={item.id} value={item.id}>{item.user_details?.full_name}</option>)}</select>{!team.length && <small>No active direct reports are available.</small>}</div>
          <div className="form-group"><label className="form-label" htmlFor="task-priority">Priority</label><select className="form-control" id="task-priority" value={task.priority} onChange={event => setTask({ ...task, priority: event.target.value })}>{['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map(item => <option key={item}>{item}</option>)}</select></div>{input(task, setTask, 'due_date', 'Due date', 'date')}
        </>}
        <div className="modal-actions"><button type="button" className="btn btn-secondary" onClick={() => setModal('')}>Cancel</button><button className="btn btn-primary" type="submit" disabled={saving || !profile}>{saving ? 'Saving…' : modal === 'project' ? 'Create project' : 'Assign task'}</button></div>
      </form>
    </div></div>}
  </div>;
}
