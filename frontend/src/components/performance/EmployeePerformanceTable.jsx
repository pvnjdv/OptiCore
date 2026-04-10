import React, { useState } from 'react';

/**
 * Employee Performance Table Component
 * Displays employee list with performance scores and attrition risk
 * Features:
 * - Sortable columns
 * - Risk level highlighting (red for high, yellow for medium, green for low)
 * - Performance score visualization as bars
 * - Expandable employee details
 */
export default function EmployeePerformanceTable({ employees = [] }) {
  const [sortConfig, setSortConfig] = useState({ key: 'performanceScore', direction: 'desc' });
  const [expandedId, setExpandedId] = useState(null);

  // Sort employees based on current sort config
  const sortedEmployees = [...employees].sort((a, b) => {
    const aValue = a[sortConfig.key];
    const bValue = b[sortConfig.key];

    if (typeof aValue === 'number' && typeof bValue === 'number') {
      return sortConfig.direction === 'asc' ? aValue - bValue : bValue - aValue;
    }

    return sortConfig.direction === 'asc'
      ? String(aValue).localeCompare(String(bValue))
      : String(bValue).localeCompare(String(aValue));
  });

  const handleSort = (key) => {
    setSortConfig({
      key,
      direction: sortConfig.key === key && sortConfig.direction === 'desc' ? 'asc' : 'desc',
    });
  };

  const getRiskColor = (risk) => {
    switch (risk) {
      case 'High':
        return '#EF4444'; // red-500
      case 'Medium':
        return '#F59E0B'; // amber-500
      case 'Low':
        return '#10B981'; // emerald-500
      default:
        return '#6B7280'; // gray-500
    }
  };

  const getRiskBgColor = (risk) => {
    switch (risk) {
      case 'High':
        return 'bg-red-100 text-red-800 border-red-300';
      case 'Medium':
        return 'bg-yellow-100 text-yellow-800 border-yellow-300';
      case 'Low':
        return 'bg-green-100 text-green-800 border-green-300';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-lg overflow-hidden">
      {/* Table Header */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="bg-gradient-to-r from-gray-50 to-gray-100 border-b-2 border-gray-300">
              <th className="w-8 px-4 py-3 text-left"></th>
              <th className="px-6 py-3 text-left">
                <SortButton
                  label="Employee Name"
                  column="name"
                  isActive={sortConfig.key === 'name'}
                  direction={sortConfig.direction}
                  onClick={() => handleSort('name')}
                />
              </th>
              <th className="px-6 py-3 text-left">
                <SortButton
                  label="Department"
                  column="department"
                  isActive={sortConfig.key === 'department'}
                  direction={sortConfig.direction}
                  onClick={() => handleSort('department')}
                />
              </th>
              <th className="px-6 py-3 text-left">
                <SortButton
                  label="Performance"
                  column="performanceScore"
                  isActive={sortConfig.key === 'performanceScore'}
                  direction={sortConfig.direction}
                  onClick={() => handleSort('performanceScore')}
                />
              </th>
              <th className="px-6 py-3 text-left">
                <SortButton
                  label="Attrition Risk"
                  column="attritionRisk"
                  isActive={sortConfig.key === 'attritionRisk'}
                  direction={sortConfig.direction}
                  onClick={() => handleSort('attritionRisk')}
                />
              </th>
              <th className="px-6 py-3 text-left">
                <SortButton
                  label="Training Hours"
                  column="trainingHours"
                  isActive={sortConfig.key === 'trainingHours'}
                  direction={sortConfig.direction}
                  onClick={() => handleSort('trainingHours')}
                />
              </th>
              <th className="px-6 py-3 text-center">Manager Rating</th>
              <th className="px-6 py-3 text-center">Attendance</th>
              <th className="px-6 py-3 text-center">Action</th>
            </tr>
          </thead>
          <tbody>
            {sortedEmployees.length > 0 ? (
              sortedEmployees.map((employee) => (
                <React.Fragment key={employee.id}>
                  {/* Main Row */}
                  <tr
                    className={`border-b transition-colors hover:bg-gray-50 ${
                      employee.attritionRisk === 'High' ? 'bg-red-50' : ''
                    }`}
                  >
                    {/* Expand Button */}
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() =>
                          setExpandedId(expandedId === employee.id ? null : employee.id)
                        }
                        className="inline-flex items-center justify-center w-6 h-6 rounded hover:bg-gray-200 transition-colors"
                        title={expandedId === employee.id ? 'Collapse' : 'Expand'}
                      >
                        <span className="text-lg">
                          {expandedId === employee.id ? '▼' : '▶'}
                        </span>
                      </button>
                    </td>

                    {/* Name */}
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center text-white font-bold">
                          {employee.name.charAt(0)}
                        </div>
                        <span className="font-semibold text-gray-900">{employee.name}</span>
                      </div>
                    </td>

                    {/* Department */}
                    <td className="px-6 py-3 text-gray-700">{employee.department}</td>

                    {/* Performance Score with Bar */}
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-sm font-bold text-gray-900">
                              {employee.performanceScore}
                            </span>
                            <span className="text-xs text-gray-600">/ 5.0</span>
                          </div>
                          <PerformanceBar score={parseFloat(employee.performanceScore)} />
                        </div>
                      </div>
                    </td>

                    {/* Attrition Risk Badge */}
                    <td className="px-6 py-3">
                      <RiskBadge risk={employee.attritionRisk} />
                    </td>

                    {/* Training Hours */}
                    <td className="px-6 py-3 text-gray-700">
                      <ProgressBar
                        value={employee.trainingHours}
                        max={500}
                        label={`${employee.trainingHours} hrs`}
                      />
                    </td>

                    {/* Manager Rating */}
                    <td className="px-6 py-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <StarRating rating={parseFloat(employee.managerRating)} />
                      </div>
                    </td>

                    {/* Attendance */}
                    <td className="px-6 py-3 text-center">
                      <span className={`font-semibold ${
                        employee.attendanceRate >= 90
                          ? 'text-green-600'
                          : employee.attendanceRate >= 80
                          ? 'text-yellow-600'
                          : 'text-red-600'
                      }`}>
                        {employee.attendanceRate}%
                      </span>
                    </td>

                    {/* Action Button */}
                    <td className="px-6 py-3 text-center">
                      <button className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors text-sm font-medium">
                        View
                      </button>
                    </td>
                  </tr>

                  {/* Expanded Details Row */}
                  {expandedId === employee.id && (
                    <tr className="bg-gradient-to-r from-blue-50 via-blue-25 to-blue-50 border-b-2 border-blue-200">
                      <td colSpan="9" className="px-8 py-6">
                        <EmployeeDetailsPanel employee={employee} />
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))
            ) : (
              <tr>
                <td colSpan="9" className="px-6 py-8 text-center text-gray-500">
                  No employees found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Summary */}
      <div className="bg-gray-50 px-6 py-4 border-t border-gray-200">
        <p className="text-sm text-gray-600">
          Showing <strong>{sortedEmployees.length}</strong> employees
        </p>
      </div>
    </div>
  );
}

/**
 * Sort Button Component
 */
function SortButton({ label, column, isActive, direction, onClick }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-2 font-semibold text-gray-700 hover:text-gray-900 transition-colors"
    >
      {label}
      {isActive && (
        <span className="text-lg">
          {direction === 'asc' ? '↑' : '↓'}
        </span>
      )}
    </button>
  );
}

/**
 * Performance Bar Component
 */
function PerformanceBar({ score }) {
  const percentage = (score / 5) * 100;
  const color = score >= 4 ? 'bg-green-500' : score >= 3 ? 'bg-yellow-500' : 'bg-red-500';

  return (
    <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
      <div className={`h-full ${color} transition-all`} style={{ width: `${percentage}%` }} />
    </div>
  );
}

/**
 * Risk Badge Component
 */
function RiskBadge({ risk }) {
  const riskBgColor = {
    'High': 'bg-red-100 text-red-800 border-red-300',
    'Medium': 'bg-yellow-100 text-yellow-800 border-yellow-300',
    'Low': 'bg-green-100 text-green-800 border-green-300',
  };

  const riskEmoji = {
    'High': '🔴',
    'Medium': '🟡',
    'Low': '🟢',
  };

  return (
    <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border font-semibold text-sm ${riskBgColor[risk] || riskBgColor['Medium']}`}>
      {riskEmoji[risk]} {risk}
    </span>
  );
}

/**
 * Progress Bar Component
 */
function ProgressBar({ value, max, label }) {
  const percentage = (value / max) * 100;

  return (
    <div>
      <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-blue-500 transition-all"
          style={{ width: `${Math.min(percentage, 100)}%` }}
        />
      </div>
      <span className="text-xs text-gray-600">{label}</span>
    </div>
  );
}

/**
 * Star Rating Component
 */
function StarRating({ rating }) {
  const stars = [];
  for (let i = 1; i <= 5; i++) {
    stars.push(
      <span key={i} className={i <= rating ? 'text-yellow-400' : 'text-gray-300'}>
        ★
      </span>
    );
  }
  return <>{stars}</>;
}

/**
 * Expanded Employee Details Panel
 */
function EmployeeDetailsPanel({ employee }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div>
        <h4 className="font-bold text-gray-900 mb-4">📊 Performance Metrics</h4>
        <div className="space-y-3">
          <DetailItem label="Performance Score" value={`${employee.performanceScore}/5.0`} />
          <DetailItem label="Skill Level" value={`${employee.skillLevel}/5.0`} />
          <DetailItem label="Manager Rating" value={`${employee.managerRating}/5.0`} />
          <DetailItem label="Attendance Rate" value={`${employee.attendanceRate}%`} />
        </div>
      </div>

      <div>
        <h4 className="font-bold text-gray-900 mb-4">⚠️ Risk Analysis</h4>
        <div className="space-y-3">
          <DetailItem label="Attrition Risk" value={employee.attritionRisk} />
          <DetailItem label="Risk Score" value={`${(employee.attritionRiskScore * 100).toFixed(1)}%`} />
          <DetailItem label="Training Hours" value={`${employee.trainingHours} hours`} />
          <div className="pt-2">
            <button className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold py-2 px-4 rounded-lg transition-colors">
              💼 Create Retention Plan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Detail Item Component for expanded rows
 */
function DetailItem({ label, value }) {
  return (
    <div className="flex justify-between">
      <span className="text-gray-600 font-medium">{label}:</span>
      <span className="font-semibold text-gray-900">{value}</span>
    </div>
  );
}
