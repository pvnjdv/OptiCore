import React, { useEffect, useState } from 'react';
import { getAllPages } from '../../services/pagination';

export default function OptionSelect({ category, value, onChange, name, id, required = false, className = 'form-control' }) {
  const [options, setOptions] = useState([]);
  const [error, setError] = useState(false);
  useEffect(() => { getAllPages(`/form-options/?category=${category}`).then(items => { setOptions(items); setError(false); }).catch(() => setError(true)); }, [category]);
  const currentIncluded = options.some(option => option.name === value);
  return <><select name={name} id={id} value={value || ''} onChange={onChange} required={required} className={className}>
    <option value="">Select {category}</option>{value && !currentIncluded && <option value={value}>{value} (current)</option>}
    {options.map(option => <option key={option.id} value={option.name}>{option.name}</option>)}
  </select>{error ? <small role="alert">Could not load options.</small> : !options.length && <small>No {category} options configured. Contact an administrator.</small>}</>;
}
