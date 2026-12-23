export type Role = 'owner' | 'staff' | 'client';
export type Status = 'No date' | 'Overdue' | 'Due soon' | 'Active';
export interface Laboratory { id: string; name: string; timezone: string }
export interface Membership { id: string; laboratory_id: string; user_id: string; role: Role; client_id: string | null }
export interface Client { id: string; laboratory_id: string; name: string; contact_email: string | null; created_at: string }
export interface Equipment { id: string; laboratory_id: string; client_id: string; name: string; manufacturer: string | null; model: string | null; serial_number: string; archived_at: string | null; updated_at: string; created_at: string }
export interface Calibration { id: string; laboratory_id: string; equipment_id: string; client_id: string; calibrated_on: string; next_due_on: string | null; certificate_number: string | null; notes: string | null; file_path: string | null; created_by: string; created_at: string; voided_at: string | null; void_reason: string | null }
export interface Workspace { laboratory: Laboratory; membership: Membership; clients: Client[]; equipment: Equipment[]; calibrations: Calibration[] }
export function labToday(timezone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return part('year') + '-' + part('month') + '-' + part('day');
}
export function addDays(day: string, count: number): string {
  const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + count); return d.toISOString().slice(0, 10);
}
export function latestFor(records: Calibration[], equipmentId: string): Calibration | undefined {
  return records.filter(r => r.equipment_id === equipmentId && !r.voided_at).sort((a,b) =>
    b.calibrated_on.localeCompare(a.calibrated_on) || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))[0];
}
export function dueStatus(due: string | null | undefined, today: string): Status {
  if (!due) return 'No date';
  if (due < today) return 'Overdue';
  if (due <= addDays(today, 30)) return 'Due soon';
  return 'Active';
}
export function validateDates(calibrated: string, due: string | null, today: string): string | null {
  const validDay = (day: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
    const date = new Date(day + 'T12:00:00Z');
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day;
  };
  if (!validDay(calibrated)) return 'Enter a valid calibration date.';
  if (due && !validDay(due)) return 'Enter a valid next due date.';
  if (calibrated > today) return 'Calibration date cannot be in the future.';
  if (due && due < calibrated) return 'Next due date must be on or after the calibration date.';
  return null;
}
export function displayDate(day: string | null | undefined): string {
  if (!day) return '—';
  return new Intl.DateTimeFormat('en', { month:'short', day:'numeric', year:'numeric', timeZone:'UTC' }).format(new Date(day.slice(0,10) + 'T12:00:00Z'));
}
