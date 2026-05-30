import { Router } from 'express';
import {
  getCircuitBreakerStatus,
  resetCircuitBreaker,
} from '../controllers/paymentController.js';

const router = Router();

router.get('/status', getCircuitBreakerStatus);
router.post('/reset', resetCircuitBreaker);

export default router;
