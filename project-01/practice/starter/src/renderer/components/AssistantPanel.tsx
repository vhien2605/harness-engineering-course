import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { DocumentMeta } from '../../shared/types';
import {
  ArrowUpIcon,
  FileIcon,
  InfoIcon,
  SearchIcon,
  SparklesIcon,
} from './Icons';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  pending?: boolean;
  citationDocumentIds?: string[];
  citations?: { documentId: string; title: string; snippet: string }[];
  confidence?: number;
  kind?: 'answer' | 'summary' | 'no-match';
}

interface AssistantPanelProps {
  messages: ChatMessage[];
  asking: boolean;
  scope: 'all' | 'document';
  selectedDocument: DocumentMeta | null;
  hasDocuments: boolean;
  focusNonce: number;
  onScopeChange: (scope: 'all' | 'document') => void;
  onAsk: (question: string) => void;
  onCitationClick: (documentId: string) => void;
}

export function AssistantPanel({
  messages,
  asking,
  scope,
  selectedDocument,
  hasDocuments,
  focusNonce,
  onScopeChange,
  onAsk,
  onCitationClick,
}: AssistantPanelProps) {
  const [question, setQuestion] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focusNonce > 0) {
      inputRef.current?.focus();
    }
  }, [focusNonce]);

  useEffect(() => {
    const list = listRef.current;
    if (list) {
      list.scrollTop = list.scrollHeight;
    }
  }, [messages, asking]);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) {
      return;
    }
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 150)}px`;
  }, [question]);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const value = question.trim();
    if (!value || asking || !hasDocuments) {
      return;
    }
    onAsk(value);
    setQuestion('');
  };

  const suggestions = selectedDocument
    ? [
        'Summarize this document',
        'What are the key points?',
        'What should I do first?',
      ]
    : ['Summarize my documents', 'What are the key points?', 'What should I do first?'];

  return (
    <aside className="assistant">
      <header className="assistant-header">
        <div className="assistant-title">
          <div className="assistant-mark">
            <SparklesIcon size={18} />
          </div>
          <div>
            <h2>Ask your library</h2>
            <p>Answers grounded in your documents</p>
          </div>
        </div>

        <label className="scope-picker">
          <SearchIcon size={14} />
          <select
            value={scope}
            onChange={(event) => onScopeChange(event.target.value as 'all' | 'document')}
            aria-label="Question scope"
            disabled={!hasDocuments}
          >
            <option value="all">All documents</option>
            <option value="document" disabled={!selectedDocument}>
              {selectedDocument ? `Only: ${truncate(selectedDocument.title, 28)}` : 'Only: selected document'}
            </option>
          </select>
        </label>
      </header>

      <div className="message-list" ref={listRef}>
        {messages.length === 0 ? (
          <div className="assistant-empty">
            <div className="spark-orb">
              <SparklesIcon size={24} />
            </div>
            <h3>What would you like to know?</h3>
            <p>
              Ask about a term, a decision, or a procedure. I’ll quote the passages that support the
              answer.
            </p>
            {hasDocuments ? (
              <div className="suggestions">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    className="suggestion"
                    onClick={() => onAsk(suggestion)}
                    disabled={asking}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            ) : (
              <div className="assistant-note">
                <InfoIcon size={15} />
                <span>Import a document and the question box will unlock.</span>
              </div>
            )}
          </div>
        ) : (
          messages.map((message) =>
            message.role === 'user' ? (
              <div className="message user-message" key={message.id}>
                <div className="bubble">{message.text}</div>
              </div>
            ) : (
              <div className="message assistant-message" key={message.id}>
                <div className="assistant-avatar">
                  <SparklesIcon size={14} />
                </div>
                <div className="assistant-body">
                  <div className="message-meta">
                    <span>Knowledge Base</span>
                    {!message.pending && message.kind ? (
                      <span className={`confidence ${confidenceClass(message)}`}>
                        {confidenceLabel(message)}
                      </span>
                    ) : null}
                  </div>

                  {message.pending ? (
                    <div className="typing" aria-label="Searching your documents">
                      <span />
                      <span />
                      <span />
                    </div>
                  ) : (
                    <>
                      <div className={`bubble assistant-bubble ${message.kind ?? ''}`}>
                        {message.text}
                      </div>
                      {message.citations && message.citations.length > 0 ? (
                        <div className="citations">
                          <div className="citations-label">
                            <FileIcon size={13} />
                            <span>Sources</span>
                          </div>
                          {message.citations.map((citation, index) => (
                            <button
                              key={`${citation.documentId}-${index}`}
                              className="citation"
                              onClick={() => onCitationClick(citation.documentId)}
                              title={`Open ${citation.title}`}
                            >
                              <span className="citation-head">
                                <span className="citation-index">{index + 1}</span>
                                <span className="citation-title">{citation.title}</span>
                              </span>
                              <span className="citation-snippet">{citation.snippet}</span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
              </div>
            ),
          )
        )}
        <div className="message-end" />
      </div>

      <form className="composer" onSubmit={submit}>
        <div className="composer-box">
          <textarea
            ref={inputRef}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                submit();
              }
            }}
            placeholder={
              hasDocuments
                ? 'Ask a question about your documents…'
                : 'Import a document to start asking…'
            }
            rows={1}
            maxLength={2000}
            disabled={!hasDocuments}
            aria-label="Ask a question"
          />
          <button
            className="send-button"
            type="submit"
            disabled={!hasDocuments || asking || question.trim().length === 0}
            aria-label="Send question"
            title="Send question"
          >
            <ArrowUpIcon size={18} />
          </button>
        </div>
        <div className="composer-footer">
          <span>
            {scope === 'document' && selectedDocument
              ? `Searching “${truncate(selectedDocument.title, 42)}”`
              : 'Searching all documents'}
          </span>
          <span className="composer-hint">Enter to send · Shift+Enter for a new line</span>
        </div>
      </form>
    </aside>
  );
}

function confidenceLabel(message: ChatMessage): string {
  if (message.kind === 'no-match') {
    return 'Low confidence';
  }
  if (message.kind === 'summary') {
    return 'Summary';
  }
  if ((message.confidence ?? 0) >= 0.68) {
    return 'Strong match';
  }
  return 'Related passages';
}

function confidenceClass(message: ChatMessage): string {
  if (message.kind === 'no-match') {
    return 'low';
  }
  if ((message.confidence ?? 0) >= 0.68 || message.kind === 'summary') {
    return 'high';
  }
  return 'medium';
}

function truncate(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}
