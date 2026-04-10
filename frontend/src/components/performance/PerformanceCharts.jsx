import React from 'react';

/**
 * Performance Charts Component
 * Displays various charts and visualizations for performance data
 * Includes: Performance distribution, Risk distribution, etc.
 */
export default function PerformanceCharts({ employees = [] }) {
  // Calculate statistics
  const performanceDistribution = calculatePerformanceDistribution(employees);
  const riskDistribution = calculateRiskDistribution(employees);
  const departmentPerformance = calculateDepartmentPerformance(employees);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Performance Score Distribution */}
      <div className="bg-white rounded-lg shadow-lg p-6">
        <h3 className="text-xl font-bold text-gray-900 mb-6">📊 Performance Distribution</h3>
        <PerformanceDistributionChart data={performanceDistribution} />
      </div>

      {/* Attrition Risk Pie Chart */}
      <div className="bg-white rounded-lg shadow-lg p-6">
        <h3 className="text-xl font-bold text-gray-900 mb-6">⚠️ Attrition Risk Breakdown</h3>
        <RiskPieChart data={riskDistribution} />
      </div>

      {/* Department Performance Comparison */}
      <div className="bg-white rounded-lg shadow-lg p-6 lg:col-span-2">
        <h3 className="text-xl font-bold text-gray-900 mb-6">🏢 Performance by Department</h3>
        <DepartmentChart data={departmentPerformance} />
      </div>

      {/* Key Statistics */}
      <div className="bg-white rounded-lg shadow-lg p-6 lg:col-span-2">
        <h3 className="text-xl font-bold text-gray-900 mb-6">📈 Key Statistics</h3>
        <KeyStatistics employees={employees} />
      </div>
    </div>
  );
}

/**
 * Calculate performance distribution
 */
function calculatePerformanceDistribution(employees) {
  const ranges = {
    'Excellent (4.5-5.0)': 0,
    'Very Good (3.5-4.5)': 0,
    'Average (2.5-3.5)': 0,
    'Below Avg (1.5-2.5)': 0,
    'Poor (1.0-1.5)': 0,
  };

  employees.forEach(emp => {
    const score = parseFloat(emp.performanceScore);
    if (score >= 4.5) ranges['Excellent (4.5-5.0)']++;
    else if (score >= 3.5) ranges['Very Good (3.5-4.5)']++;
    else if (score >= 2.5) ranges['Average (2.5-3.5)']++;
    else if (score >= 1.5) ranges['Below Avg (1.5-2.5)']++;
    else ranges['Poor (1.0-1.5)']++;
  });

  return ranges;
}

/**
 * Calculate risk distribution
 */
function calculateRiskDistribution(employees) {
  return {
    'High': employees.filter(e => e.attritionRisk === 'High').length,
    'Medium': employees.filter(e => e.attritionRisk === 'Medium').length,
    'Low': employees.filter(e => e.attritionRisk === 'Low').length,
  };
}

/**
 * Calculate performance by department
 */
function calculateDepartmentPerformance(employees) {
  const deptMap = {};

  employees.forEach(emp => {
    if (!deptMap[emp.department]) {
      deptMap[emp.department] = { total: 0, count: 0 };
    }
    deptMap[emp.department].total += parseFloat(emp.performanceScore);
    deptMap[emp.department].count++;
  });

  return Object.entries(deptMap).map(([dept, data]) => ({
    department: dept,
    avgPerformance: (data.total / data.count).toFixed(2),
    count: data.count,
  }));
}

/**
 * Performance Distribution Chart Component
 */
