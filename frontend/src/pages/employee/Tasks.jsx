import TaskDetails from '../../components/tasks/TaskDetails';
import React, { useEffect, useState } from 'react';
import { getAllPages } from '../../services/pagination';
import api from '../../services/api';
import toast from 'react-hot-toast';

export default function Tasks() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(null);
  useEffect(() => {
    const load = () => getAllPages('/tasks/').then(data => { setTasks(data); setError(false); }).catch(() => setError(true)).finally(() => setLoading(false));
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, []);
  const setStatus = async (task, status) => {
    setSaving(task.id);
    try { const updated = await api.post(`/tasks/${task.id}/update_status/`, { status }); setTasks(current => current.map(item => item.id === task.id ? updated : item)); toast.success('Task updated.'); }
    catch { toast.error('Could not update task.'); }
    finally { setSaving(null); }
  };
  return <div><div className="page-header"><h1 className="page-title">My Tasks</h1></div><div className="page-content">
    {loading ? <p>Loading tasks…</p> : error ? <p>Could not load tasks.</p> : !tasks.length ? <p>No tasks assigned.</p> :
      <div className="table-responsive"><table className="table"><thead><tr><th>Task</th><th>Project</th><th>Priority</th><th>Due date</th><th>Status</th><th>Update</th></tr></thead>
        <tbody>{tasks.map(task => <tr key={task.id}><td><TaskDetails task={task} /></td><td>{task.project_name}</td><td>{task.priority}</td><td>{task.due_date || '—'}</td><td>{task.status.replaceAll('_', ' ')}</td><td><select aria-label={`Status for ${task.title}`} className="form-control" value={task.status} disabled={saving === task.id || task.status === 'CANCELLED'} onChange={event => setStatus(task, event.target.value)}>{['TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED', ...(task.status === 'CANCELLED' ? ['CANCELLED'] : [])].map(status => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}</select></td></tr>)}</tbody>
      </table></div>}
  </div></div>;
}
