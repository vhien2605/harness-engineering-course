import { useRef } from 'react';
import type { DocumentMeta } from '../../shared/types';
import { documentStatusLabel } from '../utils/format';

interface DocumentListProps {
  documents: DocumentMeta[];
  selectedId: string | null;
  busy: boolean;
  onSelect: (id: string) => void;
  onImport: (files: File[]) => void;
}

export function DocumentList({
  documents,
  selectedId,
  busy,
  onSelect,
  onImport,
}: DocumentListProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <aside className="sidebar" data-testid="document-list">
      <div className="sidebar-heading">
        <h2>Documents</h2>
        <span className="badge">{documents.length}</span>
      </div>

      <div className="document-list">
        {documents.length === 0 ? (
          <div className="empty-state" data-testid="document-empty-state">
            <p>No documents yet.</p>
            <p className="muted">
              Import a <code>.txt</code> or <code>.md</code> file to start building your
              knowledge base.
            </p>
          </div>
        ) : (
          documents.map((document) => (
            <button
              key={document.id}
              type="button"
              className={`document-item${document.id === selectedId ? ' is-selected' : ''}`}
              data-testid="document-item"
              onClick={() => onSelect(document.id)}
            >
              <span className={`status-dot status-${document.status}`} aria-hidden="true" />
              <span className="document-item-text">
                <span className="document-item-title" title={document.title}>
                  {document.title}
                </span>
                <span className="document-item-meta">
                  {documentStatusLabel(document.status)}
                  {document.status === 'ready'
                    ? ` · ${document.chunkCount} chunk${document.chunkCount === 1 ? '' : 's'}`
                    : ''}
                </span>
              </span>
            </button>
          ))
        )}
      </div>

      <div className="sidebar-footer">
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.md,.markdown,text/plain,text/markdown"
          multiple
          hidden
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = '';
            if (files.length > 0) {
              onImport(files);
            }
          }}
        />
        <button
          type="button"
          className="button button-primary button-wide"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
        >
          {busy ? 'Working…' : '+ Import documents'}
        </button>
      </div>
    </aside>
  );
}
