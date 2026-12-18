import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import CustomReports from './CustomReports';
import PerformanceReport from './PerformanceReport';
import ScheduledReports from './ScheduledReports';
import './WorkspacePages.css';

export default function Reports() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'scheduled' ? 'scheduled' : 'custom';
  const [dialog, setDialog] = useState(null);
  const [performanceEnabled, setPerformanceEnabled] = useState(false);
  const activeLabel = tab === 'custom' ? 'Generate report' : 'Create schedule';
  useEffect(() => {
    const controller = new AbortController();
    api.get('/performance/sample-indicators/', { signal: controller.signal })
      .then(({ enabled }) => setPerformanceEnabled(enabled))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return <div className="workspace-page">
    <div className="page-header"><h1 className="page-title">Reports</h1>
      <div className="workspace-report-actions">
        {performanceEnabled && <button className="btn btn-secondary" onClick={() => setDialog('performance')}>Performance report</button>}
        <button className="btn btn-primary" onClick={() => setDialog('standard')}>{activeLabel}</button>
      </div>
    </div>
    <div className="workspace-tabs" aria-label="Report type">
      {[['custom', 'On-demand reports'], ['scheduled', 'Scheduled reports']].map(([id, label]) =>
        <button className="btn btn-secondary" aria-pressed={tab === id} key={id}
          onClick={() => { setParams(id === 'scheduled' ? { tab: id } : {}); setDialog(null); }}>{label}</button>)}
    </div>
    {tab === 'custom' ? <div className="workspace-panel p-4">
      <h2 className="font-semibold">Available exports</h2>
      <dl className="workspace-details">
        <div><dt>Employee directory</dt><dd>Employee records</dd></div>
        <div><dt>Attendance and leave</dt><dd>Date range</dd></div>
        <div><dt>Tasks and performance</dt><dd>Date range</dd></div>
        <div><dt>File formats</dt><dd>CSV and Excel</dd></div>
      </dl>
    </div> : <ScheduledReports embedded showForm={dialog === 'standard'} onCloseForm={() => setDialog(null)} />}
    {tab === 'custom' && dialog === 'standard' && <div className="modal-overlay"><div className="modal-content" role="dialog" aria-modal="true" aria-label="Generate report">
      <div className="modal-header"><h2>Generate report</h2><button className="modal-close" type="button" onClick={() => setDialog(null)} aria-label="Close">×</button></div>
      <div className="reports-content"><CustomReports embedded /></div>
    </div></div>}
    {dialog === 'performance' && <PerformanceReport onClose={() => setDialog(null)} />}
  </div>;
}
