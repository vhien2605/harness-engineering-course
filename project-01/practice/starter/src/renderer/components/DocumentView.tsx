import type { DocumentContent } from '../../shared/types';
import { FileIcon, PlusIcon, SparklesIcon, TrashIcon } from './Icons';
import { MarkdownView } from './MarkdownView';

interface DocumentViewProps {
  content: DocumentContent | null;
  loading: boolean;
  hasDocuments: boolean;
  onImport: () => void;
  onAsk: () => void;
  onDelete: () => void;
}

const DISPLAY_LIMIT = 180_000;

export function DocumentView({
  content,
  loading,
  hasDocuments,
  onImport,
  onAsk,
  onDelete,
}: DocumentViewProps) {
  if (loading) {
    return (
      <section className="viewer">
        <div className="viewer-loading">
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-meta" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line short" />
        </div>
      </section>
    );
  }

  if (!content) {
    return (
      <section className="viewer">
        <div className="viewer-empty">
          {hasDocuments ? (
            <>
              <div className="empty-art">
                <FileIcon size={30} />
              </div>
              <h2>Select a document</h2>
              <p>Choose a file from the library to read it here, then ask questions about it.</p>
            </>
          ) : (
            <>
              <div className="empty-art hero">
                <FileIcon size={34} />
              </div>
              <span className="eyebrow">Your private knowledge base</span>
              <h2>Bring your documents. Ask better questions.</h2>
              <p>
                Import notes, specs, runbooks, or research. Everything is stored locally, and every
                answer points back to the passage it came from.
              </p>
              <button className="primary-button" onClick={onImport}>
                <PlusIcon size={17} />
                Import your first document
              </button>
              <div className="empty-formats">
                Markdown · TXT · JSON · CSV · HTML · XML
              </div>
              <p className="empty-hint">You can also drag and drop files anywhere in this window.</p>
            </>
          )}
        </div>
      </section>
    );
  }

  const { meta, content: text } = content;
  const truncated = text.length > DISPLAY_LIMIT;
  const displayText = truncated ? text.slice(0, DISPLAY_LIMIT) : text;

  return (
    <section className="viewer">
      <header className="viewer-header">
        <div className="viewer-heading">
          <span className="eyebrow">Document · {meta.format}</span>
          <h2 title={meta.title}>{meta.title}</h2>
          <div className="viewer-meta">
            <span>{meta.fileName}</span>
            <span className="dot" />
            <span>{formatBytes(meta.size)}</span>
            <span className="dot" />
            <span>{meta.charCount.toLocaleString()} characters</span>
            <span className="dot" />
            <span>
              Imported{' '}
              {new Date(meta.importedAt).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
          </div>
        </div>
        <div className="viewer-actions">
          <button className="ghost-button" onClick={onAsk}>
            <SparklesIcon size={16} />
            Ask about this
          </button>
          <button
            className="icon-button"
            onClick={onDelete}
            title="Remove document"
            aria-label="Remove document"
          >
            <TrashIcon size={17} />
          </button>
        </div>
      </header>

      <div className="viewer-body">
        {displayText.trim().length === 0 ? (
          <p className="empty-document">This document does not contain readable text.</p>
        ) : meta.format === 'markdown' ? (
          <MarkdownView text={displayText} />
        ) : (
          <pre className="plain-text">{displayText}</pre>
        )}
        {truncated ? (
          <p className="truncation-note">
            Showing the first {DISPLAY_LIMIT.toLocaleString()} characters of this document.
            Question answering still uses the full text.
          </p>
        ) : null}
      </div>
    </section>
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
