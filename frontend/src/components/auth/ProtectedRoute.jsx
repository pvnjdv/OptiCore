import React from 'react';
import { useSelector } from 'react-redux';
import { Navigate, useLocation } from 'react-router-dom';

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, isLoading, user, token } = useSelector((state) => state.auth);
  const location = useLocation();

  if (isLoading || (isAuthenticated && token && !user)) {
    return (
      <div style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        minHeight: '100vh' 
      }}>
        <div style={{ textAlign: 'center' }}>
          <div className="auth-loading" style={{ margin: '0 auto 1rem' }}></div>
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.must_change_password && location.pathname !== '/change-password') return <Navigate to="/change-password" replace />;
  if (!user?.must_change_password && location.pathname === '/change-password') return <Navigate to="/" replace />;
  return children;
};

export default ProtectedRoute;
