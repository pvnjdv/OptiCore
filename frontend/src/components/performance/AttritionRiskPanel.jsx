import React from 'react';

/**
 * Attrition Risk Panel Component
 * Displays high-risk employees and actionable recommendations
 * Shows detailed risk analysis with retention strategies
 */
export default function AttritionRiskPanel({ employees = [], riskLevel = 'High' }) {
  if (employees.length === 0) {
    return (
      <div className="bg-white rounded-lg shadow-lg p-8 text-center border-2 border-green-300">
        <div className="text-5xl mb-3">✨</div>
        <h3 className="text-xl font-bold text-gray-900 mb-2">No {riskLevel} Risk Employees</h3>
        <p className="text-gray-600">Great news! No employees are in the {riskLevel.toLowerCase()} risk category.</p>
      </div>
    );
  }

  const riskColor = {
    'High': { bg: 'bg-red-50', border: 'border-red-300', text: 'text-red-900', button: 'bg-red-600 hover:bg-red-700' },
    'Medium': { bg: 'bg-yellow-50', border: 'border-yellow-300', text: 'text-yellow-900', button: 'bg-yellow-600 hover:bg-yellow-700' },
    'Low': { bg: 'bg-green-50', border: 'border-green-300', text: 'text-green-900', button: 'bg-green-600 hover:bg-green-700' },
  };

  const colors = riskColor[riskLevel] || riskColor['Medium'];
  const riskIcon = { 'High': '🔴', 'Medium': '🟡', 'Low': '🟢' };

  return (
    <div className={`${colors.bg} ${colors.border} rounded-lg shadow-lg border-2 overflow-hidden`}>
      {/* Header */}
      <div className={`${colors.bg} px-8 py-6`}>
        <h3 className={`text-2xl font-bold ${colors.text} flex items-center gap-2`}>
          {riskIcon[riskLevel]} {riskLevel} Risk Employees ({employees.length})
        </h3>
        <p className={`${colors.text} opacity-75 mt-2`}>
          {getRiskDescription(riskLevel, employees.length)}
        </p>
      </div>

      {/* Employee Cards */}
      <div className="px-8 py-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {employees.map((employee) => (
            <EmployeeRiskCard key={employee.id} employee={employee} riskLevel={riskLevel} />
          ))}
        </div>
      </div>

      {/* Recommendations */}
      <div className={`px-8 py-6 ${colors.bg} border-t-2 ${colors.border}`}>
        <h4 className={`text-lg font-bold ${colors.text} mb-4 flex items-center gap-2`}>
          💡 Recommended Actions for {riskLevel} Risk
        </h4>
        <RetentionRecommendations riskLevel={riskLevel} />
      </div>

      {/* Action Buttons */}
      <div className="px-8 py-6 flex gap-3 flex-wrap">
        <button className={`${colors.button} text-white font-bold py-2 px-6 rounded-lg transition-colors`}>
          📋 Create Retention Plan
        </button>
        <button className={`${colors.button} text-white font-bold py-2 px-6 rounded-lg transition-colors`}>
          📞 Schedule 1-on-1
        </button>
        <button className="bg-gray-600 hover:bg-gray-700 text-white font-bold py-2 px-6 rounded-lg transition-colors">
          📊 Generate Report
        </button>
      </div>
    </div>
  );
}

/**
 * Employee Risk Card Component
 */
