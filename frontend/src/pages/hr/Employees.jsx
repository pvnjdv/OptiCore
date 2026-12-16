import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import api from '../../services/api';
import EmployeeCreateForm from './EmployeeCreateForm';

const Employees = () => {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showTerminated, setShowTerminated] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showDocsModal, setShowDocsModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [employeeToEdit, setEmployeeToEdit] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [managers, setManagers] = useState([]);
  const { user } = useSelector((state) => state.auth);

  const filteredEmployees = employees.filter(emp => 
    showTerminated || emp.status === 'ACTIVE'
  );

  useEffect(() => {
    fetchEmployees();
    fetchDepartments();
    fetchManagers();
  }, []);

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      console.log('Fetching employees...');
      const response = await api.get('/employees/');
      console.log('Employees API response:', response);
      console.log('Response status:', response.status);
      console.log('Response data:', response.data);
      
      // Handle different response formats
      const employeeData = response.results || response.data || response || [];
      console.log('Processed employee data:', employeeData);
      console.log('Is array?', Array.isArray(employeeData));
      console.log('Length:', employeeData.length);
      
      if (employeeData.length > 0) {
        console.log('First employee structure:', employeeData[0]);
        console.log('First employee user:', employeeData[0].user);
        console.log('First employee user_details:', employeeData[0].user_details);
      }
      
      setEmployees(Array.isArray(employeeData) ? employeeData : []);
      setError(null);
    } catch (err) {
      console.error('Error fetching employees:', err);
      console.error('Error details:', err.response);
      
      if (err.response?.status === 403) {
        setError('Access denied. Please ensure you have HR or Manager permissions.');
      } else if (err.response?.status === 401) {
        setError('Authentication required. Please log in again.');
      } else {
        setError(`Failed to fetch employees data: ${err.message}`);
      }
      setEmployees([]);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status?.toUpperCase()) {
      case 'ACTIVE': return '#27ae60';
      case 'INACTIVE': return '#f39c12';
      case 'TERMINATED': return '#e74c3c';
      case 'RESIGNED': return '#95a5a6';
      default: return '#27ae60';
    }
  };

  const getStatusIcon = (status) => {
    switch (status?.toUpperCase()) {
      case 'ACTIVE': return '✅';
      case 'INACTIVE': return '⏸️';
      case 'TERMINATED': return '❌';
      case 'RESIGNED': return '👋';
      default: return '✅';
    }
  };

  const formatDepartment = (department_name) => {
    return department_name || 'No Department';
  };

  const formatManagerName = (manager_name) => {
    return manager_name || 'No Manager';
  };

  const formatRole = (role) => {
    const roleMap = {
      'ADMIN_HR': 'HR Admin',
      'MANAGER': 'Manager',
      'EMPLOYEE': 'Employee'
    };
    return roleMap[role] || role || 'Employee';
  };

  const handleDeleteEmployee = async (employeeId, employeeName) => {
    const action = window.confirm(
      `Choose how to remove employee ${employeeName}:\n\n` +
      `OK - Terminate Employee (soft delete - recommended)\n` +
      `Cancel - Permanent Delete (hard delete - cannot be undone)\n\n` +
      `Click OK for termination or Cancel for permanent deletion:`
    );

    const confirmAction = window.confirm(
      action 
        ? `Confirm: Terminate employee ${employeeName}? They will be marked as terminated but data will be preserved.`
        : `Confirm: PERMANENTLY DELETE employee ${employeeName}? This action cannot be undone and all data will be lost.`
    );

    if (!confirmAction) {
      return;
    }

    try {
      if (action) {
        // Soft delete - terminate employee
        const terminationDate = new Date().toISOString().split('T')[0]; // Today's date
        await api.post(`/employees/${employeeId}/terminate/`, {
          termination_date: terminationDate,
          reason: 'Terminated by HR Administrator'
        });
        
        // Update employee status in local state
        setEmployees(employees.map(emp => 
          emp.id === employeeId 
            ? { ...emp, status: 'TERMINATED', termination_date: terminationDate }
            : emp
        ));
        
        alert(`Employee ${employeeName} has been successfully terminated.`);
      } else {
        // Hard delete
        await api.delete(`/employees/${employeeId}/`);
        
        // Remove employee from local state
        setEmployees(employees.filter(emp => emp.id !== employeeId));
        
        alert(`Employee ${employeeName} has been permanently deleted.`);
      }
      
    } catch (err) {
      console.error('Error processing employee removal:', err);
      
      if (err.response?.status === 403) {
        alert('Access denied. You do not have permission to delete employees.');
      } else if (err.response?.status === 404) {
        alert('Employee not found. It may have already been deleted.');
      } else {
        alert(`Failed to process employee removal: ${err.message}`);
      }
    }
  };

  const fetchDepartments = async () => {
    try {
      const response = await api.get('/departments/');
      setDepartments(response.results || response.data || response || []);
    } catch (err) {
      console.error('Error fetching departments:', err);
    }
  };

  const fetchManagers = async () => {
    try {
      const response = await api.get('/employees/');
      const employeeData = response.results || response.data || response || [];
      // Filter for active managers and HR admins only
      const managerList = employeeData.filter(emp => 
        (emp.user_details?.role === 'MANAGER' || emp.user_details?.role === 'ADMIN_HR') &&
        emp.status === 'ACTIVE'
      );
      setManagers(managerList);
    } catch (err) {
      console.error('Error fetching managers:', err);
    }
  };

  const handleAddEmployee = () => {
    setShowAddModal(true);
    // Refresh managers list to ensure terminated employees are excluded
    fetchManagers();
  };

  const handleEditEmployee = (employeeId, employeeName) => {
    const employee = employees.find(emp => emp.id === employeeId);
    if (!employee) {
      alert(`Employee ${employeeName} not found.`);
      return;
    }
    setEmployeeToEdit(employee);
    setShowEditModal(true);
  };

  const handleManageDocuments = (employee) => {
    setSelectedEmployee(employee);
    setShowDocsModal(true);
  };

  if (showAddModal) {
    return <EmployeeCreateForm departments={departments} managers={managers}
      onCancel={() => setShowAddModal(false)}
      onSuccess={() => { setShowAddModal(false); fetchEmployees(); fetchManagers(); }} />;
  }

  if (loading) {
    return (
      <div>
        <div className="page-header">
          <h1 className="page-title">Employee Management</h1>
          <button className="btn btn-primary">Add New Employee</button>
        </div>
        <div className="page-content">
          <div className="card">
            <div className="card-header">All Employees</div>
            <div className="card-body">
              <div className="loading-spinner" style={{ textAlign: 'center', padding: '2rem' }}>
                Loading employees...
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Employee Management</h1>
        <button className="btn btn-primary" onClick={handleAddEmployee}>
          Add New Employee
        </button>
      </div>
      <div className="page-content">
        <div className="card">
          <div className="card-header">
            All Employees ({filteredEmployees.length} of {employees.length})
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem' }}>
                <input 
                  type="checkbox" 
                  checked={showTerminated}
                  onChange={(e) => setShowTerminated(e.target.checked)}
                />
                Show Terminated
              </label>
              <button 
                onClick={fetchEmployees} 
                className="btn btn-secondary" 
                style={{ fontSize: '0.9rem' }}
              >
                🔄 Refresh
              </button>
            </div>
          </div>
          <div className="card-body">
            {error && (
              <div className="alert alert-error" style={{ marginBottom: '1rem', padding: '1rem', backgroundColor: '#fee', color: '#c33', borderRadius: '4px' }}>
                {error}
              </div>
            )}
            
            {filteredEmployees.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: '#666' }}>
                {employees.length === 0 ? 'No employees found.' : 'No employees match the current filter.'}
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Employee ID</th>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Department</th>
                      <th>Position</th>
                      <th>Manager</th>
                      <th>Salary</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEmployees.map((employee) => (
                      <tr key={employee.id || employee.employee_id}>
                        <td><strong>{employee.employee_id}</strong></td>
                        <td>
                          <div>
                            <div style={{ fontWeight: 'bold' }}>
                              {employee.user_details?.first_name || employee.user?.first_name || ''} {employee.user_details?.last_name || employee.user?.last_name || ''}
                            </div>
                            <div style={{ fontSize: '0.85rem', color: '#666' }}>
                              {formatRole(employee.user_details?.role || employee.user?.role)}
                            </div>
                          </div>
                        </td>
                        <td>{employee.user_details?.email || employee.user?.email || 'No Email'}</td>
                        <td>{formatDepartment(employee.department_name)}</td>
                        <td>{employee.position}</td>
                        <td>{formatManagerName(employee.manager_name)}</td>
                        <td>
                          {employee.salary ? `$${parseFloat(employee.salary).toLocaleString()}` : 'N/A'}
                        </td>
                        <td>
                          <span 
                            style={{ 
                              color: getStatusColor(employee.status), 
                              fontWeight: 'bold',
                              fontSize: '0.9rem',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.5rem'
                            }}
                          >
                            {getStatusIcon(employee.status)}
                            {employee.status || 'ACTIVE'}
                          </span>
                        </td>
                        <td>
                          <button 
                            className="btn btn-secondary" 
                            style={{ marginRight: '0.5rem', fontSize: '0.85rem' }}
                            onClick={() => handleEditEmployee(
                              employee.id, 
                              `${employee.user_details?.first_name || employee.user?.first_name || ''} ${employee.user_details?.last_name || employee.user?.last_name || ''}`
                            )}
                          >
                            Edit
                          </button>
                          <button 
                            className="btn btn-secondary" 
                            style={{ marginRight: '0.5rem', fontSize: '0.85rem' }}
                            onClick={() => handleManageDocuments(employee)}
                          >
                            Documents
                          </button>
                          <button 
                            className="btn btn-danger"
                            style={{ fontSize: '0.85rem' }}
                            onClick={() => handleDeleteEmployee(
                              employee.id,
                              `${employee.user_details?.first_name || employee.user?.first_name || ''} ${employee.user_details?.last_name || employee.user?.last_name || ''}`
                            )}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>


      {showDocsModal && (
        <EmployeeDocumentsModal
          isOpen={showDocsModal}
          onClose={() => {
            setShowDocsModal(false);
            setSelectedEmployee(null);
          }}
          employee={selectedEmployee}
        />
      )}

      {showEditModal && (
        <EditEmployeeModal
          isOpen={showEditModal}
          onClose={() => {
            setShowEditModal(false);
            setEmployeeToEdit(null);
          }}
          onSuccess={() => {
            setShowEditModal(false);
            setEmployeeToEdit(null);
            fetchEmployees();
          }}
          employee={employeeToEdit}
          departments={departments}
          managers={managers}
        />
      )}
    </div>
  );
};


const EditEmployeeModal = ({ isOpen, onClose, onSuccess, employee, departments, managers }) => {
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [formData, setFormData] = useState({
    department: employee?.department || '',
    manager: employee?.manager || '',
    position: employee?.position || '',
    salary: employee?.salary || '',
    status: employee?.status || 'ACTIVE',
    user_role: employee?.user_details?.role || employee?.user?.role || 'EMPLOYEE'
  });

  useEffect(() => {
    if (employee) {
      setFormData({
        department: employee.department || '',
        manager: employee.manager || '',
        position: employee.position || '',
        salary: employee.salary || '',
        status: employee.status || 'ACTIVE',
        user_role: employee.user_details?.role || employee.user?.role || 'EMPLOYEE'
      });
    }
  }, [employee]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: null }));
    }
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.position.trim()) newErrors.position = 'Position is required';
    if (formData.salary && (isNaN(formData.salary) || parseFloat(formData.salary) <= 0)) {
      newErrors.salary = 'Salary must be a positive number';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!employee?.id) return;
    if (!validateForm()) return;

    try {
      setSaving(true);
      const payload = {
        department: formData.department || null,
        manager: formData.manager || null,
        position: formData.position,
        salary: formData.salary ? parseFloat(formData.salary) : null,
        status: formData.status,
        user_role: formData.user_role
      };

      await api.patch(`/employees/${employee.id}/`, payload);
      alert('Employee updated successfully.');
      onSuccess();
    } catch (err) {
      console.error('Error updating employee:', err);
      alert('Failed to update employee.');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen || !employee) return null;

  return (
    <div className="modal-overlay" style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 1000
    }}>
      <div className="modal-content" style={{
        backgroundColor: 'white',
        padding: '2rem',
        borderRadius: '8px',
        width: '90%',
        maxWidth: '600px',
        maxHeight: '80vh',
        overflow: 'auto'
      }}>
        <div className="modal-header" style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1.5rem',
          borderBottom: '1px solid #eee',
          paddingBottom: '1rem'
        }}>
          <h2>Edit Employee</h2>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '1.5rem',
              cursor: 'pointer',
              color: '#666'
            }}
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
            <div>
              <label>Role</label>
              <select
                name="user_role"
                value={formData.user_role}
                onChange={handleInputChange}
                style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
              >
                <option value="ADMIN_HR">HR Admin</option>
                <option value="MANAGER">Manager</option>
                <option value="EMPLOYEE">Employee</option>
              </select>
            </div>
            <div>
              <label>Status</label>
              <select
                name="status"
                value={formData.status}
                onChange={handleInputChange}
                style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="TERMINATED">Terminated</option>
                <option value="RESIGNED">Resigned</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
            <div>
              <label>Department</label>
              <select
                name="department"
                value={formData.department || ''}
                onChange={handleInputChange}
                style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
              >
                <option value="">No Department</option>
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>{dept.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label>Manager</label>
              <select
                name="manager"
                value={formData.manager || ''}
                onChange={handleInputChange}
                style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
              >
                <option value="">No Manager</option>
                {managers.map((mgr) => (
                  <option key={mgr.id} value={mgr.id}>
                    {mgr.user_details?.first_name} {mgr.user_details?.last_name} ({mgr.employee_id})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
            <div>
              <label>Position *</label>
              <input
                type="text"
                name="position"
                value={formData.position}
                onChange={handleInputChange}
                style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
              />
              {errors.position && <div style={{ color: 'red', fontSize: '0.8rem' }}>{errors.position}</div>}
            </div>
            <div>
              <label>Salary</label>
              <input
                type="number"
                name="salary"
                value={formData.salary}
                onChange={handleInputChange}
                style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
              />
              {errors.salary && <div style={{ color: 'red', fontSize: '0.8rem' }}>{errors.salary}</div>}
            </div>
          </div>

          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
};

const EmployeeDocumentsModal = ({ isOpen, onClose, employee }) => {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [formData, setFormData] = useState({
    document_type: 'ID',
    title: '',
    document_file: null,
    description: '',
    issue_date: '',
    expiry_date: ''
  });

  useEffect(() => {
    if (isOpen && employee?.id) {
      fetchDocuments();
    }
  }, [isOpen, employee?.id]);

  const fetchDocuments = async () => {
    try {
      setLoading(true);
      const response = await api.get('/employee-documents/', {
        params: { employee: employee.id }
      });
      const data = response.results || response.data || response || [];
      setDocuments(Array.isArray(data) ? data : []);
      setError(null);
    } catch (err) {
      console.error('Error fetching documents:', err);
      setError('Failed to load documents');
      setDocuments([]);
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    setFormData(prev => ({
      ...prev,
      document_file: file
    }));
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!formData.title.trim() || !formData.document_file) {
      setError('Title and file are required');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      const payload = new FormData();
      payload.append('employee', employee.id);
      payload.append('document_type', formData.document_type);
      payload.append('title', formData.title);
      payload.append('document_file', formData.document_file);
      if (formData.description) payload.append('description', formData.description);
      if (formData.issue_date) payload.append('issue_date', formData.issue_date);
      if (formData.expiry_date) payload.append('expiry_date', formData.expiry_date);

      await api.post('/employee-documents/', payload, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setFormData({
        document_type: 'ID',
        title: '',
        document_file: null,
        description: '',
        issue_date: '',
        expiry_date: ''
      });
      fetchDocuments();
    } catch (err) {
      console.error('Error uploading document:', err);
      setError('Failed to upload document');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (documentId) => {
    const confirmed = window.confirm('Delete this document?');
    if (!confirmed) return;
    try {
      await api.delete(`/employee-documents/${documentId}/`);
      fetchDocuments();
    } catch (err) {
      console.error('Error deleting document:', err);
      setError('Failed to delete document');
    }
  };

  if (!isOpen || !employee) return null;

  return (
    <div className="modal-overlay" style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 1000
    }}>
      <div className="modal-content" style={{
        backgroundColor: 'white',
        padding: '2rem',
        borderRadius: '8px',
        width: '95%',
        maxWidth: '800px',
        maxHeight: '85vh',
        overflow: 'auto'
      }}>
        <div className="modal-header" style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1rem',
          borderBottom: '1px solid #eee',
          paddingBottom: '1rem'
        }}>
          <div>
            <h2>Employee Documents</h2>
            <div style={{ color: '#666', fontSize: '0.9rem' }}>
              {employee.user_details?.first_name} {employee.user_details?.last_name} ({employee.employee_id})
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '1.5rem',
              cursor: 'pointer',
              color: '#666'
            }}
          >
            ×
          </button>
        </div>

        {error && (
          <div style={{ marginBottom: '1rem', color: '#c33' }}>
            {error}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
          <div>
            <h3 style={{ marginBottom: '0.75rem' }}>Upload Document</h3>
            <form onSubmit={handleUpload}>
              <div style={{ marginBottom: '0.75rem' }}>
                <label>Type</label>
                <select
                  name="document_type"
                  value={formData.document_type}
                  onChange={handleInputChange}
                  style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
                >
                  <option value="ID">Identification</option>
                  <option value="RESUME">Resume</option>
                  <option value="CONTRACT">Contract</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <div style={{ marginBottom: '0.75rem' }}>
                <label>Title *</label>
                <input
                  type="text"
                  name="title"
                  value={formData.title}
                  onChange={handleInputChange}
                  style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
                />
              </div>

              <div style={{ marginBottom: '0.75rem' }}>
                <label>File *</label>
                <input
                  type="file"
                  onChange={handleFileChange}
                  style={{ width: '100%' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                <div>
                  <label>Issue Date</label>
                  <input
                    type="date"
                    name="issue_date"
                    value={formData.issue_date}
                    onChange={handleInputChange}
                    style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
                  />
                </div>
                <div>
                  <label>Expiry Date</label>
                  <input
                    type="date"
                    name="expiry_date"
                    value={formData.expiry_date}
                    onChange={handleInputChange}
                    style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '0.75rem' }}>
                <label>Description</label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleInputChange}
                  rows={3}
                  style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
                />
              </div>

              <button className="btn btn-primary" type="submit" disabled={saving}>
                {saving ? 'Uploading...' : 'Upload Document'}
              </button>
            </form>
          </div>

          <div>
            <h3 style={{ marginBottom: '0.75rem' }}>Documents</h3>
            {loading ? (
              <div>Loading documents...</div>
            ) : documents.length === 0 ? (
              <div style={{ color: '#666' }}>No documents uploaded.</div>
            ) : (
              <div style={{ display: 'grid', gap: '0.75rem' }}>
                {documents.map((doc) => (
                  <div key={doc.id} style={{ border: '1px solid #eee', borderRadius: '6px', padding: '0.75rem' }}>
                    <div style={{ fontWeight: 'bold' }}>{doc.title}</div>
                    <div style={{ fontSize: '0.85rem', color: '#666' }}>{doc.document_type}</div>
                    {doc.document_url && (
                      <a href={doc.document_url} target="_blank" rel="noreferrer">View</a>
                    )}
                    <div style={{ marginTop: '0.5rem' }}>
                      <button className="btn btn-danger" style={{ fontSize: '0.8rem' }} onClick={() => handleDelete(doc.id)}>
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Employees;
