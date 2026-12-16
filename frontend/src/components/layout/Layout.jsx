import React, { createContext, useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import Header from './Header';
import Sidebar from './Sidebar';
import Chatbot from '../common/Chatbot';
import './Layout.css';
import api from '../../services/api';

export const BrandingContext = createContext(null);

const Layout = () => {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebarCollapsed') === 'true');
  const [branding, setBranding] = useState({ name: 'HRMS', logo: null });

  useEffect(() => {
    api.get('/website-settings/').then(setBranding).catch(() => {});
  }, []);

  const toggleSidebar = () => setCollapsed(current => {
    localStorage.setItem('sidebarCollapsed', String(!current));
    return !current;
  });

  return (
    <BrandingContext.Provider value={{ branding, setBranding }}>
    <div className={`layout${collapsed ? ' sidebar-collapsed' : ''}`}>
      <Header branding={branding} />
      <div className="layout-body">
        <Sidebar collapsed={collapsed} onToggle={toggleSidebar} />
        <main className="main-content">
          <Outlet />
        </main>
      </div>
      <Chatbot />
    </div>
    </BrandingContext.Provider>
  );
};

export default Layout;
