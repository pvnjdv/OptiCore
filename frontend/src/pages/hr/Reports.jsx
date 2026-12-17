import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CustomReports from './CustomReports';
import ScheduledReports from './ScheduledReports';
import './WorkspacePages.css';

export default function Reports() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'scheduled' ? 'scheduled' : 'custom';
  const [formOpen, setFormOpen] = useState(false);
  const activeLabel = tab === 'custom' ? 'Generate report' : 'Create schedule';
  return <div className="workspace-page">
    <div className="page-header"><h1 className="page-title">Reports</h1>
      <button className="btn btn-primary" onClick={() => setFormOpen(true)}>{activeLabel}</button>
    </div>
    <div className="workspace-tabs" aria-label="Report type">
      {[['custom', 'On-demand reports'], ['scheduled', 'Scheduled reports']].map(([id, label]) =>
        <button className="btn btn-secondary" aria-pressed={tab === id} key={id}
          onClick={() => { setParams(id === 'scheduled' ? { tab: id } : {}); setFormOpen(false); }}>{label}</button>)}
    </div>
    {tab === 'custom' ? <div className="workspace-panel p-4">
      <h2 className="font-semibold">Available exports</h2>
      <dl className="workspace-details">
        <div><dt>Employee directory</dt><dd>Employee records</dd></div>
        <div><dt>Attendance and leave</dt><dd>Date range</dd></div>
        <div><dt>Tasks and performance</dt><dd>Date range</dd></div>
        <div><dt>File formats</dt><dd>CSV and Excel</dd></div>
      </dl>
    </div> : <ScheduledReports embedded showForm={formOpen} onCloseForm={() => setFormOpen(false)} />}
    {tab === 'custom' && formOpen && <div className="modal-overlay"><div className="modal-content" role="dialog" aria-modal="true" aria-label="Generate report">
      <div className="modal-header"><h2>Generate report</h2><button className="modal-close" type="button" onClick={() => setFormOpen(false)} aria-label="Close">×</button></div>
      <div className="reports-content"><CustomReports embedded /></div>
    </div></div>}
  </div>;
}
