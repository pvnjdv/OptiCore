import React from 'react';

export default function ResponseStages({ stages = [], active = false }) {
  if (!stages.length) return null;
  return <ol className="assist-stages" aria-label="Response steps" aria-live={active ? 'polite' : 'off'}>
    {stages.map((stage, index) => (
      <li key={`${stage}-${index}`} className={active && index === stages.length - 1 ? 'active' : undefined}>
        {stage}{active && index === stages.length - 1 ? '…' : ''}
      </li>
    ))}
  </ol>;
}
