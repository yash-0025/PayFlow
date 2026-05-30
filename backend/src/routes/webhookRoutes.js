import { Router } from 'express';
import {
  handlePaymentWebhook,
  listWebhooks,
  simulateWebhook,
} from '../controllers/webhookController.js';

const router = Router();

/**
 * @route  POST /api/webhooks/payment
 * @desc   Receive webhook callback from external gateway
 */
router.post('/payment', handlePaymentWebhook);

/**
 * @route  GET /api/webhooks
 * @desc   List webhook events (optionally filter by paymentId)
 */
router.get('/', listWebhooks);

/**
 * @route  POST /api/webhooks/simulate
 * @desc   Simulate a webhook (for testing/demo purposes)
 */
router.post('/simulate', simulateWebhook);

export default router;
