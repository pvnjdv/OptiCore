import React from 'react'
import PerformanceDashboard from '../../components/performance/PerformanceDashboard'

/**
 * HR Performance Management Page
 * Displays comprehensive performance management dashboard for HR teams
 * Features:
 * - Employee performance scores
 * - Attrition risk analysis
 * - Performance trends and charts
 * - HR insights and recommendations
 */
export default function HRPerformance() {
  return (
    <div className="p-6 bg-gray-50 min-h-screen">
      <PerformanceDashboard />
    </div>
  )
}
