import math
from datetime import UTC, datetime, timedelta

from app.models.room import RoomTimer

DEFAULT_WORK_SECONDS = 25 * 60
DEFAULT_BREAK_SECONDS = 5 * 60
DEFAULT_LONG_BREAK_SECONDS = 15 * 60
MAX_CONFIGURED_SECONDS = 4 * 60 * 60

DEFAULT_DURATIONS = {
    "work": DEFAULT_WORK_SECONDS,
    "break": DEFAULT_BREAK_SECONDS,
    "long_break": DEFAULT_LONG_BREAK_SECONDS,
}


def duration_for(timer: RoomTimer, mode: str) -> int:
    if mode == "work":
        return timer.work_seconds
    if mode == "break":
        return timer.break_seconds
    return timer.long_break_seconds


def remaining(timer: RoomTimer, now: datetime) -> int:
    if timer.is_running and timer.ends_at is not None:
        return max(0, math.ceil((timer.ends_at - now).total_seconds()))
    return max(0, timer.remaining_seconds)


def reset(timer: RoomTimer) -> None:
    timer.duration_seconds = duration_for(timer, timer.mode)
    timer.remaining_seconds = timer.duration_seconds
    timer.is_running = False
    timer.ends_at = None


def set_mode(timer: RoomTimer, mode: str) -> None:
    timer.mode = mode
    reset(timer)


def configure(
    timer: RoomTimer,
    work_seconds: int | None,
    break_seconds: int | None,
    long_break_seconds: int | None,
) -> None:
    timer.work_seconds = work_seconds or timer.work_seconds
    timer.break_seconds = break_seconds or timer.break_seconds
    timer.long_break_seconds = long_break_seconds or timer.long_break_seconds
    reset(timer)


def start(timer: RoomTimer, now: datetime) -> None:
    if timer.is_running:
        return
    if timer.remaining_seconds <= 0:
        reset(timer)
    timer.ends_at = now + timedelta(seconds=timer.remaining_seconds)
    timer.is_running = True


def pause(timer: RoomTimer, now: datetime) -> None:
    if not timer.is_running:
        return
    timer.remaining_seconds = remaining(timer, now)
    timer.is_running = False
    timer.ends_at = None


def tick(timer: RoomTimer, now: datetime) -> bool:
    """Продвигает таймер через завершённые интервалы. True, если состояние изменилось."""
    changed = False
    guard = 0
    while (
        timer.is_running
        and timer.ends_at is not None
        and now >= timer.ends_at
        and guard < 500
    ):
        finished_at = timer.ends_at
        if timer.mode == "work":
            timer.completed_work_sessions += 1
            next_mode = (
                "long_break"
                if timer.completed_work_sessions % 4 == 0
                else "break"
            )
        else:
            next_mode = "work"

        timer.mode = next_mode
        timer.duration_seconds = duration_for(timer, next_mode)
        timer.remaining_seconds = timer.duration_seconds
        timer.ends_at = finished_at + timedelta(seconds=timer.duration_seconds)
        changed = True
        guard += 1

    if timer.is_running and timer.ends_at is not None and now >= timer.ends_at:
        # Защитный выход: слишком длинный пропуск, останавливаем на актуальном интервале.
        timer.remaining_seconds = timer.duration_seconds
        timer.is_running = False
        timer.ends_at = None
        changed = True

    return changed


def utcnow() -> datetime:
    return datetime.now(UTC)
