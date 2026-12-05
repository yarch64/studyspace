import type { RoomMember } from "../../types/api";
import { ROLE_LABELS, STATUS_COLORS, STATUS_LABELS } from "./constants";

function initials(username: string): string {
  return username.slice(0, 2).toUpperCase();
}

export function MembersPanel({ members }: { members: RoomMember[] }) {
  const onlineCount = members.filter((member) => member.online).length;
  const sorted = [...members].sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1;
    return a.username.localeCompare(b.username);
  });

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Участники</h2>
        <span className="rounded-lg bg-accent-soft px-2 py-1 text-xs font-medium text-accent">
          онлайн {onlineCount} / {members.length}
        </span>
      </div>

      {members.length === 0 ? (
        <p className="text-sm text-muted">Пока никого нет.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {sorted.map((member) => (
            <li
              key={member.user_id}
              className="flex items-center gap-3 rounded-xl border border-border/60 px-3 py-2"
            >
              <div className="relative">
                {member.avatar_url ? (
                  <img
                    src={member.avatar_url}
                    alt=""
                    className="h-9 w-9 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
                    {initials(member.username)}
                  </div>
                )}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-card ${
                    member.online ? "bg-success" : "bg-muted/50"
                  }`}
                  title={member.online ? "Онлайн" : "Не в сети"}
                />
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">@{member.username}</p>
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  <span className={`h-1.5 w-1.5 rounded-full ${STATUS_COLORS[member.status]}`} />
                  {STATUS_LABELS[member.status]}
                </p>
              </div>

              <span className="shrink-0 rounded-md border border-border px-2 py-0.5 text-[11px] text-muted">
                {ROLE_LABELS[member.role]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
