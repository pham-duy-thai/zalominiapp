import { describe, expect, it } from 'vitest';
import { createFeedback } from '../src/modules/feedback/feedback.validation';

describe('satisfaction feedback validation', () => {
  it('requires an integer rating between one and five', () => {
    for (const rating of [0, 6, 2.5, '5', null]) {
      expect(createFeedback.safeParse({ rating }).success).toBe(false);
    }
    expect(createFeedback.parse({ rating: 5 })).toEqual({ rating: 5, comment: '' });
  });
  it('trims comments and rejects oversized comments and client supplied identity', () => {
    expect(createFeedback.parse({ rating: 2, comment: '  slow  ' }).comment).toBe('slow');
    expect(createFeedback.safeParse({ rating: 2, comment: 'x'.repeat(2001) }).success).toBe(false);
    expect(createFeedback.safeParse({ rating: 2, patientId: 'other' }).success).toBe(false);
  });
});
