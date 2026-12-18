import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu } from '@headlessui/react';
import { BellIcon, SparklesIcon, UserCircleIcon, Cog6ToothIcon, ArrowRightOnRectangleIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import LogoutButton from '../auth/LogoutButton';
import api from '../../services/api';

const Header = ({ branding }) => {
  const { user } = useSelector((state) => state.auth);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const prefix = user?.role === 'ADMIN_HR' ? '/hr' : user?.role === 'MANAGER' ? '/manager' : '/employee';
  const section = pathname.split('/')[2];
  const assistUrl = `${prefix}/assist${section && section !== 'assist' ? `?workspace=${encodeURIComponent(section)}` : ''}`;
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const loadNotifications = async () => {
    try {
      const result = await api.get('/notifications/?is_read=false');
      setNotifications(result.results || result);
      setUnreadCount(result.count ?? result.length);
    } catch { setNotifications([]); setUnreadCount(0); }
  };
  useEffect(() => {
    if (!user) return undefined;
    loadNotifications();
    const timer = setInterval(loadNotifications, 30000);
    return () => clearInterval(timer);
  }, [user?.id]);
  const markRead = async item => {
    try {
      await api.post(`/notifications/${item.id}/mark_read/`); await loadNotifications();
      const base = user.role === 'ADMIN_HR' ? '/hr' : user.role === 'MANAGER' ? '/manager' : '/employee';
      const section = item.title?.startsWith('Attendance correction') ? 'attendance-history'
        : item.notification_type === 'TASK_ASSIGNED' || item.notification_type === 'PROJECT_UPDATE' ? 'tasks'
        : item.notification_type === 'LEAVE_REQUEST' ? 'leaves'
        : item.title?.startsWith('Scheduled report') && user.role === 'ADMIN_HR' ? 'reports?tab=scheduled' : null;
      if (item.title === 'Weekly team brief ready' && item.action_url?.startsWith(`${base}/messages?mode=agents&thread=`)) {
        navigate(item.action_url);
      } else if (item.title === 'Team calendar updated' && item.action_url === `${base}/calendar`) {
        navigate(item.action_url);
      } else if (section) navigate(`${base}/${section}`);
    }
    catch { /* The API client shows the error. */ }
  };

  const getInitials = (firstName, lastName) => {
    return `${firstName?.charAt(0) || ''}${lastName?.charAt(0) || ''}`.toUpperCase();
  };

  const getRoleDisplay = (role) => {
    switch(role) {
      case 'ADMIN_HR': return 'HR Administrator';
      case 'MANAGER': return 'Department Manager';
      default: return 'Employee';
    }
  };

  return (
    <header className="header">
      <div className="header-content">
        <div className="header-left">
          {branding.logo && <img className="header-logo-image" src={branding.logo_display || branding.logo} width="42" height="42" decoding="async" alt="" />}
          <h1 className="logo">{branding.name}</h1>
        </div>
        <div className="header-right">
          {user && (
            <>
              {/* Notification Bell */}
              <Menu as="div" className="account-menu">
                <Menu.Button className="notification-btn" aria-label={`${unreadCount} unread notifications`}><BellIcon className="h-6 w-6" />{unreadCount > 0 && <span className="notification-badge">{unreadCount}</span>}</Menu.Button>
                <Menu.Items className="account-menu-items notification-menu">
                  <div className="notification-heading">Unread notifications</div>
                  {notifications.length ? notifications.map(item => <Menu.Item key={item.id}>{({ active }) => <button className={`account-menu-item notification-item${active ? ' active' : ''}`} onClick={() => markRead(item)}><span><strong>{item.title}</strong><small>{item.message}</small></span></button>}</Menu.Item>) : <p className="notification-empty">No unread notifications.</p>}
                </Menu.Items>
              </Menu>

              <Link to={assistUrl} className="notification-btn header-assist" aria-label="OptiCore Assist" title="OptiCore Assist">
                <SparklesIcon className="h-6 w-6" />
              </Link>
              <Menu as="div" className="account-menu">
              <Menu.Button className="user-profile-section account-trigger" aria-label="Account menu">
                <div className="user-avatar-circle">
                  {getInitials(user.first_name, user.last_name)}
                </div>
                <div className="user-info-header">
                  <div className="user-name-header">
                    {user.first_name} {user.last_name}
                  </div>
                  <div className="user-role-header">
                    {getRoleDisplay(user.role)}
                  </div>
                </div>
                <ChevronDownIcon className="account-chevron" />
              </Menu.Button>
              <Menu.Items className="account-menu-items">
                <Menu.Item>{({ active }) => <Link className={`account-menu-item${active ? ' active' : ''}`} to={user.role === 'ADMIN_HR' ? '/hr/profile' : user.role === 'MANAGER' ? '/manager/profile' : '/employee/profile'}><UserCircleIcon />Profile</Link>}</Menu.Item>
                <Menu.Item>{({ active }) => <Link className={`account-menu-item${active ? ' active' : ''}`} to={user.role === 'ADMIN_HR' ? '/hr/settings' : user.role === 'MANAGER' ? '/manager/settings' : '/employee/settings'}><Cog6ToothIcon />Settings</Link>}</Menu.Item>
                <Menu.Item>{({ active }) => <LogoutButton className={`account-menu-item${active ? ' active' : ''}`}><ArrowRightOnRectangleIcon />Log out</LogoutButton>}</Menu.Item>
              </Menu.Items>
              </Menu>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
