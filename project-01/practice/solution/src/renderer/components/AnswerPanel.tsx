import type { QaAnswer } from '../../shared/types';
import { formatTime } from '../utils/format';

interface AnswerPanelProps {
  answer: QaAnswer | null;
  history: QaAnswer[];
  onSelectDocument: (id: string) => void;
}

export function AnswerPanel({ answer, history, onSelectDocument }: AnswerPanelProps) {
  const recent = history.slice(0, 5);

  return (
    <section className="card answer-panel" data-testid="answer-panel">
      <header className="answer-header">
        <h2>Answer</h2>
        {answer ? (
          <span className="confidence" title="Confidence score">
            {Math.round(answer.confidence * 100)}% confidence
          </span>
        ) : null}
      </header>

      {answer ? (
        <>
          <p className="muted question-echo">“{answer.question}”</p>
          <p className="answer-text">{answer.answer}</p>

          {answer.citations.length > 0 ? (
            <div className="citations">
              <h3>Citations</h3>
              {answer.citations.map((citation) => (
                <button
                  key={`${citation.chunkId}-${citation.chunkIndex}`}
                  type="button"
                  className="citation"
                  onClick={() => onSelectDocument(citation.documentId)}
                >
                  <span className="citation-meta">
                    {citation.documentTitle} · chunk {citation.chunkIndex + 1} · match{' '}
                    {Math.round(citation.score * 100)}%
                  </span>
                  <span className="citation-excerpt">{citation.excerpt}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="muted">
              No matching passages were found. Try indexing your documents or rephrasing the
              question.
            </p>
          )}
        </>
      ) : (
        <p className="muted">
          Ask a question below and the answer will appear here with citations to the source
          passages.
        </p>
      )}

      {recent.length > 0 ? (
        <div className="history">
          <h3>Recent questions</h3>
          <ul>
            {recent.map((entry) => (
              <li key={entry.id}>
                <span>{entry.question}</span>
                <span className="muted">{formatTime(entry.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
