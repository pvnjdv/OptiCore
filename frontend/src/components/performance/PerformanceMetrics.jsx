import React from 'react';

/**
 * Performance Metrics Component
 * Displays key performance indicators (KPIs) as metric cards
 * Shows: Total employees, high-risk count, avg performance, etc.
 */
export default function PerformanceMetrics({
  totalEmployees = 0,
  highRiskCount = 0,
  mediumRiskCount = 0,
  avgPerformance = 0
}) {
  const lowRiskCount = totalEmployees - highRiskCount - mediumRiskCount;
  const riskPercentage = totalEmployees ? ((highRiskCount / totalEmployees) * 100).toFixed(1) : 0;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Total Employees Card */}
      <MetricCard
        icon="👥"
        label="Total Employees"
        value={totalEmployees}
        trend="+0"
        color="blue"
      />

      {/* Average Performance Card */}
      <MetricCard
        icon="⭐"
        label="Avg Performance Score"
        value={`${avgPerformance}/5.0`}
        subtext={getPerformanceLevel(avgPerformance)}
        color="green"
      />

      {/* High Risk Employees Card */}
      <MetricCard
        icon="🔴"
        label="High Risk"
        value={highRiskCount}
        subtext={`${riskPercentage}% of workforce`}
        color="red"
      />

      {/* Medium Risk Employees Card */}
      <MetricCard
        icon="🟡"
        label="Medium Risk"
        value={mediumRiskCount}
        subtext={`${((mediumRiskCount / totalEmployees) * 100).toFixed(1)}% of workforce`}
        color="yellow"
      />
    </div>
  );
}

/**
 * Individual Metric Card Component
 */
function MetricCard({ icon, label, value, subtext, trend, color }) {
  const colorClasses = {
    blue: 'bg-gradient-to-br from-blue-50 to-blue-100 border-blue-300',
    green: 'bg-gradient-to-br from-green-50 to-green-100 border-green-300',
    red: 'bg-gradient-to-br from-red-50 to-red-100 border-red-300',
    yellow: 'bg-gradient-to-br from-yellow-50 to-yellow-100 border-yellow-300',
  };

  const textClasses = {
    blue: 'text-blue-900',
    green: 'text-green-900',
    red: 'text-red-900',
    yellow: 'text-yellow-900',
  };

  return (
    <div className={`${colorClasses[color]} border-2 rounded-lg p-6 shadow-md hover:shadow-lg transition-shadow`}>
      <div className="flex items-start justify-between">
        <div>
          <p className={`text-sm font-medium ${textClasses[color]} opacity-75 mb-1`}>
            {label}
          </p>
          <p className={`text-3xl font-bold ${textClasses[color]}`}>
            {value}
          </p>
          {subtext && (
            <p className={`text-xs ${textClasses[color]} opacity-70 mt-1`}>
              {subtext}
            </p>
          )}
        </div>
        <span className="text-3xl">{icon}</span>
      </div>
      {trend && (
        <div className="mt-3 flex items-center gap-1">
          <span className={`text-sm font-semibold ${trend.startsWith('+') ? 'text-red-600' : 'text-green-600'}`}>
            {trend}
          </span>
          <span className="text-xs text-gray-600">vs last month</span>
        </div>
      )}
    </div>
  );
}

/**
 * Get performance level description from score
 */
function getPerformanceLevel(score) {
  const numScore = parseFloat(score);
  if (numScore >= 4.5) return '✨ Excellent';
  if (numScore >= 3.5) return '👍 Above Average';
  if (numScore >= 2.5) return '📊 Average';
  if (numScore >= 1.5) return '📉 Below Average';
  return '⚠️ Needs Improvement';
}
