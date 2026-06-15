import React, { useMemo, useRef, useState, useCallback, useEffect } from 'react';
import type { Network, InfraNode } from '../types';

// ─── Layout constants ────────────────────────────────────────────────────────
const LEFT_LABEL_W = 190;   // width of left label area (network name + purpose)
const RIGHT_LABEL_W = 24;   // small right margin only
const NODE_BOX_W = 100;     // width of each server box at the top
const NODE_BOX_H = 80;      // height of the server box (taller to show network stripes)
const NODE_BOX_RADIUS = 8;
const COL_GAP = 32;         // horizontal gap between nodes in the same group
const GROUP_GAP = 60;       // extra gap between different role groups
const TOP_MARGIN = 28;      // space above the server boxes
const NET_ROW_H = 64;       // vertical spacing between bus lines
const BOTTOM_MARGIN = 40;

// Width of each colored stripe inside the node box
const STRIPE_W = 6;
const STRIPE_GAP = 3;
const STRIPE_TOP_INSET = 14; // how far from top of box the stripes start (below label)

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Return ordered unique roles preserving their first appearance order */
function getRoles(nodes: InfraNode[]): string[] {
  const seen = new Set<string>();
  const roles: string[] = [];
  for (const n of nodes) {
    if (!seen.has(n.role)) { seen.add(n.role); roles.push(n.role); }
  }
  return roles;
}

interface ColumnLayout {
  nodeId: string;
  cx: number;   // center x of the node column
}

interface GroupLayout {
  role: string;
  startX: number;
  endX: number;
  midX: number;
  columns: ColumnLayout[];
}

/**
 * Compute x-positions for every node and their role groups.
 * Groups are separated by GROUP_GAP, nodes within a group by COL_GAP.
 */
function buildLayout(nodes: InfraNode[], roles: string[]): { groups: GroupLayout[]; totalContentW: number } {
  const groups: GroupLayout[] = [];
  let cursor = LEFT_LABEL_W + 24; // start after left label area

  for (const role of roles) {
    const roleNodes = nodes.filter(n => n.role === role);
    const startX = cursor;
    const columns: ColumnLayout[] = roleNodes.map((n, i) => ({
      nodeId: n.id,
      cx: startX + NODE_BOX_W / 2 + i * (NODE_BOX_W + COL_GAP),
    }));
    const endX = startX + roleNodes.length * NODE_BOX_W + (roleNodes.length - 1) * COL_GAP;
    groups.push({ role, startX, endX, midX: (startX + endX) / 2, columns });
    cursor = endX + GROUP_GAP;
  }

  const totalContentW = cursor - GROUP_GAP + RIGHT_LABEL_W + 24;
  return { groups, totalContentW };
}

// ─── Sub-components ──────────────────────────────────────────────────────────

interface ServerBoxProps {
  cx: number;
  label: string;
  connectedNetworks: Network[]; // ordered list of networks this node connects to
  boxTopY: number;
}

function ServerBox({ cx, label, connectedNetworks, boxTopY }: ServerBoxProps) {
  const x = cx - NODE_BOX_W / 2;
  const y = boxTopY;
  const display = label.length > 11 ? label.slice(0, 10) + '…' : label;

  // Center the stripe cluster horizontally inside the box
  const totalStripesW = connectedNetworks.length * STRIPE_W + Math.max(0, connectedNetworks.length - 1) * STRIPE_GAP;
  const stripesStartX = cx - totalStripesW / 2;
  const stripeTopY = y + STRIPE_TOP_INSET;
  const stripeH = NODE_BOX_H - STRIPE_TOP_INSET; // stripes run to bottom of box

  return (
    <g>
      {/* shadow */}
      <rect x={x + 2} y={y + 2} width={NODE_BOX_W} height={NODE_BOX_H} rx={NODE_BOX_RADIUS} fill="rgba(0,0,0,0.4)" />
      {/* box body */}
      <rect x={x} y={y} width={NODE_BOX_W} height={NODE_BOX_H} rx={NODE_BOX_RADIUS}
        fill="#1e293b" stroke="#334155" strokeWidth={1.5} />

      {/* node label */}
      <text x={cx} y={y + 11} textAnchor="middle" fontSize={10} fontWeight={700} fill="#e2e8f0"
        fontFamily="Inter, system-ui, sans-serif" dominantBaseline="middle">
        {display}
      </text>

      {/* colored network stripes — one per connected network */}
      {connectedNetworks.map((net, i) => {
        const sx = stripesStartX + i * (STRIPE_W + STRIPE_GAP);
        return (
          <rect
            key={net.id}
            x={sx}
            y={stripeTopY}
            width={STRIPE_W}
            height={stripeH}
            fill={net.color}
            rx={2}
          />
        );
      })}
    </g>
  );
}

