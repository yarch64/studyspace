import { Pause, Play, RotateCcw, Settings2 } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "../../components/ui/Button";
import type { RoomTimer, TimerMode } from "../../types/api";
import { formatDuration, MODE_LABELS } from "./constants";

export function RoomTimerCard({
  timer,
  canManage,
  connected,
  onAction,
}: {
  timer: RoomTimer;
  canManage: boolean;
  connected: boolean;
  onAction: (message: Record<string, unknown>) => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [offset, setOffset] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [workMinutes, setWorkMinutes] = useState(Math.round(timer.work_seconds / 60));
  const [breakMinutes, setBreakMinutes] = useState(
    Math.round(timer.break_seconds / 60),
  );
  const [longBreakMinutes, setLongBreakMinutes] = useState(
    Math.round(timer.long_break_seconds / 60),
  );

  useEffect(() => {
    const handle = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(handle);
  }, []);

  useEffect(() => {
    setOffset(Date.parse(timer.server_time) - Date.now());
    setWorkMinutes(Math.round(timer.work_seconds / 60));
    setBreakMinutes(Math.round(timer.break_seconds / 60));
    setLongBreakMinutes(Math.round(timer.long_break_seconds / 60));
  }, [timer.server_time, timer.work_seconds, timer.break_seconds, timer.long_break_seconds]);

  const remaining =
    timer.is_running && timer.ends_at
      ? Math.max(0, Math.ceil((Date.parse(timer.ends_at) - (now + offset)) / 1000))
      : timer.remaining_seconds;

  const progress =
    timer.duration_seconds > 0
      ? Math.min(100, Math.max(0, ((timer.duration_seconds - remaining) / timer.duration_seconds) * 100))
      : 0;

  const changeMode = (mode: TimerMode) => {
    if (mode === timer.mode) return;
    if (!canManage) return;
    if (timer.is_running && !window.confirm("Сменить режим? Текущий прогресс сбросится.")) {
      return;
    }
    onAction({ type: "timer", action: "set_mode", mode });
  };

  const reset = () => {
    if (!canManage) return;
    if (timer.is_running && !window.confirm("Сбросить таймер?")) return;
    onAction({ type: "timer", action: "reset" });
  };

  const saveSettings = () => {
    const values = [workMinutes, breakMinutes, longBreakMinutes];
    if (values.some((value) => !Number.isFinite(value) || value < 1 || value > 240)) {
      window.alert("Длительность — от 1 до 240 минут");
      return;
    }
    onAction({
      type: "timer",
      action: "configure",
      work_seconds: Math.round(workMinutes * 60),
      break_seconds: Math.round(breakMinutes * 60),
      long_break_seconds: Math.round(longBreakMinutes * 60),
    });
    setSettingsOpen(false);
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1 rounded-xl bg-surface p-1">
          {(Object.keys(MODE_LABELS) as TimerMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              disabled={!canManage}
              onClick={() => changeMode(mode)}
              className={
                mode === timer.mode
                  ? "rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white"
                  : "rounded-lg px-3 py-1.5 text-xs text-muted transition-colors hover:text-fg disabled:cursor-not-allowed disabled:opacity-50"
              }
            >
              {MODE_LABELS[mode]}
            </button>
          ))}
        </div>
        {canManage ? (
          <button
            type="button"
            onClick={() => setSettingsOpen((value) => !value)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted transition-colors hover:text-fg"
          >
            <Settings2 className="h-3.5 w-3.5" />
            Интервалы
          </button>
        ) : null}
      </div>

      <div className="flex flex-col items-center gap-3 py-4">
        <p className="text-xs uppercase tracking-wide text-muted">
          {MODE_LABELS[timer.mode]}
        </p>
        <p className="font-mono text-6xl font-semibold tabular-nums">
          {formatDuration(remaining)}
        </p>
        <div className="h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-surface">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="text-xs text-muted">
          Завершено рабочих интервалов: {timer.completed_work_sessions}
        </p>
      </div>

      {canManage ? (
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            onClick={() =>
              onAction({ type: "timer", action: timer.is_running ? "pause" : "start" })
            }
            disabled={!connected}
            icon={
              timer.is_running ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )
            }
          >
            {timer.is_running ? "Пауза" : "Старт"}
          </Button>
          <Button
            variant="secondary"
            onClick={reset}
            disabled={!connected}
            icon={<RotateCcw className="h-4 w-4" />}
          >
            Сбросить
          </Button>
        </div>
      ) : (
        <p className="text-center text-xs text-muted">
          Таймером управляет владелец комнаты или модератор.
        </p>
      )}

      {settingsOpen && canManage ? (
        <div className="mt-4 grid gap-3 rounded-xl border border-border bg-surface p-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs text-muted">
            Работа, мин
            <input
              type="number"
              min={1}
              max={240}
              value={workMinutes}
              onChange={(e) => setWorkMinutes(Number(e.target.value))}
              className="h-9 rounded-lg border border-border bg-card px-2 text-sm text-fg outline-none focus:border-accent"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Перерыв, мин
            <input
              type="number"
              min={1}
              max={240}
              value={breakMinutes}
              onChange={(e) => setBreakMinutes(Number(e.target.value))}
              className="h-9 rounded-lg border border-border bg-card px-2 text-sm text-fg outline-none focus:border-accent"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Длинный, мин
            <input
              type="number"
              min={1}
              max={240}
              value={longBreakMinutes}
              onChange={(e) => setLongBreakMinutes(Number(e.target.value))}
              className="h-9 rounded-lg border border-border bg-card px-2 text-sm text-fg outline-none focus:border-accent"
            />
          </label>
          <div className="sm:col-span-3 sm:flex sm:justify-end">
            <Button size="sm" variant="secondary" onClick={saveSettings}>
              Применить
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
