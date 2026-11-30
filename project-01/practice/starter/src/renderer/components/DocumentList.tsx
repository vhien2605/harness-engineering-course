import type { DocumentMeta } from '../../shared/types';
import { DatabaseIcon, FileIcon, LibraryIcon, PlusIcon, TrashIcon } from './Icons';

interface DocumentListProps {
  documents: DocumentMeta[];
  selectedId: string | null;
  importing: boolean;
  dataDir: string;
  version: string;
  platform: string;
  onSelect: (id: string) => void;
  onDelete: (document: DocumentMeta) => void;
  onImport: () => void;
  onOpenDataDir: () => void;
}

const FORMAT_LABELS: Record<DocumentMeta['format'], string> = {
  markdown: 'MD',
  text: 'TXT',
  json: 'JSON',
  csv: 'CSV',
  html: 'HTML',
  xml: 'XML',
};

export function DocumentList({
  documents,
  selectedId,
  importing,
  dataDir,
  version,
  platform,
  onSelect,
  onDelete,
  onImport,
  onOpenDataDir,
}: DocumentListProps) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <LibraryIcon size={21} />
        </div>
        <div className="brand-copy">
          <h1>Knowledge Base</h1>
          <p>Local document Q&amp;A</p>
        </div>
      </div>

      <button className="import-button" onClick={onImport} disabled={importing}>
        <PlusIcon size={17} />
        <span>{importing ? 'Importing…' : 'Import documents'}</span>
        <kbd>{platform === 'darwin' ? '⌘O' : 'Ctrl O'}</kbd>
      </button>

      <div className="sidebar-heading">
        <span>Documents</span>
        <span className="count-pill">{documents.length}</span>
      </div>

      <div className="document-list">
        {documents.length === 0 ? (
          <div className="sidebar-empty">
            <FileIcon size={26} />
            <p>No documents yet</p>
            <span>Import Markdown, text, JSON, CSV, HTML, or XML files to get started.</span>
          </div>
        ) : (
          documents.map((document) => (
            <div
              key={document.id}
              className={`document-item ${document.id === selectedId ? 'is-selected' : ''}`}
            >
              <button
                className="document-select"
                onClick={() => onSelect(document.id)}
                title={document.title}
              >
                <span className={`format-badge format-${document.format}`}>
                  {FORMAT_LABELS[document.format]}
                </span>
                <span className="document-copy">
                  <span className="document-title">{document.title}</span>
                  <span className="document-meta">
                    {formatBytes(document.size)} · {formatDate(document.importedAt)}
                  </span>
                </span>
              </button>
              <button
                className="icon-button document-delete"
                title={`Remove ${document.title}`}
                aria-label={`Remove ${document.title}`}
                onClick={() => onDelete(document)}
              >
                <TrashIcon size={15} />
              </button>
            </div>
          ))
        )}
      </div>

      <div className="sidebar-footer">
        <button className="data-path" onClick={onOpenDataDir} title={dataDir ? `Open ${dataDir}` : 'Data folder'}>
          <DatabaseIcon size={16} />
          <span>
            <strong>Local data</strong>
            <small>{dataDir ? shortenPath(dataDir) : 'Loading…'}</small>
          </span>
        </button>
        <span className="version">v{version}</span>
      </div>
    </aside>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function shortenPath(value: string): string {
  const max = 34;
  if (value.length <= max) {
    return value;
  }
  return `…${value.slice(-(max - 1))}`;
}
