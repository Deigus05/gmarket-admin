export type PeriodPreset =
  | 'today'
  | 'yesterday'
  | 'last_7'
  | 'last_30'
  | 'last_90'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'custom';

export const PERIOD_PRESETS: Array<{ id: PeriodPreset; label: string }> = [
  { id: 'today', label: 'Hoje' },
  { id: 'yesterday', label: 'Ontem' },
  { id: 'last_7', label: 'Últimos 7 dias' },
  { id: 'last_30', label: 'Últimos 30 dias' },
  { id: 'last_90', label: 'Últimos 90 dias' },
  { id: 'this_month', label: 'Este mês' },
  { id: 'last_month', label: 'Mês passado' },
  { id: 'this_year', label: 'Este ano' },
  { id: 'custom', label: 'Período personalizado' },
];

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function formatPtDate(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function parsePtDate(value: string): Date | null {
  const match = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const date = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
  return Number.isNaN(date.getTime()) ? null : startOfDay(date);
}

export function toDateInputValue(date: Date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function resolvePeriod(preset: PeriodPreset, customFrom?: string, customTo?: string) {
  const now = new Date();
  const today = startOfDay(now);
  let from = today;
  let to = addDays(today, 1);

  if (preset === 'yesterday') {
    from = addDays(today, -1);
    to = today;
  } else if (preset === 'last_7') {
    from = addDays(today, -6);
  } else if (preset === 'last_30') {
    from = addDays(today, -29);
  } else if (preset === 'last_90') {
    from = addDays(today, -89);
  } else if (preset === 'this_month') {
    from = new Date(today.getFullYear(), today.getMonth(), 1);
  } else if (preset === 'last_month') {
    from = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    to = new Date(today.getFullYear(), today.getMonth(), 1);
  } else if (preset === 'this_year') {
    from = new Date(today.getFullYear(), 0, 1);
  } else if (preset === 'custom') {
    const parsedFrom = customFrom ? parsePtDate(customFrom) || new Date(`${customFrom}T00:00:00`) : today;
    const parsedTo = customTo ? parsePtDate(customTo) || new Date(`${customTo}T00:00:00`) : today;
    from = startOfDay(Number.isNaN(parsedFrom.getTime()) ? today : parsedFrom);
    to = addDays(startOfDay(Number.isNaN(parsedTo.getTime()) ? today : parsedTo), 1);
    if (from >= to) to = addDays(from, 1);
  }

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    label: `${formatPtDate(from)} → ${formatPtDate(addDays(to, -1))}`,
  };
}