function BusLine({
  network,
  y,
  connectedCxs,
  busStartX,
  busEndX,
  dropStartY,  // top of server boxes — line runs from here through box and down to bus
}: {
  network: Network;
  y: number;
  connectedCxs: number[];
  busStartX: number;
  busEndX: number;
  dropStartY: number;
}) {
  const color = network.color;
  const sorted = [...connectedCxs].sort((a, b) => a - b);

  return (
    <g>
      {/* Horizontal bus line */}
      <line x1={busStartX} y1={y} x2={busEndX} y2={y} stroke={color} strokeWidth={2} />

      {sorted.map(cx => (
        <g key={cx}>
          {/* Vertical drop from top of box down to bus line */}
          <line x1={cx} y1={dropStartY} x2={cx} y2={y} stroke={color} strokeWidth={1.5} />
          {/* Intersection dot on the bus line */}
          <circle cx={cx} cy={y} r={4} fill={color} />
        </g>
      ))}
    </g>
  );
}

// ─── Main component ──────────────────────────────────────────────────────────

interface DiagramCanvasProps {
  networks: Network[];
  infraNodes: InfraNode[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  infraEdges?: any[];
  exportRef?: React.MutableRefObject<HTMLDivElement | null>;
}

export function DiagramCanvas({ networks, infraNodes, exportRef }: DiagramCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragging = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);

  const enabledNetworks = useMemo(() => networks.filter(n => n.enabled), [networks]);

  const roles = useMemo(() => getRoles(infraNodes), [infraNodes]);
  const { groups, totalContentW } = useMemo(() => buildLayout(infraNodes, roles), [infraNodes, roles]);

  // Map nodeId -> cx (center x of the node column)
  const nodeCxMap = useMemo(() => {
    const m: Record<string, number> = {};
    groups.forEach(g => g.columns.forEach(c => { m[c.nodeId] = c.cx; }));
    return m;
  }, [groups]);

  // Vertical positions
  const boxTopY = TOP_MARGIN;
  const boxBottomY = boxTopY + NODE_BOX_H;
  const firstBusY = boxBottomY + NET_ROW_H;
  const totalH = firstBusY + enabledNetworks.length * NET_ROW_H + BOTTOM_MARGIN;

  // Bus x span
  const busStartX = LEFT_LABEL_W + 8;
  const busEndX = totalContentW - RIGHT_LABEL_W - 8;

  const svgW = Math.max(totalContentW, 600);
  const svgH = totalH;

  // ── For each node, compute the x-position of each network's stripe
  // stripe cluster is centered at node cx; stripes are ordered by enabledNetworks order
  const nodeStripeXMap = useMemo(() => {
    // Returns: { nodeId -> { networkId -> stripeX } }
    const result: Record<string, Record<string, number>> = {};
    infraNodes.forEach(node => {
      const cx = nodeCxMap[node.id];
      if (cx == null) return;
      // Only consider networks that are both connected to this node AND enabled
      const connectedEnabled = enabledNetworks.filter(n => node.networks.includes(n.id));
      const totalW = connectedEnabled.length * STRIPE_W + Math.max(0, connectedEnabled.length - 1) * STRIPE_GAP;
      const startX = cx - totalW / 2 + STRIPE_W / 2; // center of first stripe
      result[node.id] = {};
      connectedEnabled.forEach((net, i) => {
        result[node.id][net.id] = startX + i * (STRIPE_W + STRIPE_GAP);
      });
    });
    return result;
  }, [infraNodes, nodeCxMap, enabledNetworks]);

  // ── Expose headless helpers for Playwright export ────────────────────────
  useEffect(() => {
    const win = window as unknown as Record<string, unknown>;
    win.__setPanZoom = (x: number, y: number, z: number) => {
      setPan({ x, y });
      setZoom(z);
    };
    win.__fitDiagram = () => {
      if (!exportRef?.current) return;
      const container = exportRef.current;
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      const scale = Math.min(cw / svgW, ch / svgH, 1); // never upscale
      const px = (cw - svgW * scale) / 2;
      const py = (ch - svgH * scale) / 2;
      setPan({ x: px, y: py });
      setZoom(scale);
    };
  });

