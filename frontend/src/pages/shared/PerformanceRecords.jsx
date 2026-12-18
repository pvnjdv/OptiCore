import React from 'react';

const published = new Set(['SUBMITTED', 'APPROVED']);
const done = new Set(['COMPLETED', 'CANCELLED']);
export const displayStatus = value => (value || '').toLowerCase().replaceAll('_', ' ');
export const employeeName = person => person.user_details?.full_name || person.employee_id;

function indexBy(records, field) {
  const index = new Map();
  for (const item of records) {
    const key = item[field];
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(item);
  }
  return index;
}

export function buildRows(employees, reviews, tasks) {
  const reviewsByUser = indexBy(reviews, 'employee');
  const tasksByPerson = indexBy(tasks, 'assigned_to');
  const localDate = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const date = Object.fromEntries(localDate.map(part => [part.type, part.value]));
  const today = `${date.year}-${date.month}-${date.day}`;

  return employees.map(person => {
    const personReviews = [...(reviewsByUser.get(person.user) || [])]
      .sort((a, b) => b.period_end.localeCompare(a.period_end) || b.id - a.id);
    const rated = personReviews.filter(review => published.has(review.status)
      && review.overall_rating != null && Number.isFinite(Number(review.overall_rating)));
    const assigned = (tasksByPerson.get(person.id) || []).filter(task => task.status !== 'CANCELLED');
    const overdue = assigned.filter(task => task.due_date && task.due_date < today && !done.has(task.status));
    const completed = assigned.filter(task => task.status === 'COMPLETED');
    return {
      person, reviews: personReviews, latest: rated[0], rated,
      completed, overdue, assigned,
      open: assigned.filter(task => !done.has(task.status)),
    };
  });
}

export function ReviewPanel({ row }) {
  return <>
    <div className="employee-performance-section-heading">
      <h3>Rating history</h3><span>Submitted and approved reviews</span>
    </div>
    {row.rated.length ? <ol className="employee-rating-history">
      {row.rated.slice(0, 8).map(review => <li key={review.id}>
        <span>{review.period_end} <small>{displayStatus(review.review_type)}</small></span>
        <meter min="0" max="5" value={Number(review.overall_rating)}
          aria-label={`Rating for the period ending ${review.period_end}`} />
        <strong>{Number(review.overall_rating).toFixed(1)} / 5</strong>
      </li>)}
    </ol> : <p className="employee-performance-empty">No submitted or approved ratings yet.</p>}
    <h3 className="employee-performance-section-heading">Review records</h3>
    {row.reviews.length ? <div className="employee-performance-records">
      {row.reviews.map(review => <article key={review.id}>
        <div><strong>{displayStatus(review.review_type)} review</strong>
          <span className="employee-status">{displayStatus(review.status)}</span></div>
        <small>{review.period_start} to {review.period_end}{review.reviewer_name && ` · ${review.reviewer_name}`}</small>
        {review.summary && <p>{review.summary}</p>}
      </article>)}
    </div> : <p className="employee-performance-empty">No reviews on file.</p>}
  </>;
}

export function WorkPanel({ row }) {
  const overdueIds = new Set(row.overdue.map(task => task.id));
  return <>
    <dl className="employee-performance-stats compact">
      <div><dt>Completed</dt><dd>{row.completed.length}</dd></div>
      <div><dt>Open</dt><dd>{row.open.length}</dd></div>
      <div><dt>Overdue</dt><dd>{row.overdue.length}</dd></div>
    </dl>
    <h3 className="employee-performance-section-heading">Assigned work</h3>
    {row.assigned.length ? <div className="employee-performance-records">
      {[...row.overdue, ...row.open.filter(task => !overdueIds.has(task.id)), ...row.completed].map(task => <article key={task.id}>
        <div><strong>{task.title}</strong><span className="employee-status">{overdueIds.has(task.id) ? 'Overdue' : displayStatus(task.status)}</span></div>
        {task.due_date && <small>Due {task.due_date}</small>}
      </article>)}
    </div> : <p className="employee-performance-empty">No assigned work recorded.</p>}
  </>;
}
