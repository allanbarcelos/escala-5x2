import { useCallback, useMemo, useRef, useState } from 'react';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import Toasts from '../components/ui/Toasts.jsx';
import { FeedbackContext } from './FeedbackContext.js';

const TOAST_MS = 7000;

export default function FeedbackProvider({ children }) {
  const [request, setRequest] = useState(null);
  const [toasts, setToasts] = useState([]);
  const resolver = useRef(null);
  const counter = useRef(0);

  const confirm = useCallback((options) => new Promise((resolve) => {
    resolver.current = resolve;
    setRequest(options);
  }), []);

  const close = (answer) => {
    setRequest(null);
    resolver.current?.(answer);
    resolver.current = null;
  };

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  const notify = useCallback((message, { tone = 'success', action } = {}) => {
    counter.current += 1;
    const id = counter.current;
    setToasts((list) => [...list.slice(-2), { id, message, tone, action }]);
    setTimeout(() => dismiss(id), action ? TOAST_MS * 1.5 : TOAST_MS);
  }, [dismiss]);

  const value = useMemo(() => ({ confirm, notify }), [confirm, notify]);
  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <ConfirmDialog request={request} onClose={close} />
      <Toasts toasts={toasts} onDismiss={dismiss} />
    </FeedbackContext.Provider>
  );
}
