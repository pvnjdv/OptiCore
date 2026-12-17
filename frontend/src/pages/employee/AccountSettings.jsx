import AgentSettings from '../../components/ai/AgentSettings';
import SessionSettings from '../../components/auth/SessionSettings';
import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import { changePassword } from '../../store/slices/authSlice';

export default function AccountSettings() {
  const dispatch = useDispatch();
  const [values, setValues] = useState({ old_password: '', new_password: '', new_password_confirm: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const submit = async event => {
    event.preventDefault(); setSaving(true); setError('');
    try {
      await dispatch(changePassword(values)).unwrap();
      setValues({ old_password: '', new_password: '', new_password_confirm: '' });
      toast.success('Password changed.');
    } catch (message) { setError(message || 'Could not change password.'); }
    finally { setSaving(false); }
  };
  return <div><div className="page-header"><h1 className="page-title">Settings</h1><button form="account-password-form" type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Change password'}</button></div>
    <div className="page-content branding-settings"><h2>Change password</h2><p>Use your current password to set a new one.</p>
      <form id="account-password-form" onSubmit={submit}>
        {error && <p className="employee-form-error" role="alert">{error}</p>}
        {[['old_password', 'Current password'], ['new_password', 'New password'], ['new_password_confirm', 'Confirm new password']].map(([name, label]) => <div className="form-group" key={name}><label className="form-label" htmlFor={name}>{label}</label><input className="form-control" id={name} name={name} type="password" autoComplete={name === 'old_password' ? 'current-password' : 'new-password'} value={values[name]} onChange={event => setValues({ ...values, [name]: event.target.value })} required /></div>)}
      </form>
    </div><SessionSettings /><AgentSettings /></div>;
}
