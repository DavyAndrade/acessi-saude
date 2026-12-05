import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';

export interface AuditSummary {
  total: number;
  bySeverity: {
    critical: number;
    serious: number;
    moderate: number;
    minor: number;
  };
  byLevel: {
    A: number;
    AA: number;
    AAA: number;
  };
}

export interface AuditMeta {
  filename: string;
  url: string;
  timestamp: string;
  summary: AuditSummary;
}

export interface AuditReport {
  url: string;
  timestamp: string;
  userAgent?: string;
  viewport?: { width: number; height: number };
  violations: unknown[];
  passes?: unknown[];
  incomplete?: unknown[];
  inapplicable?: unknown[];
  summary?: Partial<AuditSummary>;
}

const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+\.json$/;
const DEFAULT_REPORTS_DIR = join(import.meta.dir, '../data/reports');

export function isSafeFilename(filename: string): boolean {
  return SAFE_FILENAME_RE.test(filename) && !filename.includes('..');
}

export function isValidAuditReport(value: unknown): value is AuditReport {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.url === 'string' &&
    record.url.trim().length > 0 &&
    typeof record.timestamp === 'string' &&
    record.timestamp.trim().length > 0 &&
    Array.isArray(record.violations)
  );
}

export function toAuditMeta(filename: string, report: AuditReport): AuditMeta {
  const bySeverity = report.summary?.bySeverity;
  const byLevel = report.summary?.byLevel;
  return {
    filename,
    url: report.url || 'unknown',
    timestamp: report.timestamp,
    summary: {
      total: report.summary?.total ?? report.violations.length,
      bySeverity: {
        critical: bySeverity?.critical ?? 0,
        serious: bySeverity?.serious ?? 0,
        moderate: bySeverity?.moderate ?? 0,
        minor: bySeverity?.minor ?? 0,
      },
      byLevel: {
        A: byLevel?.A ?? 0,
        AA: byLevel?.AA ?? 0,
        AAA: byLevel?.AAA ?? 0,
      },
    },
  };
}

function buildFilename(report: AuditReport): string {
  const datePart = report.timestamp.slice(0, 10).replace(/[^0-9-]/g, '') || 'report';
  let hostPart = 'audit';
  try {
    hostPart = new URL(report.url).hostname.replace(/[^a-zA-Z0-9-]/g, '-');
  } catch {
    hostPart = report.url.replace(/[^a-zA-Z0-9-]/g, '-').slice(0, 32) || 'audit';
  }
  const suffix = crypto.randomUUID().slice(0, 8);
  return `${datePart}-${hostPart}-${suffix}.json`;
}

/**
 * Stores accessibility audit reports loaded from disk and submitted at runtime.
 */
export class ReportStore {
  // ponytail: in-memory report map resets across serverless cold starts; upgrade to Neon Postgres or Vercel Blob for persistence
  private readonly reports = new Map<string, AuditReport>();

  constructor(reportsDir: string = DEFAULT_REPORTS_DIR) {
    this.seedFromDisk(reportsDir);
  }

  private seedFromDisk(reportsDir: string): void {
    if (!existsSync(reportsDir)) return;

    for (const file of readdirSync(reportsDir)) {
      if (!file.endsWith('.json') || file.startsWith('a11y-') || !isSafeFilename(file)) {
        continue;
      }
      try {
        const parsed = JSON.parse(readFileSync(join(reportsDir, file), 'utf-8')) as unknown;
        if (isValidAuditReport(parsed)) {
          this.reports.set(file, parsed);
        }
      } catch {
        // Ignore malformed seed files so one bad report does not break startup.
      }
    }
  }

  listReports(): AuditMeta[] {
    return Array.from(this.reports.entries())
      .map(([filename, report]) => toAuditMeta(filename, report))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }

  getReport(filename: string): AuditReport | null {
    if (!isSafeFilename(filename)) return null;
    return this.reports.get(filename) ?? null;
  }

  addReport(report: AuditReport, filename?: string): AuditMeta {
    const resolvedName = filename ?? buildFilename(report);
    if (!isSafeFilename(resolvedName)) {
      throw new Error('Invalid report filename');
    }
    this.reports.set(resolvedName, report);
    return toAuditMeta(resolvedName, report);
  }
}
