import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';

const EmployeeDashboard = () => {
  const { user } = useSelector((state) => state.auth);
  const navigate = useNavigate();
  
  const [dashboardData, setDashboardData] = useState({
    myTasks: { total: 0, pending: 0, completed: 0 },
    leaveBalance: 0,
    workingDaysThisMonth: 0,
    notifications: 0
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchEmployeeDashboardData();
    }
  }, [user]);

  const fetchEmployeeDashboardData = async () => {
    try {
      setLoading(true);
      
      const [tasksResponse, balanceResponse, attendanceResponse, notificationsResponse] = await Promise.all([
        api.get('/tasks/'), api.get('/leaves/leave-requests/balance/'),
        api.get('/attendance/stats/'), api.get('/notifications/'),
      ]);
      const tasks = tasksResponse.results || tasksResponse;
      const notifications = notificationsResponse.results || notificationsResponse;
      setDashboardData({
        myTasks: {
          total: tasksResponse.count ?? tasks.length,
          pending: tasks.filter(task => task.status === 'TODO' || task.status === 'IN_PROGRESS').length,
          completed: tasks.filter(task => task.status === 'COMPLETED').length,
        },
        leaveBalance: balanceResponse.remaining,
        workingDaysThisMonth: attendanceResponse.data?.present_days ?? 0,
        notifications: notifications.filter(item => !item.is_read).length,
      });
      
    } catch (err) {
      console.error('Error fetching employee dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickAction = (action) => {
    switch (action) {
      case 'leave':
        navigate('/employee/leaves');
        break;
      case 'payslip':
        navigate('/employee/payslip');
        break;
      case 'profile':
        navigate('/employee/profile');
        break;
      default:
        break;
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Employee Dashboard</h1>
      </div>
      <div className="page-content">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
          <div className="card">
            <div className="card-body">
              <h3 style={{ color: '#3498db', marginBottom: '0.5rem' }}>My Tasks</h3>
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#2c3e50' }}>
                {loading ? '...' : dashboardData.myTasks.total}
              </div>
              <small style={{ color: '#7f8c8d' }}>
                {loading ? 'Loading...' : `${dashboardData.myTasks.pending} pending, ${dashboardData.myTasks.completed} completed`}
              </small>
            </div>
          </div>
          <div className="card">
            <div className="card-body">
              <h3 style={{ color: '#27ae60', marginBottom: '0.5rem' }}>Leave Balance</h3>
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#2c3e50' }}>
                {loading ? '...' : dashboardData.leaveBalance}
              </div>
              <small style={{ color: '#7f8c8d' }}>days remaining</small>
            </div>
          </div>
          <div className="card">
            <div className="card-body">
              <h3 style={{ color: '#f39c12', marginBottom: '0.5rem' }}>This Month</h3>
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#2c3e50' }}>
                {loading ? '...' : dashboardData.workingDaysThisMonth}
              </div>
              <small style={{ color: '#7f8c8d' }}>working days</small>
            </div>
          </div>
          <div className="card">
            <div className="card-body">
              <h3 style={{ color: '#e74c3c', marginBottom: '0.5rem' }}>Notifications</h3>
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#2c3e50' }}>
                {loading ? '...' : dashboardData.notifications}
              </div>
              <small style={{ color: '#7f8c8d' }}>unread messages</small>
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card-header">Quick Actions</div>
          <div className="card-body">
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              <button className="btn btn-secondary" onClick={() => handleQuickAction('leave')}>
                Request Leave
              </button>
              <button className="btn btn-success" onClick={() => handleQuickAction('payslip')}>
                View Payslip
              </button>
              <button className="btn btn-info" onClick={() => handleQuickAction('profile')}>
                Update Profile
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EmployeeDashboard;
