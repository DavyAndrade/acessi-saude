import { Hono } from 'hono';
import { isSafeFilename, isValidAuditReport, ReportStore, type AuditReport } from './reports';

/**
 * Creates the Hono application serving accessibility audit reports under /api.
 */
export function createApp(reportsDir?: string): Hono {
  const store = new ReportStore(reportsDir);
  const app = new Hono();

  app.get('/api/health', (c) => {
    return c.json({ status: 'ok', service: 'acessi-saude-backend' });
  });

  app.get('/api/reports', (c) => {
    return c.json(store.listReports());
  });

  app.get('/api/reports/:filename', (c) => {
    const filename = c.req.param('filename');
    if (!isSafeFilename(filename)) {
      return c.json({ error: 'Nome de relatório inválido' }, 400);
    }

    const report = store.getReport(filename);
    if (!report) {
      return c.json({ error: 'Relatório não encontrado' }, 404);
    }

    return c.json(report);
  });

  app.post('/api/reports', async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'JSON inválido' }, 400);
    }

    if (!isValidAuditReport(body)) {
      return c.json(
        { error: 'Payload inválido: url, timestamp e violations (array) são obrigatórios' },
        400
      );
    }

    const rawFilename = (body as AuditReport & { filename?: unknown }).filename;
    const requestedFilename = typeof rawFilename === 'string' ? rawFilename : undefined;

    if (requestedFilename !== undefined && !isSafeFilename(requestedFilename)) {
      return c.json({ error: 'Nome de relatório inválido' }, 400);
    }

    const meta = store.addReport(body, requestedFilename);
    return c.json({ filename: meta.filename, meta }, 201);
  });

  return app;
}

const app = createApp();
export default app;
