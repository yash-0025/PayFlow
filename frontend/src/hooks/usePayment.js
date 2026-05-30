import { useEffect, useRef, useCallback } from 'react';

/**
 * Custom hook for polling data at a regular interval.
 * Automatically stops when the component unmounts.
 */
export function usePolling(callback, interval = 3000, enabled = true) {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    if (!enabled) return;

    const poll = () => callbackRef.current();
    poll(); // Initial call

    const timer = setInterval(poll, interval);
    return () => clearInterval(timer);
  }, [interval, enabled]);
}

/**
 * Hook for formatting payment amounts
 */
export function useFormatCurrency() {
  return useCallback((amount, currency = 'USD') => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
    }).format(amount);
  }, []);
}
