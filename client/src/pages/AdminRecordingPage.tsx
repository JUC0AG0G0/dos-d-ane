import { useParams } from 'react-router-dom';
import { RecordingReviewView } from '@/features/admin-recordings';

export function AdminRecordingPage() {
  const { id } = useParams<{ id: string }>();
  return <RecordingReviewView id={id!} />;
}
