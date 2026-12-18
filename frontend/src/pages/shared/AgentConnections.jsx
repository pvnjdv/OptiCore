import React, { useEffect, useRef, useState } from 'react';
import { MinusIcon, PlusIcon, ViewfinderCircleIcon } from '@heroicons/react/24/outline';

const styles = { chat: 'Chat', consultation: 'Agent consultation', live: 'Live exchange' };

export default function AgentConnections({ agents, focusId, onInspect, overview = false }) {
  const viewport = useRef(null);
  const [bounds, setBounds] = useState({ width: 640, height: 440 });
  const [zoom, setZoom] = useState(1);
  const hasGraph = agents.length > 1;
  useEffect(() => {
    const area = viewport.current;
    if (!area) return;
    const resize = new ResizeObserver(([entry]) => setBounds({
      width: entry.contentRect.width, height: entry.contentRect.height,
    }));
    resize.observe(area);
    return () => resize.disconnect();
  }, [hasGraph]);
  const focus = agents.find(agent => agent.id === focusId);
  const ring = agents.filter(agent => agent.id !== focusId);
  const radius = Math.max(overview ? 200 : 135, ring.length * (overview ? 10 : 20));
  const width = radius * 2 + 180;
  const height = radius * 2 + 100;
  const points = new Map(ring.map((agent, index) => {
    const angle = 2 * Math.PI * index / ring.length - Math.PI / 2;
    return [agent.id, [width / 2 + radius * Math.cos(angle), height / 2 + radius * Math.sin(angle)]];
  }));
  if (focus) points.set(focus.id, [width / 2, height / 2]);
  const edges = agents.flatMap(agent => agent.connections.filter(id => id > agent.id && points.has(id))
    .map(id => ({ from: agent.id, to: id, kinds: agent.connection_kinds?.[id] || ['chat'] })));

  if (!hasGraph) return <p className="playground-empty">No agent connections recorded yet.</p>;

  const fit = Math.min(bounds.width / width, bounds.height / height, 1);
  const scale = fit * zoom;
  const compact = agents.length > 15;
  return <>
    <div className="agent-graph-toolbar">
    <ul className="agent-graph-legend" aria-label="Connection types">
      {Object.entries(styles).map(([id, label]) => <li key={id}>
        <span className={`agent-graph-key ${id}`} aria-hidden="true" />{label}
      </li>)}
    </ul>
    <div className="agent-graph-controls" aria-label="Graph zoom">
      <button type="button" disabled={zoom <= 1} onClick={() => setZoom(value => Math.max(1, value - .35))} aria-label="Zoom out"><MinusIcon /></button>
      <button type="button" onClick={() => setZoom(1)} aria-label="Fit graph"><ViewfinderCircleIcon /></button>
      <button type="button" disabled={zoom >= 3} onClick={() => setZoom(value => Math.min(3, value + .35))} aria-label="Zoom in"><PlusIcon /></button>
    </div>
    </div>
    <div ref={viewport} className={`agent-graph-scroll${overview ? ' overview' : ''}`} aria-label="Agent connection graph">
      <div className="agent-graph-stage" style={{ width: width * scale, height: height * scale }}>
      <div className="agent-graph" style={{ width, height, transform: `scale(${scale})` }}>
        {edges.flatMap(({ from, to, kinds }) => {
          const [left, top] = points.get(from);
          const [endX, endY] = points.get(to);
          const angle = Math.atan2(endY - top, endX - left);
          return kinds.map((kind, index) => {
            const shift = (index - (kinds.length - 1) / 2) * 5;
            return <span key={`${from}-${to}-${kind}`} className={`agent-graph-edge ${kind}`} aria-hidden="true"
              style={{ left: left - Math.sin(angle) * shift, top: top + Math.cos(angle) * shift,
                width: Math.hypot(endX - left, endY - top), transform: `rotate(${angle}rad)` }} />;
          });
        })}
        {agents.map(agent => {
          const [left, top] = points.get(agent.id);
          return <button key={agent.id} type="button"
            className={`agent-graph-node${agent.id === focusId ? ' current' : ''}${compact && agent.id !== focusId ? ' compact' : ''}`} style={{ left, top }}
            title={`${agent.agent_name} · ${agent.name}`} aria-label={agent.agent_name} onClick={() => onInspect(agent.id)}>
            {compact && agent.id !== focusId ? agent.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase() : agent.agent_name}
          </button>;
        })}
      </div>
      </div>
    </div>
  </>;
}
