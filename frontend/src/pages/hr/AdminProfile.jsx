import React from 'react';
import { useSelector } from 'react-redux';

const AdminProfile = () => {
  const { user } = useSelector(state => state.auth);
  return (
    <>
      <div className="page-header"><h1 className="page-title">My profile</h1></div>
      <div className="page-content admin-profile">
        <dl>
          <div><dt>Name</dt><dd>{[user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'Admin'}</dd></div>
          <div><dt>Email</dt><dd>{user?.email}</dd></div>
          <div><dt>Role</dt><dd>HR Administrator</dd></div>
        </dl>
      </div>
    </>
  );
};

export default AdminProfile;
