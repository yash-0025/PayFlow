# PayFlow: The Beginner's Guide to the Payment System

If you are looking at this code and feeling overwhelmed by terms like "Webhooks", "Circuit Breakers", or "Idempotency", don't worry! This document will explain exactly what we built, step-by-step, in plain English.

Think of this project as a **mini-Stripe**. When a user buys something on a website, the website needs to talk to a bank to move the money. That communication is messy, slow, and prone to breaking. We built a system to handle all that messiness safely.

---

## 1. Core Features (What are they and why do we need them?)

### 🛡️ Idempotency (The "Double-Charge" Protection)
**What it is:** A fancy word that means "No matter how many times you tell me to do this, I will only do it once."
**Why we have it:** Imagine a user clicks "Pay $50", but their internet is slow, so they aggressively click the button 5 more times. Without idempotency, we would charge them $300. By sending a unique "Idempotency Key" with the request, our backend knows "Ah, I already saw this key, I'll ignore the duplicate clicks."

### 🔌 Circuit Breaker (The "Stop Hitting a Dead Server" Protection)
**What it is:** Just like a circuit breaker in your house stops electricity when a wire shorts out, this stops payment requests when the bank's server is broken.
**Why we have it:** If the external bank server crashes, every single payment will fail. If we keep sending them 10,000 payments a minute, we will make their server crash harder, and our own app will freeze while waiting for them. If 5 payments fail in a row, the Circuit Breaker "Trips" (opens). We immediately reject all new payments without even trying to talk to the bank. After 30 seconds, it tries one payment (Half-Open) to see if the bank is back online.

### 🔄 Retries & BullMQ (The "Try Again Later" Feature)
**What it is:** If a payment fails because of a network glitch, we automatically try again in the background.
**Why we have it:** Sometimes the internet just blips. We don't want to tell the user "Payment Failed" if we can just try again 2 seconds later. However, we use **Exponential Backoff**. This means the 1st retry happens after 1 second. The 2nd retry after 2 seconds. The 3rd after 4 seconds. We wait longer each time so we don't overwhelm the network.

### 📞 Webhooks & Simulation (The "Call Me Back" Feature)
**What it is:** A Webhook is simply the bank's server making an HTTP request back to *our* server to give us an update.
**Why we have it:** Some payments take hours to process (like Bank Transfers). We can't make the user wait on a loading spinner for 3 hours. Instead, the bank says "Okay, I got the request, I'll let you know later." Hours later, the bank sends a Webhook to our app saying `payment.success`. 
**Why Simulation?** Because we aren't hooked up to a real bank, the "Simulate Webhook" button on the UI acts as the bank. When you click it, it fires a fake webhook at our backend so you can see how our app processes an asynchronous approval.

### 💡 Hands-On: How to Test Webhooks
1. **Create a "Stuck" Payment**: Open `backend/.env` and set `GATEWAY_SUCCESS_RATE=0.0`. Go to the Dashboard and initiate a payment. It will eventually hit a `FAILED` state (or get stuck retrying).
2. **Open the Simulator**: Scroll down to the **Webhook Events** panel on the Dashboard and click **Simulate**.
3. **Fire the Webhook**: Select the Payment ID of the failed payment from the dropdown, choose the `payment.success` event, and click submit.
4. **See the Magic**: When you clicked that button, you acted as the bank! Your backend received the webhook, verified it, and forced the payment's status to update to `SUCCESS`. If you check the Payment Details page, you will see the Webhook logged in the Audit Timeline.

---

## 2. What are all the Database Tables for?

When you go to the **Database** tab in the UI, you see several tables. Here is what they do:

1. **`payments`**: The main table. It holds the $500, the currency (USD), and the current status (PENDING, SUCCESS, FAILED).
2. **`payment_audit_log`**: The history book. If a payment fails, then retries, then succeeds, the `payments` table only shows "SUCCESS". The `audit_log` keeps a permanent record of *every single step* so customer support can see exactly what happened.
3. **`webhook_events`**: Whenever the bank sends us a webhook, we save it here instantly. Why? Because if our server crashes while processing the webhook, we want a saved copy of it so we don't lose the bank's message.
4. **`idempotency_keys`**: This stores the unique keys sent by the frontend so we can block double-charges.
5. **`payment_locks`**: If two background workers try to process the exact same payment at the exact same millisecond, they might both charge the user. This table creates a "Lock". Worker A says "I'm working on Payment #1". Worker B sees the lock and backs off.

---

## 3. Errors (Why do payments fail?)

Our simulated gateway acts like a real bank and will randomly throw errors. We divide errors into two types:

### Permanent Errors (We DO NOT Retry These)
If the bank says the user is broke, trying again in 5 seconds won't fix it. The payment is instantly marked as `FAILED`.
- `INSUFFICIENT_FUNDS`
- `CARD_DECLINED`
- `FRAUD_DETECTED`
- `EXPIRED_CARD`

### Retryable Errors (We DO Retry These)
If the bank has a technical glitch, we put the payment in the Background Queue (BullMQ) to try again later.
- `NETWORK_ERROR`: The connection dropped.
- `PROCESSING_ERROR`: The bank had a weird bug.
- `GATEWAY_TIMEOUT`: The bank took too long to respond.

---

## 4. Summary of the Flow

1. You click "Initiate Payment" on the UI.
2. The UI sends a unique `Idempotency Key` to the backend.
3. The backend checks if the key exists. If no, it creates a `PENDING` payment.
4. The backend checks the `Circuit Breaker`. If the bank is down, it fails instantly.
5. If the bank is up, the backend sends the payment to the `Gateway Simulator` (fake bank).
6. The fake bank randomly decides if it succeeds or fails based on the `.env` settings.
7. If it's a `NETWORK_ERROR`, the backend sends the payment to Redis/BullMQ to be retried in 1 second.
8. Every step of this process is saved into the `payment_audit_log` so you can view it on the "Payment Details" page in the UI!
