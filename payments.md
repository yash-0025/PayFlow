# PayFlow Payment Processing Guide

This guide explains how payments are processed in the PayFlow system, how to simulate different scenarios (successes, failures, timeouts), and how the retry mechanism works.

## 1. The Payment Lifecycle
When you submit a payment from the Dashboard:
1. **PENDING**: The payment is saved to the database in a `PENDING` state. An initial audit log is created.
2. **PROCESSING**: The system places a lock on the payment (to prevent concurrent double-charging) and updates the status to `PROCESSING`.
3. **EXTERNAL GATEWAY**: The system sends the request to the `gatewaySimulator`, which mimics a real bank/Stripe API with latency and random failure scenarios.
4. **RESULT**: Based on the simulator's response, the payment either succeeds (`SUCCESS`), fails permanently (`FAILED`), or fails with a retryable error (triggering the retry queue).

## 2. How to Trigger a Successful Payment
Because this is a realistic simulator, successes are probabilistic. By default, **60% of all payments will succeed**.

**To manually ensure success:**
You can temporarily adjust the success rate in your backend `.env` file to force payments to always pass:
```env
# Change this to 1.0 for 100% success rate
GATEWAY_SUCCESS_RATE=1.0 
```
If you submit a payment through the UI, it will process for 0.2 - 2 seconds and result in a green `SUCCESS` status.

## 3. How to Trigger a Failed Payment
There are two main types of failures in a payment system: **Permanent Failures** and **Retryable Failures**.

The simulator randomly picks from a list of failure reasons when the 60% success check fails.

### Permanent Failures
If the gateway returns an error that cannot be resolved by trying again, the payment is immediately marked as `FAILED`.
These include:
- `INSUFFICIENT_FUNDS`
- `CARD_DECLINED`
- `FRAUD_DETECTED`
- `INVALID_CARD`
- `EXPIRED_CARD`
- `BANK_REJECT`

### Retryable Failures (Triggering the Retry Queue)
If the gateway experiences a technical issue, the payment is queued for a retry. You will see the status change to `PENDING` (or processing) again in the Retry Timeline on the dashboard.
Retryable errors include:
- `NETWORK_ERROR`
- `PROCESSING_ERROR`
- `GATEWAY_TIMEOUT` (10% chance to occur by default)

**To force failures for testing:**
Set your `.env` to:
```env
GATEWAY_SUCCESS_RATE=0.0
```

## 4. How Retries Work
When you initiate a payment in the UI, you can select the **Max Retries** slider (0 to 5).
If a payment hits a *retryable failure* (like `NETWORK_ERROR`):
1. The backend uses exponential backoff to calculate the next retry time.
2. A background job is added to the Redis `payment_queue` via BullMQ.
3. The `paymentWorker` picks up the job at the scheduled time and attempts to process it again.
4. If it fails again, it increases the delay and queues it again, until it hits the `Max Retries` limit. Once the limit is reached, it becomes a permanent `FAILED` state.

## 5. Idempotency (Preventing Double Charges)
If you check "Custom Idempotency Key" in the UI and click "Initiate Payment" multiple times rapidly, the system will only process the payment once. The backend caches the idempotency key in SQLite, and any subsequent requests with the same key will simply return the existing payment status without hitting the gateway simulator again.

## 6. Circuit Breaker
If the gateway fails consecutively 5 times (e.g. if you set `GATEWAY_SUCCESS_RATE=0.0`), the system will trigger the **Circuit Breaker**.
- State changes to `OPEN`.
- All new payments will immediately fail with a `CIRCUIT_BREAKER_OPEN` error without even attempting to hit the gateway.
- You can manually reset the breaker in the UI, or wait for the cooldown period (it moves to `HALF_OPEN` to test the waters).

## 7. Webhooks
In the real world, banks sometimes process payments asynchronously.
1. Go to the "Webhook Events" panel on the Dashboard.
2. Click **Simulate**.
3. Select an existing payment from the dropdown and choose an event like `payment.success`.
4. This sends a simulated incoming webhook to the backend, which will verify the signature and update the payment status retroactively.
