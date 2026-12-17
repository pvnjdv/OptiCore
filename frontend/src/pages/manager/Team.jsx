import { Link } from 'react-router-dom';
import React, { useEffect, useState } from 'react';
import { getAllPages } from '../../services/pagination';

export default function Team() {
  const [team, setTeam] = useState([]);
  const [error, setError] = useState('');
  const load = async () => { try { setTeam(await getAllPages('/employees/subordinates/')); setError(''); } catch { setError('Could not load your team.'); } };
  useEffect(() => { load(); }, []);
  return <div><div className="page-header"><h1 className="page-title">My team</h1><button className="btn btn-secondary" onClick={load}>Refresh</button></div>
    <div className="page-content">{error ? <p role="alert">{error}</p> : !team.length ? <p>No active team members.</p> : <div className="department-grid">{team.map(person => <article className="department-tile" key={person.id}><h2><Link className="text-indigo-700 underline" to={`/manager/employees/${person.id}`}>{person.user_details?.full_name}</Link></h2><p>{person.position}</p><small>{person.department_name || 'No department'} · {person.user_details?.email}</small></article>)}</div>}</div>
  </div>;
}
