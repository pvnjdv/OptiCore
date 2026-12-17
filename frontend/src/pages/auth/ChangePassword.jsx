import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { changePassword, clearCredentials } from '../../store/slices/authSlice';
import './Login.css';

export default function ChangePassword() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [form, setForm] = useState({ old_password: '', new_password: '', new_password_confirm: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const handleChange = event => setForm({ ...form, [event.target.name]: event.target.value });
  const submit = async event => {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      await dispatch(changePassword(form)).unwrap();
      navigate('/', { replace: true });
    } catch (message) {
      setError(message || 'Could not change your password.');
    } finally { setSaving(false); }
  };
  return <div className="modern-login-container"><div className="login-form-section"><div className="login-form-wrapper">
    <h1 className="welcome-title">Set your password</h1>
    <p className="welcome-subtitle">Change your temporary password to continue.</p>
    <form onSubmit={submit} className="login-form">
      {error && <p role="alert" className="error-message">{error}</p>}
      {[['old_password', 'Temporary password'], ['new_password', 'New password'], ['new_password_confirm', 'Confirm new password']].map(([name, label]) =>
        <label className="form-group" key={name}><span className="form-label">{label}</span><input className="form-input" type="password" name={name} value={form[name]} onChange={handleChange} required autoComplete={name === 'old_password' ? 'current-password' : 'new-password'} /></label>)}
      <button className="login-button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Change password'}</button>
      <button type="button" className="btn btn-secondary" onClick={() => { dispatch(clearCredentials()); navigate('/login', { replace: true }); }}>Log out</button>
    </form>
  </div></div></div>;
}
