import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../../services/api';

const measuredPages = new Set(['employees', 'tasks', 'leaves', 'attendance-history', 'calendar',
  'departments', 'performance', 'documents', 'payslip', 'settings']);

export default function PageMetrics() {
  const { pathname } = useLocation();
  const [, role, section, detail] = pathname.split('/');
  const enabled = measuredPages.has(section) && !detail && !(role === 'hr' && section === 'performance');
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    const load = () => api.get('/ai/page-metrics/', { params: { section } }).then(records => {
      if (current) setData({ pathname, records });
    }).catch(() => {});
    load();
    const timer = setInterval(load, 30000);
    return () => { current = false; clearInterval(timer); };
  }, [enabled, pathname, section]);

  if (!enabled || data?.pathname !== pathname || !data.records.length) return null;
  return <section className="workspace-page-metrics" aria-label="Record summary">
    <h2>Record summary</h2>
    <dl>
      {data.records.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value.toLocaleString()}</dd></div>)}
    </dl>
  </section>;
}
