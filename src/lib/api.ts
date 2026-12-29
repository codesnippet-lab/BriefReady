import type {
  ActivityItem,
  BriefRecord,
  ContradictionItem,
  FollowUpDiffSummary,
  HealthResponse,
} from '../types/brief';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function parseError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (data && typeof data.error === 'string') return data.error;
  } catch {
    // Fallback below
  }
  return `Request failed (${res.status})`;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(apiUrl('/api/health'));
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function fetchBriefs(): Promise<{ briefs: BriefRecord[]; activity: ActivityItem[] }> {
  const res = await fetch(apiUrl('/api/briefs'));
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function fetchBriefById(id: string): Promise<BriefRecord> {
  const res = await fetch(apiUrl(`/api/briefs/${encodeURIComponent(id)}`));
  if (!res.ok) throw new Error(await parseError(res));
  const data = await res.json();
  return data.brief;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 25_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out while analyzing the brief. Please try again.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function analyzeBrief(payload: {
  message: string;
  title?: string;
  clientName?: string;
}): Promise<BriefRecord> {
  const res = await fetchWithTimeout(apiUrl('/api/briefs/analyze'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, saveImmediately: true }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  const data = await res.json();
  return data.brief;
}

export async function updateBrief(
  id: string,
  updates: Partial<Pick<BriefRecord, 'title' | 'clientName' | 'requirements' | 'questions' | 'checklist' | 'briefSections'>>
): Promise<BriefRecord> {
  const res = await fetch(apiUrl(`/api/briefs/${encodeURIComponent(id)}`), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  if (!res.ok) throw new Error(await parseError(res));
  const data = await res.json();
  return data.brief;
}

export async function submitFollowUpReply(
  id: string,
  payload: { message: string; sender?: string }
): Promise<{
  brief: BriefRecord;
  diff: FollowUpDiffSummary;
  contradictions: ContradictionItem[];
}> {
  const res = await fetchWithTimeout(apiUrl(`/api/briefs/${encodeURIComponent(id)}/follow-up`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function deleteBrief(id: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/briefs/${encodeURIComponent(id)}`), {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(await parseError(res));
}

export async function downloadBriefPdf(brief: BriefRecord): Promise<void> {
  const res = await fetch(apiUrl(`/api/briefs/${encodeURIComponent(brief.id)}/pdf`));
  if (!res.ok) throw new Error(await parseError(res));
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const slug = brief.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'briefready-project';
  link.href = objectUrl;
  link.download = `${slug}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}
