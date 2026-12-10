import { http } from '@/services';
import type { CaptureFilters, CapturePage } from '../types/captures.types';

const query = (params: Record<string, string | undefined>) => {
  const search = new URLSearchParams(
    Object.entries(params).filter((e): e is [string, string] => !!e[1]),
  ).toString();
  return search ? `?${search}` : '';
};

export const capturesService = {
  /** Toutes les captures, de la plus récente à la plus ancienne, par pages. */
  list: (filters: CaptureFilters, cursor?: string) =>
    http.get<CapturePage>(
      `/admin/captures${query({ ...filters, cursor, limit: '50' })}`,
    ),
  /** Les mêmes captures en NDJSON, pour le croisement et la réanalyse. */
  exportNdjson: (filters: CaptureFilters) =>
    http.blob(`/admin/captures/export${query({ ...filters })}`),
};
