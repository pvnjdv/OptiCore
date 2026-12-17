import Assist from './pages/shared/Assist';
import Playground from './pages/shared/Playground';
import React, { useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Toaster } from 'react-hot-toast'
import { getCurrentUser } from './store/slices/authSlice'

// Layout Components
import Layout from './components/layout/Layout'

// Authentication Pages
import Login from './pages/auth/Login'
import ChangePassword from './pages/auth/ChangePassword'

// HR Pages
import HRDashboard from './pages/hr/Dashboard'
import Employees from './pages/hr/Employees'
import HRPerformance from './pages/hr/Performance'

// Manager Pages
import ManagerDashboard from './pages/manager/Dashboard'
import ManagerPerformance from './pages/manager/Performance'
import ManagerTeam from './pages/manager/Team'
import ManagerTasks from './pages/manager/Tasks'
import Departments from './pages/hr/Departments'
import Leaves from './pages/hr/Leaves'
import Payroll from './pages/hr/Payroll'
import SkillAnalysis from './pages/hr/SkillAnalysis'
import Reports from './pages/hr/Reports'
import Settings from './pages/hr/Settings'
import AdminProfile from './pages/hr/AdminProfile'
import AdminTasks from './pages/hr/Tasks'

// Employee Pages
import EmployeeDashboard from './pages/employee/Dashboard'
import EmployeePerformance from './pages/employee/Performance'
import Profile from './pages/employee/Profile'
import Tasks from './pages/employee/Tasks'
import MyLeaves from './pages/employee/Leaves'
import Payslip from './pages/employee/Payslip'
import AccountSettings from './pages/employee/AccountSettings'

// Shared Pages
import NotFound from './pages/shared/NotFound'
import Unauthorized from './pages/shared/Unauthorized'
import Calendar from './pages/shared/Calendar'
import AttendanceHistory from './pages/shared/AttendanceHistory'
import EmployeeDetails from './pages/shared/EmployeeDetails'
import Documents from './pages/shared/Documents'

// Route Guards
import ProtectedRoute from './components/auth/ProtectedRoute'
import RoleBasedRoute from './components/auth/RoleBasedRoute'

