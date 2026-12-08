import { useMemo, useState } from "react";
import dagre from "@dagrejs/dagre";
import {
  BaseEdge,
  Background,
  getBezierPath,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { X } from "lucide-react";
import { getTmdbPosterUrl } from "@/lib/tmdb";
import { getNames, type Title, type TitleConnection } from "../types";

const TIER_BORDER_COLOR: Record<Title["viewing_tier"], string> = {
  required: "var(--accent)",
  optional: "var(--optional)",
  skip: "var(--text)",
};

const NODE_WIDTH = 110;
const NODE_HEIGHT = 140;

// dagre로 실제 연결 관계 기반 트리 레이아웃을 계산한다 — 연결이 조밀한 구간은 한 줄(트렁크)로,
// 멀리 건너뛰는 연결은 자연스럽게 떨어진 가지로 보이게 된다.
// 연결이 하나도 없는 작품은 레이아웃에서 고립되지 않도록, 시간순으로 가장 가까운 작품에
// 보이지 않는 엣지로 살짝 붙여서 위치만 잡아준다 (화면에는 실제 연결선만 그림).
function computeLayout(titles: Title[], titleConnections: TitleConnection[]) {
  const graph = new dagre.graphlib.Graph();
  graph.setGraph({ rankdir: "LR", nodesep: 24, ranksep: 90 });
  graph.setDefaultEdgeLabel(() => ({}));

  for (const title of titles) {
    graph.setNode(title.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }
  for (const connection of titleConnections) {
    graph.setEdge(connection.from_title_id, connection.to_title_id);
  }

  const connected = new Set<string>();
  for (const connection of titleConnections) {
    connected.add(connection.from_title_id);
    connected.add(connection.to_title_id);
  }
  const ordered = [...titles].sort((a, b) => {
    const orderA = a.timeline_order ?? Infinity;
    const orderB = b.timeline_order ?? Infinity;
    if (orderA !== orderB) return orderA - orderB;
    return a.release_date.localeCompare(b.release_date);
  });
  for (let index = 0; index < ordered.length; index += 1) {
    const title = ordered[index];
    if (connected.has(title.id)) continue;
    const neighbor = ordered[index - 1] ?? ordered[index + 1];
    if (neighbor) graph.setEdge(neighbor.id, title.id);
  }

  dagre.layout(graph);

  const positions = new Map<string, { x: number; y: number }>();
  for (const title of titles) {
    const node = graph.node(title.id);
    positions.set(title.id, { x: node.x - NODE_WIDTH / 2, y: node.y - NODE_HEIGHT / 2 });
  }
  return positions;
}

type TitleNodeData = {
  title: Title;
  watched: boolean;
  highlighted: boolean;
  dimmed: boolean;
  onSelect: (title: Title) => void;
};

function TitleNode({ data }: NodeProps & { data: TitleNodeData }) {
  const { title, watched, highlighted, dimmed, onSelect } = data;
  const { primary: name } = getNames(title);

  return (
    <>
      <Handle type="target" position={Position.Left} className="opacity-0" />
      <button
        type="button"
        onClick={() => onSelect(title)}
        className={`flex w-28 flex-col items-center gap-1.5 rounded-lg border-2 bg-(--bg) p-2 text-center shadow-(--shadow) transition-opacity ${
          dimmed ? "opacity-20" : watched ? "opacity-60" : ""
        }`}
        style={{
          borderColor: TIER_BORDER_COLOR[title.viewing_tier],
          boxShadow: highlighted ? "0 0 0 3px var(--accent)" : undefined,
        }}
      >
        {title.poster_path ? (
          <img
            src={getTmdbPosterUrl(title.poster_path)}
            alt={name}
            className="h-20 w-14 rounded object-cover"
          />
        ) : (
          <div className="h-20 w-14 rounded bg-(--code-bg)" />
        )}
        <p className="line-clamp-2 text-[11px] leading-tight">{name}</p>
      </button>
      <Handle type="source" position={Position.Right} className="opacity-0" />
    </>
  );
}

const nodeTypes = { title: TitleNode };

type ConnectionEdgeData = {
  active: boolean;
  dimmed: boolean;
};

// 연결 이유 텍스트는 그래프 좌표(bezier 중간점)에 올리면 선이 꼬일 때 엉뚱한 자리에 뜨고,
// EdgeLabelRenderer 버튼은 ReactFlow 캔버스의 패닝 제스처에 클릭을 뺏기는 문제가 있었음.
// 그래서 선 자체는 탭 가능한 영역만 넓혀두고(interactionWidth), 실제 이유 텍스트는
// 화면 하단에 고정된 패널(아래 TimelineMindMap)에서 보여주는 방식으로 바꿨다.
function ConnectionEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  data,
}: EdgeProps<Edge<ConnectionEdgeData>>) {
  const active = data?.active ?? false;
  const dimmed = data?.dimmed ?? false;
  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  return (
    <BaseEdge
      id={id}
      path={edgePath}
      interactionWidth={30}
      style={{
        stroke: active ? "var(--accent)" : "var(--accent-border)",
        strokeWidth: active ? 2.5 : 1.5,
        opacity: dimmed ? 0.12 : 1,
        cursor: "pointer",
      }}
      markerEnd={markerEnd}
    />
  );
}

