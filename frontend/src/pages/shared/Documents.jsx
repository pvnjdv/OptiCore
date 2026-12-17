import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';

export async function downloadDocument(document) {
  const blob = await api.get(`/employee-documents/${document.id}/download/`, { responseType: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement('a'); link.href = url; link.download = document.filename || 'document';
  window.document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Documents() {
  const [documents, setDocuments] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => { getAllPages('/employee-documents/').then(setDocuments).catch(() => setError('Could not load documents.')); }, []);
  return <div><div className="page-header"><h1 className="page-title">My documents</h1></div><div className="page-content">{error && <p role="alert">{error}</p>}<div className="card table-responsive"><table className="table"><thead><tr><th>Title</th><th>Type</th><th>Issued</th><th>Expires</th><th>File</th></tr></thead><tbody>{documents.map(doc => <tr key={doc.id}><td>{doc.title}</td><td>{doc.document_type}</td><td>{doc.issue_date || '—'}</td><td>{doc.expiry_date || '—'}</td><td><button className="btn btn-secondary" onClick={() => downloadDocument(doc)}>Download</button></td></tr>)}</tbody></table>{!documents.length && <p className="p-4">No documents available.</p>}</div></div></div>;
}
