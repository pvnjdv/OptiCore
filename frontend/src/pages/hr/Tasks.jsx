import TaskDetails from '../../components/tasks/TaskDetails';
import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';

export default function AdminTasks() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = async () => {
    try { setTasks(await getAllPages('/tasks/')); setError(''); }
    catch { setError('Could not load tasks.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, []);
  const changeStatus = async (task, status) => {
    try { await api.post(`/tasks/${task.id}/update_status/`, { status }); toast.success('Task updated.'); await load(); }
    catch { toast.error('Could not update task.'); }
  };
  return <div><div className="page-header"><h1 className="page-title">Employee tasks</h1><button className="btn btn-secondary" onClick={load}>Refresh</button></div>
    <div className="page-content">{error ? <p role="alert">{error}</p> : loading ? <p>Loading tasks…</p> : !tasks.length ? <p>No tasks assigned yet. Managers can create projects and assign tasks to their teams.</p> :
      <div className="table-responsive"><table className="table"><thead><tr><th>Task</th><th>Project</th><th>Assigned to</th><th>Due date</th><th>Status</th></tr></thead><tbody>{tasks.map(task => <tr key={task.id}><td><TaskDetails task={task} /></td><td>{task.project_name}</td><td>{task.assigned_to_name}</td><td>{task.due_date || '—'}</td><td><select className="form-control" aria-label={`Status for ${task.title}`} value={task.status} disabled={task.status === 'CANCELLED'} onChange={event => changeStatus(task, event.target.value)}>{['TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED', ...(task.status === 'CANCELLED' ? ['CANCELLED'] : [])].map(status => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}</select></td></tr>)}</tbody></table></div>}
    </div>
  </div>;
}
