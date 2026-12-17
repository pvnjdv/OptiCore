import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import { ArrowUpIcon, ChatBubbleLeftRightIcon } from '@heroicons/react/24/outline';
import './Assist.css';
export default function Assist() {
  const [params] = useSearchParams();
  const [agent, setAgent] = useState(null);
  const [messages, setMessages] = useState([]);
  const [query, setQuery] = useState(params.get('prompt') || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const bottom = useRef(null);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [messages, busy]);
  useEffect(() => { Promise.all([api.get('/ai/settings/'), api.get('/ai/history/')]).then(([a, m]) => { setAgent(a); setMessages(m); }).catch(() => setError('Could not load your assistant.')); }, []);
  const send = async event => { event.preventDefault(); if (!query.trim() || busy) return; setBusy(true); try { const result = await api.post('/ai/chat/', { message: query }); setMessages(current => [...current, result]); setQuery(''); setError(''); } catch { setError('Could not get a response.'); } finally { setBusy(false); } };
  const clear = async () => { try { await api.delete('/ai/clear/'); setMessages([]); } catch { setError('Could not clear history.'); } };
  return <section className="assist-page" aria-label="Assistant conversation">
    <header className="assist-header"><div><h1>{agent?.name || 'OptiCore Assist'}</h1><p>Your workspace assistant</p></div><button className="btn btn-secondary" type="button" onClick={clear} disabled={busy || !messages.length}>Clear history</button></header>
    <div className="assist-conversation" role="log" aria-live="polite">{!messages.length && !busy && <div className="assist-welcome"><ChatBubbleLeftRightIcon /><h2>How can I help?</h2><p>Ask about the tasks, leave, attendance and performance records available to you.</p><div className="assist-suggestions">{['Summarize my tasks', 'Show pending leave', 'Whose agent are you?'].map(text => <button type="button" key={text} onClick={() => setQuery(text)}>{text}</button>)}</div></div>}
      <div className="assist-messages">{messages.map((m, i) => <React.Fragment key={m.id || i}><div className="assist-message-user"><div>{m.message}</div></div><article className="assist-message-agent"><strong>{agent?.name || 'OptiCore Assist'}</strong><p>{m.response}</p><div className="assist-sources">{m.sources?.map(source => <Link key={source.url} to={source.url}>{source.label}</Link>)}</div></article></React.Fragment>)}{busy && <p>Preparing a response…</p>}<div ref={bottom} /></div></div>
    <div className="assist-compose-wrap">{error && <p role="alert">{error}</p>}<form className="assist-compose" onSubmit={send}><label className="sr-only" htmlFor="assist-question">Message your assistant</label><textarea id="assist-question" required maxLength={2000} rows={2} placeholder={`Message ${agent?.name || 'OptiCore Assist'}…`} value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }} /><button type="submit" className="assist-send" disabled={busy || !query.trim()} aria-label="Send message"><ArrowUpIcon /></button></form><p className="assist-caption">Press Enter to send, Shift+Enter for a new line.</p></div>
  </section>;
}
