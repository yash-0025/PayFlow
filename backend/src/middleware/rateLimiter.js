import rateLimit from 'express-rate-limit';
import logger from '../config/logger.js';

export const paymentRateLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many requests',
    retryAfter: 'Check Retry-After header',
  },
  handler: (req, res, next, options) => {
    logger.warn('Rate limit exceeded', {
      ip: req.ip,
      path: req.path,
    });
    res.status(429).json(options.message);
  },
});

// Stricter rate limiter for payment creation
export const paymentCreationRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  keyGenerator: (req) => req.ip + (req.headers['idempotency-key'] || ''),
  message: {
    success: false,
    error: 'Too many payment creation requests. Please wait before trying again.',
  },
});
