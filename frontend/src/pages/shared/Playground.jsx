import React, { useEffect, useState } from 'react';
import api from '../../services/api';
export default function Playground() {
  const [tools, setTools] = useState([]);
  const [tool, setTool] = useState('overview');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/ai/playground/').then(data => setTools(data.tools)).catch(() => setError('Could not load available operations.')); }, []);
  const run = async event => { event.preventDefault(); setBusy(true); try { setResult(await api.post('/ai/playground/', { tool })); setError(''); } catch { setError('Could not run this operation.'); } finally { setBusy(false); } };
  return <div><div className="page-header"><h1 className="page-title">Agent playground</h1></div><div className="page-content"><p className="mb-4">Explore read-only agent operations and the steps used to produce a result. Operations use your current access permissions.</p>{error && <p role="alert">{error}</p>}<form onSubmit={run}><label className="form-label" htmlFor="agent-operation">Operation</label><select id="agent-operation" className="form-control" value={tool} onChange={e => setTool(e.target.value)}>{tools.map(item => <option key={item.id} value={item.id}>{item.description}</option>)}</select><button className="btn btn-primary mt-4" disabled={busy || !tools.length}>{busy ? 'Running…' : 'Run operation'}</button></form>{result && <section className="mt-6"><h2 className="font-semibold">Execution steps</h2><ol>{result.trace?.map(step => <li key={step}>{step}</li>)}</ol><h2 className="font-semibold mt-4">Result</h2><p style={{ whiteSpace: 'pre-wrap' }}>{result.response}</p></section>}</div></div>;
}
