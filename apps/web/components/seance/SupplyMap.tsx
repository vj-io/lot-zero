'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Controls,
  getBezierPath,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import { groupView, STORE_ROW_H, type DisplayEdge, type DisplayGraph, type DisplayNode } from '@/lib/ui/graph';
import { TIER_MS } from '@/lib/ui/hooks';
import { locationPounds, outExceedsIn } from '@/lib/ui/format';
import { edgeChips, FORMAT_LABEL, type EdgeTag } from '../Marks';

// The Haunted Map (UI-R2): @xyflow/react with a fixed tiered layout. Nodes are buttons (one tab stop
// each); edges are focusable and reveal their source tags on hover and focus (UI-R2.5). The spread:
// every element's resting style is its final state; while the spread plays, a marked element stays
// hidden until the step counter reaches its tier, then draws (edges at once, nodes 200 ms later).

export interface MapContextValue {
  selectedId: string | null;
  /** true while the spread plays; `step` k reveals every element ranked below k */
  animating: boolean;
  step: number;
  onSelect: (id: string) => void;
  onToggleGroup: (groupId: string) => void;
  /** tags from this browser's session events, per network edge id */
  edgeTags: ReadonlyMap<string, EdgeTag[]>;
  /** "New · X12" labels for edges and nodes touched by session rows added since the last visit */
  newEdges: ReadonlyMap<string, string[]>;
  newNodes: ReadonlyMap<string, string[]>;
}

/** Labels shown as a badge on each displayed node: its own new records and new shipments into it. */
const BadgeCtx = createContext<ReadonlyMap<string, string[]>>(new Map());

const MapCtx = createContext<MapContextValue | null>(null);

// Touch targets (WCAG 2.5.5): the map is drawn zoomed out to fit its panel (≈0.75× at 1280), so the store-group
// toggle and the edge hit stroke are sized in node units by the fit zoom to render at least 44 CSS px. Clamped so
// the toggle never outgrows its layout slot (GROUP_ROW_H); below ≈0.6× (phones) the table twin and the zoom
// buttons are the full-size route.
const TARGET_PX = 44;
const TOGGLE_MAX_H = 74;
const STORE_BUTTON_MAX_H = 76;
const EDGE_HIT_MIN = 14;
const EDGE_HIT_MAX = 72;
/** Node-unit size that renders as `TARGET_PX` at `zoom`, within [min, max]. */
const atZoom = (zoom: number, min: number, max: number) => Math.ceil(Math.min(max, Math.max(min, TARGET_PX / (zoom > 0 ? zoom : 1))));
/** The zoom the last fit settled on; user zooming does not change it. */
const FitZoomCtx = createContext(1);
function useMapCtx(): MapContextValue {
  const v = useContext(MapCtx);
  if (!v) throw new Error('SupplyMap context missing');
  return v;
}

/** Class for a marked element during the spread: hidden until its tier's step, then drawn. */
function spreadClass(ctx: Pick<MapContextValue, 'animating' | 'step'>, rank: number, reveal: 'spread-draw' | 'spread-ring' | 'spread-cut'): string {
  if (!ctx.animating || rank < 0) return '';
  return ctx.step > rank ? reveal : 'spread-wait';
}
const NODE_DELAY = { ['--spread-delay' as string]: `${TIER_MS / 2}ms` };

type LocationNodeT = Node<{ d: DisplayNode }, 'location'>;
type GroupNodeT = Node<{ d: DisplayNode }, 'storeGroup'>;
type FlowEdgeT = Edge<{ d: DisplayEdge }, 'flow'>;

const TYPE_LABEL: Record<string, string> = { farm: 'Farm', cooler: 'Cooler', packer: 'Packer', processor: 'Processor', dc: 'DC', store: 'Store' };

