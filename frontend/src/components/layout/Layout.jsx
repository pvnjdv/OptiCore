import React, { createContext, useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import Header from './Header';
import Sidebar from './Sidebar';
import PageMetrics from './PageMetrics';
import './Layout.css';
import api from '../../services/api';

export const BrandingContext = createContext(null);

export const themeDefaults = { primary_color: '#4f46e5', background_color: '#f8f9fa', surface_color: '#ffffff', text_color: '#263648', font_family: 'system', button_style: 'rounded' };
const fonts = { system: 'system-ui, sans-serif', arial: 'Arial, sans-serif', georgia: 'Georgia, serif' };
const radii = { rounded: '6px', square: '0px', pill: '999px' };
function contrastingText(color) {
  const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] > 0.179 ? '#111827' : '#ffffff';
}

const Layout = () => {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebarCollapsed') === 'true');
  const [branding, setBranding] = useState({ name: 'HRMS', logo: null, ...themeDefaults });
  const [previewBranding, setPreviewBranding] = useState(null);
  const [brandingStatus, setBrandingStatus] = useState('loading');

  useEffect(() => {
    let active = true;
    const loadBranding = () => api.get('/website-settings/').then(updated => {
      if (active) {
        setBranding(current => JSON.stringify(current) === JSON.stringify(updated) ? current : updated);
        setBrandingStatus('ready');
      }
    }).catch(() => { if (active) setBrandingStatus(current => current === 'loading' ? 'error' : current); });
    loadBranding();
    const timer = setInterval(loadBranding, 30000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  const toggleSidebar = () => setCollapsed(current => {
    localStorage.setItem('sidebarCollapsed', String(!current));
    return !current;
  });

  const displayedBranding = { ...branding, ...previewBranding, ...(previewBranding ? { logo_display: previewBranding.logo } : {}) };
  const theme = { ...themeDefaults, ...displayedBranding };
  const themeStyle = {
    '--theme-primary': theme.primary_color,
    '--theme-on-primary': contrastingText(theme.primary_color),
    '--theme-background': theme.background_color,
    '--theme-surface': theme.surface_color,
    '--theme-text': theme.text_color,
    '--theme-muted': `color-mix(in srgb, ${theme.text_color}, ${theme.surface_color} 35%)`,
    '--theme-border': `color-mix(in srgb, ${theme.text_color}, ${theme.surface_color} 85%)`,
    '--theme-font': fonts[theme.font_family] || fonts.system,
    '--theme-button-radius': radii[theme.button_style] || radii.rounded,
  };

  return (
    <BrandingContext.Provider value={{ branding, setBranding, setPreviewBranding, brandingStatus }}>
    <div style={themeStyle} className={`layout${collapsed ? ' sidebar-collapsed' : ''}`}>
      <Header branding={displayedBranding} />
      <div className="layout-body">
        <Sidebar collapsed={collapsed} onToggle={toggleSidebar} />
        <main className="main-content">
          <Outlet />
          <PageMetrics />
        </main>
      </div>
    </div>
    </BrandingContext.Provider>
  );
};

export default Layout;
