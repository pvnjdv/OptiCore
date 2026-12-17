import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { PencilSquareIcon } from '@heroicons/react/24/outline';
import api from '../../services/api';
import { getAllPages } from '../../services/pagination';
import './WorkspacePages.css';

const Payroll = () => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [payrollRuns, setPayrollRuns] = useState([]);
  const [salaryStructures, setSalaryStructures] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [runFilter, setRunFilter] = useState(null);
  const [payslips, setPayslips] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showCreateRun, setShowCreateRun] = useState(false);
  const [showSalaryModal, setShowSalaryModal] = useState(false);
  const [showBonusModal, setShowBonusModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [processingPayroll, setProcessingPayroll] = useState(false);
  
  const [newRun, setNewRun] = useState({
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1
  });
  
  const [newSalaryStructure, setNewSalaryStructure] = useState({
    employee: '',
    salary_type: 'MONTHLY',
    basic: '',
    hra_percent: '20',
    hra_fixed: '0',
    conveyance: '1000',
    medical_allowance: '500',
    special_allowance: '0',
    other_allowances: '0',
    pf_percent: '12',
    esi_percent: '0.75',
    professional_tax: '200',
    bonus_eligible: true,
    overtime_rate: '1.5',
    annual_ctc: ''
  });
  
  const [newBonus, setNewBonus] = useState({
    employees: [],
    bonus_type: 'FESTIVAL',
    amount: '',
    percentage_of_basic: '',
    applicable_month: new Date().getMonth() + 1,
    applicable_year: new Date().getFullYear()
  });
  
  const [reportConfig, setReportConfig] = useState({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    format: 'csv'
  });
  
  const [loadError, setLoadError] = useState(false);
  const [selectedPayslip, setSelectedPayslip] = useState(null);
  const visiblePayslips = runFilter ? payslips.filter(item => item.payroll_run === runFilter.id) : payslips;
  const currentYear = String(new Date().getFullYear());
  const dashboardStats = {
    totalEmployees: new Set(salaryStructures.filter(item => item.is_active).map(item => item.employee)).size,
    totalSalaryExpense: payslips.filter(item => item.payroll_period?.startsWith(currentYear))
      .reduce((sum, item) => sum + Number(item.net_salary || 0), 0),
    pendingPayrolls: payrollRuns.filter(run => !run.processed).length,
    completedPayrolls: payrollRuns.filter(run => run.processed).length,
  };

  const fetchPayrollRuns = async () => setPayrollRuns(await getAllPages('/payroll/payroll-runs/'));
  const fetchSalaryStructures = async () => setSalaryStructures(await getAllPages('/payroll/salary-structures/'));
  const fetchPayslips = async () => setPayslips(await getAllPages('/payroll/payslips/'));
  const fetchEmployees = async () => {
    const people = await getAllPages('/employees/');
    setEmployees(people.filter(person => person.status === 'ACTIVE' && person.user_details)
      .map(person => ({ ...person.user_details, id: person.user })));
  };

  const fetchAllData = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      await Promise.all([fetchPayrollRuns(), fetchSalaryStructures(), fetchEmployees(), fetchPayslips()]);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAllData(); }, []);

  const handleCreatePayrollRun = async () => {
    setLoading(true);
    try {
      await api.post('/payroll/payroll-runs/', newRun);
      await fetchPayrollRuns();
      setShowCreateRun(false);
      setNewRun({
        year: new Date().getFullYear(),
        month: new Date().getMonth() + 1
      });
      alert('Payroll run created successfully!');
    } catch (error) {
      console.error('Error creating payroll run:', error);
      alert('Error creating payroll run: ' + (error.response?.data?.detail || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handleRunPayroll = async (payrollRunId) => {
    if (!confirm('Are you sure you want to process this payroll? This action cannot be undone.')) {
      return;
    }
    
    setProcessingPayroll(true);
    setLoading(true);
    
    try {
      const response = await api.post(`/payroll/payroll-runs/${payrollRunId}/run/`, {
        include_attendance: true,
        auto_approve_reimbursements: false
      });
      
      await fetchAllData();
      
      toast.success(`${response.detail}. ${response.payslips.length} payslips generated.`);
    } catch (error) {
      console.error('Error processing payroll:', error);
      const errorMessage = error.response?.data?.detail || 
                          error.response?.data?.message || 
                          error.message || 
                          'Unknown error occurred';
      alert(`Error processing payroll: ${errorMessage}`);
    } finally {
      setProcessingPayroll(false);
      setLoading(false);
    }
  };
  
  const handleBulkBonus = async () => {
    if (newBonus.employees.length === 0) {
      alert('Please select at least one employee');
      return;
    }
    
    setLoading(true);
    try {
      const response = await api.post('/payroll/bonuses/bulk_create/', {
        employee_ids: newBonus.employees,
        bonus_type: newBonus.bonus_type,
        amount: newBonus.amount || 0,
        percentage_of_basic: newBonus.percentage_of_basic || null,
        applicable_month: newBonus.applicable_month,
        applicable_year: newBonus.applicable_year
      });
      
      setShowBonusModal(false);
      setNewBonus({
        employees: [],
        bonus_type: 'FESTIVAL',
        amount: '',
        percentage_of_basic: '',
        applicable_month: new Date().getMonth() + 1,
        applicable_year: new Date().getFullYear()
      });
      
      toast.success(response.detail);
    } catch (error) {
      console.error('Error creating bonuses:', error);
      alert('Error creating bonuses: ' + (error.response?.data?.detail || error.message));
    } finally {
      setLoading(false);
    }
  };
  
  const generateReport = async () => {
    setLoading(true);
    try {
      const period = `${reportConfig.year}-${String(reportConfig.month).padStart(2, '0')}`;
      const slips = await getAllPages(`/payroll/payslips/?year=${reportConfig.year}&month=${reportConfig.month}`);
      const data = slips.map(item => ({
        employee: item.employee_name,
        period,
        gross: Number(item.gross_salary),
        deductions: Number(item.total_deductions),
        net: Number(item.net_salary),
        payment_status: item.payment_status?.status || 'Not recorded',
      }));
      
      if (reportConfig.format === 'csv') {
        downloadCSV(data, `payroll_report_${reportConfig.year}_${reportConfig.month}.csv`);
      } else {
        downloadJSON(data, `payroll_report_${reportConfig.year}_${reportConfig.month}.json`);
      }
      
      setShowReportModal(false);
    } catch (error) {
      console.error('Error generating report:', error);
      alert('Error generating report: ' + (error.response?.data?.detail || error.message));
    } finally {
      setLoading(false);
    }
  };
  
  const downloadCSV = (data, filename) => {
    if (data.length === 0) {
      alert('No data available for report');
      return;
    }
    
    const headers = Object.keys(data[0]);
    const csvContent = [
      headers.join(','),
      ...data.map(row => headers.map(header => (() => {
        const value = row[header];
        if (typeof value === 'number') return String(value);
        const text = String(value ?? '');
        const safe = /^\s*[=+@-]/.test(text) || /^[\t\r\n]/.test(text) ? "'" + text : text;
        return '"' + safe.replaceAll('"', '""') + '"';
      })()).join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };
  
  const downloadJSON = (data, filename) => {
    const jsonContent = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonContent], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  const handleCreateSalaryStructure = async () => {
    // Validation
    if (!newSalaryStructure.employee || !newSalaryStructure.basic) {
      alert('Please fill in all required fields (Employee and Basic Salary)');
      return;
    }
    
    if (parseFloat(newSalaryStructure.basic) <= 0) {
      alert('Basic salary must be greater than 0');
      return;
    }
    
    setLoading(true);
    try {
      await api.post('/payroll/salary-structures/', {
        ...newSalaryStructure,
        basic: parseFloat(newSalaryStructure.basic),
        hra_percent: parseFloat(newSalaryStructure.hra_percent),
        hra_fixed: parseFloat(newSalaryStructure.hra_fixed) || 0,
        conveyance: parseFloat(newSalaryStructure.conveyance) || 0,
        medical_allowance: parseFloat(newSalaryStructure.medical_allowance) || 0,
        special_allowance: parseFloat(newSalaryStructure.special_allowance) || 0,
        other_allowances: parseFloat(newSalaryStructure.other_allowances) || 0,
        pf_percent: parseFloat(newSalaryStructure.pf_percent),
        esi_percent: parseFloat(newSalaryStructure.esi_percent),
        professional_tax: parseFloat(newSalaryStructure.professional_tax) || 0,
        overtime_rate: parseFloat(newSalaryStructure.overtime_rate),
        annual_ctc: parseFloat(newSalaryStructure.annual_ctc) || 0
      });
      
      await fetchSalaryStructures();
      setShowSalaryModal(false);
      resetSalaryStructureForm();
      alert('Salary structure created successfully!');
    } catch (error) {
      console.error('Error creating salary structure:', error);
      const errorMessage = error.response?.data?.detail || 
                          error.response?.data?.message ||
                          Object.values(error.response?.data || {}).flat().join(', ') ||
                          error.message;
      alert('Error creating salary structure: ' + errorMessage);
    } finally {
      setLoading(false);
    }
  };
  
  const resetSalaryStructureForm = () => {
    setNewSalaryStructure({
      employee: '',
      salary_type: 'MONTHLY',
      basic: '',
      hra_percent: '20',
      hra_fixed: '0',
      conveyance: '1000',
      medical_allowance: '500',
      special_allowance: '0',
      other_allowances: '0',
      pf_percent: '12',
      esi_percent: '0.75',
      professional_tax: '200',
      bonus_eligible: true,
      overtime_rate: '1.5',
      annual_ctc: ''
    });
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount || 0);
  };

  const formatMonth = (month, year) => {
    const date = new Date(year, month - 1);
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  };

  const getEmployeesWithoutSalaryStructure = () => {
    const employeesWithSalary = salaryStructures.map(ss => ss.employee);
    return employees.filter(emp => !employeesWithSalary.includes(emp.id));
  };

  return (
    <div className="workspace-page payroll-page">
      <div className="page-header">
        <h1 className="page-title">Payroll</h1>
        <div className="flex flex-wrap gap-3">
          <button 
            className="btn btn-secondary"
            onClick={() => setShowSalaryModal(true)}
            disabled={loading}
          >
             Add Salary Structure
          </button>
          <button 
            className="btn btn-secondary"
            onClick={() => setShowCreateRun(true)}
            disabled={loading}
          >
             Create Payroll Run
          </button>
          <button 
            className="btn btn-secondary"
            onClick={() => setShowBonusModal(true)}
            disabled={loading}
          >
             Add Bonus
          </button>
          <button 
            className="btn btn-secondary"
            onClick={() => setShowReportModal(true)}
            disabled={loading}
          >
             Generate Report
          </button>
        </div>
      </div>
      
      <div className="workspace-note">
        Payroll calculations use sample rules. Processing is available only with sample data enabled.
      </div>

      <div className="workspace-tabs" aria-label="Payroll section">
        {Object.entries({ dashboard: 'Overview', 'payroll-runs': 'Payroll runs', 'salary-structures': 'Salary structures', payslips: 'Payslips' }).map(([id, label]) =>
          <button type="button" key={id} className="btn btn-secondary" aria-pressed={activeTab === id}
            onClick={() => setActiveTab(id)}>{label}</button>)}
      </div>
      {loadError && <div className="workspace-note" role="alert">Some payroll records could not be loaded. <button className="btn btn-secondary" onClick={fetchAllData}>Retry</button></div>}

      <div className="space-y-6">
        {/* Dashboard Tab */}
        {activeTab === 'dashboard' && (
          <div>
            {/* Key Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              <div className="workspace-panel p-6 text-center hover:shadow-lg transition-shadow">
                <h3 className="text-gray-700 text-lg font-semibold mb-2">Employees covered</h3>
                <div className="text-3xl font-bold text-gray-900 mb-1">
                  {dashboardStats.totalEmployees}
                </div>
                <small className="text-gray-500">With salary structures</small>
              </div>
              
              <div className="workspace-panel p-6 text-center hover:shadow-lg transition-shadow">
                <h3 className="text-gray-700 text-lg font-semibold mb-2">Recorded net pay</h3>
                <div className="text-3xl font-bold text-gray-900 mb-1">
                  {formatCurrency(dashboardStats.totalSalaryExpense)}
                </div>
                <small className="text-gray-500">Year to date</small>
              </div>
              
              <div className="workspace-panel p-6 text-center hover:shadow-lg transition-shadow">
                <h3 className="text-gray-700 text-lg font-semibold mb-2">Pending</h3>
                <div className="text-3xl font-bold text-gray-700 mb-1">
                  {dashboardStats.pendingPayrolls}
                </div>
                <small className="text-gray-500">Payroll runs</small>
              </div>
              
              <div className="workspace-panel p-6 text-center hover:shadow-lg transition-shadow">
                <h3 className="text-gray-700 text-lg font-semibold mb-2"> Completed</h3>
                <div className="text-3xl font-bold text-gray-700 mb-1">
                  {dashboardStats.completedPayrolls}
                </div>
                <small className="text-gray-500">Payroll runs</small>
              </div>
            </div>
            
            {/* Quick Actions */}
            <div className="workspace-panel">
              <div className="px-6 py-4 border-b border-gray-200">
                <h5 className="text-lg font-semibold text-gray-900 m-0">Quick actions</h5>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <button 
                    className="btn btn-secondary"
                    onClick={() => setActiveTab('payroll-runs')}
                  >
                     Manage Payroll Runs
                  </button>
                  <button 
                    className="btn btn-secondary"
                    onClick={() => setActiveTab('salary-structures')}
                  >
                     Manage Salaries
                  </button>
                  <button 
                    className="btn btn-secondary"
                    onClick={() => setActiveTab('payslips')}
                  >
                     View Payslips
                  </button>
                  <button 
                    className="btn btn-secondary"
                    onClick={() => setShowCreateRun(true)}
                  >
                     Create New Payroll
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        
        {/* Payroll Runs Tab */}
        {activeTab === 'payroll-runs' && (
          <div className="workspace-panel">
            <div className="px-6 py-4 border-b border-gray-200">
              <h5 className="text-lg font-semibold text-gray-900 m-0">Payroll Runs Management</h5>
            </div>
            <div className="p-6">
              {loading && (
                <div style={{ textAlign: 'center', padding: '1rem' }}>
                  <div className="spinner-border text-primary" role="status">
                    <span className="sr-only">Loading...</span>
                  </div>
                  {processingPayroll && <p style={{ marginTop: '0.5rem' }}>Processing payroll...</p>}
                </div>
              )}
              
              {payrollRuns.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--theme-muted)' }}>
                  <h4>No payroll runs found</h4>
                  <p>Create your first payroll run to get started with salary processing.</p>
                  <button 
                    className="btn btn-secondary"
                    onClick={() => setShowCreateRun(true)}
                  >
                     Create Payroll Run
                  </button>
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover">
                    <thead>
                      <tr>
                        <th>Period</th>
                        <th>Created By</th>
                        <th>Created Date</th>
                        <th>Status</th>
                        <th>Employees</th>
                        <th>Total Amount</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payrollRuns.map((run) => (
                        <tr key={run.id}>
                          <td>
                            <strong>{formatMonth(run.month, run.year)}</strong>
                          </td>
                          <td>{run.created_by || 'System'}</td>
                          <td>{new Date(run.created_at).toLocaleDateString()}</td>
                          <td>
                            <span 
                              className={`badge ${run.processed ? 'bg-success' : 'bg-warning'}`}
                              style={{ fontSize: '0.75rem' }}
                            >
                              {run.processed ? '✅ Processed' : 'Pending'}
                            </span>
                          </td>
                          <td>{run.payslip_count || 0}</td>
                          <td style={{ color: 'var(--theme-text)', fontWeight: 'bold' }}>
                            {formatCurrency(run.total_amount || 0)}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: '0.25rem' }}>
                              {!run.processed ? (
                                <button 
                                  className="btn btn-secondary"
                                  onClick={() => handleRunPayroll(run.id)}
                                  disabled={loading || processingPayroll}
                                >
                                  Process run
                                </button>
                              ) : (
                                <button 
                                  className="btn btn-secondary"
                                  onClick={() => {
                                    // Open payroll summary
                                    setRunFilter(run);
                                    setActiveTab('payslips');
                                  }}
                                >
                                   View Payslips
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Salary Structures Tab */}
        {activeTab === 'salary-structures' && (
          <div className="workspace-panel">
            <div className="px-6 py-4 border-b border-gray-200">
              <h5 className="text-lg font-semibold text-gray-900 m-0">Employee Salary Structures</h5>
            </div>
            <div className="p-6">
              {salaryStructures.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--theme-muted)' }}>
                  <h4 style={{ color: 'var(--theme-text)' }}>No salary structures found</h4>
                  <p>Add salary structures for employees to enable payroll processing.</p>
                  <button 
                    className="btn btn-secondary"
                    onClick={() => setShowSalaryModal(true)}
                  >
                    Add Salary Structure
                  </button>
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover">
                    <thead>
                      <tr>
                        <th>Employee</th>
                        <th>Type</th>
                        <th>Basic Salary</th>
                        <th>HRA</th>
                        <th>Allowances</th>
                        <th>Deductions</th>
                        <th>Annual CTC</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {salaryStructures.map((structure) => {
                        const totalAllowances = parseFloat(structure.conveyance || 0) + 
                                              parseFloat(structure.medical_allowance || 0) + 
                                              parseFloat(structure.special_allowance || 0) + 
                                              parseFloat(structure.other_allowances || 0);
                        const totalDeductions = (parseFloat(structure.basic) * parseFloat(structure.pf_percent) / 100) + 
                                              parseFloat(structure.professional_tax || 0);
                        
                        return (
                          <tr key={structure.id}>
                            <td><strong>{structure.employee_name}</strong></td>
                            <td>
                              <span className={`badge ${structure.salary_type === 'MONTHLY' ? 'bg-primary' : 'bg-secondary'}`}>
                                {structure.salary_type}
                              </span>
                            </td>
                            <td style={{ color: 'var(--theme-text)', fontWeight: 'bold' }}>
                              {formatCurrency(structure.basic)}
                            </td>
                            <td>
                              {structure.hra_fixed > 0 ? 
                                formatCurrency(structure.hra_fixed) : 
                                `${structure.hra_percent}% (${formatCurrency(parseFloat(structure.basic) * parseFloat(structure.hra_percent) / 100)})`
                              }
                            </td>
                            <td>{formatCurrency(totalAllowances)}</td>
                            <td style={{ color: 'var(--theme-text)' }}>
                              {formatCurrency(totalDeductions)}
                            </td>
                            <td style={{ color: 'var(--theme-text)', fontWeight: 'bold' }}>
                              {structure.annual_ctc > 0 ? formatCurrency(structure.annual_ctc) : 'Not set'}
                            </td>
                            <td>
                              <span className={`badge ${structure.is_active ? 'bg-success' : 'bg-danger'}`}>
                                {structure.is_active ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                            <td>
                              <button className="icon-action" title="Salary editing is not available" aria-label="Salary editing is not available" disabled>
                                <PencilSquareIcon />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
        
        {/* Payslips Tab */}
        {activeTab === 'payslips' && (
          <div className="workspace-panel">
            <div className="px-6 py-4 border-b border-gray-200">
              <h5 className="text-lg font-semibold text-gray-900 m-0">Payslips{runFilter && ` · ${formatMonth(runFilter.month, runFilter.year)}`}</h5>
              {runFilter && <button className="btn btn-secondary" onClick={() => setRunFilter(null)}>Show all periods</button>}
            </div>
            <div className="p-6">
              {visiblePayslips.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--theme-muted)' }}>
                  <h4 style={{ color: 'var(--theme-text)' }}>No payslips found</h4>
                  <p>Process a payroll run to generate payslips.</p>
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover">
                    <thead>
                      <tr>
                        <th>Employee</th>
                        <th>Period</th>
                        <th>Gross Salary</th>
                        <th>Deductions</th>
                        <th>Net Salary</th>
                        <th>Payment Status</th>
                        <th>Generated</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visiblePayslips.map((payslip) => (
                        <tr key={payslip.id}>
                          <td><strong>{payslip.employee_name}</strong></td>
                          <td>{payslip.payroll_period}</td>
                          <td style={{ color: 'var(--theme-text)', fontWeight: 'bold' }}>
                            {formatCurrency(payslip.gross_salary)}
                          </td>
                          <td style={{ color: 'var(--theme-text)' }}>
                            {formatCurrency(payslip.total_deductions)}
                          </td>
                          <td style={{ color: 'var(--theme-text)', fontWeight: 'bold', fontSize: '1.1rem' }}>
                            {formatCurrency(payslip.net_salary)}
                          </td>
                          <td>
                            <span className={`badge ${
                              payslip.payment_status?.status === 'PAID' ? 'bg-success' :
                              payslip.payment_status?.status === 'PENDING' ? 'bg-warning' : 'bg-secondary'
                            }`}>
                              {payslip.payment_status?.status || 'Unknown'}
                            </span>
                          </td>
                          <td>{new Date(payslip.generated_at).toLocaleDateString()}</td>
                          <td>
                            <div style={{ display: 'flex', gap: '0.25rem' }}>
                              <button className="btn btn-secondary btn-sm" onClick={() => setSelectedPayslip(payslip)}>
                                View
                              </button>
                              {payslip.payslip_pdf && (
                                <button 
                                  className="btn btn-secondary btn-sm"
                                  title="Download PDF"
                                  onClick={() => window.open(payslip.payslip_pdf, '_blank')}
                                >
                                  PDF
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
        
      </div>
      {selectedPayslip && <div className="modal-overlay">
        <div className="modal-content" role="dialog" aria-modal="true" aria-label="Payslip details">
          <div className="modal-header"><h2>Payslip details</h2><button className="modal-close" aria-label="Close" onClick={() => setSelectedPayslip(null)}>×</button></div>
          <p>{selectedPayslip.employee_name} · {selectedPayslip.payroll_period}</p>
          <dl className="workspace-details">
            <div><dt>Gross pay</dt><dd>{formatCurrency(selectedPayslip.gross_salary)}</dd></div>
            <div><dt>Deductions</dt><dd>{formatCurrency(selectedPayslip.total_deductions)}</dd></div>
            <div><dt>Net pay</dt><dd>{formatCurrency(selectedPayslip.net_salary)}</dd></div>
            <div><dt>Payment status</dt><dd>{selectedPayslip.payment_status?.status || 'Not recorded'}</dd></div>
          </dl>
        </div>
      </div>}

      {/* All Modals Container */}
      {(showCreateRun || showSalaryModal || showBonusModal || showReportModal) && (
        <div>
          {/* Create Payroll Run Modal */}
          {showCreateRun && (
          <div className="modal-overlay" onClick={() => setShowCreateRun(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <h5 style={{ color: 'var(--theme-text)' }}>Create New Payroll Run</h5>
              <div style={{ marginTop: '1rem' }}>
                <div style={{ marginBottom: '1rem' }}>
                  <label>Year:</label>
                  <input 
                    type="number" 
                    className="form-control"
                    value={newRun.year}
                    onChange={(e) => setNewRun({...newRun, year: parseInt(e.target.value)})}
                  />
                </div>
                <div style={{ marginBottom: '1rem' }}>
                  <label>Month:</label>
                  <select 
                    className="form-control"
                    value={newRun.month}
                    onChange={(e) => setNewRun({...newRun, month: parseInt(e.target.value)})}
                  >
                    {Array.from({length: 12}, (_, i) => (
                      <option key={i+1} value={i+1}>
                        {new Date(2024, i).toLocaleDateString('en-US', { month: 'long' })}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                  <button 
                    className="btn btn-secondary"
                    onClick={() => setShowCreateRun(false)}
                  >
                    Cancel
                  </button>
                  <button 
                    className="btn btn-secondary"
                    onClick={handleCreatePayrollRun}
                    disabled={loading}
                  >
                    Create Run
                  </button>
                </div>
              </div>
            </div>
          </div>
          )}

          {/* Enhanced Salary Structure Modal */}
          {showSalaryModal && (
          <div className="modal-overlay" onClick={() => setShowSalaryModal(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '800px', maxHeight: '90vh', overflowY: 'auto' }}>
              <h5 style={{ color: 'var(--theme-text)' }}>Add salary structure</h5>
              <div style={{ marginTop: '1rem' }}>
                {/* Basic Information */}
                <div className="card" style={{ marginBottom: '1rem' }}>
                  <div className="card-header">
                    <h6 style={{ margin: 0, color: 'var(--theme-text)' }}>Basic Information</h6>
                  </div>
                  <div className="card-body">
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                      <div>
                        <label>Employee: *</label>
                        <select 
                          className="form-control"
                          value={newSalaryStructure.employee}
                          onChange={(e) => setNewSalaryStructure({...newSalaryStructure, employee: e.target.value})}
                          required
                        >
                          <option value="">Select Employee</option>
                          {getEmployeesWithoutSalaryStructure().map(emp => (
                            <option key={emp.id} value={emp.id}>
                              {emp.first_name} {emp.last_name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label>Salary Type:</label>
                        <select 
                          className="form-control"
                          value={newSalaryStructure.salary_type}
                          onChange={(e) => setNewSalaryStructure({...newSalaryStructure, salary_type: e.target.value})}
                        >
                          <option value="MONTHLY">Monthly</option>
                          <option value="HOURLY">Hourly</option>
                          <option value="DAILY">Daily</option>
                          <option value="CONTRACT">Contract</option>
                        </select>
                      </div>
                      <div>
                        <label>Basic Salary ($): *</label>
                        <input 
                          type="number" 
                          className="form-control"
                          value={newSalaryStructure.basic}
                          onChange={(e) => setNewSalaryStructure({...newSalaryStructure, basic: e.target.value})}
                          placeholder="Enter basic salary"
                          required
                        />
                      </div>
                      <div>
                        <label>Annual CTC ($):</label>
                        <input 
                          type="number" 
                          className="form-control"
                          value={newSalaryStructure.annual_ctc}
                          onChange={(e) => setNewSalaryStructure({...newSalaryStructure, annual_ctc: e.target.value})}
                          placeholder="Annual Cost to Company"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Allowances */}
                <div className="card" style={{ marginBottom: '1rem' }}>
                  <div className="card-header">
                    <h6 style={{ margin: 0, color: 'var(--theme-text)' }}>Allowances</h6>
                  </div>
                  <div className="card-body">
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                      <div>
                        <label>HRA Percentage (%):</label>
                        <input 
                          type="number" 
                          className="form-control"
                          value={newSalaryStructure.hra_percent}
                          onChange={(e) => setNewSalaryStructure({...newSalaryStructure, hra_percent: e.target.value})}
                          placeholder="20"
                        />
                      </div>
                      <div>
                        <label>HRA Fixed Amount ($):</label>
                        <input 
                          type="number" 
                          className="form-control"
                          value={newSalaryStructure.hra_fixed}
                          onChange={(e) => setNewSalaryStructure({...newSalaryStructure, hra_fixed: e.target.value})}
                          placeholder="Fixed HRA (overrides %)"
                        />
                      </div>
                      <div>
                        <label>Conveyance Allowance ($):</label>
                        <input 
                          type="number" 
                          className="form-control"
                          value={newSalaryStructure.conveyance}
                          onChange={(e) => setNewSalaryStructure({...newSalaryStructure, conveyance: e.target.value})}
                          placeholder="1000"
                        />
                      </div>
                      <div>
                        <label>Medical Allowance ($):</label>
                        <input 
                          type="number" 
                          className="form-control"
                          value={newSalaryStructure.medical_allowance}
                          onChange={(e) => setNewSalaryStructure({...newSalaryStructure, medical_allowance: e.target.value})}
                          placeholder="500"
                        />
                      </div>
                      <div>
                        <label>Special Allowance ($):</label>
                        <input 
                          type="number" 
                          className="form-control"
                          value={newSalaryStructure.special_allowance}
                          onChange={(e) => setNewSalaryStructure({...newSalaryStructure, special_allowance: e.target.value})}
                          placeholder="0"
                        />
                      </div>
                      <div>
                        <label>Other Allowances ($):</label>
                        <input 
                          type="number" 
                          className="form-control"
                          value={newSalaryStructure.other_allowances}
                          onChange={(e) => setNewSalaryStructure({...newSalaryStructure, other_allowances: e.target.value})}
                          placeholder="0"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Deductions */}
                <div className="card" style={{ marginBottom: '1rem' }}>
                  <div className="card-header">
                    <h6 style={{ margin: 0, color: 'var(--theme-text)' }}>Statutory Deductions</h6>
                  </div>
                  <div className="card-body">
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                      <div>
                        <label>PF Percentage (%):</label>
                        <input 
                          type="number" 
                          className="form-control"
                          value={newSalaryStructure.pf_percent}
                          onChange={(e) => setNewSalaryStructure({...newSalaryStructure, pf_percent: e.target.value})}
                          placeholder="12"
                        />
                      </div>
                      <div>
                        <label>ESI Percentage (%):</label>
                        <input 
                          type="number" 
                          step="0.01"
                          className="form-control"
                          value={newSalaryStructure.esi_percent}
                          onChange={(e) => setNewSalaryStructure({...newSalaryStructure, esi_percent: e.target.value})}
                          placeholder="0.75"
                        />
                      </div>
                      <div>
                        <label>Professional Tax ($):</label>
                        <input 
                          type="number" 
                          className="form-control"
                          value={newSalaryStructure.professional_tax}
                          onChange={(e) => setNewSalaryStructure({...newSalaryStructure, professional_tax: e.target.value})}
                          placeholder="200"
                        />
                      </div>
                      <div>
                        <label>Overtime Rate (multiplier):</label>
                        <input 
                          type="number" 
                          step="0.1"
                          className="form-control"
                          value={newSalaryStructure.overtime_rate}
                          onChange={(e) => setNewSalaryStructure({...newSalaryStructure, overtime_rate: e.target.value})}
                          placeholder="1.5"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Additional Settings */}
                <div className="card" style={{ marginBottom: '1rem' }}>
                  <div className="card-header">
                    <h6 style={{ margin: 0, color: 'var(--theme-text)' }}>Additional Settings</h6>
                  </div>
                  <div className="card-body">
                    <div>
                      <label>
                        <input 
                          type="checkbox" 
                          checked={newSalaryStructure.bonus_eligible}
                          onChange={(e) => setNewSalaryStructure({...newSalaryStructure, bonus_eligible: e.target.checked})}
                        />
                        {' '}Eligible for Bonus
                      </label>
                      <small style={{ display: 'block', color: 'var(--theme-muted)' }}>
                        Employee can receive festival bonuses and performance bonuses
                      </small>
                    </div>
                  </div>
                </div>
              </div>
                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
                  <button 
                    className="btn btn-secondary"
                    onClick={() => {
                      setShowSalaryModal(false);
                      resetSalaryStructureForm();
                    }}
                  >
                    Cancel
                  </button>
                  <button 
                    className="btn btn-secondary"
                    onClick={handleCreateSalaryStructure}
                    disabled={loading || !newSalaryStructure.employee || !newSalaryStructure.basic}
                  >
                    {loading ? 'Creating...' : 'Create Structure'}
                  </button>
                </div>
              </div>
            </div>
          )}
          
          {/* Bulk Bonus Modal */}
          {showBonusModal && (
          <div className="modal-overlay" onClick={() => setShowBonusModal(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '600px' }}>
              <h5 style={{ color: 'var(--theme-text)' }}>Add bonuses</h5>
              <div style={{ marginTop: '1rem' }}>
                <div style={{ marginBottom: '1rem' }}>
                  <label>Employees:</label>
                  <div style={{ maxHeight: '150px', overflowY: 'auto', border: '1px solid #ddd', padding: '0.5rem', borderRadius: '4px' }}>
                    {employees.map(emp => (
                      <div key={emp.id} style={{ marginBottom: '0.25rem' }}>
                        <label>
                          <input 
                            type="checkbox" 
                            checked={newBonus.employees.includes(emp.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setNewBonus({...newBonus, employees: [...newBonus.employees, emp.id]});
                              } else {
                                setNewBonus({...newBonus, employees: newBonus.employees.filter(id => id !== emp.id)});
                              }
                            }}
                          />
                          {' '}{emp.first_name} {emp.last_name}
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div>
                    <label>Bonus Type:</label>
                    <select 
                      className="form-control"
                      value={newBonus.bonus_type}
                      onChange={(e) => setNewBonus({...newBonus, bonus_type: e.target.value})}
                    >
                      <option value="FESTIVAL">Festival Bonus</option>
                      <option value="PERFORMANCE">Performance Bonus</option>
                      <option value="ANNUAL">Annual Bonus</option>
                      <option value="RETENTION">Retention Bonus</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                  <div>
                    <label>Fixed Amount ($):</label>
                    <input 
                      type="number" 
                      className="form-control"
                      value={newBonus.amount}
                      onChange={(e) => setNewBonus({...newBonus, amount: e.target.value})}
                      placeholder="Enter fixed amount"
                    />
                  </div>
                  <div>
                    <label>Or Percentage of Basic (%):</label>
                    <input 
                      type="number" 
                      className="form-control"
                      value={newBonus.percentage_of_basic}
                      onChange={(e) => setNewBonus({...newBonus, percentage_of_basic: e.target.value})}
                      placeholder="Enter percentage"
                    />
                  </div>
                  <div>
                    <label>Applicable Month:</label>
                    <select 
                      className="form-control"
                      value={newBonus.applicable_month}
                      onChange={(e) => setNewBonus({...newBonus, applicable_month: parseInt(e.target.value)})}
                    >
                      {Array.from({length: 12}, (_, i) => (
                        <option key={i+1} value={i+1}>
                          {new Date(2024, i).toLocaleDateString('en-US', { month: 'long' })}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                
                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
                  <button 
                    className="btn btn-secondary"
                    onClick={() => setShowBonusModal(false)}
                  >
                    Cancel
                  </button>
                  <button 
                    className="btn btn-secondary"
                    onClick={handleBulkBonus}
                    disabled={loading || newBonus.employees.length === 0}
                  >
                    {loading ? 'Processing...' : 'Add Bonuses'}
                  </button>
                </div>
              </div>
            </div>
          </div>
          )}
          
          {/* Report Generation Modal */}
          {showReportModal && (
          <div className="modal-overlay" onClick={() => setShowReportModal(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
              <h5 style={{ color: 'var(--theme-text)' }}>Export payroll</h5>
              <div style={{ marginTop: '1rem' }}>
                <div style={{ marginBottom: '1rem' }}>
                  <p>Export recorded payslips for the selected month.</p>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div>
                    <label>Month:</label>
                    <select 
                      className="form-control"
                      value={reportConfig.month}
                      onChange={(e) => setReportConfig({...reportConfig, month: parseInt(e.target.value)})}
                    >
                      {Array.from({length: 12}, (_, i) => (
                        <option key={i+1} value={i+1}>
                          {new Date(2024, i).toLocaleDateString('en-US', { month: 'long' })}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label>Year:</label>
                    <input 
                      type="number" 
                      className="form-control"
                      value={reportConfig.year}
                      onChange={(e) => setReportConfig({...reportConfig, year: parseInt(e.target.value)})}
                    />
                  </div>
                  <div>
                    <label>Format:</label>
                    <select 
                      className="form-control"
                      value={reportConfig.format}
                      onChange={(e) => setReportConfig({...reportConfig, format: e.target.value})}
                    >
                      <option value="csv">CSV (Excel Compatible)</option>
                      <option value="json">JSON (Data Format)</option>
                    </select>
                  </div>
                </div>
                
                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
                  <button 
                    className="btn btn-secondary"
                    onClick={() => setShowReportModal(false)}
                  >
                    Cancel
                  </button>
                  <button 
                    className="btn btn-secondary"
                    onClick={generateReport}
                    disabled={loading}
                  >
                    {loading ? 'Generating...' : 'Generate Report'}
                  </button>
                </div>
              </div>
            </div>
          </div>
          )}
        </div>
      )}


    </div>
  );
};

export default Payroll;
