import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
export default function Assist() {
  const [params] = useSearchParams();
  const [agent, setAgent] = useState(null);
  const [messages, setMessages] = useState([]);
  const [query, setQuery] = useState(params.get('prompt') || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { Promise.all([api.get('/ai/settings/'), api.get('/ai/history/')]).then(([a, m]) => { setAgent(a); setMessages(m); }).catch(() => setError('Could not load your assistant.')); }, []);
  const send = async event => { event.preventDefault(); if (!query.trim() || busy) return; setBusy(true); try { const result = await api.post('/ai/chat/', { message: query }); setMessages(current => [...current, result]); setQuery(''); setError(''); } catch { setError('Could not get a response.'); } finally { setBusy(false); } };
  const clear = async () => { try { await api.delete('/ai/clear/'); setMessages([]); } catch { setError('Could not clear history.'); } };
  return <div className="overview-page"><div className="page-header"><h1 className="page-title">{agent?.name || 'OptiCore Assist'}</h1><button className="btn btn-secondary" onClick={clear}>Clear history</button></div><div className="page-content"><p className="mb-4">Ask about your available tasks, leave, attendance, or performance. Answers use records you can access.</p>{error && <p role="alert">{error}</p>}<div className="performance-records mb-6">{messages.map((m, i) => <article key={m.id || i}><strong>{m.message}</strong><p style={{ whiteSpace: 'pre-wrap' }}>{m.response}</p><div className="overview-actions">{m.sources?.map(source => <Link key={source.url} to={source.url}>{source.label}</Link>)}</div></article>)}</div><form onSubmit={send}><label className="form-label" htmlFor="assist-question">Your question</label><textarea id="assist-question" className="form-control" required maxLength={2000} rows={3} value={query} onChange={e => setQuery(e.target.value)} /><div className="overview-actions mt-4"><button className="btn btn-primary" disabled={busy}>{busy ? 'Working…' : 'Ask assistant'}</button>{['Summarize my tasks', 'Show pending leave', 'Whose agent are you?'].map(text => <button type="button" className="btn btn-secondary" key={text} onClick={() => setQuery(text)}>{text}</button>)}</div></form></div></div>;
}
