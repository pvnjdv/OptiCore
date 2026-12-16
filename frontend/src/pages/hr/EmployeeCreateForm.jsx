import React, { useState } from 'react';
import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import api from '../../services/api';
import './EmployeeCreateForm.css';

const initialValues = {
  first_name: '', last_name: '', email: '', password: '', role: 'EMPLOYEE',
  employee_id: '', position: '', department: '', manager: '', salary: '', hire_date: '',
  phone: '', date_of_birth: '', address: '', emergency_contact_name: '', emergency_contact_phone: '',
};

const EmployeeCreateForm = ({ departments, managers, onCancel, onSuccess }) => {
  const [form, setForm] = useState(initialValues);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const update = event => setForm(current => ({ ...current, [event.target.name]: event.target.value }));

  const submit = async event => {
    event.preventDefault();
    setError('');
    setSaving(true);
    const payload = {
      user_data: { first_name: form.first_name.trim(), last_name: form.last_name.trim(), email: form.email.trim(), password: form.password, role: form.role, phone: form.phone || null },
      employee_id: form.employee_id.trim(), position: form.position.trim(), hire_date: form.hire_date,
      salary: form.salary, department: form.department || null, manager: form.manager || null,
      date_of_birth: form.date_of_birth || null, address: form.address || null,
      emergency_contact_name: form.emergency_contact_name || null, emergency_contact_phone: form.emergency_contact_phone || null,
    };
    try {
      await api.post('/employees/', payload);
      toast.success('Employee created.');
      onSuccess();
    } catch (err) {
      const details = err.response?.data;
      const format = value => typeof value === 'object' && value !== null
        ? Object.entries(value).map(([key, item]) => `${key.replaceAll('_', ' ')}: ${format(item)}`).join('; ')
        : String(value);
      setError(details ? format(details) : 'Could not create the employee. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const field = (label, name, type = 'text', options = {}) => (
    <label className={`employee-field${options.wide ? ' employee-field-wide' : ''}`}>
      <span>{label}{options.required && ' *'}</span>
      {options.multiline
        ? <textarea name={name} value={form[name]} onChange={update} rows="3" placeholder={options.placeholder} />
        : <input type={type} name={name} value={form[name]} onChange={update} required={options.required}
          placeholder={options.placeholder} min={options.min} step={options.step} />}
    </label>
  );

  return (
    <div className="employee-create">
      <div className="employee-create-heading">
        <div><h1>Add employee</h1><p>Enter the employee’s account and employment details.</p></div>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>Back to employees</button>
      </div>
      <form className="employee-create-form" onSubmit={submit}>
        {error && <div className="employee-form-error" role="alert">{error}</div>}
        <section><h2>Personal details</h2><div className="employee-form-grid">
          {field('First name', 'first_name', 'text', { required: true })}
          {field('Last name', 'last_name', 'text', { required: true })}
          {field('Email', 'email', 'email', { required: true, placeholder: 'john.doe@company.com' })}
          {field('Phone', 'phone', 'tel', { placeholder: '+1234567890' })}
          {field('Date of birth', 'date_of_birth', 'date')}
          {field('Address', 'address', 'text', { wide: true, multiline: true, placeholder: 'Employee address' })}
        </div></section>
        <section><h2>Employment details</h2><div className="employee-form-grid">
          {field('Employee ID', 'employee_id', 'text', { required: true, placeholder: 'EMP001' })}
          {field('Position', 'position', 'text', { required: true, placeholder: 'e.g., Software Developer' })}
          <label className="employee-field"><span>Role</span><select name="role" value={form.role} onChange={update}><option value="EMPLOYEE">Employee</option><option value="MANAGER">Manager</option><option value="ADMIN_HR">HR Admin</option></select></label>
          <label className="employee-field"><span>Department</span><select name="department" value={form.department} onChange={update}><option value="">Select department</option>{departments.map(dept => <option key={dept.id} value={dept.id}>{dept.name}</option>)}</select></label>
          <label className="employee-field"><span>Manager</span><select name="manager" value={form.manager} onChange={update}><option value="">Select manager</option>{managers.map(mgr => <option key={mgr.id} value={mgr.id}>{mgr.user_details?.first_name} {mgr.user_details?.last_name} ({mgr.employee_id})</option>)}</select>{!managers.length && <small>No active managers available.</small>}</label>
          {field('Salary', 'salary', 'number', { required: true, placeholder: 'e.g., 50000', min: '0.01', step: '0.01' })}
          {field('Hire date', 'hire_date', 'date', { required: true })}
          <label className="employee-field"><span>Temporary password *</span><div className="employee-password"><input type={showPassword ? 'text' : 'password'} name="password" value={form.password} onChange={update} minLength={6} required autoComplete="new-password" /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeSlashIcon /> : <EyeIcon />}</button></div><small>Employee sign-in is currently disabled.</small></label>
        </div></section>
        <section><h2>Emergency contact</h2><div className="employee-form-grid">
          {field('Contact name', 'emergency_contact_name', 'text', { placeholder: 'Full name' })}
          {field('Contact phone', 'emergency_contact_phone', 'tel', { placeholder: '+1234567890' })}
        </div></section>
        <div className="employee-form-actions"><button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button><button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Creating…' : 'Create employee'}</button></div>
      </form>
    </div>
  );
};

export default EmployeeCreateForm;
