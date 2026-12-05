from datetime import UTC, datetime, timedelta

from app.models.room import RoomTimer
from app.services import pomodoro


def make_timer() -> RoomTimer:
    return RoomTimer(
        room_id=1,
        mode="work",
        work_seconds=60,
        break_seconds=30,
        long_break_seconds=90,
        duration_seconds=60,
        remaining_seconds=60,
        is_running=False,
        completed_work_sessions=0,
    )


def test_start_pause_reset():
    timer = make_timer()
    now = datetime(2026, 1, 1, 12, 0, tzinfo=UTC)

    pomodoro.start(timer, now)
    assert timer.is_running is True
    assert pomodoro.remaining(timer, now + timedelta(seconds=10)) == 50

    pomodoro.pause(timer, now + timedelta(seconds=10))
    assert timer.is_running is False
    assert timer.ends_at is None
    assert timer.remaining_seconds == 50

    pomodoro.reset(timer)
    assert timer.remaining_seconds == 60


def test_work_switch_to_break_and_back():
    timer = make_timer()
    now = datetime(2026, 1, 1, 12, 0, tzinfo=UTC)
    pomodoro.start(timer, now)

    assert pomodoro.tick(timer, now + timedelta(seconds=61)) is True
    assert timer.mode == "break"
    assert timer.completed_work_sessions == 1
    assert timer.duration_seconds == 30

    assert pomodoro.tick(timer, now + timedelta(seconds=92)) is True
    assert timer.mode == "work"


def test_fourth_work_goes_to_long_break():
    timer = make_timer()
    now = datetime(2026, 1, 1, 12, 0, tzinfo=UTC)
    pomodoro.start(timer, now)

    observed = []
    for _ in range(8):
        interval = timer.duration_seconds
        now = now + timedelta(seconds=interval + 1)
        assert pomodoro.tick(timer, now) is True
        observed.append(timer.mode)

    assert observed == [
        "break",
        "work",
        "break",
        "work",
        "break",
        "work",
        "long_break",
        "work",
    ]
    assert timer.completed_work_sessions == 4


def test_configure_applies_new_durations():
    timer = make_timer()
    pomodoro.configure(timer, 1200, 240, 900)
    assert timer.work_seconds == 1200
    assert timer.break_seconds == 240
    assert timer.long_break_seconds == 900
    assert timer.remaining_seconds == 1200
    assert timer.is_running is False
