import { Router } from 'express';
import { body, param, query } from 'express-validator';
import {
  initiatePayment,
  getPaymentById,
  listAllPayments,
  getPaymentAudit,
  retryPayment,
  getCircuitBreakerStatus,
  resetCircuitBreaker,
  getStats,
} from '../controllers/paymentController.js';

const router = Router();

// ─── Payment Routes ────────────────────────────────────────────────────────

/**
 * @route  POST /api/payments
 * @desc   Initiate a new payment
 * @header Idempotency-Key (optional) — client-supplied idempotency key
 */
router.post(
  '/',
  [
    body('amount')
      .isFloat({ gt: 0 })
      .withMessage('Amount must be a positive number'),
    body('currency')
      .optional()
      .isLength({ min: 3, max: 3 })
      .isAlpha()
      .toUpperCase()
      .withMessage('Currency must be a 3-letter ISO code'),
    body('description')
      .optional()
      .isString()
      .isLength({ max: 255 })
      .withMessage('Description must be a string under 255 characters'),
    body('maxRetries')
      .optional()
      .isInt({ min: 0, max: 10 })
      .withMessage('maxRetries must be between 0 and 10'),
  ],
  initiatePayment
);

/**
 * @route  GET /api/payments
 * @desc   List payments with pagination
 */
router.get(
  '/',
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('status').optional().isIn(['PENDING', 'PROCESSING', 'SUCCESS', 'FAILED']),
    query('currency').optional().isAlpha().isLength({ min: 3, max: 3 }),
  ],
  listAllPayments
);

/**
 * @route  GET /api/payments/stats
 * @desc   Get dashboard statistics
 */
router.get('/stats', getStats);

/**
 * @route  GET /api/payments/:id
 * @desc   Get a payment by ID
 */
router.get(
  '/:id',
  [param('id').isUUID().withMessage('Invalid payment ID')],
  getPaymentById
);

router.get(
  '/:id/audit',
  [param('id').isUUID().withMessage('Invalid payment ID')],
  getPaymentAudit
);

/**
 * @route  POST /api/payments/:id/retry
 * @desc   Manually retry a failed payment
 */
router.post(
  '/:id/retry',
  [param('id').isUUID().withMessage('Invalid payment ID')],
  retryPayment
);

export default router;
