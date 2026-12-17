import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import { Link, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  ChartBarIcon,
  UsersIcon,
  CheckCircleIcon,
  BuildingOfficeIcon,
  DocumentTextIcon,
  CurrencyDollarIcon,
  ClipboardDocumentListIcon,
  BeakerIcon,
  CalendarDaysIcon,
  ChatBubbleLeftRightIcon,
  EnvelopeIcon,
  CommandLineIcon,
  Cog6ToothIcon,
  ChevronDoubleLeftIcon,
  ChevronDoubleRightIcon
} from '@heroicons/react/24/outline';
import '../../styles/enhanced-sidebar.css';

const Sidebar = ({ collapsed, onToggle }) => {
  const location = useLocation();
  const { user } = useSelector((state) => state.auth);

  const [agentName, setAgentName] = useState('OptiCore Assist');
  useEffect(() => {
    const load = () => api.get('/ai/settings/').then(data => setAgentName(data.name)).catch(() => {});
    load(); window.addEventListener('agent-name-updated', load);
    return () => window.removeEventListener('agent-name-updated', load);
  }, [user?.id]);

  // Get menu items based on user role
  const getMenuItems = () => {
    if (user?.role === 'ADMIN_HR') {
      return [
        { path: '/hr/dashboard', label: 'HR Dashboard', icon: ChartBarIcon },
        { path: '/hr/performance', label: 'Performance', icon: BeakerIcon },
        { path: '/hr/employees', label: 'Employees', icon: UsersIcon },
        { path: '/hr/tasks', label: 'Tasks', icon: ClipboardDocumentListIcon },
        { path: '/hr/departments', label: 'Departments', icon: BuildingOfficeIcon },
        { path: '/hr/leaves', label: 'Leave Requests', icon: DocumentTextIcon },
        { path: '/hr/calendar', label: 'Calendar', icon: CalendarDaysIcon },
        { path: '/hr/payroll', label: 'Payroll', icon: CurrencyDollarIcon },
        { path: '/hr/reports', label: 'Reports', icon: ClipboardDocumentListIcon },
      ];
    } else if (user?.role === 'MANAGER') {
      return [
        { path: '/manager/dashboard', label: 'Manager Dashboard', icon: ChartBarIcon },
        { path: '/manager/performance', label: 'Performance', icon: BeakerIcon },
        { path: '/manager/employees', label: 'My Team', icon: UsersIcon },
        { path: '/manager/tasks', label: 'Projects & Tasks', icon: ClipboardDocumentListIcon },
        { path: '/manager/leaves', label: 'Leave Approvals', icon: CheckCircleIcon },
        { path: '/manager/calendar', label: 'Calendar', icon: CalendarDaysIcon },
      ];
    } else {
      return [
        { path: '/employee/dashboard', label: 'Dashboard', icon: ChartBarIcon },
        { path: '/employee/performance', label: 'Performance', icon: BeakerIcon },
        { path: '/employee/tasks', label: 'Tasks', icon: ClipboardDocumentListIcon },
        { path: '/employee/leaves', label: 'My Leaves', icon: DocumentTextIcon },
        { path: '/employee/documents', label: 'My Documents', icon: DocumentTextIcon },
        { path: '/employee/calendar', label: 'Calendar', icon: CalendarDaysIcon },
        { path: '/employee/payslip', label: 'Payslip', icon: CurrencyDollarIcon },
      ];
    }
  };

  const prefix = user?.role === 'ADMIN_HR' ? '/hr' : user?.role === 'MANAGER' ? '/manager' : '/employee';
  const menuItems = [
    ...getMenuItems(),
    { path: `${prefix}/messages`, label: 'Messages', icon: EnvelopeIcon },
    { path: `${prefix}/playground`, label: 'Playground', icon: CommandLineIcon },
  ];

  const isActive = (path) => {
    return location.pathname === path || location.pathname.startsWith(path + '/');
  };

  return (
    <aside className="sidebar" aria-label="Main navigation">
      <nav className="sidebar-nav">
        <ul className="nav-menu">
          {menuItems.map((item) => {
            const IconComponent = item.icon;
            return (
              <li key={item.path} className={`nav-item ${isActive(item.path) ? 'active' : ''}`}>
                <Link to={item.path} className="nav-link" title={collapsed ? item.label : undefined} aria-label={item.label}>
                  <span className="nav-icon">
                    <IconComponent className="w-5 h-5" />
                  </span>
                  <span className="nav-label">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className={`sidebar-assist nav-item ${isActive(`${prefix}/assist`) ? 'active' : ''}`}><Link to={`${prefix}/assist`} className="nav-link" title={collapsed ? agentName : undefined} aria-label={agentName}><span className="nav-icon"><ChatBubbleLeftRightIcon className="w-5 h-5" /></span><span className="nav-label">{agentName}</span></Link></div>
      <div className="sidebar-footer">
        {user && (
          <div className={`nav-item ${isActive(user.role === 'ADMIN_HR' ? '/hr/settings' : user.role === 'MANAGER' ? '/manager/settings' : '/employee/settings') ? 'active' : ''}`}>
            <Link to={user.role === 'ADMIN_HR' ? '/hr/settings' : user.role === 'MANAGER' ? '/manager/settings' : '/employee/settings'} className="nav-link" title={collapsed ? 'Settings' : undefined} aria-label="Settings">
              <span className="nav-icon"><Cog6ToothIcon className="w-5 h-5" /></span>
              <span className="nav-label">Settings</span>
            </Link>
          </div>
        )}
        <button className="sidebar-toggle" type="button" onClick={onToggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          {collapsed ? <ChevronDoubleRightIcon /> : <ChevronDoubleLeftIcon />}
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
