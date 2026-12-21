import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Network } from 'vis-network';
import { Transaction } from '../../data/schema';
import { EgoNetworkResult, EgoNode } from '../../graph/graphEngine';
import { Maximize2, Pause, Play } from 'lucide-react';

interface AccountForceGraphProps {
  egoGraph: EgoNetworkResult;
  highlightedIds: Set<string>;
  theme: 'dark' | 'light';
  onSelectEntity?: (
    entity: { type: 'node'; node: EgoNode } | { type: 'edge'; txn: Transaction } | null
  ) => void;
}

export const AccountForceGraph: React.FC<AccountForceGraphProps> = ({
  egoGraph,
  highlightedIds,
  theme,
  onSelectEntity,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const networkRef = useRef<Network | null>(null);
  const [physicsEnabled, setPhysicsEnabled] = useState(true);

  const nodeMap = useMemo(
    () => new Map(egoGraph.nodes.map((n) => [n.account_id, n])),
    [egoGraph.nodes]
  );
  const edgeMap = useMemo(
    () => new Map(egoGraph.edges.map((e) => [e.txn_id, e])),
    [egoGraph.edges]
  );

  useEffect(() => {
    if (!containerRef.current) return;

    const isDark = theme === 'dark';
    const textColor = isDark ? '#e2e8f0' : '#0f172a';
    const subEdgeColor = isDark ? '#475569' : '#94a3b8';

    const visNodes = egoGraph.nodes.map((n) => {
      const isFocal = n.account_id === egoGraph.focal_account_id;
      const isCited = highlightedIds.has(n.account_id);

      let bg = isDark ? '#1e293b' : '#f1f5f9';
      let border = isDark ? '#64748b' : '#94a3b8';

      if (isFocal) {
        bg = '#2563eb';
        border = '#93c5fd';
      } else if (n.suspicious_flag) {
        bg = '#dc2626';
        border = '#fca5a5';
      } else if (n.kyc_risk === 'high') {
        bg = '#d97706';
        border = '#fcd34d';
      }

      if (isCited && !isFocal) {
        border = '#10b981';
      }

      return {
        id: n.account_id,
        label: `${n.account_id}\n(${n.country} · ${n.segment})`,
        size: isFocal ? 26 : isCited ? 21 : 17,
        borderWidth: isCited || isFocal ? 3 : 1.5,
        color: {
          background: bg,
          border,
          highlight: {
            background: bg,
            border: '#38bdf8',
          },
        },
        font: {
          color: textColor,
          size: 11,
          face: 'IBM Plex Mono, monospace',
        },
      };
    });

    const visEdges = egoGraph.edges.map((e) => {
      const isCited = highlightedIds.has(e.txn_id);
      const isLaunderingSignal =
        e.channel === 'swift' ||
        (e.channel === 'cash_deposit' && e.amount >= 8000 && e.amount < 10000);

      let color = subEdgeColor;
      if (isCited) {
        color = '#10b981';
      } else if (isLaunderingSignal) {
        color = '#f59e0b';
      }

      return {
        id: e.txn_id,
        from: e.from_acct,
        to: e.to_acct,
        label: `$${Math.round(e.amount).toLocaleString()}`,
        arrows: 'to',
        width: isCited ? 3 : 1.4,
        color: {
          color,
          highlight: '#38bdf8',
        },
        font: {
          color: isDark ? '#cbd5e1' : '#334155',
          size: 10,
          face: 'IBM Plex Mono, monospace',
          strokeWidth: isDark ? 2 : 3,
          strokeColor: isDark ? '#0f172a' : '#ffffff',
        },
        smooth: {
          enabled: true,
          type: 'curvedCW',
          roundness: 0.14,
        },
      };
    });

    const net = new Network(
      containerRef.current,
      { nodes: visNodes, edges: visEdges },
      {
        autoResize: true,
        physics: {
          enabled: physicsEnabled,
          solver: 'forceAtlas2Based',
          forceAtlas2Based: {
            gravitationalConstant: -55,
            centralGravity: 0.012,
            springLength: 135,
            springConstant: 0.07,
          },
          stabilization: { iterations: 120 },
        },
        interaction: {
          hover: true,
          tooltipDelay: 120,
          zoomView: true,
          dragView: true,
        },
      }
    );

    net.on('click', (params) => {
      if (params.nodes && params.nodes.length > 0) {
        const nid = String(params.nodes[0]);
        const found = nodeMap.get(nid);
        if (found) onSelectEntity?.({ type: 'node', node: found });
      } else if (params.edges && params.edges.length > 0) {
        const eid = String(params.edges[0]);
        const found = edgeMap.get(eid);
        if (found) onSelectEntity?.({ type: 'edge', txn: found });
      } else {
        onSelectEntity?.(null);
      }
    });

    networkRef.current = net;
    return () => {
      net.destroy();
      networkRef.current = null;
    };
  }, [egoGraph, highlightedIds, theme, physicsEnabled, nodeMap, edgeMap, onSelectEntity]);

  const handleFit = () => {
    networkRef.current?.fit({ animation: { duration: 200, easingFunction: 'easeInOutQuad' } });
  };

  return (
    <div className="relative w-full h-[460px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
      <div ref={containerRef} className="w-full h-full" />

      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-4 px-3 py-1.5 bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-md text-xs text-slate-600 dark:text-slate-300 pointer-events-none">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-sm bg-blue-600" />
          Focal Account
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-sm bg-red-600" />
          Conduit / Structuring Signal
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-sm bg-emerald-500" />
          Cited Evidence Path
        </span>
      </div>

      <div className="absolute top-3 right-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setPhysicsEnabled((p) => !p)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          {physicsEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {physicsEnabled ? 'Freeze Layout' : 'Resume Layout'}
        </button>
        <button
          type="button"
          onClick={handleFit}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          Fit View
        </button>
      </div>
    </div>
  );
};
