export function roundPesewa(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatGHS(amount: number): string {
  const rounded = roundPesewa(amount || 0);
  const absFormatted = Math.abs(rounded).toLocaleString('en-GH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return rounded < 0 ? `-GHS ${absFormatted}` : `GHS ${absFormatted}`;
}

export function formatSignedGHS(amount: number): string {
  const rounded = roundPesewa(amount || 0);
  const absFormatted = Math.abs(rounded).toLocaleString('en-GH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (rounded > 0) return `+GHS ${absFormatted}`;
  if (rounded < 0) return `-GHS ${absFormatted}`;
  return `GHS 0.00`;
}

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  return getTodayDateStr().slice(0, 7);
}

export function parseMonthKey(monthKey: string): { year: number; month: number } {
  const [yStr, mStr] = monthKey.split('-');
  return {
    year: Number(yStr) || new Date().getFullYear(),
    month: Number(mStr) || 1,
  };
}

export function buildMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const { year, month } = parseMonthKey(monthKey);
  const dt = new Date(year, month - 1 + deltaMonths, 1);
  return buildMonthKey(dt.getFullYear(), dt.getMonth() + 1);
}

export function listMonthKeysRange(startMonthKey: string, endMonthKey: string): string[] {
  const result: string[] = [];
  if (startMonthKey > endMonthKey) return result;
  let current = startMonthKey;
  let guard = 0;
  while (current <= endMonthKey && guard < 240) {
    result.push(current);
    current = shiftMonthKey(current, 1);
    guard += 1;
  }
  return result;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatMonthLabel(monthKey: string): string {
  const { year, month } = parseMonthKey(monthKey);
  const name = MONTH_NAMES[month - 1] ?? 'Unknown';
  return `${name} ${year}`;
}

export function formatShortMonthLabel(monthKey: string): string {
  const { year, month } = parseMonthKey(monthKey);
  const name = SHORT_MONTH_NAMES[month - 1] ?? 'Unk';
  return `${name} ${year}`;
}

export function formatDateDisplay(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const mon = SHORT_MONTH_NAMES[m - 1] ?? '';
  return `${String(d).padStart(2, '0')} ${mon} ${y}`;
}

export function getQuarterForMonth(month: number): 1 | 2 | 3 | 4 {
  if (month <= 3) return 1;
  if (month <= 6) return 2;
  if (month <= 9) return 3;
  return 4;
}

export function getQuarterMonthKeys(year: number, quarter: 1 | 2 | 3 | 4): string[] {
  const startMonth = (quarter - 1) * 3 + 1;
  return [
    buildMonthKey(year, startMonth),
    buildMonthKey(year, startMonth + 1),
    buildMonthKey(year, startMonth + 2),
  ];
}

export function emailToDocId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/@/g, '_at_')
    .replace(/\./g, '_dot_')
    .replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function isValidDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function formatRoleLabel(role: 'general_manager' | 'accountant'): string {
  return role === 'general_manager' ? 'General Manager' : 'Accountant';
}

export { MONTH_NAMES };
