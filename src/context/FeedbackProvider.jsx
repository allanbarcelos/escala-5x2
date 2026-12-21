import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import Toasts from '../components/ui/Toasts.jsx';
import { FeedbackContext } from './FeedbackContext.js';

const TOAST_MS = 7000;

export default function FeedbackProvider({ children }) {
  const [request, setRequest] = useState(null);
  const [toasts, setToasts] = useState([]);
  const resolver = useRef(null);
  const counter = useRef(0);
  const timers = useRef(new Map());

  // A new question replaces the open one, which counts as "no": no caller waits forever.
  const confirm = useCallback((options) => new Promise((resolve) => {
    resolver.current?.(false);
    resolver.current = resolve;
    setRequest(options);
  }), []);

  const close = (answer) => {
    setRequest(null);
    resolver.current?.(answer);
    resolver.current = null;
  };

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);
  const notify = useCallback((message, { tone = 'success', action } = {}) => {
    counter.current += 1;
    const id = counter.current;
    setToasts((list) => [...list.slice(-2), { id, message, tone, action }]);
    timers.current.set(id, setTimeout(() => dismiss(id), action ? TOAST_MS * 1.5 : TOAST_MS));
  }, [dismiss]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending.values()) clearTimeout(timer);
      pending.clear();
      resolver.current?.(false);
      resolver.current = null;
    };
  }, []);

  const value = useMemo(() => ({ confirm, notify }), [confirm, notify]);
  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <ConfirmDialog request={request} onClose={close} />
      <Toasts toasts={toasts} onDismiss={dismiss} />
    </FeedbackContext.Provider>
  );
}
