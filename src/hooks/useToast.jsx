import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const ToastContext = createContext(null);
const StickyBarContext = createContext(null);

export function ToastProvider({ children }) {
  const [message, setMessage] = useState(null);
  const [variant, setVariant] = useState('default');
  const [stickyBarActive, setStickyBarActive] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      setIsMobile(false);
      return;
    }
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const show = useCallback((msg, options = {}) => {
    setMessage(msg);
    setVariant(options.variant || 'default');
    if (timerRef.current) clearTimeout(timerRef.current);
    const defaultDuration = options.variant === 'error' ? 4500 : 2500;
    timerRef.current = setTimeout(() => {
      setMessage(null);
      setVariant('default');
    }, options.duration ?? defaultDuration);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const toastOffset = stickyBarActive && isMobile;

  return (
    <StickyBarContext.Provider value={{ setStickyBarActive }}>
      <ToastContext.Provider value={{ show }}>
        {children}
        {message && (
          <div
            className={`fixed left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl shadow-elevated text-sm font-medium animate-in ${
              toastOffset ? 'bottom-20' : 'bottom-6'
            } ${
              variant === 'error'
                ? 'bg-destructive text-destructive-foreground'
                : 'bg-foreground text-primary-foreground'
            }`}
            role="status"
            aria-live="polite"
          >
            {message}
          </div>
        )}
      </ToastContext.Provider>
    </StickyBarContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}

export function useStickyBar() {
  const ctx = useContext(StickyBarContext);
  if (!ctx) {
    throw new Error('useStickyBar must be used within ToastProvider');
  }
  return ctx;
}
