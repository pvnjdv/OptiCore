import React from 'react';

export default function AgentConnections({ agents, focusId, onInspect }) {
  const focus = agents.find(agent => agent.id === focusId);
  const ring = agents.filter(agent => agent.id !== focusId);
  const radius = Math.max(135, ring.length * 25);
  const width = radius * 2 + 180;
  const height = radius * 2 + 100;
  const points = new Map(ring.map((agent, index) => {
    const angle = 2 * Math.PI * index / ring.length - Math.PI / 2;
    return [agent.id, [width / 2 + radius * Math.cos(angle), height / 2 + radius * Math.sin(angle)]];
  }));
  if (focus) points.set(focus.id, [width / 2, height / 2]);
  const edges = agents.flatMap(agent => agent.connections.filter(id => id > agent.id && points.has(id))
    .map(id => [agent.id, id]));

  if (!edges.length && agents.length <= 1) return <p>No agent connections recorded yet.</p>;

  return <div className="agent-graph-scroll" aria-label="Agent connection graph">
    <div className="agent-graph" style={{ width, height }}>
      {edges.map(([from, to]) => {
        const [left, top] = points.get(from);
        const [endX, endY] = points.get(to);
        return <span key={`${from}-${to}`} className="agent-graph-edge" aria-hidden="true"
          style={{ left, top, width: Math.hypot(endX - left, endY - top),
            transform: `rotate(${Math.atan2(endY - top, endX - left)}rad)` }} />;
      })}
      {agents.map(agent => {
        const [left, top] = points.get(agent.id);
        return <button key={agent.id} type="button"
          className={`agent-graph-node${agent.id === focusId ? ' current' : ''}`} style={{ left, top }}
          title={`${agent.agent_name} · ${agent.name}`} onClick={() => onInspect(agent.id)}>
          {agent.agent_name}
        </button>;
      })}
    </div>
  </div>;
}