function PerformanceDistributionChart({ data }) {
  const total = Object.values(data).reduce((a, b) => a + b, 0);
  const maxCount = Math.max(...Object.values(data));

  return (
    <div className="space-y-4">
      {Object.entries(data).map(([label, count], idx) => {
        const percentage = total > 0 ? (count / total) * 100 : 0;
        const colors = ['bg-green-500', 'bg-emerald-500', 'bg-yellow-500', 'bg-orange-500', 'bg-red-500'];

        return (
          <div key={idx}>
            <div className="flex justify-between mb-1">
              <span className="text-sm font-semibold text-gray-700">{label}</span>
              <span className="text-sm font-bold text-gray-900">{count}</span>
            </div>
            <div className="h-8 bg-gray-100 rounded-lg overflow-hidden">
              <div
                className={`h-full ${colors[idx]} transition-all flex items-center justify-end pr-2`}
                style={{ width: `${percentage}%` }}
              >
                {percentage > 10 && (
                  <span className="text-xs font-bold text-white">{percentage.toFixed(0)}%</span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Risk Pie Chart Component
 */
function RiskPieChart({ data }) {
  const total = Object.values(data).reduce((a, b) => a + b, 0);

  // Calculate angles for pie chart
  const angles = {};
  let currentAngle = 0;

  const colors = {
    'High': '#EF4444',
    'Medium': '#F59E0B',
    'Low': '#10B981',
  };

  return (
    <div className="flex items-center justify-between gap-8">
      {/* Pie Chart SVG */}
      <svg width="200" height="200" viewBox="0 0 200 200" className="flex-shrink-0">
        <circle cx="100" cy="100" r="90" fill="none" stroke="#E5E7EB" strokeWidth="2" />

        {Object.entries(data).map(([label, count], idx) => {
          const percentage = total > 0 ? count / total : 0;
          const angle = percentage * 360;
          const prevAngle = currentAngle;
          currentAngle += angle;

          const startAngle = (prevAngle - 90) * (Math.PI / 180);
          const endAngle = (currentAngle - 90) * (Math.PI / 180);

          const x1 = 100 + 90 * Math.cos(startAngle);
          const y1 = 100 + 90 * Math.sin(startAngle);
          const x2 = 100 + 90 * Math.cos(endAngle);
          const y2 = 100 + 90 * Math.sin(endAngle);

          const largeArc = angle > 180 ? 1 : 0;

          return (
            <path
              key={label}
              d={`M 100 100 L ${x1} ${y1} A 90 90 0 ${largeArc} 1 ${x2} ${y2} Z`}
              fill={colors[label]}
              stroke="white"
              strokeWidth="2"
            />
          );
        })}
      </svg>

      {/* Legend */}
      <div className="space-y-3">
        {Object.entries(data).map(([label, count]) => {
          const percentage = total > 0 ? ((count / total) * 100).toFixed(1) : 0;
          return (
            <div key={label} className="flex items-center gap-2">
              <div
                className="w-4 h-4 rounded-full"
                style={{ backgroundColor: colors[label] }}
              />
              <span className="text-sm font-medium text-gray-700">
                {label}: {count} ({percentage}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Department Performance Chart
 */
function DepartmentChart({ data }) {
  const maxPerformance = 5;

  return (
    <div className="space-y-4">
      {data.length > 0 ? (
        data.map((dept, idx) => {
          const percentage = (parseFloat(dept.avgPerformance) / maxPerformance) * 100;

          return (
            <div key={idx}>
              <div className="flex justify-between mb-2">
                <span className="font-semibold text-gray-700">{dept.department}</span>
                <span className="text-sm text-gray-600">
                  <span className="font-bold text-gray-900">{dept.avgPerformance}</span>/5.0 ({dept.count} employees)
                </span>
              </div>
              <div className="h-10 bg-gray-100 rounded-lg overflow-hidden flex items-center">
                <div
                  className="h-full bg-gradient-to-r from-blue-400 to-blue-600 flex items-center justify-end pr-3 transition-all"
                  style={{ width: `${percentage}%` }}
                >
                  {percentage > 20 && (
                    <span className="text-xs font-bold text-white">{percentage.toFixed(0)}%</span>
                  )}
                </div>
              </div>
            </div>
          );
        })
      ) : (
        <p className="text-gray-500">No department data available</p>
      )}
    </div>
  );
}

/**
 * Key Statistics Component
 */
function KeyStatistics({ employees }) {
  if (employees.length === 0) return <p className="text-gray-500">No data available</p>;

  const scores = employees.map(e => parseFloat(e.performanceScore));
  const avgScore = (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2);
  const maxScore = Math.max(...scores).toFixed(2);
  const minScore = Math.min(...scores).toFixed(2);

  const highRiskCount = employees.filter(e => e.attritionRisk === 'High').length;
  const avgTrainingHours = (
    employees.reduce((sum, e) => sum + e.trainingHours, 0) / employees.length
  ).toFixed(0);

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <StatBox label="Average Score" value={avgScore} suffix="/5.0" icon="📊" />
      <StatBox label="Highest Score" value={maxScore} suffix="/5.0" icon="⭐" />
      <StatBox label="Lowest Score" value={minScore} suffix="/5.0" icon="📉" />
      <StatBox label="High Risk" value={highRiskCount} suffix="/emp" icon="🔴" />
      <StatBox label="Avg Training" value={avgTrainingHours} suffix=" hrs" icon="📚" />
      <StatBox
        label="Total Employees"
        value={employees.length}
        suffix="/emp"
        icon="👥"
      />
      <StatBox
        label="Departments"
        value={new Set(employees.map(e => e.department)).size}
        suffix="/dept"
        icon="🏢"
      />
      <StatBox
        label="Avg Attendance"
        value={Math.round(employees.reduce((sum, e) => sum + e.attendanceRate, 0) / employees.length)}
        suffix="%"
        icon="🎯"
      />
    </div>
  );
}

/**
 * Statistic Box Component
 */
function StatBox({ label, value, suffix, icon }) {
  return (
    <div className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-lg p-4 border-2 border-gray-200 text-center hover:shadow-lg transition-shadow">
      <div className="text-2xl mb-2">{icon}</div>
      <p className="text-gray-600 text-xs font-medium mb-1">{label}</p>
      <p className="text-2xl font-bold text-gray-900">
        {value}
        <span className="text-sm text-gray-600 ml-1">{suffix}</span>
      </p>
    </div>
  );
}