function StateOutline({ d }: { d: DisplayNode }) {
  const ctx = useMapCtx();
  if (d.state === 'neutral') return null;
  // Patient Zero (the root lot's own location) gets the heavier 2.5 px ring (VR-R13.3)
  const zero = d.state === 'affected' && d.node?.side === 'root';
  const w = zero ? 2.5 : 1.5;
  const size = { ...NODE_DELAY, width: `calc(100% - ${w}px)`, height: `calc(100% - ${w}px)` };
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
      {d.state === 'affected' && <rect className={`node-ring ${zero ? 'node-ring-zero' : ''} ${spreadClass(ctx, d.rank, 'spread-ring')}`} x={w / 2} y={w / 2} rx="6" style={size} pathLength={1} />}
      {d.state === 'source' && <rect className={`node-outline-source ${spreadClass(ctx, d.rank, 'spread-cut')}`} x="0.75" y="0.75" rx="6" style={{ ...NODE_DELAY, width: 'calc(100% - 1.5px)', height: 'calc(100% - 1.5px)' }} />}
    </svg>
  );
}

function StatusLine({ d }: { d: DisplayNode }) {
  const ctx = useMapCtx();
  if (d.state === 'neutral') return d.kind === 'location' ? <span className="text-[13px] text-muted">Not reached</span> : null;
  return (
    <span className={`inline-flex items-center gap-1 text-[13px] ${d.state === 'affected' ? 'mark-affected' : 'mark-source'} ${spreadClass(ctx, d.rank, 'spread-cut')}`} style={NODE_DELAY}>
      <svg aria-hidden="true" width="11" height="11" viewBox="0 0 12 12">
        {d.state === 'affected' ? (
          <>
            <circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="6" cy="6" r="2" fill="currentColor" />
          </>
        ) : (
          <circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.5 2" />
        )}
      </svg>
      {d.state === 'affected' ? 'Affected' : 'Source candidate'}
    </span>
  );
}

function LocationNode({ data }: NodeProps<LocationNodeT>) {
  const ctx = useMapCtx();
  const { selectedId, onSelect } = ctx;
  const badges = useContext(BadgeCtx);
  // a store row renders at least 44 px at the fit zoom (UI-R2), within its layout slot (STORE_ROW_H)
  const storeH = atZoom(useContext(FitZoomCtx), TARGET_PX, STORE_BUTTON_MAX_H);
  const d = data.d;
  const n = d.node;
  if (!n) return null;
  const isStore = n.type === 'store';
  const fresh = badges.get(n.id);
  const selected = selectedId === n.id;
  return (
    <div className="node-card relative w-[186px]" data-selected={selected}>
      <StateOutline d={d} />
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <Handle type="source" position={Position.Right} isConnectable={false} />
      <button
        type="button"
        className={`nodrag block w-full text-left ${isStore ? 'px-3 py-1.5' : 'min-h-[88px] px-3 py-2'}`}
        style={isStore ? { minHeight: storeH } : undefined}
        aria-pressed={selected}
        onClick={() => onSelect(n.id)}
      >
        {!isStore && <span className="block text-[13px] text-muted">{TYPE_LABEL[n.type]}{n.city ? ` · ${n.city}` : ''}</span>}
        <span className="block text-[14px] font-bold leading-snug">{n.name}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2">
          <StatusLine d={d} />
          {d.state !== 'neutral' && !isStore && n.quantityLb > 0 && (
            <span className={`mono text-[13px] text-muted ${spreadClass(ctx, d.rank, 'spread-cut')}`} style={NODE_DELAY}>
              {n.type === 'dc' ? `${locationPounds(n)} received here` : locationPounds(n)}
            </span>
          )}
        </span>
        {d.state !== 'neutral' && !isStore && outExceedsIn(n) && (
          <span className={`block text-[13px] text-muted ${spreadClass(ctx, d.rank, 'spread-cut')}`} style={NODE_DELAY}>
            Kits include other ingredients
          </span>
        )}
      </button>
      {fresh && (
        <span className="tag tag-new absolute -top-3 right-2">New · {fresh.join('/')}</span>
      )}
    </div>
  );
}

