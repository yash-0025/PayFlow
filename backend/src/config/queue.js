import { Queue, Worker, QueueEvents } from 'bullmq';
import { Redis } from 'ioredis';
import 'dotenv/config';
import logger from './logger.js';

const redisConfig = {
  host: process.env.REDIS_HOST || '127.0.0.1',
  port: parseInt(process.env.REDIS_PORT) || 6379,
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
};

let redisConnection = null;
let paymentQueue = null;
let queueEvents = null;

export function getRedisConnection() {
  if (!redisConnection) {
    redisConnection = new Redis(redisConfig);
    redisConnection.on('connect', () => logger.info('Redis connected'));
    redisConnection.on('error', (err) => logger.error('Redis error', { error: err.message }));
  }
  return redisConnection;
}

export function getPaymentQueue() {
  if (!paymentQueue) {
    paymentQueue = new Queue('payment-processing', {
      connection: getRedisConnection(),
      defaultJobOptions: {
        removeOnComplete: { count: 100 },
        removeOnFail: { count: 200 },
      },
    });
    logger.info('Payment queue initialized');
  }
  return paymentQueue;
}

export function getQueueEvents() {
  if (!queueEvents) {
    queueEvents = new QueueEvents('payment-processing', {
      connection: new Redis(redisConfig),
    });
  }
  return queueEvents;
}

export async function closeQueue() {
  if (paymentQueue) {
    await paymentQueue.close();
    paymentQueue = null;
  }
  if (queueEvents) {
    await queueEvents.close();
    queueEvents = null;
  }
  if (redisConnection) {
    redisConnection.disconnect();
    redisConnection = null;
  }
}