const edgeTypes = { connection: ConnectionEdge };

type TimelineMindMapProps = {
  titles: Title[];
  titleConnections: TitleConnection[];
  isWatched: (title: Title) => boolean;
  onSelectTitle: (title: Title) => void;
  onClose: () => void;
};

function TimelineMindMap({
  titles,
  titleConnections,
  isWatched,
  onSelectTitle,
  onClose,
}: TimelineMindMapProps) {
  const [activeEdgeId, setActiveEdgeId] = useState<string | null>(null);
  const toggleEdge = (id: string) => setActiveEdgeId((prev) => (prev === id ? null : id));

  const activeConnection = useMemo(
    () =>
      titleConnections.find(
        (connection) => `${connection.from_title_id}-${connection.to_title_id}` === activeEdgeId,
      ) ?? null,
    [titleConnections, activeEdgeId],
  );

  const nodes = useMemo<Node[]>(() => {
    const positions = computeLayout(titles, titleConnections);
    return titles.map((title) => {
      const highlighted =
        activeConnection !== null &&
        (title.id === activeConnection.from_title_id || title.id === activeConnection.to_title_id);
      return {
        id: title.id,
        type: "title",
        position: positions.get(title.id) ?? { x: 0, y: 0 },
        data: {
          title,
          watched: isWatched(title),
          highlighted,
          dimmed: activeConnection !== null && !highlighted,
          onSelect: onSelectTitle,
        } satisfies TitleNodeData,
        draggable: false,
      };
    });
  }, [titles, titleConnections, isWatched, onSelectTitle, activeConnection]);

  const edges = useMemo<Edge[]>(
    () =>
      titleConnections.map((connection) => {
        const id = `${connection.from_title_id}-${connection.to_title_id}`;
        return {
          id,
          source: connection.from_title_id,
          target: connection.to_title_id,
          type: "connection",
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: id === activeEdgeId ? "var(--accent)" : "var(--accent-border)",
            width: 14,
            height: 14,
          },
          data: {
            active: id === activeEdgeId,
            dimmed: activeEdgeId !== null && id !== activeEdgeId,
          } satisfies ConnectionEdgeData,
        };
      }),
    [titleConnections, activeEdgeId],
  );

  return (
    <div className="fixed inset-0 z-50 bg-(--bg)">
      <div className="flex items-center justify-between gap-2 border-b border-(--border) px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg">전체 타임라인</h2>
          <span className="rounded-full border border-(--accent) px-1.5 py-1 text-[10px] leading-none font-semibold tracking-wide text-(--accent)">
            BETA
          </span>
        </div>
        <button type="button" onClick={onClose} aria-label="닫기">
          <X size={20} />
        </button>
      </div>
      <div style={{ height: "calc(100% - 57px)" }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onEdgeClick={(_, edge) => toggleEdge(edge.id)}
          onPaneClick={() => setActiveEdgeId(null)}
          fitView
          minZoom={0.1}
        >
          <Background />
        </ReactFlow>
      </div>
      {activeConnection && (
        <div className="absolute inset-x-4 bottom-4 flex items-start gap-3 rounded-lg border border-(--accent-border) bg-(--bg) p-3 shadow-(--shadow)">
          <div className="flex-1 text-sm">
            <p className="text-(--accent)">
              {getNames(
                titles.find((title) => title.id === activeConnection.from_title_id) as Title,
              ).primary}
              {" → "}
              {getNames(
                titles.find((title) => title.id === activeConnection.to_title_id) as Title,
              ).primary}
            </p>
            <p className="mt-1 opacity-80">{activeConnection.reason}</p>
          </div>
          <button
            type="button"
            onClick={() => setActiveEdgeId(null)}
            aria-label="닫기"
            className="shrink-0"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

export default TimelineMindMap;
