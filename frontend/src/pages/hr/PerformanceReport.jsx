import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../services/api';

export default function PerformanceReport({ onClose }) {
  const [group, setGroup] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const generate = async event => {
    event.preventDefault();
    setLoading(true);
    setResults(null);
    setError('');
    try {
      const report = await api.post('/performance/sample-indicators/');
      const poor = group === 'poor';
      const employees = report.employees
        .filter(employee => poor ? employee.needs_review : employee.score >= report.high_threshold)
        .sort((first, second) => (poor ? first.score - second.score : second.score - first.score)
          || first.name.localeCompare(second.name));
      setResults({ employees, threshold: poor ? report.threshold : report.high_threshold });
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Could not generate the performance report.');
    } finally {
      setLoading(false);
    }
  };

  return <div className="modal-overlay">
    <div className="modal-content" role="dialog" aria-modal="true" aria-labelledby="performance-report-title">
      <div className="modal-header"><h2 id="performance-report-title">Performance report</h2>
        <button className="modal-close" type="button" onClick={onClose} aria-label="Close">×</button>
      </div>
      <p>Scores use synthetic model inputs from the sample workspace.</p>
      <form className="workspace-report-controls" onSubmit={generate}>
        <div className="form-group">
          <label className="form-label" htmlFor="performance-report-group">Performance group</label>
          <select className="form-control" id="performance-report-group" value={group} disabled={loading} required
            onChange={event => { setGroup(event.target.value); setResults(null); setError(''); }}>
            <option value="">Choose a group</option>
            <option value="poor">Poor performance</option>
            <option value="high">High performance</option>
          </select>
        </div>
        <button className="btn btn-primary" type="submit" disabled={!group || loading}>
          {loading ? 'Generating…' : 'Show list'}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {results && <>
        <p role="status">{results.employees.length} matching {results.employees.length === 1 ? 'profile' : 'profiles'}. Scores {group === 'poor' ? 'below' : 'at or above'} {results.threshold} / 5.</p>
        {results.employees.length > 0 && <div className="table-responsive">
          <table className="table" aria-label="Matching employee profiles">
            <thead><tr><th scope="col">Employee</th><th scope="col">Department</th><th scope="col">Model score</th><th scope="col">Rating</th></tr></thead>
            <tbody>{results.employees.map(employee => <tr key={employee.employee_id}>
              <td><Link to={`/hr/employees/${employee.employee_id}`}>{employee.name}</Link><br /><small>{employee.employee_code}</small></td>
              <td>{employee.department || 'Unassigned'}</td>
              <td>{employee.score.toFixed(2)} / 5</td>
              <td><span className="badge">{employee.label}</span></td>
            </tr>)}</tbody>
          </table>
        </div>}
      </>}
    </div>
  </div>;
}
