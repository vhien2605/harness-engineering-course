import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AppInfo,
  DocumentContent,
  DocumentMeta,
  ImportResult,
} from '../shared/types';
import { AssistantPanel, type ChatMessage } from './components/AssistantPanel';
import { DocumentList } from './components/DocumentList';
import { DocumentView } from './components/DocumentView';
import { AlertIcon, CheckIcon, InfoIcon, XIcon } from './components/Icons';

interface Toast {
  id: string;
  kind: 'info' | 'success' | 'error';
  message: string;
}

let messageCounter = 0;

function makeId(): string {
  messageCounter += 1;
  return `message-${Date.now()}-${messageCounter}`;
}

function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/^Error invoking remote method '[^']+':\s*/, '');
}

export default function App() {
  const [documents, setDocuments] = useState<DocumentMeta[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [content, setContent] = useState<DocumentContent | null>(null);
  const [loadingContent, setLoadingContent] = useState(false);
  const [booting, setBooting] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const [scope, setScope] = useState<'all' | 'document'>('all');
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [importing, setImporting] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [focusNonce, setFocusNonce] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const askingRef = useRef(false);

  const selectedDocument = documents.find((document) => document.id === selectedId) ?? null;

  const pushToast = useCallback((message: string, kind: Toast['kind'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setToasts((current) => [...current, { id, kind, message }]);
    window.setTimeout(
      () => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
      },
      kind === 'error' ? 9000 : 4500,
    );
  }, []);

  const refreshDocuments = useCallback(async (preferredId?: string) => {
    const list = await window.api.documents.list();
    setDocuments(list);
    setSelectedId((current) => {
      if (preferredId && list.some((document) => document.id === preferredId)) {
        return preferredId;
      }
      if (current && list.some((document) => document.id === current)) {
        return current;
      }
      return list[0]?.id ?? null;
    });
    return list;
  }, []);

  const handleImportResult = useCallback(
    (result: ImportResult) => {
      if (result.canceled) {
        return;
      }
      if (result.imported.length > 0) {
        pushToast(
          `Imported ${result.imported.length} document${result.imported.length === 1 ? '' : 's'}.`,
          'success',
        );
        void refreshDocuments(result.imported[0].id).catch((error) => {
          pushToast(`Could not refresh the library: ${errorMessage(error)}`, 'error');
        });
      } else if (result.errors.length === 0) {
        pushToast('No documents were imported.', 'info');
      }
      for (const error of result.errors) {
        pushToast(`${error.fileName}: ${error.message}`, 'error');
      }
    },
    [pushToast, refreshDocuments],
  );

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const [list, appInfo] = await Promise.all([
          window.api.documents.list(),
          window.api.app.info(),
        ]);
        if (cancelled) {
          return;
        }
        setDocuments(list);
        setInfo(appInfo);
        setSelectedId(list[0]?.id ?? null);
      } catch (error) {
        if (!cancelled) {
          pushToast(`Could not load the library: ${errorMessage(error)}`, 'error');
        }
      } finally {
        if (!cancelled) {
          setBooting(false);
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [pushToast]);

  useEffect(() => window.api.documents.onChanged(handleImportResult), [handleImportResult]);

  useEffect(() => {
    let cancelled = false;
    if (!selectedId) {
      setContent(null);
      setLoadingContent(false);
      return () => {
        cancelled = true;
      };
    }

    setLoadingContent(true);
    window.api.documents
      .get(selectedId)
      .then((document) => {
        if (cancelled) {
          return;
        }
        setContent(document);
        if (!document) {
          pushToast('That document could not be opened. It may have been removed.', 'error');
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setContent(null);
          pushToast(`Could not open the document: ${errorMessage(error)}`, 'error');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingContent(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId, pushToast]);

  useEffect(() => {
    if (!selectedDocument && scope === 'document') {
      setScope('all');
    }
  }, [scope, selectedDocument]);

  const importDocuments = useCallback(async () => {
    if (importing) {
      return;
    }
    setImporting(true);
    try {
      const result = await window.api.documents.import();
      handleImportResult(result);
    } catch (error) {
      pushToast(`Import failed: ${errorMessage(error)}`, 'error');
    } finally {
      setImporting(false);
    }
  }, [handleImportResult, importing, pushToast]);

  const importDroppedPaths = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) {
        return;
      }
      setImporting(true);
      try {
        const result = await window.api.documents.importPaths(paths);
        handleImportResult(result);
      } catch (error) {
        pushToast(`Import failed: ${errorMessage(error)}`, 'error');
      } finally {
        setImporting(false);
      }
    },
    [handleImportResult, pushToast],
  );

  useEffect(() => {
    let depth = 0;
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;

    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return;
      }
      event.preventDefault();
      depth += 1;
      setDragActive(true);
    };
    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return;
      }
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'copy';
      }
    };
    const onDragLeave = (event: DragEvent) => {
      event.preventDefault();
      depth = Math.max(0, depth - 1);
      if (depth === 0) {
        setDragActive(false);
      }
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return;
      }
      event.preventDefault();
      depth = 0;
      setDragActive(false);
      const files = Array.from(event.dataTransfer?.files ?? []);
      const paths: string[] = [];
      for (const file of files) {
        try {
          const filePath = window.api.app.getPathForFile(file);
          if (filePath) {
            paths.push(filePath);
          }
        } catch {
          // Older Electron versions may not expose a path for dropped files.
        }
      }
      if (paths.length > 0) {
        void importDroppedPaths(paths);
      } else if (files.length > 0) {
        pushToast('Could not read the dropped files. Use the Import button instead.', 'error');
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [importDroppedPaths, pushToast]);

  const ask = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed || askingRef.current) {
        return;
      }

      askingRef.current = true;
      setAsking(true);
      const pendingId = makeId();
      setMessages((current) => [
        ...current,
        { id: makeId(), role: 'user', text: trimmed },
        { id: pendingId, role: 'assistant', text: '', pending: true },
      ]);

      try {
        const answer = await window.api.ask({
          question: trimmed,
          documentIds:
            scope === 'document' && selectedId ? [selectedId] : undefined,
        });
        setMessages((current) =>
          current.map((message) =>
            message.id === pendingId
              ? {
                  ...message,
                  pending: false,
                  text: answer.text,
                  citations: answer.citations,
                  confidence: answer.confidence,
                  kind: answer.kind,
                }
              : message,
          ),
        );
      } catch (error) {
        setMessages((current) =>
          current.map((message) =>
            message.id === pendingId
              ? {
                  ...message,
                  pending: false,
                  text: `I could not answer that question. ${errorMessage(error)}`,
                  kind: 'no-match',
                  confidence: 0,
                  citations: [],
                }
              : message,
          ),
        );
      } finally {
        askingRef.current = false;
        setAsking(false);
      }
    },
    [scope, selectedId],
  );

  const deleteDocument = useCallback(
    async (document: DocumentMeta) => {
      const confirmed = window.confirm(
        `Remove "${document.title}" from your library?\n\nThe stored copy in your app data folder will be deleted. Your original file is not touched.`,
      );
      if (!confirmed) {
        return;
      }
      try {
        const removed = await window.api.documents.remove(document.id);
        if (!removed) {
          pushToast('That document was already removed.', 'info');
        } else {
          pushToast(`Removed "${document.title}".`, 'success');
        }
        await refreshDocuments();
      } catch (error) {
        pushToast(`Could not remove the document: ${errorMessage(error)}`, 'error');
      }
    },
    [pushToast, refreshDocuments],
  );

  const askAboutSelected = useCallback(() => {
    if (!selectedDocument) {
      return;
    }
    setScope('document');
    setFocusNonce((value) => value + 1);
  }, [selectedDocument]);

  const openCitation = useCallback(
    (documentId: string) => {
      if (documents.some((document) => document.id === documentId)) {
        setSelectedId(documentId);
      } else {
        pushToast('That source document is no longer in the library.', 'error');
      }
    },
    [documents, pushToast],
  );

  return (
    <div className="app-shell">
      <DocumentList
        documents={documents}
        selectedId={selectedId}
        importing={importing}
        dataDir={info?.dataDir ?? ''}
        version={info?.version ?? '0.1.0'}
        platform={info?.platform ?? ''}
        onSelect={setSelectedId}
        onDelete={deleteDocument}
        onImport={importDocuments}
        onOpenDataDir={() => {
          void window.api.app.openDataDir().catch((error) => {
            pushToast(`Could not open the data folder: ${errorMessage(error)}`, 'error');
          });
        }}
      />

      <DocumentView
        content={content}
        loading={booting || (loadingContent && Boolean(selectedId))}
        hasDocuments={documents.length > 0}
        onImport={importDocuments}
        onAsk={askAboutSelected}
        onDelete={() => {
          if (selectedDocument) {
            void deleteDocument(selectedDocument);
          }
        }}
      />

      <AssistantPanel
        messages={messages}
        asking={asking}
        scope={scope}
        selectedDocument={selectedDocument}
        hasDocuments={documents.length > 0}
        focusNonce={focusNonce}
        onScopeChange={setScope}
        onAsk={(question) => {
          void ask(question);
        }}
        onCitationClick={openCitation}
      />

      {dragActive ? (
        <div className="drop-overlay">
          <div className="drop-card">
            <div className="drop-icon">
              <InfoIcon size={26} />
            </div>
            <h2>Drop documents to import</h2>
            <p>Markdown, text, JSON, CSV, HTML, and XML files are supported.</p>
          </div>
        </div>
      ) : null}

      <div className="toasts" aria-live="polite">
        {toasts.map((toast) => (
          <div className={`toast ${toast.kind}`} key={toast.id}>
            <span className="toast-icon">
              {toast.kind === 'success' ? (
                <CheckIcon size={16} />
              ) : toast.kind === 'error' ? (
                <AlertIcon size={16} />
              ) : (
                <InfoIcon size={16} />
              )}
            </span>
            <span className="toast-message">{toast.message}</span>
            <button
              className="toast-close"
              onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}
              aria-label="Dismiss notification"
            >
              <XIcon size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
