import { create } from 'zustand';
import { paymentApi, webhookApi, circuitBreakerApi } from '../services/api';

const usePaymentStore = create((set, get) => ({
  // ─── State ───────────────────────────────────────────────────────────────
  payments: [],
  selectedPayment: null,
  webhooks: [],
  circuitBreaker: null,
  stats: null,
  pagination: { page: 1, limit: 20, total: 0, pages: 0 },
  filters: { status: '', currency: '' },
  loading: {
    payments: false,
    payment: false,
    creating: false,
    webhooks: false,
    circuitBreaker: false,
    stats: false,
  },
  error: null,
  toasts: [],

  // ─── Toast Notifications ──────────────────────────────────────────────────
  addToast: (message, type = 'info') => {
    const id = Date.now();
    set(state => ({
      toasts: [...state.toasts, { id, message, type }],
    }));
    setTimeout(() => {
      set(state => ({ toasts: state.toasts.filter(t => t.id !== id) }));
    }, 4000);
  },

  removeToast: (id) => set(state => ({
    toasts: state.toasts.filter(t => t.id !== id),
  })),

  // ─── Payment Actions ──────────────────────────────────────────────────────
  createPayment: async (data, idempotencyKey) => {
    set(state => ({ loading: { ...state.loading, creating: true }, error: null }));
    try {
      const result = await paymentApi.create(data, idempotencyKey);
      const { addToast, fetchPayments } = get();

      if (result.isIdempotent) {
        addToast('Idempotent request — returning existing payment', 'info');
      } else {
        addToast('Payment initiated successfully!', 'success');
      }

      // Refresh list
      await fetchPayments();
      return result.data;
    } catch (err) {
      const { addToast } = get();
      addToast(err.message, 'error');
      set({ error: err.message });
      throw err;
    } finally {
      set(state => ({ loading: { ...state.loading, creating: false } }));
    }
  },

  fetchPayments: async (params = {}) => {
    const { pagination, filters } = get();
    set(state => ({ loading: { ...state.loading, payments: true } }));
    try {
      const result = await paymentApi.list({
        page: params.page || pagination.page,
        limit: params.limit || pagination.limit,
        status: params.status !== undefined ? params.status : filters.status,
        currency: params.currency !== undefined ? params.currency : filters.currency,
      });
      set({
        payments: result.payments,
        pagination: result.pagination,
      });
    } catch (err) {
      set({ error: err.message });
    } finally {
      set(state => ({ loading: { ...state.loading, payments: false } }));
    }
  },

  fetchPaymentById: async (id) => {
    set(state => ({ loading: { ...state.loading, payment: true }, selectedPayment: null }));
    try {
      const result = await paymentApi.getById(id);
      set({ selectedPayment: result.data });
      return result.data;
    } catch (err) {
      set({ error: err.message });
      return null;
    } finally {
      set(state => ({ loading: { ...state.loading, payment: false } }));
    }
  },

  retryPayment: async (id) => {
    const { addToast, fetchPaymentById } = get();
    try {
      await paymentApi.retry(id);
      addToast('Manual retry initiated!', 'success');
      await fetchPaymentById(id);
    } catch (err) {
      addToast(err.message || 'Failed to retry payment', 'error');
      throw err;
    }
  },

  setFilters: (filters) => {
    set({ filters: { ...get().filters, ...filters }, pagination: { ...get().pagination, page: 1 } });
    get().fetchPayments({ page: 1, ...filters });
  },

  // ─── Webhook Actions ──────────────────────────────────────────────────────
  fetchWebhooks: async (params = {}) => {
    set(state => ({ loading: { ...state.loading, webhooks: true } }));
    try {
      const result = await webhookApi.list(params);
      set({ webhooks: result.data });
    } catch (err) {
      set({ error: err.message });
    } finally {
      set(state => ({ loading: { ...state.loading, webhooks: false } }));
    }
  },

  simulateWebhook: async (data) => {
    try {
      const result = await webhookApi.simulate(data);
      const { addToast, fetchWebhooks, fetchPayments } = get();
      addToast(`Webhook simulated: ${data.event}`, 'info');
      await Promise.all([fetchWebhooks(), fetchPayments()]);
      return result;
    } catch (err) {
      get().addToast(err.message, 'error');
      throw err;
    }
  },

  // ─── Circuit Breaker Actions ──────────────────────────────────────────────
  fetchCircuitBreaker: async () => {
    set(state => ({ loading: { ...state.loading, circuitBreaker: true } }));
    try {
      const result = await circuitBreakerApi.getStatus();
      set({ circuitBreaker: result.data });
    } catch (err) {
      set({ error: err.message });
    } finally {
      set(state => ({ loading: { ...state.loading, circuitBreaker: false } }));
    }
  },

  resetCircuitBreaker: async () => {
    try {
      await circuitBreakerApi.reset();
      const { addToast, fetchCircuitBreaker } = get();
      addToast('Circuit breaker reset to CLOSED', 'success');
      await fetchCircuitBreaker();
    } catch (err) {
      get().addToast(err.message, 'error');
    }
  },

  // ─── Stats ────────────────────────────────────────────────────────────────
  fetchStats: async () => {
    set(state => ({ loading: { ...state.loading, stats: true } }));
    try {
      const result = await paymentApi.getStats();
      set({ stats: result.data });
    } catch (err) {
      // Non-critical
    } finally {
      set(state => ({ loading: { ...state.loading, stats: false } }));
    }
  },
}));

export default usePaymentStore;
