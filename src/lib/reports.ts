export interface Reporter {
  id: number;
  name?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
}

export interface Reportable {
  id: number;
  body?: string;
  excerpt?: string;
  title?: string;
  content?: string;
  name?: string;
  text?: string;
}

export interface Report {
  id: number;
  reporter_id: number;
  reportable_id: number;
  reportable_type: string;
  reason: string;
  notes: string | null;
  status: 'pending' | 'reviewed' | 'resolved' | 'dismissed' | string;
  created_at: string;
  reporter: Reporter | null;
  reportable: Reportable | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' ? value as Record<string, unknown> : null;
}

/** Accepts Laravel paginators, `{ data: Report[] }`, or a bare array. */
export function reportsFromResponse(payload: unknown): Report[] {
  const root = asRecord(payload);
  if (!root) return [];

  const data = root.data;
  if (Array.isArray(data)) return data as Report[];

  const nested = asRecord(data);
  if (nested && Array.isArray(nested.data)) return nested.data as Report[];
  if (Array.isArray(root.reports)) return root.reports as Report[];
  return [];
}

export function reporterDisplayName(reporter: Reporter | null | undefined): string {
  if (!reporter) return 'Unknown';
  const combined = [reporter.first_name, reporter.last_name].filter(Boolean).join(' ').trim();
  return reporter.name || combined || 'Unknown';
}

export function reportsRequestSucceeded(payload: unknown): boolean {
  const root = asRecord(payload);
  if (!root) return false;
  if (root.success === false) return false;
  if (root.success === true) return true;
  return reportsFromResponse(payload).length > 0 || Array.isArray(root.data) || Array.isArray(asRecord(root.data)?.data);
}
