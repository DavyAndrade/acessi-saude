import { describe, expect, it } from 'bun:test';
import { join } from 'path';
import { createApp } from './app';
import type { AuditMeta, AuditReport } from './reports';

const SEED_DIR = join(import.meta.dir, '../data/reports');

describe('AcessiSaude Backend API', () => {
  it('GET /api/health returns service status', async () => {
    const app = createApp(SEED_DIR);
    const res = await app.request('/api/health');

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      status: 'ok',
      service: 'acessi-saude-backend',
    });
  });

  it('GET /api/reports returns seeded reports sorted newest-first', async () => {
    const app = createApp(SEED_DIR);
    const res = await app.request('/api/reports');

    expect(res.status).toBe(200);
    const list = (await res.json()) as AuditMeta[];
    expect(list.length).toBeGreaterThanOrEqual(2);
    expect(list[0].filename).toBe('2026-01-15-esus.json');
    expect(list[1].filename).toBe('2026-01-10-conectesus.json');
  });

  it('GET /api/reports/:filename returns full report', async () => {
    const app = createApp(SEED_DIR);
    const res = await app.request('/api/reports/2026-01-15-esus.json');

    expect(res.status).toBe(200);
    const report = (await res.json()) as AuditReport;
    expect(report.url).toBe('https://esus.saude.gov.br');
    expect(Array.isArray(report.violations)).toBe(true);
    expect(report.violations.length).toBeGreaterThan(0);
  });

  it('GET /api/reports/:filename returns 404 when not found', async () => {
    const app = createApp(SEED_DIR);
    const res = await app.request('/api/reports/nonexistent.json');

    expect(res.status).toBe(404);
  });

  it('GET /api/reports/:filename rejects path traversal with 400', async () => {
    const app = createApp(SEED_DIR);
    const res = await app.request('/api/reports/..%2Fpackage.json');

    expect(res.status).toBe(400);
  });

  it('POST /api/reports stores a valid report and serves it back', async () => {
    const app = createApp(SEED_DIR);
    const payload = {
      url: 'https://saude.rj.gov.br',
      timestamp: '2026-02-01T10:00:00Z',
      violations: [
        {
          id: 'color-contrast-1',
          ruleId: 'color-contrast',
          severity: 'serious',
          wcagLevel: 'AA',
        },
      ],
    };

    const postRes = await app.request('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    expect(postRes.status).toBe(201);
    const created = (await postRes.json()) as { filename: string; meta: AuditMeta };
    expect(created.filename).toEndWith('.json');
    expect(created.meta.url).toBe('https://saude.rj.gov.br');
    expect(created.meta.summary.total).toBe(1);

    const getRes = await app.request(`/api/reports/${created.filename}`);
    expect(getRes.status).toBe(200);
    const fetched = (await getRes.json()) as AuditReport;
    expect(fetched.url).toBe('https://saude.rj.gov.br');
  });

  it('POST /api/reports rejects invalid payload with 400', async () => {
    const app = createApp(SEED_DIR);
    const res = await app.request('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://saude.rj.gov.br' }),
    });

    expect(res.status).toBe(400);
  });
});