  // ── Pan/zoom handlers ────────────────────────────────────────────────────
  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    setZoom(z => Math.min(3, Math.max(0.3, z - e.deltaY * 0.001)));
  }, []);

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return;
    dragging.current = { startX: e.clientX, startY: e.clientY, panX: pan.x, panY: pan.y };
  }, [pan]);

  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (!dragging.current) return;
    setPan({
      x: dragging.current.panX + (e.clientX - dragging.current.startX),
      y: dragging.current.panY + (e.clientY - dragging.current.startY),
    });
  }, []);

  const onMouseUp = useCallback(() => { dragging.current = null; }, []);

  return (
    <div
      ref={exportRef}
      style={{ width: '100%', height: '100%', background: '#0f172a', overflow: 'hidden', cursor: 'grab', userSelect: 'none' }}
      onWheel={onWheel}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseUp}
    >
      {/* zoom controls */}
      <div style={{ position: 'absolute', bottom: 24, right: 24, zIndex: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {([['＋', 0.15], ['－', -0.15], ['⟳', 'reset']] as const).map(([label, delta]) => (
          <button
            key={String(label)}
            onClick={() => {
              if (delta === 'reset') { setZoom(1); setPan({ x: 0, y: 0 }); }
              else setZoom(z => Math.min(3, Math.max(0.3, z + delta)));
            }}
            style={{
              width: 32, height: 32, borderRadius: 6, border: '1px solid #334155',
              background: '#1e293b', color: '#94a3b8', fontSize: 16, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <svg ref={svgRef} width="100%" height="100%" style={{ display: 'block' }}>
        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* ── Background ── */}
          <rect x={0} y={0} width={svgW} height={svgH} fill="#0f172a" />

          {/* ── Role group labels + band ── */}
          {groups.map(g => (
            <g key={g.role}>
              <text
                x={g.midX} y={boxTopY - 8}
                textAnchor="middle" fontSize={11} fontWeight={700} fill="#64748b"
                fontFamily="Inter, system-ui, sans-serif" letterSpacing={1}
              >
                {g.role.toUpperCase()}
              </text>
              <rect
                x={g.startX - COL_GAP / 2} y={boxTopY}
                width={g.endX - g.startX + COL_GAP} height={NODE_BOX_H}
                rx={10} fill="#ffffff06" stroke="#1e293b" strokeWidth={1}
              />
            </g>
          ))}

          {/* ── Server boxes (drawn before bus lines so lines render on top) ── */}
          {infraNodes.map(node => {
            const cx = nodeCxMap[node.id];
            if (cx == null) return null;
            const connectedEnabled = enabledNetworks.filter(n => node.networks.includes(n.id));
            return (
              <ServerBox
                key={node.id}
                cx={cx}
                label={node.label}
                connectedNetworks={connectedEnabled}
                boxTopY={boxTopY}
              />
            );
          })}

          {/* ── Network bus rows ── */}
          {enabledNetworks.map((net, i) => {
            const busY = firstBusY + i * NET_ROW_H;

            // Collect the stripe x-position for each node connected to this network
            const dropXs = infraNodes
              .filter(n => n.networks.includes(net.id) && nodeCxMap[n.id] != null)
              .map(n => nodeStripeXMap[n.id]?.[net.id])
              .filter((x): x is number => x != null);

            return (
              <g key={net.id}>
                {/* alternating row tint */}
                <rect x={0} y={busY - NET_ROW_H / 2} width={svgW} height={NET_ROW_H}
                  fill={i % 2 === 0 ? '#ffffff03' : 'transparent'} />

                {/* Bus line + per-stripe vertical drops */}
                <BusLine
                  network={net}
                  y={busY}
                  connectedCxs={dropXs}
                  busStartX={busStartX}
                  busEndX={busEndX}
                  dropStartY={boxTopY + STRIPE_TOP_INSET}
                />

                {/* ── Left label block ─────────────────────────────────
                     name     (bold, network color)
                     purpose  (muted)
                     cidr     (monospace, dimmed color)
                     vlan / mtu (monospace, slate)
                     routeable / no gw (slate / dim)
                ───────────────────────────────────────────────────── */}
                <text x={LEFT_LABEL_W - 12} y={busY - 24}
                  textAnchor="end" fontSize={12} fontWeight={700} fill={net.color}
                  fontFamily="Inter, system-ui, sans-serif">
                  {net.name}
                </text>

                <text x={LEFT_LABEL_W - 12} y={busY - 12}
                  textAnchor="end" fontSize={10} fill="#64748b"
                  fontFamily="Inter, system-ui, sans-serif">
                  {net.purpose || '—'}
                </text>

                <text x={LEFT_LABEL_W - 12} y={busY}
                  textAnchor="end" fontSize={9} fill={net.color + 'bb'}
                  fontFamily="'JetBrains Mono', 'Fira Code', monospace">
                  {net.cidr}
                </text>

                <text x={LEFT_LABEL_W - 12} y={busY + 11}
                  textAnchor="end" fontSize={9} fill="#475569"
                  fontFamily="'JetBrains Mono', 'Fira Code', monospace">
                  {net.vlanId != null ? `vlan ${net.vlanId}` : 'untagged'}{'  '}mtu {net.mtu}
                </text>

                <text x={LEFT_LABEL_W - 12} y={busY + 22}
                  textAnchor="end" fontSize={9} fontWeight={500}
                  fill={net.routeable ? '#94a3b8' : '#475569'}
                  fontFamily="Inter, system-ui, sans-serif">
                  {net.routeable ? 'routeable' : 'no gw'}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