function App() {
  const dispatch = useDispatch()
  const { token, isAuthenticated, user, isLoading } = useSelector((state) => state.auth)

  useEffect(() => {
    // Clear invalid tokens on app startup
    const validateAndCleanTokens = () => {
      const storedToken = localStorage.getItem('token')
      if (storedToken && storedToken !== 'null' && storedToken !== 'undefined') {
        try {
          // Basic JWT validation - check if it has 3 parts
          const parts = storedToken.split('.')
          if (parts.length !== 3) {
            console.warn('Invalid token format detected, clearing localStorage')
            localStorage.removeItem('token')
            localStorage.removeItem('refreshToken')
            window.location.reload()
            return
          }
        } catch (e) {
          console.warn('Error validating token, clearing localStorage')
          localStorage.removeItem('token')
          localStorage.removeItem('refreshToken')
          window.location.reload()
          return
        }
      }
    }

    validateAndCleanTokens()

    if (token && !user) {
      dispatch(getCurrentUser())
    }
  }, [dispatch, token, user])

  return (
    <div className="App">
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: '#363636',
            color: '#fff',
          },
          success: {
            duration: 3000,
            iconTheme: {
              primary: '#4ade80',
              secondary: '#fff',
            },
          },
          error: {
            duration: 5000,
            iconTheme: {
              primary: '#ef4444',
              secondary: '#fff',
            },
          },
        }}
      />

      <Routes>
        {/* Public Routes */}
        <Route
          path="/login"
          element={
            !isAuthenticated ? (
              <Login />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route path="/change-password" element={<ProtectedRoute><ChangePassword /></ProtectedRoute>} />

        {/* Protected Routes */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          {/* Dashboard Route - Redirect based on role */}
          <Route
            index
            element={
              isLoading ? (
                <div style={{ textAlign: 'center', padding: '3rem' }}>
                  <div className="spinner-border" role="status">
                    <span className="sr-only">Loading...</span>
                  </div>
                  <p style={{ marginTop: '1rem' }}>Loading user data...</p>
                </div>
              ) : user?.role === 'ADMIN_HR' ? (
                <Navigate to="/hr/dashboard" replace />
              ) : user?.role === 'MANAGER' ? (
                <Navigate to="/manager/dashboard" replace />
              ) : user?.role === 'EMPLOYEE' ? (
                <Navigate to="/employee/dashboard" replace />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />

          {/* HR Routes */}
          <Route
            path="hr/*"
            element={
              <RoleBasedRoute allowedRoles={['ADMIN_HR']}>
                <Routes>
                  <Route path="dashboard" element={<HRDashboard />} />
                  <Route path="assist" element={<Assist />} />
                  <Route path="playground" element={<Playground />} />
                  <Route path="calendar" element={<Calendar />} />
                  <Route path="attendance-history" element={<AttendanceHistory />} />
                  <Route path="employees" element={<Employees />} />
                  <Route path="employees/:id" element={<EmployeeDetails />} />
                  <Route path="tasks" element={<AdminTasks />} />
                  <Route path="performance" element={<HRPerformance />} />
                  <Route path="skill-analysis" element={<SkillAnalysis />} />
                  <Route path="departments" element={<Departments />} />
                  <Route path="leaves" element={<Leaves />} />
                  <Route path="payroll" element={<Payroll />} />
                  <Route path="reports" element={<Reports />} />
                  <Route path="scheduled-reports" element={<Navigate to="/hr/reports" replace />} />
                  <Route path="custom-reports" element={<Navigate to="/hr/reports" replace />} />
                  <Route path="settings" element={<Settings />} />
                  <Route path="profile" element={<AdminProfile />} />
                </Routes>
              </RoleBasedRoute>
            }
          />

          {/* Manager Routes */}
          <Route
            path="manager/*"
            element={
              <RoleBasedRoute allowedRoles={['MANAGER']}>
                <Routes>
                  <Route path="dashboard" element={<ManagerDashboard />} />
                  <Route path="assist" element={<Assist />} />
                  <Route path="playground" element={<Playground />} />
                  <Route path="calendar" element={<Calendar />} />
                  <Route path="attendance-history" element={<AttendanceHistory />} />
                  <Route path="performance" element={<ManagerPerformance />} />
                  <Route path="profile" element={<Profile />} />
                  <Route path="settings" element={<AccountSettings />} />
                  <Route path="employees" element={<ManagerTeam />} />
                  <Route path="employees/:id" element={<EmployeeDetails />} />
                  <Route path="tasks" element={<ManagerTasks />} />
                  <Route path="leaves" element={<Leaves />} />
                </Routes>
              </RoleBasedRoute>
            }
          />

          {/* Employee Routes */}
          <Route
            path="employee/*"
            element={
              // Redirect HR admins and managers to their own dashboards
              user?.role === 'ADMIN_HR' ? (
                <Navigate to="/hr/dashboard" replace />
              ) : user?.role === 'MANAGER' ? (
                <Navigate to="/manager/dashboard" replace />
              ) : (
                <RoleBasedRoute allowedRoles={['EMPLOYEE']}>
                  <Routes>
                    <Route path="dashboard" element={<EmployeeDashboard />} />
                  <Route path="assist" element={<Assist />} />
                    <Route path="calendar" element={<Calendar />} />
                    <Route path="attendance-history" element={<AttendanceHistory />} />
                    <Route path="performance" element={<EmployeePerformance />} />
                    <Route path="profile" element={<Profile />} />
                    <Route path="settings" element={<AccountSettings />} />
                    <Route path="tasks" element={<Tasks />} />
                    <Route path="leaves" element={<MyLeaves />} />
                    <Route path="payslip" element={<Payslip />} />
                    <Route path="documents" element={<Documents />} />
                  </Routes>
                </RoleBasedRoute>
              )
            }
          />
        </Route>

        {/* Error Routes */}
        <Route path="/unauthorized" element={<Unauthorized />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  )
}

export default App
