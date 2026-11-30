import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DocumentDetail as DocumentDetailData,
  DocumentMeta,
  IndexStatusSummary,
  QaAnswer,
} from '../shared/types';
import { AnswerPanel } from './components/AnswerPanel';
import { DocumentDetail } from './components/DocumentDetail';
import { DocumentList } from './components/DocumentList';
import { QuestionPanel } from './components/QuestionPanel';
import { StatusBar } from './components/StatusBar';
import { WelcomePanel } from './components/WelcomePanel';
import { formatError } from './utils/format';

const MAX_FILE_BYTES = 10 * 1024 * 1024;

const EMPTY_STATUS: IndexStatusSummary = {
  state: 'idle',
  totalDocuments: 0,
  indexedDocuments: 0,
  lastActivityAt: null,
};

export function App() {
  const [documents, setDocuments] = useState<DocumentMeta[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<DocumentDetailData | null>(null);
  const [answer, setAnswer] = useState<QaAnswer | null>(null);
  const [history, setHistory] = useState<QaAnswer[]>([]);
  const [status, setStatus] = useState<IndexStatusSummary>(EMPTY_STATUS);
  const [dataDirectory, setDataDirectory] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const answerRef = useRef<HTMLDivElement>(null);

  const refreshLibrary = useCallback(async () => {
    const [nextDocuments, nextStatus, directory, nextHistory] = await Promise.all([
      window.knowledgeBase.documents.list(),
      window.knowledgeBase.indexing.status(),
      window.knowledgeBase.app.dataDirectory(),
      window.knowledgeBase.qa.history(),
    ]);
    setDocuments(nextDocuments);
    setStatus(nextStatus);
    setDataDirectory(directory);
    setHistory(nextHistory);
    setSelectedId((current) =>
      current && nextDocuments.some((document) => document.id === current) ? current : null,
    );
  }, []);

  const refreshDetail = useCallback(async (id: string) => {
    const nextDetail = await window.knowledgeBase.documents.get(id);
    setDetail(nextDetail);
  }, []);

  useEffect(() => {
    refreshLibrary().catch((cause) => setError(formatError(cause)));
  }, [refreshLibrary]);

  useEffect(() => {
    let cancelled = false;
    if (!selectedId) {
      setDetail(null);
      return;
    }
    window.knowledgeBase.documents
      .get(selectedId)
      .then((nextDetail) => {
        if (!cancelled) {
          setDetail(nextDetail);
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(formatError(cause));
          setDetail(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  useEffect(() => {
    if (answer) {
      answerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [answer]);

  const handleRefresh = useCallback(async () => {
    setError(null);
    try {
      await refreshLibrary();
      if (selectedId) {
        await refreshDetail(selectedId);
      }
    } catch (cause) {
      setError(formatError(cause));
    }
  }, [refreshDetail, refreshLibrary, selectedId]);

  const handleImport = useCallback(
    async (files: File[]) => {
      if (files.length === 0) {
        return;
      }

      setBusy(true);
      setError(null);
      setNotice(null);
      let imported = 0;
      let lastId: string | null = null;

      try {
        for (const file of files) {
          if (file.size > MAX_FILE_BYTES) {
            throw new Error(`"${file.name}" exceeds the 10 MB limit.`);
          }
          const content = await file.text();
          const document = await window.knowledgeBase.documents.import({
            fileName: file.name,
            content,
          });
          imported += 1;
          lastId = document.id;
        }

        await refreshLibrary();
        if (lastId) {
          setSelectedId(lastId);
        }
        setNotice(`Imported ${imported} document${imported === 1 ? '' : 's'}. Index it to enable Q&A.`);
      } catch (cause) {
        setError(formatError(cause));
        await refreshLibrary().catch(() => undefined);
      } finally {
        setBusy(false);
      }
    },
    [refreshLibrary],
  );

  const handleIndex = useCallback(
    async (id?: string) => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        await window.knowledgeBase.indexing.start(id);
        await refreshLibrary();
        if (id ?? selectedId) {
          await refreshDetail((id ?? selectedId) as string);
        }
        setNotice(id ? 'Document indexed.' : 'Library indexed.');
      } catch (cause) {
        setError(formatError(cause));
      } finally {
        setBusy(false);
      }
    },
    [refreshDetail, refreshLibrary, selectedId],
  );

  const handleDelete = useCallback(
    async (id: string) => {
      if (!window.confirm('Delete this document and its index data?')) {
        return;
      }

      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const deleted = await window.knowledgeBase.documents.delete(id);
        if (selectedId === id) {
          setSelectedId(null);
          setDetail(null);
        }
        await refreshLibrary();
        setNotice(deleted ? 'Document deleted.' : 'Document was not found.');
      } catch (cause) {
        setError(formatError(cause));
      } finally {
        setBusy(false);
      }
    },
    [refreshLibrary, selectedId],
  );

  const handleAsk = useCallback(
    async (question: string) => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const result = await window.knowledgeBase.qa.ask(question);
        setAnswer(result);
        await refreshLibrary();
      } catch (cause) {
        setError(formatError(cause));
      } finally {
        setBusy(false);
      }
    },
    [refreshLibrary],
  );

  return (
    <div className="app-shell" data-testid="app-shell">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            KB
          </span>
          <div>
            <h1>Knowledge Base</h1>
            <p className="muted">Read, index, and question your documents — fully offline.</p>
          </div>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="button"
            disabled={busy || documents.length === 0}
            onClick={() => void handleIndex()}
          >
            Index all
          </button>
          <button type="button" className="button" disabled={busy} onClick={() => void handleRefresh()}>
            Refresh
          </button>
        </div>
      </header>

      <div className="app-body">
        <DocumentList
          documents={documents}
          selectedId={selectedId}
          busy={busy}
          onSelect={setSelectedId}
          onImport={(files) => void handleImport(files)}
        />

        <main className="main-panel">
          {error ? (
            <div className="banner banner-error" role="alert">
              <span>{error}</span>
              <button
                type="button"
                className="banner-close"
                aria-label="Dismiss error"
                onClick={() => setError(null)}
              >
                ×
              </button>
            </div>
          ) : null}
          {notice ? (
            <div className="banner banner-info" role="status">
              <span>{notice}</span>
              <button
                type="button"
                className="banner-close"
                aria-label="Dismiss message"
                onClick={() => setNotice(null)}
              >
                ×
              </button>
            </div>
          ) : null}

          <div className="main-scroll">
            {detail ? (
              <DocumentDetail
                detail={detail}
                busy={busy}
                onIndex={(id) => void handleIndex(id)}
                onDelete={(id) => void handleDelete(id)}
              />
            ) : (
              <WelcomePanel documentCount={documents.length} />
            )}

            <div ref={answerRef}>
              <AnswerPanel
                answer={answer}
                history={history}
                onSelectDocument={setSelectedId}
              />
            </div>
          </div>
        </main>
      </div>

      <QuestionPanel busy={busy} onAsk={handleAsk} />
      <StatusBar status={status} dataDirectory={dataDirectory} />
    </div>
  );
}
