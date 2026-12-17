import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';
import toast from 'react-hot-toast';

const REPORT_TYPES = [
  { value: 'employees', label: 'Employees' },
  { value: 'attendance', label: 'Attendance' },
];

const FILE_FORMATS = [
  { value: 'csv', label: 'CSV' },
  { value: 'excel', label: 'Excel (.xlsx)' },
];

const SCHEDULE_TYPES = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

const DAYS_OF_WEEK = [
  { value: 0, label: 'Monday' },
  { value: 1, label: 'Tuesday' },
  { value: 2, label: 'Wednesday' },
  { value: 3, label: 'Thursday' },
  { value: 4, label: 'Friday' },
  { value: 5, label: 'Saturday' },
  { value: 6, label: 'Sunday' },
];

const ScheduledReports = ({ embedded = false, showForm = false, onCloseForm = () => {} }) => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    report_type: 'employees',
    file_format: 'csv',
    schedule_type: 'weekly',
    day_of_week: 0,
    day_of_month: 1,
    time_of_day: '09:00:00',
    is_active: true,
  });

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    try {
      setLoading(true);
      setReports(await getAllPages('/analytics/scheduled-reports/'));
    } catch (error) {
      console.error('Failed to load scheduled reports', error);
      toast.error('Failed to load scheduled reports');
    } finally {
      setLoading(false);
    }
  };

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    try {
      setSubmitting(true);
      const payload = {
        ...form,
        day_of_week: form.schedule_type === 'weekly' ? Number(form.day_of_week) : null,
        day_of_month: form.schedule_type === 'monthly' ? Number(form.day_of_month) : null,
      };
      await api.post('analytics/scheduled-reports/', payload);
      toast.success('Scheduled report created');
      onCloseForm();
      setForm((prev) => ({
        ...prev,
        name: '',
      }));
      fetchReports();
    } catch (error) {
      console.error('Failed to create scheduled report', error);
      toast.error('Failed to create scheduled report');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunNow = async (reportId) => {
    try {
      toast.loading('Generating report...', { id: 'run-now' });
      await api.post(`analytics/scheduled-reports/${reportId}/run_now/`);
      toast.success('Report generated', { id: 'run-now' });
      fetchReports();
    } catch (error) {
      console.error('Failed to run report', error);
      toast.error('Failed to run report', { id: 'run-now' });
    }
  };

  const download = async report => {
    try {
      const file = await api.get(`/analytics/scheduled-reports/${report.id}/download/`, { responseType: 'blob' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = `report-${report.id}.${report.file_format === 'excel' ? 'xlsx' : 'csv'}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch { toast.error('Could not download this report.'); }
  };

  const toggleSchedule = async report => {
    try {
      await api.patch(`/analytics/scheduled-reports/${report.id}/`, { is_active: !report.is_active });
      await fetchReports();
    } catch { toast.error('Could not update this schedule.'); }
  };

  const handleDelete = async (reportId) => {
    try {
      await api.delete(`analytics/scheduled-reports/${reportId}/`);
      toast.success('Scheduled report deleted');
      fetchReports();
    } catch (error) {
      console.error('Failed to delete report', error);
      toast.error('Failed to delete report');
    }
  };

  return (
    <div className="workspace-page">
      <div className="page-content">
        {!embedded && <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Scheduled Reports</h1>
          <p className="mt-2 text-gray-600">Create automated HR reports and run them on a schedule.</p>
        </div>}

        {(!embedded || showForm) && <div className={embedded ? 'modal-overlay' : ''}><div className={embedded ? 'modal-content' : 'bg-white rounded-xl shadow-sm border border-gray-100 p-6 mb-8'} role={embedded ? 'dialog' : undefined} aria-modal={embedded || undefined} aria-label="Create schedule">
          <div className="modal-header"><h2 className="text-lg font-semibold text-gray-900">Create new schedule</h2>{embedded && <button type="button" className="modal-close" onClick={onCloseForm} aria-label="Close">×</button>}</div>
          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
                placeholder="Weekly Employees Report"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Report Type</label>
              <select
                value={form.report_type}
                onChange={(e) => updateField('report_type', e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              >
                {REPORT_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">File Format</label>
              <select
                value={form.file_format}
                onChange={(e) => updateField('file_format', e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              >
                {FILE_FORMATS.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Schedule</label>
              <select
                value={form.schedule_type}
                onChange={(e) => updateField('schedule_type', e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              >
                {SCHEDULE_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </div>
            {form.schedule_type === 'weekly' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Day of Week</label>
                <select
                  value={form.day_of_week}
                  onChange={(e) => updateField('day_of_week', e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2"
                >
                  {DAYS_OF_WEEK.map((item) => (
                    <option key={item.value} value={item.value}>{item.label}</option>
                  ))}
                </select>
              </div>
            )}
            {form.schedule_type === 'monthly' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Day of Month</label>
                <input
                  type="number"
                  min="1"
                  max="28"
                  value={form.day_of_month}
                  onChange={(e) => updateField('day_of_month', e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2"
                />
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Time of Day</label>
              <input
                type="time"
                value={form.time_of_day}
                onChange={(e) => updateField('time_of_day', e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
                required
              />
            </div>
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => updateField('is_active', e.target.checked)}
                className="h-4 w-4 rounded border-gray-300"
              />
              <span className="text-sm text-gray-700">Active</span>
            </div>
            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {submitting ? 'Creating...' : 'Create Schedule'}
              </button>
            </div>
          </form>
        </div></div>}

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Existing schedules</h2>
            <button
              onClick={fetchReports}
              className="btn btn-secondary"
            >
              Refresh
            </button>
          </div>

          {!loading && <dl className="workspace-details workspace-panel p-4 mb-4">
            <div><dt>Schedules</dt><dd>{reports.length}</dd></div>
            <div><dt>Active</dt><dd>{reports.filter(report => report.is_active).length}</dd></div>
            <div><dt>Files available</dt><dd>{reports.filter(report => report.last_report_file).length}</dd></div>
          </dl>}
          {loading ? (
            <div className="text-gray-600">Loading schedules...</div>
          ) : reports.length === 0 ? (
            <div className="text-gray-600">No scheduled reports yet.</div>
          ) : (
            <div className="space-y-3">
              {reports.map((report) => (
                <div key={report.id} className="workspace-panel p-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h3 className="font-semibold text-gray-900">{report.name}</h3>
                      <p className="text-sm text-gray-600">
                        {report.report_type} • {report.file_format} • {report.schedule_type}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        {report.is_active ? 'Active' : 'Paused'} · Next run: {report.is_active && report.next_run_at ? new Date(report.next_run_at).toLocaleString() : 'Not scheduled'}
                      </p>
                      <p className="text-xs text-gray-500">
                        Last run: {report.last_run_at ? new Date(report.last_run_at).toLocaleString() : 'Never'} · {report.last_status}
                      </p>
                      {report.last_message && <p className="text-sm">{report.last_message}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button className="btn btn-secondary btn-sm" onClick={() => toggleSchedule(report)}>{report.is_active ? 'Pause' : 'Resume'}</button>
                      {report.last_report_file && <button className="btn btn-secondary btn-sm" onClick={() => download(report)}>Download latest</button>}
                      <button
                        onClick={() => handleRunNow(report.id)}
                        className="btn btn-primary btn-sm"
                      >
                        Run now
                      </button>
                      <button
                        onClick={() => handleDelete(report.id)}
                        className="btn btn-secondary btn-sm"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ScheduledReports;
