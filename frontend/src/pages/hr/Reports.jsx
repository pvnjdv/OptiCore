import React, { useState } from 'react';
import CustomReports from './CustomReports';
import ScheduledReports from './ScheduledReports';

export default function Reports() {
  const [tab, setTab] = useState('custom');
  const [formOpen, setFormOpen] = useState(false);
  return <div>
    <div className="page-header"><h1 className="page-title">Reports</h1>
      <div className="report-tabs" aria-label="Report type">
        <button className={`btn ${tab === 'custom' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => { setTab('custom'); setFormOpen(false); }}>Custom reports</button>
        <button className={`btn ${tab === 'scheduled' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => { setTab('scheduled'); setFormOpen(false); }}>Scheduled reports</button>
        <button className="btn btn-primary" onClick={() => setFormOpen(true)}>{tab === 'custom' ? 'Generate report' : 'Create schedule'}</button>
      </div>
    </div>
    <div className="reports-content">{tab === 'custom'
      ? <div className="page-content">Create and download employee, attendance, leave, task, or performance reports.</div>
      : <><p className="page-content">Scheduled reports require the server scheduler to run the report command. Results and errors appear in each schedule.</p><ScheduledReports embedded showForm={formOpen} onCloseForm={() => setFormOpen(false)} /></>}</div>
    {tab === 'custom' && formOpen && <div className="modal-overlay"><div className="modal-content" role="dialog" aria-modal="true" aria-label="Generate report">
      <div className="modal-header"><h2>Generate report</h2><button className="modal-close" type="button" onClick={() => setFormOpen(false)} aria-label="Close">×</button></div>
      <div className="reports-content"><CustomReports embedded /></div>
    </div></div>}
  </div>;
}
