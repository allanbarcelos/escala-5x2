import { useContext } from 'react';
import { FeedbackContext } from '../context/FeedbackContext.js';

// Outside the provider (tests, server render) it falls back to no-ops that say "yes".
const FALLBACK = { confirm: async () => true, notify: () => {} };

export function useFeedback() {
  return useContext(FeedbackContext) ?? FALLBACK;
}
