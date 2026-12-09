import { http } from '@/services';
import type {
  RecordingDetail,
  RecordingSummary,
  StepCaptures,
} from '../types/recordings.types';

const recording = (id: string) => `/recordings/${encodeURIComponent(id)}`;

export const recordingsService = {
  list: () => http.get<RecordingSummary[]>('/recordings'),
  get: (id: string) => http.get<RecordingDetail>(recording(id)),
  stepCaptures: (id: string, index: number) =>
    http.get<StepCaptures>(`${recording(id)}/steps/${index}/captures`),
  /** Retirée, l'étape perd ses points tout de suite (définitif). */
  review: (id: string, index: number, status: 'validated' | 'removed') =>
    http.patch<RecordingDetail>(`${recording(id)}/steps/${index}`, { status }),
  validateAll: (id: string) =>
    http.post<RecordingDetail>(`${recording(id)}/validate`),
  /** Étapes validées, une ligne par image, pour l'entraînement (R6). */
  exportCsv: () => http.blob('/recordings/export.csv'),
};
