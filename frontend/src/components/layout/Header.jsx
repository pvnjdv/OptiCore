import React from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Menu } from '@headlessui/react';
import { BellIcon, UserCircleIcon, Cog6ToothIcon, ArrowRightOnRectangleIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import LogoutButton from '../auth/LogoutButton';

const Header = ({ branding }) => {
  const { user } = useSelector((state) => state.auth);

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
          {branding.logo && <img className="header-logo-image" src={branding.logo} alt="" />}
          <h1 className="logo">{branding.name}</h1>
        </div>
        <div className="header-right">
          {user && (
            <>
              {/* Notification Bell */}
              <button className="notification-btn">
                <BellIcon className="h-6 w-6" />
                <span className="notification-badge">3</span>
              </button>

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
                {user.role === 'ADMIN_HR' && <Menu.Item>{({ active }) => <Link className={`account-menu-item${active ? ' active' : ''}`} to="/hr/settings"><Cog6ToothIcon />Settings</Link>}</Menu.Item>}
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
