import type { DocumentDetail as DocumentDetailData } from '../../shared/types';
import { documentStatusLabel, formatBytes, formatDate } from '../utils/format';

interface DocumentDetailProps {
  detail: DocumentDetailData;
  busy: boolean;
  onIndex: (id: string) => void;
  onDelete: (id: string) => void;
}

export function DocumentDetail({ detail, busy, onIndex, onDelete }: DocumentDetailProps) {
  const { meta, content, chunks } = detail;

  return (
    <article className="card document-detail" data-testid="document-detail">
      <header className="detail-header">
        <div>
          <h2>{meta.title}</h2>
          <p className="muted mono">{meta.fileName}</p>
        </div>
        <span className={`pill status-${meta.status}`}>
          {documentStatusLabel(meta.status)}
        </span>
      </header>

      <dl className="meta-grid">
        <div>
          <dt>Size</dt>
          <dd>{formatBytes(meta.sizeBytes)}</dd>
        </div>
        <div>
          <dt>Imported</dt>
          <dd>{formatDate(meta.importedAt)}</dd>
        </div>
        <div>
          <dt>Last indexed</dt>
          <dd>{formatDate(meta.lastIndexedAt)}</dd>
        </div>
        <div>
          <dt>Chunks</dt>
          <dd>{chunks.length}</dd>
        </div>
      </dl>

      {meta.error ? <p className="inline-error">Indexing error: {meta.error}</p> : null}

      <div className="detail-actions">
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => onIndex(meta.id)}
        >
          {meta.status === 'ready' ? 'Re-index document' : 'Index document'}
        </button>
        <button
          type="button"
          className="button button-danger"
          disabled={busy}
          onClick={() => onDelete(meta.id)}
        >
          Delete
        </button>
      </div>

      <section className="detail-section">
        <h3>Document text</h3>
        <pre className="document-text">{content}</pre>
      </section>

      <section className="detail-section">
        <h3>Chunks</h3>
        {chunks.length === 0 ? (
          <p className="muted">This document has not been indexed yet.</p>
        ) : (
          <div className="chunk-list">
            {chunks.map((chunk) => (
              <details key={chunk.id} className="chunk">
                <summary>
                  Chunk {chunk.index + 1}
                  <span className="muted">
                    {' '}
                    · {chunk.charCount} chars · {chunk.wordCount} words
                  </span>
                </summary>
                <p>{chunk.text}</p>
              </details>
            ))}
          </div>
        )}
      </section>
    </article>
  );
}