function StoreGroupNode({ data }: NodeProps<GroupNodeT>) {
  const { selectedId, onSelect, onToggleGroup } = useMapCtx();
  const toggleH = atZoom(useContext(FitZoomCtx), TARGET_PX, TOGGLE_MAX_H);
  const fresh = useContext(BadgeCtx).get(data.d.id);
  const d = data.d;
  const g = d.group;
  if (!g) return null;
  const selected = selectedId === d.id;
  return (
    <div className="node-card relative w-[186px]" data-selected={selected}>
      <StateOutline d={d} />
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <button type="button" className="nodrag block w-full px-3 pb-1 pt-2 text-left" aria-pressed={selected} onClick={() => onSelect(d.id)}>
        <span className="block text-[13px] text-muted">Stores · {g.dcName}</span>
        <span className="block text-[14px] font-bold">
          <span className="mono">{g.affected}</span> affected <span className="font-normal text-muted">/ {g.total}</span>
        </span>
        <span className="mt-0.5 block">
          <StatusLine d={d} />
        </span>
      </button>
      <button
        type="button"
        className="nodrag btn-quiet flex w-full items-center px-3 text-left text-sm"
        style={{ minHeight: toggleH }}
        data-testid="store-group-toggle"
        aria-expanded={g.expanded}
        onClick={() => onToggleGroup(d.id)}
      >
        {g.expanded ? 'Collapse stores' : `Show ${g.total} stores`}
      </button>
      {fresh && <span className="tag tag-new absolute -top-3 right-2">New · {fresh.join('/')}</span>}
    </div>
  );
}

function FlowEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps<FlowEdgeT>) {
  const ctx = useMapCtx();
  const { edgeTags } = ctx;
  const hitW = atZoom(useContext(FitZoomCtx), EDGE_HIT_MIN, EDGE_HIT_MAX);
  const [path] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  if (!data) return null;
  const d = data.d;
  const { uncertain } = edgeChips(d.edges, d.edges.flatMap((e) => edgeTags.get(e.id) ?? []));
  const cls = d.state === 'affected' ? 'edge-affected' : d.state === 'source' ? 'edge-source' : 'edge-flow';
  const draw = d.state === 'affected' && !uncertain;
  const anim = spreadClass(ctx, d.rank, draw ? 'spread-draw' : 'spread-cut');
  // the stitch overlay rides on the same step counter as the line: it cuts in just behind the line draws (VR-R13.5, VR-R14)
  const stitchAnim = spreadClass(ctx, d.rank, 'spread-cut');
  return (
    <g data-edge={id}>
      <path d={path} fill="none" stroke="transparent" strokeWidth={hitW} data-edge-hit="" />
      <path d={path} className={`${cls} ${uncertain ? 'edge-uncertain' : ''} ${anim}`} pathLength={draw ? 1 : undefined} />
      {draw && <path d={path} className={`suture-stitch ${stitchAnim}`} style={NODE_DELAY} aria-hidden="true" />}
    </g>
  );
}

/** Source card for the edge under the pointer or keyboard focus, drawn at full size over the map. */
function EdgeCard({ d, names, edgeTags }: { d: DisplayEdge; names: ReadonlyMap<string, string>; edgeTags: ReadonlyMap<string, EdgeTag[]> }) {
  const { chips, more } = edgeChips(d.edges, d.edges.flatMap((e) => edgeTags.get(e.id) ?? []), 8);
  return (
    <div className="panel pointer-events-none absolute left-3 top-3 z-10 max-w-[min(28rem,calc(100%-1.5rem))] p-3 text-sm" role="status">
      <p className="font-semibold">
        {names.get(d.source)} → {names.get(d.target)}
      </p>
      {d.affectedTlcs.length > 0 && <p className="mono mark-affected text-xs">{d.affectedTlcs.join(' ')}</p>}
      <p className="mt-1 flex flex-wrap gap-1">
        {chips.map((t) => (
          <span key={t.text} className={`tag ${t.uncertain ? 'tag-uncertain' : ''}`}>
            {t.uncertain && <span aria-hidden="true">≈</span>}
            {t.text}
          </span>
        ))}
        {more > 0 && <span className="tag">+{more} more</span>}
      </p>
      <p className="mt-1 text-xs text-muted">
        {d.eventCount} events on this route{d.edges.length > 1 ? ` across ${d.edges.length} stores` : ''}
      </p>
    </div>
  );
}

