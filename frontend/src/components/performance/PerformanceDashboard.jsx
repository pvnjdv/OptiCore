import React, { useState, useEffect } from 'react';
import PerformanceMetrics from './PerformanceMetrics';
import EmployeePerformanceTable from './EmployeePerformanceTable';
import PerformanceCharts from './PerformanceCharts';
import AttritionRiskPanel from './AttritionRiskPanel';

/**
 * HR Performance Dashboard
 * Displays employee performance scores, attrition risks, and trends
 * Key Features:
 * - Real-time performance metrics
 * - Employee list with scores and risk levels
 * - Performance distribution charts
 * - High-risk employee identification
 */
export default function PerformanceDashboard() {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [filterRisk, setFilterRisk] = useState('all'); // all, high, medium, low

  useEffect(() => {
    // Fetch employee performance data
    const fetchPerformanceData = async () => {
      try {
        setLoading(true);
        // TODO: Replace with actual API call to fetch employee performance
        // For now, using mock data
        const mockData = generateMockEmployeeData();
        setEmployees(mockData);
      } catch (error) {
        console.error('Error fetching performance data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchPerformanceData();
  }, []);

  const filteredEmployees = filterRisk === 'all'
    ? employees
    : employees.filter(emp => emp.attritionRisk.toLowerCase() === filterRisk);

  const highRiskEmployees = employees.filter(emp => emp.attritionRisk === 'High');
  const mediumRiskEmployees = employees.filter(emp => emp.attritionRisk === 'Medium');
  const lowRiskEmployees = employees.filter(emp => emp.attritionRisk === 'Low');

  return (
    <div className="performance-dashboard">
      {/* Header Section */}
      <div className="dashboard-header mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">HR Performance Dashboard</h1>
          <p className="text-gray-600 mt-2">Employee Performance Scores & Attrition Risk Analysis</p>
        </div>
      </div>

      {/* Key Metrics */}
      <PerformanceMetrics
        totalEmployees={employees.length}
        highRiskCount={highRiskEmployees.length}
        mediumRiskCount={mediumRiskEmployees.length}
        avgPerformance={
          employees.length > 0
            ? (employees.reduce((sum, emp) => sum + emp.performanceScore, 0) / employees.length).toFixed(2)
            : 0
        }
      />

      {/* Tab Navigation */}
      <div className="tabs-section mt-8 mb-6">
        <div className="flex gap-2 border-b border-gray-200">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-6 py-3 font-medium transition-colors ${
              activeTab === 'overview'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            📊 Overview
          </button>
          <button
            onClick={() => setActiveTab('employees')}
            className={`px-6 py-3 font-medium transition-colors ${
              activeTab === 'employees'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            👥 Employees
          </button>
          <button
            onClick={() => setActiveTab('risks')}
            className={`px-6 py-3 font-medium transition-colors ${
              activeTab === 'risks'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            ⚠️ At-Risk Employees
          </button>
          <button
            onClick={() => setActiveTab('insights')}
            className={`px-6 py-3 font-medium transition-colors ${
              activeTab === 'insights'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            💡 HR Insights
          </button>
        </div>
      </div>

      {/* Content Sections */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <PerformanceCharts employees={employees} />
        </div>
      )}

      {activeTab === 'employees' && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <button
              onClick={() => setFilterRisk('all')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                filterRisk === 'all'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              All ({employees.length})
            </button>
            <button
              onClick={() => setFilterRisk('high')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                filterRisk === 'high'
                  ? 'bg-red-600 text-white'
                  : 'bg-red-50 text-red-700 hover:bg-red-100'
              }`}
            >
              🔴 High Risk ({highRiskEmployees.length})
            </button>
            <button
              onClick={() => setFilterRisk('medium')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                filterRisk === 'medium'
                  ? 'bg-yellow-600 text-white'
                  : 'bg-yellow-50 text-yellow-700 hover:bg-yellow-100'
              }`}
            >
              🟡 Medium Risk ({mediumRiskEmployees.length})
            </button>
            <button
              onClick={() => setFilterRisk('low')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                filterRisk === 'low'
                  ? 'bg-green-600 text-white'
                  : 'bg-green-50 text-green-700 hover:bg-green-100'
              }`}
            >
              🟢 Low Risk ({lowRiskEmployees.length})
            </button>
          </div>
          <EmployeePerformanceTable employees={filteredEmployees} />
        </div>
      )}

      {activeTab === 'risks' && (
        <div className="space-y-6">
          <AttritionRiskPanel employees={highRiskEmployees} riskLevel="High" />
          <AttritionRiskPanel employees={mediumRiskEmployees} riskLevel="Medium" />
        </div>
      )}

      {activeTab === 'insights' && (
        <div className="bg-white rounded-lg shadow-lg p-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">HR Insights & Recommendations</h2>
          <HRInsights employees={employees} />
        </div>
      )}
    </div>
  );
}

/**
 * HR Insights Component
 * Provides actionable insights and recommendations based on data
 */
function HRInsights({ employees }) {
  const highRisk = employees.filter(e => e.attritionRisk === 'High');
  const lowPerformers = employees.filter(e => e.performanceScore < 2.5);
  const highPerformers = employees.filter(e => e.performanceScore >= 4.0);
  
  // Group by training hours (identify low training)
  const needsTraining = employees.filter(e => e.trainingHours < 100);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* High Risk Employees */}
      <div className="bg-gradient-to-br from-red-50 to-red-100 border-2 border-red-300 rounded-lg p-6">
        <h3 className="text-lg font-bold text-red-900 mb-3 flex items-center gap-2">
          🚨 Critical: High Attrition Risk
        </h3>
        <p className="text-red-800 font-semibold mb-3">
          {highRisk.length} employees at high risk of leaving
        </p>
        <ul className="space-y-2">
          {highRisk.slice(0, 5).map(emp => (
            <li key={emp.id} className="text-sm text-red-900 flex items-center gap-2">
              <span className="inline-block w-2 h-2 bg-red-900 rounded-full"></span>
              {emp.name} - Performance: {emp.performanceScore.toFixed(2)}
            </li>
          ))}
        </ul>
        <button className="mt-4 w-full bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-4 rounded-lg transition-colors">
          📋 Create Retention Plans
        </button>
      </div>

      {/* Training Needs */}
      <div className="bg-gradient-to-br from-orange-50 to-orange-100 border-2 border-orange-300 rounded-lg p-6">
        <h3 className="text-lg font-bold text-orange-900 mb-3 flex items-center gap-2">
          📚 Training Gaps Identified
        </h3>
        <p className="text-orange-800 font-semibold mb-3">
          {needsTraining.length} employees need additional training (&lt;100 hrs)
        </p>
        <ul className="space-y-2 max-h-32 overflow-y-auto">
          {needsTraining.slice(0, 5).map(emp => (
            <li key={emp.id} className="text-sm text-orange-900 flex items-center gap-2">
              <span className="inline-block w-2 h-2 bg-orange-900 rounded-full"></span>
              {emp.name} - {emp.trainingHours} hrs
            </li>
          ))}
        </ul>
        <button className="mt-4 w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-2 px-4 rounded-lg transition-colors">
          📅 Schedule Training Programs
        </button>
      </div>

      {/* High Performers */}
      <div className="bg-gradient-to-br from-green-50 to-green-100 border-2 border-green-300 rounded-lg p-6">
        <h3 className="text-lg font-bold text-green-900 mb-3 flex items-center gap-2">
          ⭐ High Performers
        </h3>
        <p className="text-green-800 font-semibold mb-3">
          {highPerformers.length} employees with excellent performance
        </p>
        <ul className="space-y-2">
          {highPerformers.slice(0, 5).map(emp => (
            <li key={emp.id} className="text-sm text-green-900 flex items-center gap-2">
              <span className="inline-block w-2 h-2 bg-green-900 rounded-full"></span>
              {emp.name} - Score: {emp.performanceScore.toFixed(2)}
            </li>
          ))}
        </ul>
        <button className="mt-4 w-full bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg transition-colors">
          🎯 Identify for Leadership Roles
        </button>
      </div>

      {/* Performance Improvement */}
      <div className="bg-gradient-to-br from-blue-50 to-blue-100 border-2 border-blue-300 rounded-lg p-6">
        <h3 className="text-lg font-bold text-blue-900 mb-3 flex items-center gap-2">
          📈 Performance Improvement Plans
        </h3>
        <p className="text-blue-800 font-semibold mb-3">
          {lowPerformers.length} employees need improvement plans
        </p>
        <ul className="space-y-2">
          {lowPerformers.slice(0, 5).map(emp => (
            <li key={emp.id} className="text-sm text-blue-900 flex items-center gap-2">
              <span className="inline-block w-2 h-2 bg-blue-900 rounded-full"></span>
              {emp.name} - Score: {emp.performanceScore.toFixed(2)}
            </li>
          ))}
        </ul>
        <button className="mt-4 w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg transition-colors">
          📝 Create PIP Plans
        </button>
      </div>
    </div>
  );
}

/**
 * Generate mock employee data for demonstration
 * In production, this would come from the API
 */
function generateMockEmployeeData() {
  const names = [
    'Alice Johnson', 'Bob Smith', 'Carol White', 'David Brown', 'Emma Davis',
    'Frank Miller', 'Grace Lee', 'Henry Wilson', 'Iris Martinez', 'Jack Taylor',
    'Karen Anderson', 'Leo Thomas', 'Mia Jackson', 'Nathan White', 'Olivia Harris',
    'Paul Martin', 'Quinn Chen', 'Rachel Green', 'Samuel Rodriguez', 'Tanya Kim',
    'Uma Patel', 'Victor Lopez', 'Wendy Foster', 'Xavier Scott', 'Yara Khan',
    'Zachary Bell', 'Abigail Cole', 'Benjamin Ross', 'Charlotte Price', 'Daniel Stone',
    'Eleanor Morgan', 'Ethan Hayes', 'Fiona Wright', 'George Fuller', 'Helena Sanders',
    'Isaac Powell', 'Julia Lloyd', 'Kevin Long', 'Lydia Cox', 'Marcus Bennett',
    'Nina Holmes', 'Oscar Rivera', 'Patricia Carter', 'Quentin Mitchell', 'Rebecca Campbell',
    'Stephen Parker', 'Theresa Evans', 'Ulysses Edwards', 'Vanessa Collins', 'William Reeves',
    'Xenia Stewart', 'Yasmine Morris', 'Zachary Rogers', 'Aurora Jenkins', 'Benjamin Perry'
  ];

  const departments = ['Engineering', 'Sales', 'HR', 'Marketing', 'Finance', 'Operations'];

  return names.map((name, idx) => {
    // Create more realistic distribution for attrition risk
    const perfScore = (Math.random() * 4 + 1);
    let riskLevel;
    
    if (perfScore < 2.5) {
      riskLevel = 'High'; // Low performers are at risk
    } else if (perfScore < 3.5) {
      riskLevel = Math.random() > 0.7 ? 'Medium' : 'Low';
    } else if (perfScore >= 4.0) {
      riskLevel = Math.random() > 0.6 ? 'Medium' : 'Low'; // High performers: risk of poaching
    } else {
      riskLevel = 'Low';
    }

    // Better training hour distribution
    const trainingHours = perfScore < 2.5 
      ? Math.floor(Math.random() * 100) + 10 // Low performers: less training
      : perfScore < 3.5
      ? Math.floor(Math.random() * 200) + 100 // Average: moderate training
      : Math.floor(Math.random() * 250) + 180; // High performers: more training

    // Manager rating correlates with performance
    const managerRating = perfScore < 2.5
      ? (Math.random() * 1.5 + 1).toFixed(1) // Low: 1-2.5
      : perfScore < 3.5
      ? (Math.random() * 1.5 + 2.5).toFixed(1) // Average: 2.5-4
      : (Math.random() * 1 + 4).toFixed(1); // High: 4-5

    // Attendance slightly correlates with performance
    const attendanceRate = perfScore < 2.5
      ? Math.floor(Math.random() * 20 + 65) // Low: 65-85%
      : perfScore < 3.5
      ? Math.floor(Math.random() * 15 + 80) // Average: 80-95%
      : Math.floor(Math.random() * 10 + 85); // High: 85-95%

    return {
      id: idx + 1,
      name,
      department: departments[idx % departments.length],
      performanceScore: parseFloat(perfScore.toFixed(2)), // 1-5
      attritionRisk: riskLevel,
      attritionRiskScore: Math.random(),
      skillLevel: (Math.random() * 4 + 1).toFixed(1),
      trainingHours: Math.min(trainingHours, 500), // Cap at 500
      managerRating: parseFloat(managerRating),
      attendanceRate,
    };
  });
}
