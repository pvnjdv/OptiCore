import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { clearCredentials } from '../../store/slices/authSlice';

export default function SessionSettings() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const revoke = async () => {
    if (!window.confirm('Sign out on all devices, including this one?')) return;
    try { await api.post('/auth/revoke_sessions/'); dispatch(clearCredentials()); navigate('/login', { replace: true }); }
    catch { setError('Could not sign out all sessions.'); }
  };
  return <section className="page-content branding-settings mt-6"><h2>Sessions</h2><p>Sign out on every device if you no longer recognize a session.</p>{error && <p role="alert">{error}</p>}<button className="btn btn-secondary" onClick={revoke}>Sign out on all devices</button></section>;
}
