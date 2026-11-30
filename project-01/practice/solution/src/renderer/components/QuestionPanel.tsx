import { useState } from 'react';
import type { FormEvent } from 'react';

interface QuestionPanelProps {
  busy: boolean;
  onAsk: (question: string) => Promise<void>;
}

export function QuestionPanel({ busy, onAsk }: QuestionPanelProps) {
  const [question, setQuestion] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const disabled = busy || submitting || question.trim().length === 0;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = question.trim();
    if (!value || disabled) {
      return;
    }
    setSubmitting(true);
    try {
      await onAsk(value);
      setQuestion('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="question-panel" onSubmit={handleSubmit}>
      <input
        className="question-input"
        data-testid="question-input"
        type="text"
        value={question}
        placeholder="Ask a question about your documents…"
        aria-label="Question"
        onChange={(event) => setQuestion(event.target.value)}
        disabled={busy}
      />
      <button
        type="submit"
        className="button button-primary"
        data-testid="ask-button"
        disabled={disabled}
      >
        {busy || submitting ? 'Asking…' : 'Ask'}
      </button>
    </form>
  );
}