/** Fit padding as a share of the frame: a plain number would be read as pixels (@xyflow/system), which left nodes flush with the frame. */
const FIT_PADDING = '4%';
/** With a store group open the fit does not shrink below this: the user pans instead of reading 4 px labels (BFD-R8). */
const MIN_READABLE_ZOOM = 0.6;
const MIN_ZOOM = 0.2;

/** React Flow's default descriptions offer to move and delete nodes and edges; neither works here. */
const ARIA_LABELS = {
  'node.a11yDescription.default': 'Press enter or space to select this location and show its details. Escape to cancel.',
  'node.a11yDescription.keyboardDisabled': 'Locations are not moved or removed here. Use the button inside to show its details.',
  'edge.a11yDescription.default': 'Press enter or space to select this route and show where its records came from. Escape to cancel.',
};

const nodeTypes = { location: LocationNode, storeGroup: StoreGroupNode };
const edgeTypes = { flow: FlowEdge };

function edgeLabel(d: DisplayEdge, names: ReadonlyMap<string, string>): string {
  const status = d.state === 'affected' ? 'Affected. ' : d.state === 'source' ? 'Source candidate. ' : '';
  const { chips } = edgeChips(d.edges);
  const formats = chips.map((c) => `${c.text}${c.uncertain ? ' (low confidence)' : ''}`).join(', ');
  return `Shipments from ${names.get(d.source) ?? d.source} to ${names.get(d.target) ?? d.target}. ${status}${d.affectedTlcs.length ? `Traced lots: ${d.affectedTlcs.join(', ')}. ` : ''}Sources: ${formats || 'none recorded'}.`;
}

/** A store group the user just opened: the next fit centres on it instead of fitting every node (BFS-R5). */
export interface MapFocus {
  dcId: string;
  /** bumps on every opening, so the same group refits after Collapse then Show */
  nonce: number;
}

/** The layout size of a location card in node units: its CSS width and the store row height. */
const NODE_SIZE = { w: 186, h: STORE_ROW_H };

function FitOnChange({ fitKey, minZoom, onFit, graph, focus, frame }: { fitKey: string; minZoom: number; onFit: (zoom: number) => void; graph: DisplayGraph; focus: MapFocus | null; frame: string }) {
  const { fitView, getZoom, setCenter } = useReactFlow();
  useEffect(() => {
    // fitView is queued until React Flow has processed the current nodes, so it sees their measured sizes;
    // one animation frame lets React Flow's own resize observer update the frame size first
    const id = requestAnimationFrame(() => {
      const [w = 0, h = 0] = frame.split('x').map(Number);
      const view = focus ? groupView(graph, focus.dcId, { w, h }, minZoom, NODE_SIZE) : null;
      if (view) {
        // BFS-R5 / 2.12: the opened group and its Collapse control in view, at a readable zoom; pan for the far stores
        void Promise.resolve(setCenter(view.centerX, view.centerY, { zoom: view.zoom, duration: 0 })).then(() => onFit(Math.round(getZoom() * 1000) / 1000));
      } else {
        void fitView({ padding: FIT_PADDING, minZoom, duration: 0 }).then(() => onFit(Math.round(getZoom() * 1000) / 1000));
      }
    });
    return () => cancelAnimationFrame(id);
  }, [fitKey, focus, graph, frame, minZoom, fitView, getZoom, setCenter, onFit]);
  return null;
}

export interface SupplyMapProps extends MapContextValue {
  graph: DisplayGraph;
  /** how many store groups are open: with any open, the fit keeps a readable zoom */
  expandedCount: number;
  /** remounts the canvas so the spread replays for a new trace */
  spreadKey: string;
  /** the store group just opened, if any (BFS-R5) */
  focus?: MapFocus | null;
}

