import { useQuery } from "@tanstack/react-query";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { ArrowLeft, Network } from "lucide-react";
import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";

import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { Spinner } from "../../components/ui/Button";
import { getNoteGraph } from "./api";

const NODE_STYLE = {
  background: "var(--card)",
  color: "var(--fg)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  padding: "8px 12px",
  fontSize: 12,
  maxWidth: 220,
  boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
};

export function GraphPage() {
  const navigate = useNavigate();
  const graphQuery = useQuery({ queryKey: ["note-graph"], queryFn: getNoteGraph });

  const { nodes, edges } = useMemo(() => {
    const data = graphQuery.data;
    if (!data || data.nodes.length === 0) {
      return { nodes: [] as Node[], edges: [] as Edge[] };
    }
    const count = data.nodes.length;
    const radius = Math.max(240, count * 30);
    const flowNodes: Node[] = data.nodes.map((note, index) => {
      const angle = (2 * Math.PI * index) / count - Math.PI / 2;
      return {
        id: String(note.id),
        position: {
          x: Math.cos(angle) * radius,
          y: Math.sin(angle) * radius,
        },
        data: { label: note.title },
        style: NODE_STYLE,
      };
    });
    const flowEdges: Edge[] = data.edges.map((edge) => ({
      id: `${edge.source}-${edge.target}`,
      source: String(edge.source),
      target: String(edge.target),
      animated: true,
      style: { stroke: "var(--accent)", strokeWidth: 1.5 },
    }));
    return { nodes: flowNodes, edges: flowEdges };
  }, [graphQuery.data]);

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/app/notes"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted transition-colors hover:text-fg"
      >
        <ArrowLeft className="h-4 w-4" /> База знаний
      </Link>

      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <Network className="h-5 w-5 text-accent" />
            Граф знаний
          </h1>
          <p className="mt-1 text-sm text-muted">
            Заметки — узлы, связи между ними — рёбра. Нажмите на узел, чтобы открыть заметку.
          </p>
        </div>
        <span className="text-xs text-muted">
          заметок: {graphQuery.data?.nodes.length ?? 0} · связей:{" "}
          {graphQuery.data?.edges.length ?? 0}
        </span>
      </header>

      {graphQuery.isLoading ? (
        <div className="flex min-h-[50vh] items-center justify-center text-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : graphQuery.isError ? (
        <EmptyState
          title="Не удалось построить граф"
          description={
            graphQuery.error instanceof Error
              ? graphQuery.error.message
              : "Проверьте соединение с сервером."
          }
          action={
            <Button variant="secondary" onClick={() => graphQuery.refetch()}>
              Повторить
            </Button>
          }
        />
      ) : nodes.length === 0 ? (
        <EmptyState
          icon={<Network className="h-6 w-6" />}
          title="Граф пока пуст"
          description="Создайте заметки и свяжите их — здесь появится карта ваших знаний."
          action={
            <Button onClick={() => navigate("/app/notes?new=1")}>
              Создать заметку
            </Button>
          }
        />
      ) : (
        <div className="h-[calc(100vh-240px)] min-h-[480px] overflow-hidden rounded-2xl border border-border bg-card shadow-card">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            fitView
            minZoom={0.2}
            maxZoom={2}
            onNodeClick={(_, node) => navigate(`/app/notes/${node.id}`)}
          >
            <Background gap={20} size={1} />
            <Controls showInteractive={false} />
            <MiniMap pannable zoomable />
          </ReactFlow>
        </div>
      )}
    </div>
  );
}
