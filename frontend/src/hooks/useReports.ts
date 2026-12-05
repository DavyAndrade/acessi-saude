import { useState, useEffect, useCallback } from 'react';
import type { AuditMeta, AuditReport } from '@/types/audit';

const API_REPORTS_URL = '/api/reports';
const MANIFEST_URL = '/reports/manifest.json';

async function fetchJsonWithFallback<T>(primaryUrl: string, fallbackUrl: string, errorLabel: string): Promise<T> {
  try {
    const primaryResponse = await fetch(primaryUrl);
    if (primaryResponse.ok) {
      return (await primaryResponse.json()) as T;
    }
  } catch {
    // Fall back to static report files when backend API is unavailable.
  }

  const fallbackResponse = await fetch(fallbackUrl);
  if (!fallbackResponse.ok) {
    throw new Error(`${errorLabel}: ${fallbackResponse.status}`);
  }
  return (await fallbackResponse.json()) as T;
}

export async function fetchReportByFilename(filename: string): Promise<AuditReport> {
  return fetchJsonWithFallback<AuditReport>(
    `${API_REPORTS_URL}/${encodeURIComponent(filename)}`,
    `/reports/${filename}`,
    'Falha ao carregar relatório'
  );
}

export function useReports() {
  const [manifest, setManifest] = useState<AuditMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reportsCache, setReportsCache] = useState<Map<string, AuditReport>>(new Map());

  useEffect(() => {
    async function loadManifest() {
      try {
        setLoading(true);
        const data = await fetchJsonWithFallback<AuditMeta[]>(
          API_REPORTS_URL,
          MANIFEST_URL,
          'Falha ao carregar manifesto'
        );
        setManifest(data);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro desconhecido');
      } finally {
        setLoading(false);
      }
    }
    loadManifest();
  }, []);

  const loadReport = useCallback(async (filename: string): Promise<AuditReport | null> => {
    if (reportsCache.has(filename)) {
      return reportsCache.get(filename)!;
    }

    try {
      const data = await fetchReportByFilename(filename);
      setReportsCache((prev) => {
        const next = new Map(prev);
        next.set(filename, data);
        return next;
      });
      return data;
    } catch (err) {
      console.error(`Erro ao carregar ${filename}:`, err);
      return null;
    }
  }, [reportsCache]);

  const getReport = useCallback(
    (filename: string): AuditReport | undefined => {
      return reportsCache.get(filename);
    },
    [reportsCache]
  );

  return {
    manifest,
    loading,
    error,
    loadReport,
    getReport,
  };
}