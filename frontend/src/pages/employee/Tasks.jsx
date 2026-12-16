import React, { useEffect, useState } from 'react';
import api from '../../services/api';

export default function Tasks() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    api.get('/tasks/').then(data => setTasks(data.results || data)).catch(() => setError(true)).finally(() => setLoading(false));
  }, []);
  return <div><div className="page-header"><h1 className="page-title">My Tasks</h1></div><div className="page-content">
    {loading ? <p>Loading tasks…</p> : error ? <p>Could not load tasks.</p> : !tasks.length ? <p>No tasks assigned.</p> :
      <table className="table"><thead><tr><th>Task</th><th>Project</th><th>Priority</th><th>Due date</th><th>Status</th></tr></thead>
        <tbody>{tasks.map(task => <tr key={task.id}><td>{task.title}</td><td>{task.project_name}</td><td>{task.priority}</td><td>{task.due_date || '—'}</td><td>{task.status.replaceAll('_', ' ')}</td></tr>)}</tbody>
      </table>}
  </div></div>;
}