export default function SupplyMap({ graph, spreadKey, expandedCount, focus = null, ...ctx }: SupplyMapProps) {
  const fitMinZoom = expandedCount > 0 ? MIN_READABLE_ZOOM : MIN_ZOOM;
  const names = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n.node?.name ?? `Stores served by ${n.group?.dcName ?? ''}`])), [graph.nodes]);
  const nodes = useMemo<(LocationNodeT | GroupNodeT)[]>(
    () => graph.nodes.map((d) => (d.kind === 'group' ? { id: d.id, type: 'storeGroup' as const, position: { x: d.x, y: d.y }, data: { d } } : { id: d.id, type: 'location' as const, position: { x: d.x, y: d.y }, data: { d } })),
    [graph.nodes],
  );
  const edges = useMemo<FlowEdgeT[]>(
    () =>
      graph.edges.map((d) => ({
        id: d.id,
        type: 'flow' as const,
        source: d.source,
        target: d.target,
        data: { d },
        ariaLabel: edgeLabel(d, names),
        zIndex: d.state === 'neutral' ? 0 : 1,
      })),
    [graph.edges, names],
  );
  const badges = useMemo(() => {
    const m = new Map<string, Set<string>>();
    const add = (id: string, labels: string[] | undefined) => labels?.forEach((l) => m.set(id, new Set([...(m.get(id) ?? []), l])));
    for (const n of graph.nodes) {
      if (n.node) add(n.id, ctx.newNodes.get(n.id));
      for (const s of n.group?.expanded ? [] : (n.group?.stores ?? [])) add(n.id, ctx.newNodes.get(s.id));
    }
    for (const e of graph.edges) for (const u of e.edges) add(e.target, ctx.newEdges.get(u.id));
    return new Map([...m].map(([k, v]) => [k, [...v]]));
  }, [graph, ctx.newNodes, ctx.newEdges]);
  const [hover, setHover] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  // keyboard focus on an edge shows the same card as hovering it
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const onIn = (e: FocusEvent) => setHover(e.target instanceof Element ? (e.target.closest('.react-flow__edge')?.getAttribute('data-id') ?? null) : null);
    const onOut = () => setHover(null);
    el.addEventListener('focusin', onIn);
    el.addEventListener('focusout', onOut);
    return () => {
      el.removeEventListener('focusin', onIn);
      el.removeEventListener('focusout', onOut);
    };
  }, []);
  const hovered = hover ? graph.edges.find((e) => e.id === hover) : undefined;
  // A fit picks the zoom; the toggle is then resized for it, and the resize refits (fitZoom is in the key) so the
  // cards stay inside the panel. The size is clamped and only grows as the zoom falls, so this settles in a pass or two.
  const [fitZoom, setFitZoom] = useState(1);
  // the frame's own size is part of the key: a window resize changes it and the map refits (BFD-R8)
  const [frame, setFrame] = useState('');
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      if (e) setFrame(`${Math.round(e.contentRect.width)}x${Math.round(e.contentRect.height)}`);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fitKey = `${graph.nodes.length}:${graph.edges.length}:${atZoom(fitZoom, TARGET_PX, TOGGLE_MAX_H)}:${frame}`;
  return (
    <MapCtx.Provider value={ctx}>
      <BadgeCtx.Provider value={badges}>
      <FitZoomCtx.Provider value={fitZoom}>
      <div className="relative h-full" ref={wrap}>
      {hovered && <EdgeCard d={hovered} names={names} edgeTags={ctx.edgeTags} />}
      <ReactFlowProvider key={spreadKey}>
        <ReactFlow
          className="lz-flow"
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          fitViewOptions={{ padding: FIT_PADDING, minZoom: fitMinZoom }}
          ariaLabelConfig={ARIA_LABELS}
          minZoom={MIN_ZOOM}
          maxZoom={1.6}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          elementsSelectable={false}
          zoomOnScroll={false}
          preventScrolling={false}
          zoomOnDoubleClick={false}
          proOptions={{ hideAttribution: true }}
          onEdgeMouseEnter={(_, e) => setHover(e.id)}
          onEdgeMouseLeave={() => setHover(null)}
        >
          <Controls showInteractive={false} position="top-left" orientation="horizontal" />
          <FitOnChange fitKey={fitKey} minZoom={fitMinZoom} onFit={setFitZoom} graph={graph} focus={focus} frame={frame} />
        </ReactFlow>
      </ReactFlowProvider>
      </div>
      </FitZoomCtx.Provider>
      </BadgeCtx.Provider>
    </MapCtx.Provider>
  );
}
