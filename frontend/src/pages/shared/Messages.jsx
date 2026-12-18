import React, { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import api from '../../services/api';
import ChatComposer from './ChatComposer';
import ResponseStages from './ResponseStages';
import { chatStream } from '../../services/chatStream';
import './Messages.css';

const threadUrl = '/ai/message-threads/';

function nameFor(contact, kind) {
  return kind === 'agents' ? contact.agent_name : contact.name;
}

export default function Messages() {
  const userId = useSelector(state => state.auth.user?.id);
  const [params, setParams] = useSearchParams();
  const kind = params.get('mode') === 'agents' ? 'agents' : 'people';
  const activeId = Number(params.get('thread')) || null;
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [threads, setThreads] = useState([]);
  const [messages, setMessages] = useState([]);
  const [older, setOlder] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState('');
  const [streamText, setStreamText] = useState('');
  const [stages, setStages] = useState([]);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  const [error, setError] = useState('');
  const log = useRef(null);
  const active = threads.find(thread => thread.id === activeId && thread.kind === kind);
  const refreshVersion = useRef(0);

  useEffect(() => {
    let current = true;
    const load = () => api.get(threadUrl, { params: { kind } }).then(items => {
      if (current) setThreads(items);
    }).catch(() => { if (current) setError('Could not load conversations.'); });
    load();
    const interval = window.setInterval(load, 6000);
    return () => { current = false; window.clearInterval(interval); };
  }, [kind]);

  useEffect(() => {
    let current = true;
    const timer = window.setTimeout(() => {
      api.get('/ai/directory/', { params: { kind, q: search.trim() } }).then(items => {
        if (current) setResults(items);
      }).catch(() => { if (current) setError('Could not search the directory.'); });
    }, 200);
    return () => { current = false; window.clearTimeout(timer); };
  }, [kind, search]);

  useEffect(() => {
    setMessages([]);
    setOlder(false);
    setDraft('');
    if (!active) return;
    let current = true;
    const load = async () => {
      const version = refreshVersion.current;
      try {
        const data = await api.get(`${threadUrl}${activeId}/`);
        if (!current || version !== refreshVersion.current) return;
        setMessages(existing => {
          const merged = new Map([...existing, ...data.messages].map(message => [message.id, message]));
          return [...merged.values()].sort((a, b) => a.id - b.id);
        });
        return data;
      } catch { if (current) setError('Could not load messages.'); }
    };
    load().then(data => { if (current && data) setOlder(data.has_older); });
    const interval = window.setInterval(load, 4000);
    return () => { current = false; window.clearInterval(interval); };
  }, [activeId, Boolean(active)]);

  const newest = messages.at(-1)?.id;
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [newest, activeId]);
  useEffect(() => {
    const area = log.current;
    if (area && area.scrollHeight - area.scrollTop - area.clientHeight < 160) area.scrollTop = area.scrollHeight;
  }, [streamText, pending]);

  const changeMode = () => {
    setSearch('');
    setResults([]);
    setError('');
    setParams({ mode: kind === 'people' ? 'agents' : 'people' });
  };

  const start = async contact => {
    setBusy(true);
    setError('');
    try {
      const thread = await api.post(threadUrl, { kind, partner_id: contact.id });
      setThreads(items => [thread, ...items.filter(item => item.id !== thread.id)]);
      setParams({ mode: kind, thread: String(thread.id) });
      setSearch('');
    } catch { setError('Could not start this conversation.'); }
    finally { setBusy(false); }
  };

  const send = async event => {
    event.preventDefault();
    if (!draft.trim() || !active || busy) return;
    const text = draft.trim();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    setDraft('');
    setPending(kind === 'agents' ? text : '');
    setStreamText('');
    setStages([]);
    try {
      const path = `${threadUrl}${activeId}/`;
      const sent = kind === 'agents'
        ? await chatStream(path, { text }, item => {
          if (item.type === 'stage') setStages(steps => [...steps, item.label]);
          if (item.type === 'delta') setStreamText(value => value + item.text);
        }, controller.signal)
        : await api.post(path, { text }, { signal: controller.signal });
      refreshVersion.current += 1;
      setMessages(items => {
        const merged = new Map([...items, ...sent].map(item => [item.id, item]));
        return [...merged.values()].sort((a, b) => a.id - b.id);
      });
    } catch (failure) {
      if (!controller.signal.aborted) {
        setDraft(current => current || text);
        setError(failure.response?.data?.detail || failure.message || 'Could not send the message.');
      }
    } finally { request.current = null; setPending(''); setBusy(false); }
  };

  const loadOlder = async () => {
    if (!messages.length || busy) return;
    setBusy(true);
    try {
      const data = await api.get(`${threadUrl}${activeId}/`, { params: { before: messages[0].id } });
      const previousHeight = log.current?.scrollHeight || 0;
      setMessages(items => [...data.messages, ...items]);
      setOlder(data.has_older);
      window.requestAnimationFrame(() => {
        if (log.current) log.current.scrollTop += log.current.scrollHeight - previousHeight;
      });
    } catch { setError('Could not load older messages.'); }
    finally { setBusy(false); }
  };

  return <section className="message-workspace" aria-label="Messages">
    <header className="message-header">
      <h1 className="page-title">Messages</h1>
      <div className="message-toggle">
        <span>People</span>
        <button type="button" role="switch" aria-label="Show agents" aria-checked={kind === 'agents'}
          onClick={changeMode} disabled={busy}><span /></button>
        <span>Agents</span>
      </div>
    </header>
    {error && <p className="message-error" role="alert">{error}</p>}
    <div className="message-grid">
      <aside className="message-directory">
        <label htmlFor="message-search">Search {kind === 'agents' ? 'agents' : 'people'}</label>
        <input id="message-search" type="search" value={search} onChange={event => setSearch(event.target.value)}
          placeholder={kind === 'agents' ? 'Agent or owner name' : 'Name or employee ID'} />
        {search.trim() && <section className="message-list" aria-label="Search results">
          {results.length === 0 && <p>No matches.</p>}
          {results.map(contact => <button type="button" key={contact.id} onClick={() => start(contact)} disabled={busy}>
            <strong>{nameFor(contact, kind)}</strong>
            <small>{kind === 'agents' ? contact.name : [contact.position || contact.role, contact.employee_id].filter(Boolean).join(' · ')}</small>
          </button>)}
        </section>}
        <h2>Conversations</h2>
        <div className="message-list">
          {threads.filter(thread => thread.kind === kind).map(thread => <button type="button" key={thread.id}
            aria-current={active?.id === thread.id ? 'true' : undefined} disabled={busy}
            onClick={() => { setError(''); setParams({ mode: kind, thread: String(thread.id) }); }}>
            <strong>{nameFor(thread.partner, kind)}</strong>
            <small>{kind === 'agents' ? thread.partner.name : thread.partner.role}</small>
          </button>)}
          {!threads.some(thread => thread.kind === kind) && <p>No conversations yet.</p>}
        </div>
      </aside>
      {active ? <div className="message-chat">
        <header><h2>{nameFor(active.partner, kind)}</h2>{kind === 'agents' && <small>{active.partner.name} {active.partner.employee_id && `· ${active.partner.employee_id}`}</small>}</header>
        <div className="message-log" ref={log} role="log" aria-label="Conversation">
          {older && <button className="assist-action" type="button" onClick={loadOlder} disabled={busy}>Load older messages</button>}
          {messages.map(message => {
            const ownAgent = message.is_agent && message.sender === userId && active.partner.id !== userId;
            const mine = message.sender === userId && (!message.is_agent || ownAgent);
            const sender = ownAgent ? 'Your agent' : mine ? 'You' : nameFor(active.partner, kind);
            return <article key={message.id} className={`message-bubble${mine ? ' mine' : ''}`}>
              <small>{sender} · {new Date(message.created_at).toLocaleString()}</small>
              {message.is_agent
                ? <div className="assist-response"><Markdown remarkPlugins={[remarkGfm]} skipHtml>{message.text}</Markdown></div>
                : <p>{message.text}</p>}
            </article>;
          })}
          {pending && <>
            <article className="message-bubble mine"><small>You</small><p>{pending}</p></article>
            <article className="message-bubble">
              <small>{active.partner.agent_name}</small>
              <ResponseStages stages={stages.length ? stages : ['Preparing request']} active />
              {streamText && <div className="assist-response"><Markdown remarkPlugins={[remarkGfm]} skipHtml>{streamText}</Markdown></div>}
            </article>
          </>}
        </div>
        <div className="assist-compose-wrap">
          <ChatComposer value={draft} onChange={setDraft} onSubmit={send} disabled={busy}
            placeholder={`Message ${nameFor(active.partner, kind)}…`} />
        </div>
      </div> : <div className="message-empty">Select a conversation or search to start one.</div>}
    </div>
  </section>;
}
