import { describe, expect, it } from 'vitest';
import { answerQuestion, tokenize } from './qa';
import type { QaDocument } from './qa';

const documents: QaDocument[] = [
  {
    id: 'refunds',
    title: 'Refund Policy',
    text: `# Refund Policy

Customers can request a refund within 30 days of purchase. Refunds are returned to the original payment method within five business days.

Digital subscriptions are refundable only when the subscription has not been used. Contact support@example.com to start a request.`,
  },
  {
    id: 'onboarding',
    title: 'New Hire Onboarding',
    text: `# New Hire Onboarding

On your first day, collect your laptop from the IT desk and sign in with your company account.

During the first week, complete the security training and meet your onboarding buddy. Lunch with the team is scheduled for Friday.`,
  },
];

describe('tokenize', () => {
  it('removes stop words and normalizes plurals', () => {
    expect(tokenize('What are the refund policies?')).toEqual(['refund', 'policy']);
  });

  it('matches Vietnamese text without requiring diacritics', () => {
    expect(tokenize('Chính sách hoàn tiền')).toContain('chinh');
    expect(tokenize('chinh sach hoan tien')).toContain('chinh');
  });
});

describe('answerQuestion', () => {
  it('finds the passage that answers the question and cites its document', () => {
    const answer = answerQuestion('How many days do customers have to request a refund?', documents);

    expect(answer.kind).toBe('answer');
    expect(answer.text).toContain('30 days');
    expect(answer.citations[0]?.documentId).toBe('refunds');
    expect(answer.citations[0]?.title).toBe('Refund Policy');
    expect(answer.confidence).toBeGreaterThan(0.4);
  });

  it('respects a document scope', () => {
    const answer = answerQuestion('What happens in the first week?', documents, {
      documentIds: ['onboarding'],
    });

    expect(answer.citations.every((citation) => citation.documentId === 'onboarding')).toBe(true);
    expect(answer.text.toLowerCase()).toContain('security training');
  });

  it('summarizes when the question has no topic terms', () => {
    const answer = answerQuestion('What is this document about?', documents, {
      documentIds: ['onboarding'],
    });

    expect(answer.kind).toBe('summary');
    expect(answer.text).toContain('New Hire Onboarding');
    expect(answer.citations.length).toBeGreaterThan(0);
  });

  it('treats topic-coverage questions as a summary request', () => {
    const answer = answerQuestion('What topics are covered?', documents, {
      documentIds: ['refunds'],
    });

    expect(answer.kind).toBe('summary');
    expect(answer.text).toContain('Refund Policy');
    expect(answer.text).toContain('30 days');
  });

  it('returns a grounded no-match response for unrelated questions', () => {
    const answer = answerQuestion('What is the capital of Mars?', documents);

    expect(answer.kind).toBe('no-match');
    expect(answer.confidence).toBeLessThan(0.4);
  });

  it('handles an empty library', () => {
    const answer = answerQuestion('What is the refund policy?', []);

    expect(answer.kind).toBe('no-match');
    expect(answer.text).toContain('library is empty');
  });
});
