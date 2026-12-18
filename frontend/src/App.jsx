import React, { Suspense, lazy, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Toaster } from 'react-hot-toast'
import { getCurrentUser } from './store/slices/authSlice'

// Layout Components
import Layout from './components/layout/Layout'

// Authentication Pages
import Login from './pages/auth/Login'
const ChangePassword = lazy(() => import('./pages/auth/ChangePassword'))

// HR Pages
const HRDashboard = lazy(() => import('./pages/hr/Dashboard'))
const Employees = lazy(() => import('./pages/hr/Employees'))
const HRPerformance = lazy(() => import('./pages/hr/Performance'))

// Manager Pages
const ManagerDashboard = lazy(() => import('./pages/manager/Dashboard'))
const ManagerPerformance = lazy(() => import('./pages/manager/Performance'))
const ManagerTeam = lazy(() => import('./pages/manager/Team'))
const ManagerTasks = lazy(() => import('./pages/manager/Tasks'))
const Departments = lazy(() => import('./pages/hr/Departments'))
const Leaves = lazy(() => import('./pages/hr/Leaves'))
const Payroll = lazy(() => import('./pages/hr/Payroll'))
const SkillAnalysis = lazy(() => import('./pages/hr/SkillAnalysis'))
const Reports = lazy(() => import('./pages/hr/Reports'))
const Settings = lazy(() => import('./pages/hr/Settings'))
const AdminProfile = lazy(() => import('./pages/hr/AdminProfile'))
const AdminTasks = lazy(() => import('./pages/hr/Tasks'))

// Employee Pages
const EmployeeDashboard = lazy(() => import('./pages/employee/Dashboard'))
const EmployeePerformance = lazy(() => import('./pages/employee/Performance'))
const Profile = lazy(() => import('./pages/employee/Profile'))
const Tasks = lazy(() => import('./pages/employee/Tasks'))
const MyLeaves = lazy(() => import('./pages/employee/Leaves'))
const Payslip = lazy(() => import('./pages/employee/Payslip'))
const AccountSettings = lazy(() => import('./pages/employee/AccountSettings'))

// Shared Pages
const NotFound = lazy(() => import('./pages/shared/NotFound'))
const Unauthorized = lazy(() => import('./pages/shared/Unauthorized'))
const Calendar = lazy(() => import('./pages/shared/Calendar'))
const AttendanceHistory = lazy(() => import('./pages/shared/AttendanceHistory'))
const EmployeeDetails = lazy(() => import('./pages/shared/EmployeeDetails'))
const Documents = lazy(() => import('./pages/shared/Documents'))

// Route Guards
import ProtectedRoute from './components/auth/ProtectedRoute'
import RoleBasedRoute from './components/auth/RoleBasedRoute'

const Assist = lazy(() => import('./pages/shared/Assist'))
const Playground = lazy(() => import('./pages/shared/Playground'))
const Messages = lazy(() => import('./pages/shared/Messages'))
const Automations = lazy(() => import('./pages/shared/Automations'))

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

      <Suspense fallback={<div className="route-loading" role="status">Loading page…</div>}>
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
                  <Route path="messages" element={<Messages />} />
                  <Route path="playground" element={<Playground />} />
                  <Route path="automations/*" element={<Automations />} />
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
                  <Route path="messages" element={<Messages />} />
                  <Route path="playground" element={<Playground />} />
                  <Route path="automations/*" element={<Automations />} />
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
                  <Route path="messages" element={<Messages />} />
                  <Route path="playground" element={<Playground />} />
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
      </Suspense>
    </div>
  )
}

export default App
