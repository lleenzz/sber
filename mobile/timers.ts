export type Activity = { accumulated: number; startedAt: number | null };
type Phase = 'focus' | 'rest';

export type Pomodoro = {
  focusMinutes: number;
  restMinutes: number;
  phase: Phase;
  remainingMs: number;
  deadline: number | null;
};

export const initialActivity: Activity = { accumulated: 0, startedAt: null };
export const initialPomodoro: Pomodoro = {
  focusMinutes: 25, restMinutes: 5, phase: 'focus', remainingMs: 25 * 60_000, deadline: null,
};

function timestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function validActivity(value: Activity | null): value is Activity {
  return !!value && timestamp(value.accumulated) && (value.startedAt === null || timestamp(value.startedAt));
}

export function validMinutes(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 120;
}

export function phaseDuration(timer: Pomodoro, phase = timer.phase): number {
  return (phase === 'focus' ? timer.focusMinutes : timer.restMinutes) * 60_000;
}

export function validPomodoro(value: Pomodoro | null): value is Pomodoro {
  return !!value && (value.phase === 'focus' || value.phase === 'rest')
    && validMinutes(value.focusMinutes) && validMinutes(value.restMinutes)
    && timestamp(value.remainingMs) && value.remainingMs > 0 && value.remainingMs <= phaseDuration(value)
    && (value.deadline === null || timestamp(value.deadline));
}

export function activityTime(activity: Activity, now: number): number {
  return activity.accumulated + (activity.startedAt === null ? 0 : Math.max(0, now - activity.startedAt));
}

export function remainingInterval(timer: Pomodoro, now: number): Pick<Pomodoro, 'phase' | 'remainingMs'> {
  if (timer.deadline === null) return { phase: timer.phase, remainingMs: timer.remainingMs };
  const elapsed = now - timer.deadline;
  if (elapsed < 0) return { phase: timer.phase, remainingMs: Math.min(-elapsed, timer.remainingMs) };

  // The deadline is the end of the saved phase, so the following phase starts here.
  const nextPhase = timer.phase === 'focus' ? 'rest' : 'focus';
  const nextDuration = phaseDuration(timer, nextPhase);
  const duration = phaseDuration(timer);
  const offset = elapsed % (nextDuration + duration);
  return offset < nextDuration
    ? { phase: nextPhase, remainingMs: nextDuration - offset }
    : { phase: timer.phase, remainingMs: nextDuration + duration - offset };
}

export function togglePomodoro(timer: Pomodoro, now: number): Pomodoro {
  if (timer.deadline === null) return { ...timer, deadline: now + timer.remainingMs };
  return { ...timer, ...remainingInterval(timer, now), deadline: null };
}
