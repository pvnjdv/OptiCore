import React, { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../../services/api';

export default function TaskDetails({ task }) {
  const [open, setOpen] = useState(false);
  const [activity, setActivity] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [file, setFile] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const { search } = useLocation();
  const show = useCallback(async () => {
    setOpen(true);
    try { const [events, files] = await Promise.all([api.get(`/tasks/${task.id}/activity/`), api.get(`/tasks/${task.id}/attachments/`)]); setActivity(events); setAttachments(files); setError(''); }
    catch { setError('Could not load task activity.'); }
  }, [task.id]);
  useEffect(() => {
    if (new URLSearchParams(search).get('task') === String(task.id)) show();
  }, [search, task.id, show]);
  const upload = async event => {
    event.preventDefault(); if (!file) return;
    const form = new FormData(); form.append('file', file);
    try { setAttachments(await api.post(`/tasks/${task.id}/attachments/`, form, { headers: { 'Content-Type': 'multipart/form-data' } })); setFile(null); event.target.reset(); }
    catch { setError('Could not upload the attachment.'); }
  };
  const download = async attachment => {
    try {
      const blob = await api.get(`/tasks/${task.id}/attachments/${attachment.id}/download/`, { responseType: 'blob' });
      const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = attachment.filename;
      document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setError('Could not download the attachment.'); }
  };
  const submit = async event => {
    event.preventDefault();
    try { setActivity(await api.post(`/tasks/${task.id}/activity/`, { message })); setMessage(''); setError(''); }
    catch { setError('Could not add the comment.'); }
  };
  return <><button type="button" className="text-indigo-700 underline text-left" onClick={show}>{task.title}</button>
    {open && <div className="modal-overlay"><div className="modal-content" role="dialog" aria-modal="true" aria-label="Task details"><div className="modal-header"><h2>{task.title}</h2><button className="modal-close" onClick={() => setOpen(false)} aria-label="Close">×</button></div>
      <p>{task.description || 'No description provided.'}</p><p className="my-3">Priority: {task.priority} · Due: {task.due_date || 'Not set'} · Status: {task.status.replaceAll('_', ' ')}</p>
      <h3 className="font-semibold mt-4">Attachments</h3>{attachments.map(item => <p key={item.id}><button type="button" className="text-indigo-700 underline" onClick={() => download(item)}>{item.filename}</button> · {item.uploaded_by}</p>)}
      <form onSubmit={upload} className="flex gap-3 items-end my-3"><label>File (maximum 10 MB)<input className="form-control" type="file" required onChange={event => setFile(event.target.files?.[0] || null)} /></label><button className="btn btn-secondary">Upload</button></form>
      <h3 className="font-semibold mt-4">Activity</h3>{error && <p role="alert">{error}</p>}
      {!activity.length ? <p className="my-3">No activity yet.</p> : <ul className="my-3 space-y-3">{activity.map(item => <li key={item.id} className="border-b pb-2"><strong>{item.author}</strong> <small>{new Date(item.created_at).toLocaleString()}</small><p>{item.message}</p></li>)}</ul>}
      <form onSubmit={submit}><label htmlFor={`task-comment-${task.id}`}>Add a comment</label><textarea id={`task-comment-${task.id}`} className="form-control" maxLength={2000} required value={message} onChange={event => setMessage(event.target.value)} /><button className="btn btn-primary mt-3">Post comment</button></form>
    </div></div>}
  </>;
}
