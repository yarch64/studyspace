import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, Plus, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "../../components/ui/Button";
import { toast } from "../../stores/toast";
import { addNoteLink, listNoteLinks, listNotes, removeNoteLink } from "./api";

export function LinksPanel({ noteId, canEdit }: { noteId: number; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);

  const linksQuery = useQuery({
    queryKey: ["note-links", noteId],
    queryFn: () => listNoteLinks(noteId),
  });
  const allNotesQuery = useQuery({
    queryKey: ["all-notes"],
    queryFn: () => listNotes({ sort: "title" }),
    enabled: canEdit,
  });

  const linkedIds = new Set((linksQuery.data ?? []).map((note) => note.id));
  const options = (allNotesQuery.data ?? []).filter(
    (note) => note.id !== noteId && !linkedIds.has(note.id),
  );

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["note-links", noteId] });
    queryClient.invalidateQueries({ queryKey: ["note", noteId] });
    queryClient.invalidateQueries({ queryKey: ["notes"] });
    queryClient.invalidateQueries({ queryKey: ["all-notes"] });
    queryClient.invalidateQueries({ queryKey: ["note-graph"] });
  };

  const add = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await addNoteLink(noteId, Number(selected));
      setSelected("");
      invalidate();
      toast.success("Связь добавлена");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось связать заметки");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (targetId: number) => {
    try {
      await removeNoteLink(noteId, targetId);
      invalidate();
      toast.info("Связь удалена");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось удалить связь");
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-4 shadow-card">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <Link2 className="h-4 w-4 text-accent" />
        Связанные заметки
      </h2>

      {linksQuery.isLoading ? (
        <div className="h-16 animate-pulse rounded-lg bg-surface" />
      ) : linksQuery.isError ? (
        <p className="text-xs text-danger">Не удалось загрузить связи</p>
      ) : linksQuery.data && linksQuery.data.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {linksQuery.data.map((note) => (
            <li key={note.id} className="flex items-center gap-1">
              <Link
                to={`/app/notes/${note.id}`}
                className="min-w-0 flex-1 truncate rounded-lg px-2 py-1.5 text-sm text-fg transition-colors hover:bg-surface"
              >
                {note.title}
              </Link>
              {canEdit ? (
                <button
                  type="button"
                  onClick={() => remove(note.id)}
                  className="rounded-md p-1 text-muted transition-colors hover:text-danger"
                  aria-label={`Удалить связь с «${note.title}»`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted">
          Связей пока нет. Свяжите заметку с другой, чтобы построить граф знаний.
        </p>
      )}

      {canEdit ? (
        <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            className="h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs text-fg outline-none focus:border-accent"
          >
            <option value="">Выберите заметку…</option>
            {options.map((note) => (
              <option key={note.id} value={note.id}>
                {note.title}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="secondary"
            loading={busy}
            disabled={!selected}
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={add}
          >
            Связать
          </Button>
        </div>
      ) : null}
    </section>
  );
}
