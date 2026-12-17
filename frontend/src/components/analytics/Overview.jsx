import React from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import './overview.css';

export const STATUS_LABELS = { TODO: 'To do', IN_PROGRESS: 'In progress', REVIEW: 'In review', COMPLETED: 'Completed', CANCELLED: 'Cancelled', OPEN: 'Open', ACHIEVED: 'Achieved', CLOSED: 'Closed', DRAFT: 'Draft', SUBMITTED: 'Submitted', APPROVED: 'Approved', REJECTED: 'Rejected' };
export function countStatuses(items, keys) {
  return keys.map(key => ({ name: STATUS_LABELS[key] || key, count: items.filter(item => item.status === key).length }));
}
export function MetricGrid({ items }) {
  return <div className="overview-metrics">{items.map(item => <article className="overview-metric" key={item.label}><p>{item.label}</p><strong>{item.value ?? '—'}</strong>{item.note && <small>{item.note}</small>}</article>)}</div>;
}
export function Panel({ title, description, children, className = '' }) {
  return <section className={`overview-panel ${className}`}><div className="overview-panel-heading"><h2>{title}</h2>{description && <p>{description}</p>}</div>{children}</section>;
}
export function StatusChart({ title, description, data, empty = 'No records available.' }) {
  const total = data.reduce((sum, item) => sum + item.count, 0);
  return <Panel title={title} description={description}>{total ? <>
    <div className="overview-chart" role="img" aria-label={`${title}: ${data.map(item => `${item.name} ${item.count}`).join(', ')}`}><ResponsiveContainer width="100%" height="100%"><BarChart data={data} layout="vertical" margin={{ top: 0, right: 20, bottom: 0, left: 8 }}><CartesianGrid stroke="var(--theme-border, #edf0f3)" horizontal={false} /><XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: 'var(--theme-muted, #64748b)', fontSize: 12 }} /><YAxis type="category" dataKey="name" width={90} tickLine={false} axisLine={false} tick={{ fill: 'var(--theme-muted, #475569)', fontSize: 12 }} /><Tooltip cursor={{ fill: '#f5f7f9' }} /><Bar dataKey="count" name="Records" fill="var(--theme-primary, #526a80)" maxBarSize={22} radius={[0, 3, 3, 0]} /></BarChart></ResponsiveContainer></div>
  </> : <p className="overview-empty">{empty}</p>}</Panel>;
}
export function PerformanceOverview({ goals, reviews }) {
  const achieved = goals.filter(goal => goal.status === 'ACHIEVED').length;
  const ratedReviews = reviews.filter(review => ['SUBMITTED', 'APPROVED'].includes(review.status) && review.overall_rating != null && review.overall_rating !== '' && Number.isFinite(Number(review.overall_rating)));
  const average = ratedReviews.length ? (ratedReviews.reduce((sum, review) => sum + Number(review.overall_rating), 0) / ratedReviews.length).toFixed(1) : '—';
  const progress = goals.filter(goal => Number(goal.target_value) > 0).slice(0, 8).map(goal => ({
    name: goal.title, progress: Math.round(Number(goal.progress_value || 0) / Number(goal.target_value) * 100),
  }));
  return <div className="overview-stack"><MetricGrid items={[
    { label: 'Goals', value: goals.length, note: `${achieved} achieved` },
    { label: 'In progress', value: goals.filter(goal => goal.status === 'IN_PROGRESS').length, note: 'Goals currently in progress' },
    { label: 'Reviews', value: reviews.length, note: 'Visible to your role' },
    { label: 'Average rating', value: average, note: ratedReviews.length ? `${ratedReviews.length} submitted or approved reviews, out of 5` : 'No submitted or approved ratings' },
  ]} /><div className="overview-chart-grid"><StatusChart title="Goals by status" description="Current state of visible goals" data={countStatuses(goals, ['OPEN', 'IN_PROGRESS', 'ACHIEVED', 'CLOSED'])} /><StatusChart title="Reviews by status" description="Current state of visible reviews" data={countStatuses(reviews, ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED'])} /></div>
    <Panel title="Goal progress" description="Progress against target for up to eight recent goals with a target">{progress.length ? <div className="overview-chart" role="img" aria-label={`Goal progress: ${progress.map(goal => `${goal.name} ${goal.progress}%`).join(', ')}`}><ResponsiveContainer width="100%" height="100%"><BarChart data={progress} layout="vertical" margin={{ top: 0, right: 20, bottom: 0, left: 8 }}><CartesianGrid stroke="var(--theme-border, #edf0f3)" horizontal={false} /><XAxis type="number" tickFormatter={value => `${value}%`} tickLine={false} axisLine={false} tick={{ fill: 'var(--theme-muted, #64748b)', fontSize: 12 }} /><YAxis type="category" dataKey="name" width={140} tickFormatter={name => name.length > 20 ? `${name.slice(0, 19)}…` : name} tickLine={false} axisLine={false} tick={{ fill: 'var(--theme-muted, #475569)', fontSize: 12 }} /><Tooltip formatter={value => [`${value}%`, 'Progress']} /><Bar dataKey="progress" fill="var(--theme-primary, #526a80)" maxBarSize={20} radius={[0, 3, 3, 0]} /></BarChart></ResponsiveContainer></div> : <p className="overview-empty">No goals with a target yet.</p>}</Panel>
  </div>;
}
