import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor — log outgoing
api.interceptors.request.use((config) => {
  return config;
});

// Response interceptor — normalize errors
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message =
      error.response?.data?.error ||
      error.response?.data?.message ||
      error.message ||
      'An unexpected error occurred';
    return Promise.reject(new Error(message));
  }
);

// ─── Payment API ──────────────────────────────────────────────────────────

export const paymentApi = {
  create: (data, idempotencyKey) =>
    api.post('/payments', data, {
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    }),

  getById: (id) => api.get(`/payments/${id}`),

  list: (params = {}) => api.get('/payments', { params }),

  getAudit: (id) => api.get(`/payments/${id}/audit`),

  retry: (id) => api.post(`/payments/${id}/retry`),

  getStats: () => api.get('/stats'),
};

// ─── Webhook API ──────────────────────────────────────────────────────────

export const webhookApi = {
  list: (params = {}) => api.get('/webhooks', { params }),

  simulate: (data) => api.post('/webhooks/simulate', data),
};

// ─── Circuit Breaker API ──────────────────────────────────────────────────

export const circuitBreakerApi = {
  getStatus: () => api.get('/circuit-breaker/status'),
  reset: () => api.post('/circuit-breaker/reset'),
};

export const systemApi = {
  getLogs: () => api.get('/system/logs'),
  getDatabase: () => api.get('/system/db'),
};

// ─── Health API ───────────────────────────────────────────────────────────

export const healthApi = {
  check: () => api.get('/health'),
};

export default api;
