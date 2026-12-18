import React, { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Link, useSearchParams } from 'react-router-dom';
import { ChatBubbleLeftRightIcon, ClockIcon, EllipsisHorizontalIcon, PlusIcon } from '@heroicons/react/24/outline';
import api from '../../services/api';
import ChatComposer from './ChatComposer';
import ResponseStages from './ResponseStages';
import { chatStream } from '../../services/chatStream';
import './Assist.css';

function AssistantResponse({ text }) {
  return <div className="assist-response">
    <Markdown remarkPlugins={[remarkGfm]} skipHtml>{text}</Markdown>
  </div>;
}

export default function Assist() {
  const [params] = useSearchParams();
  const workspace = params.get('workspace');
  const suggestions = {
    payroll: ['Summarize recorded payroll runs', 'Show recent payslips'],
    reports: ['Summarize scheduled report activity', 'Draft a workspace report'],
    performance: ['Summarize goal progress', 'Show recorded review results'],
    employees: ['Summarize the employee directory', 'Show onboarding progress'],
    tasks: ['Show overdue tasks', 'Summarize project status'],
    leaves: ['Show pending leave', 'Summarize leave requests'],
    'attendance-history': ['Summarize attendance today', 'Show recent attendance corrections'],
    calendar: ['List upcoming holidays', 'Show recorded leave dates'],
    departments: ['List departments', 'Summarize employees by department'],
    documents: ['List my document records', 'Show document expiry dates'],
    payslip: ['Summarize my recorded payslips', 'Show my latest payslip'],
  }[workspace] || ['Summarize my tasks', 'Show pending leave', 'Attendance today', 'Draft a workspace report', 'Whose agent are you?'];
  const [agent, setAgent] = useState(null);
  const [chats, setChats] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [query, setQuery] = useState(params.get('prompt') || '');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [rowMenu, setRowMenu] = useState(null);
  const [pending, setPending] = useState('');
  const [streamText, setStreamText] = useState('');
  const [stages, setStages] = useState([]);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  const conversation = useRef(null);
  const input = useRef(null);
  const historyMenu = useRef(null);
  const followResponse = React.useCallback(() => {
    const area = conversation.current;
    if (area && area.scrollHeight - area.scrollTop - area.clientHeight < 160) area.scrollTop = area.scrollHeight;
  }, []);
  useEffect(followResponse, [streamText, stages, followResponse]);

  useEffect(() => { if (conversation.current) conversation.current.scrollTop = conversation.current.scrollHeight; }, [messages, busy]);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [settings, list] = await Promise.all([api.get('/ai/settings/'), api.get('/ai/conversations/')]);
        if (!alive) return;
        setAgent(settings); setChats(list);
        if (list.length && !params.get('prompt') && !workspace) {
          const chat = await api.get(`/ai/conversations/${list[0].id}/`);
          if (alive) { setActiveId(chat.id); setMessages(chat.messages); }
        }
      } catch { if (alive) setError('Could not load your assistant.'); }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    const close = event => { if (historyMenu.current && !historyMenu.current.contains(event.target)) { setHistoryOpen(false); setRowMenu(null); } };
    const dismiss = () => setRowMenu(null);
    const onEscape = event => { if (event.key === 'Escape') dismiss(); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', onEscape);
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', dismiss, true);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', onEscape);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('scroll', dismiss, true);
    };
  }, []);

  const toggleRowMenu = (event, id) => {
    const trigger = event.currentTarget.getBoundingClientRect();
    const panel = historyMenu.current.querySelector('.assist-history-panel').getBoundingClientRect();
    const popoverWidth = 112;
    let left = panel.right + 6;
    if (left + popoverWidth + 8 > window.innerWidth) {
      const leftEdge = panel.left >= popoverWidth + 14 ? panel.left : trigger.left;
      left = Math.max(8, leftEdge - popoverWidth - 6);
    }
    const top = Math.max(8, Math.min(trigger.top, window.innerHeight - 88));
    setRowMenu(current => current?.id === id ? null : { id, left, top });
  };

  const openChat = async id => {
    if (busy) return;
    try {
      setLoading(true); setError('');
      const chat = await api.get(`/ai/conversations/${id}/`);
      setActiveId(chat.id); setMessages(chat.messages); setHistoryOpen(false); setRowMenu(null);
    } catch { setError('Could not open this conversation.'); }
    finally { setLoading(false); }
  };
  const newChat = () => { setActiveId(null); setMessages([]); setQuery(''); setError(''); setHistoryOpen(false); setRowMenu(null); input.current?.focus(); };
  const send = async event => {
    event.preventDefault();
    const message = query.trim();
    if (!message || busy || loading) return;
    setBusy(true); setPending(message); setQuery(''); setError('');
    setStreamText(''); setStages([]);
    const controller = new AbortController();
    request.current = controller;
    try {
      let id = activeId;
      if (!id) {
        const chat = await api.post('/ai/conversations/', { title: message.replace(/\s+/g, ' ').slice(0, 120) });
        id = chat.id; setActiveId(id); setChats(current => [chat, ...current]);
      }
      const result = await chatStream('/ai/chat/', { message, conversation_id: id }, item => {
        if (item.type === 'delta') setStreamText(text => text + item.text);
        if (item.type === 'stage') setStages(steps => [...steps, item.label]);
      }, controller.signal);
      setMessages(current => [...current, result]);
      setChats(current => [result.conversation, ...current.filter(chat => chat.id !== id)]);
    } catch (err) {
      if (!controller.signal.aborted) {
        setQuery(message); setError(err.message || 'Could not get a response. Your message is ready to retry.');
      }
    } finally { request.current = null; setBusy(false); setPending(''); input.current?.focus(); }
  };
  const rename = async chat => {
    setRowMenu(null);
    const title = window.prompt('Rename conversation', chat.title);
    if (title === null || title.trim() === chat.title) return;
    if (!title.trim() || title.trim().length > 120) { setError('Enter a title of up to 120 characters.'); return; }
    try {
      const updated = await api.patch(`/ai/conversations/${chat.id}/`, { title: title.trim() });
      setChats(current => [updated, ...current.filter(item => item.id !== chat.id)]); setError('');
    } catch { setError('Could not rename this conversation.'); }
  };
  const remove = async chat => {
    setRowMenu(null);
    if (!window.confirm(`Delete “${chat.title}”?`)) return;
    try {
      await api.delete(`/ai/conversations/${chat.id}/`);
      setChats(current => current.filter(item => item.id !== chat.id));
      if (activeId === chat.id) newChat();
      setError('');
    } catch { setError('Could not delete this conversation.'); }
  };

  return <section className="assist-page" aria-label="Assistant conversation">
    <header className="assist-header">
      <h1>{agent?.name || 'OptiCore Assist'}</h1>
      <div className="assist-header-actions">
        <div className="assist-history" ref={historyMenu}>
          <button className="assist-action" type="button" disabled={busy || loading} aria-label="Chat history" aria-expanded={historyOpen} onClick={() => { setHistoryOpen(!historyOpen); setRowMenu(null); }}><ClockIcon /> <span>Chat history</span></button>
          {historyOpen && <div className="assist-history-panel">
            <div className="assist-history-title">Chat history</div>
            {!chats.length && <p className="assist-history-empty">No conversations yet.</p>}
            <div className="assist-history-list">{chats.map(chat => <div className={`assist-history-row ${activeId === chat.id ? 'active' : ''}`} key={chat.id}>
              <button className="assist-history-chat" type="button" onClick={() => openChat(chat.id)} title={chat.title}>{chat.title}</button>
              <div className="assist-row-menu"><button className="assist-more" type="button" aria-label={`Options for ${chat.title}`} aria-expanded={rowMenu?.id === chat.id} onClick={event => toggleRowMenu(event, chat.id)}><EllipsisHorizontalIcon /></button>
                {rowMenu?.id === chat.id && <div className="assist-row-options" style={{ left: rowMenu.left, top: rowMenu.top }}><button type="button" onClick={() => rename(chat)}>Rename</button><button type="button" onClick={() => remove(chat)}>Delete</button></div>}
              </div>
            </div>)}</div>
          </div>}
        </div>
        <button className="assist-action" type="button" disabled={busy || loading} aria-label="New chat" onClick={newChat}><PlusIcon /> <span>New chat</span></button>
      </div>
    </header>
    <div className="assist-conversation" ref={conversation} role="log" aria-live="polite">
      {!messages.length && !busy && !loading && <div className="assist-welcome"><ChatBubbleLeftRightIcon /><h2>How can I help?</h2><p>Ask a question or explore your workspace.</p><div className="assist-suggestions">{suggestions.map(text => <button type="button" key={text} onClick={() => { setQuery(text); input.current?.focus(); }}>{text}</button>)}</div></div>}
      <div className="assist-messages">
        {messages.map(message => <React.Fragment key={message.id}>
          <div className="assist-message-user"><div>{message.message}</div></div>
          <article className="assist-message-agent">
            <strong>{agent?.name || 'OptiCore Assist'}</strong>
            <ResponseStages stages={message.stages} />
            <AssistantResponse text={message.response} />
            <div className="assist-sources">{message.sources?.map(source => <Link key={source.url} to={source.url}>{source.label}</Link>)}</div>
          </article>
        </React.Fragment>)}
        {busy && <>
          <div className="assist-message-user"><div>{pending}</div></div>
          <article className="assist-message-agent">
            <strong>{agent?.name || 'OptiCore Assist'}</strong>
            <ResponseStages stages={stages.length ? stages : ['Preparing request']} active />
            {streamText && <AssistantResponse text={streamText} />}
          </article>
        </>}
      </div>
    </div>
    <div className="assist-compose-wrap">
      {error && <p className="assist-error" role="alert">{error}</p>}
      <ChatComposer inputRef={input} value={query} onChange={setQuery} onSubmit={send}
        disabled={busy || loading} placeholder={`Message ${agent?.name || 'OptiCore Assist'}…`} />
    </div>
  </section>;
}