function EmployeeRiskCard({ employee, riskLevel }) {
  const riskColors = {
    'High': 'bg-red-100 border-red-300 text-red-900',
    'Medium': 'bg-yellow-100 border-yellow-300 text-yellow-900',
    'Low': 'bg-green-100 border-green-300 text-green-900',
  };

  return (
    <div className={`${riskColors[riskLevel]} border-2 rounded-lg p-4 hover:shadow-lg transition-shadow`}>
      {/* Employee Info */}
      <div className="flex items-start gap-3 mb-3">
        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center text-white font-bold text-lg">
          {employee.name.charAt(0)}
        </div>
        <div className="flex-1 min-w-0">
          <h5 className="font-bold text-gray-900 truncate">{employee.name}</h5>
          <p className="text-sm opacity-75 truncate">{employee.department}</p>
        </div>
      </div>

      {/* Risk Metrics */}
      <div className="space-y-2 mb-4 pb-4 border-b-2 border-current opacity-20">
        <RiskMetricRow
          label="Performance"
          value={`${employee.performanceScore}/5.0`}
          critical={parseFloat(employee.performanceScore) < 2.5}
        />
        <RiskMetricRow
          label="Training Hours"
          value={`${employee.trainingHours}`}
          critical={employee.trainingHours < 100}
        />
        <RiskMetricRow
          label="Attendance"
          value={`${employee.attendanceRate}%`}
          critical={employee.attendanceRate < 80}
        />
      </div>

      {/* Risk Factors */}
      <div className="mb-4">
        <p className="text-xs font-bold opacity-75 mb-2">Key Concerns:</p>
        <div className="space-y-1">
          {getRiskFactors(employee).map((factor, idx) => (
            <div key={idx} className="text-xs flex items-start gap-2">
              <span className="mt-1">⚠️</span>
              <span>{factor}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Action Button */}
      <button className="w-full bg-opacity-70 hover:bg-opacity-100 bg-current text-white font-bold py-2 rounded-lg transition-all text-sm">
        → View Details
      </button>
    </div>
  );
}

/**
 * Risk Metric Row Component
 */
function RiskMetricRow({ label, value, critical }) {
  return (
    <div className="flex justify-between text-xs">
      <span>{label}</span>
      <span className={`font-bold ${critical ? 'text-red-600' : ''}`}>
        {critical && '⚠️ '}
        {value}
      </span>
    </div>
  );
}

/**
 * Retention Recommendations Component
 */
function RetentionRecommendations({ riskLevel }) {
  const recommendations = {
    'High': [
      {
        title: '1:1 Meeting',
        description: 'Schedule immediate one-on-one meetings to understand concerns and career goals',
        icon: '📞',
      },
      {
        title: 'Retention Planning',
        description: 'Create personalized retention plans addressing performance and development needs',
        icon: '📋',
      },
      {
        title: 'Career Development',
        description: 'Discuss advancement opportunities and skill development paths',
        icon: '🎯',
      },
      {
        title: 'Compensation Review',
        description: 'Evaluate salary and benefits competitiveness against market rates',
        icon: '💰',
      },
      {
        title: 'Training Programs',
        description: 'Enroll in professional development and leadership programs',
        icon: '📚',
      },
      {
        title: 'Mentorship',
        description: 'Assign senior mentor for guidance and career coaching',
        icon: '🤝',
      },
    ],
    'Medium': [
      {
        title: 'Regular Check-ins',
        description: 'Schedule bi-weekly check-ins to monitor engagement and satisfaction',
        icon: '📅',
      },
      {
        title: 'Development Plans',
        description: 'Create skill development and career progression roadmaps',
        icon: '🗺️',
      },
      {
        title: 'Project Opportunities',
        description: 'Assign interesting projects aligned with employee interests',
        icon: '💼',
      },
      {
        title: 'Feedback Loop',
        description: 'Establish regular performance feedback and recognition mechanisms',
        icon: '📊',
      },
      {
        title: 'Team Building',
        description: 'Strengthen team relationships through engagement activities',
        icon: '👥',
      },
      {
        title: 'Work-Life Balance',
        description: 'Review workload and schedule flexibility arrangements',
        icon: '⚖️',
      },
    ],
    'Low': [
      {
        title: '✅ Stable Status',
        description: 'Employee shows strong engagement and performance indicators',
        icon: '✨',
      },
      {
        title: 'Recognition',
        description: 'Continue recognizing contributions and achievements publicly',
        icon: '🏆',
      },
      {
        title: 'Growth Opportunities',
        description: 'Offer leadership roles and stretch assignments to maintain engagement',
        icon: '📈',
      },
      {
        title: 'Knowledge Sharing',
        description: 'Leverage as mentor for other team members',
        icon: '📚',
      },
    ],
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {recommendations[riskLevel].map((rec, idx) => (
        <div key={idx} className="bg-white bg-opacity-50 rounded-lg p-4 border-2 border-current border-opacity-20">
          <div className="text-2xl mb-2">{rec.icon}</div>
          <h5 className="font-bold text-gray-900 mb-1">{rec.title}</h5>
          <p className="text-sm text-gray-700">{rec.description}</p>
        </div>
      ))}
    </div>
  );
}

/**
 * Get risk-specific description
 */
function getRiskDescription(riskLevel, count) {
  const descriptions = {
    'High': `${count} employee(s) showing signs of high attrition risk. Immediate action recommended.`,
    'Medium': `${count} employee(s) with moderate attrition risk. Preventive measures suggested.`,
    'Low': `${count} employee(s) with low attrition risk. Continue regular engagement.`,
  };
  return descriptions[riskLevel];
}

/**
 * Get risk factors for an employee
 */
function getRiskFactors(employee) {
  const factors = [];

  const score = parseFloat(employee.performanceScore);
  if (score < 2.5) factors.push('Low performance score');
  if (score >= 4.0) factors.push('May be target for poaching');

  if (employee.trainingHours < 100) factors.push('Insufficient training investment');
  if (employee.attendanceRate < 80) factors.push('Declining attendance rates');
  if (employee.managerRating < 2) factors.push('Poor manager relationship');

  if (factors.length === 0) {
    factors.push('Monitor engagement and satisfaction');
  }

  return factors;
}
