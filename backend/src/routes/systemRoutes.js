import express from 'express';
import { getSystemLogs, getSystemDatabase } from '../controllers/systemController.js';

const router = express.Router();

router.get('/logs', getSystemLogs);
router.get('/db', getSystemDatabase);

export default router;
