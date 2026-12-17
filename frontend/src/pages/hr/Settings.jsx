import ChoiceSettings from '../../components/forms/ChoiceSettings';
import SessionSettings from '../../components/auth/SessionSettings';
import React, { useContext, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { BrandingContext, themeDefaults } from '../../components/layout/Layout';
import api from '../../services/api';
import { Link } from 'react-router-dom';

function AttendanceSettingsPanel() {
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { api.get('/attendance-settings/current/').then(response => setSettings(response.data)).catch(() => toast.error('Could not load attendance settings.')); }, []);
  const save = async event => {
    event.preventDefault(); setSaving(true);
    try {
      const updated = await api.patch(`/attendance-settings/${settings.id}/`, { standard_work_hours: settings.standard_work_hours, overtime_threshold_hours: settings.overtime_threshold_hours });
      setSettings(updated); toast.success('Attendance settings saved.');
    } catch { toast.error('Could not save attendance settings.'); }
    finally { setSaving(false); }
  };
  return <div className="page-content branding-settings mt-6"><h2>Attendance settings</h2><p>Set the workday and overtime thresholds used for attendance records.</p>
    {settings && <form onSubmit={save}>
      {[['standard_work_hours', 'Standard work hours'], ['overtime_threshold_hours', 'Overtime starts after (hours)']].map(([name, label]) => <div className="form-group" key={name}><label className="form-label" htmlFor={name}>{label}</label><input className="form-control" id={name} type="number" min="0.01" max="24" step="0.01" required value={settings[name]} onChange={event => setSettings({ ...settings, [name]: event.target.value })} /></div>)}
      <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save attendance settings'}</button>
    </form>}
  </div>;
}

const Settings = () => {
  const { branding, setBranding } = useContext(BrandingContext);
  const [name, setName] = useState(branding.name);
  const [logo, setLogo] = useState(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [theme, setTheme] = useState({ ...themeDefaults, ...branding });

  useEffect(() => { setName(branding.name); setTheme({ ...themeDefaults, ...branding }); }, [branding]);

  const handleSave = async (event) => {
    event.preventDefault();
    if (!name.trim()) {
      toast.error('Enter a website name.');
      return;
    }
    const data = new FormData();
    data.append('name', name.trim());
    Object.keys(themeDefaults).forEach(key => data.append(key, theme[key]));
    if (logo) data.append('logo', logo);
    else if (removeLogo) data.append('logo', '');
    setSaving(true);
    try {
      const updated = await api.patch('/website-settings/', data, { headers: { 'Content-Type': 'multipart/form-data' } });
      setBranding(updated);
      setLogo(null);
      setRemoveLogo(false);
      event.target.reset();
      toast.success('Website settings saved.');
    } catch (error) {
      const details = error.response?.data;
      const message = details && Object.values(details).flat().join(' ');
      toast.error(message || 'Could not save website settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="page-header"><h1 className="page-title">Settings</h1></div>
      <div className="settings-grid">
      <ChoiceSettings />
      <div className="page-content branding-settings settings-tile">
        <h2>Website branding</h2>
        <p>Choose the name, logo and theme used throughout the application.</p>
        <form onSubmit={handleSave}>
          <div className="form-group">
            <label className="form-label" htmlFor="website-name">Website name</label>
            <input className="form-control" id="website-name" value={name} onChange={event => setName(event.target.value)} maxLength={80} required />
          </div>
          <div className="theme-fields">
            {[['primary_color', 'Primary color'], ['background_color', 'Page background'], ['surface_color', 'Cards and navigation'], ['text_color', 'Text color']].map(([key, label]) => <label className="theme-color" key={key} htmlFor={key}><span>{label}</span><input id={key} type="color" value={theme[key]} onChange={event => setTheme({ ...theme, [key]: event.target.value })} /><span>{theme[key]}</span></label>)}
            <label className="form-group"><span className="form-label">Font</span><select className="form-control" value={theme.font_family} onChange={event => setTheme({ ...theme, font_family: event.target.value })}><option value="system">System</option><option value="arial">Arial</option><option value="georgia">Georgia</option></select></label>
            <label className="form-group"><span className="form-label">Button shape</span><select className="form-control" value={theme.button_style} onChange={event => setTheme({ ...theme, button_style: event.target.value })}><option value="rounded">Rounded</option><option value="square">Square</option><option value="pill">Pill</option></select></label>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="website-logo">Website logo</label>
            {branding.logo && !removeLogo && <img className="branding-preview" src={branding.logo} alt="Current website logo" />}
            <input className="form-control" id="website-logo" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={event => { setLogo(event.target.files[0] || null); setRemoveLogo(false); }} />
            <small>Choose an image up to 2 MB.</small>
            {branding.logo && <label className="branding-remove"><input type="checkbox" checked={removeLogo} onChange={event => { setRemoveLogo(event.target.checked); setLogo(null); }} /> Remove current logo</label>}
          </div>
          <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
        </form>
      </div>
      <AttendanceSettingsPanel />
      <SessionSettings />
      <div className="page-content branding-settings settings-tile"><h2>Leave settings</h2><p>Manage leave types and yearly allowances from the leave requests page.</p><Link className="btn btn-secondary" to="/hr/leaves">Open leave requests</Link></div>
      </div>
    </>
  );
};

export default Settings;
