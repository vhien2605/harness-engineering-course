import type { IndexStatusSummary } from '../../shared/types';
import { formatDate } from '../utils/format';

interface StatusBarProps {
  status: IndexStatusSummary;
  dataDirectory: string;
}

const STATE_LABELS: Record<IndexStatusSummary['state'], string> = {
  idle: 'idle',
  indexing: 'indexing',
  ready: 'ready',
  error: 'error',
};

export function StatusBar({ status, dataDirectory }: StatusBarProps) {
  return (
    <footer className="status-bar" data-testid="status-bar">
      <span className={`status-indicator status-${status.state}`} aria-hidden="true" />
      <span>Status: {STATE_LABELS[status.state]}</span>
      <span className="status-divider" aria-hidden="true">
        |
      </span>
      <span>
        Documents: {status.totalDocuments} · Indexed: {status.indexedDocuments}
      </span>
      <span className="status-divider" aria-hidden="true">
        |
      </span>
      <span>Last activity: {formatDate(status.lastActivityAt)}</span>
      <span className="status-spacer" />
      <span className="mono status-path" data-testid="data-directory" title={dataDirectory}>
        {dataDirectory}
      </span>
    </footer>
  );
}
