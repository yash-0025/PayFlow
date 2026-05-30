# Payment Processing System

This project is a mid-level backend assignment implementing a robust payment processing system that simulates real-world payment gateway behavior. It includes a Node.js/Express backend and a React/Vite frontend dashboard for visualization.

## 🌟 What We Are Doing

We are building a highly resilient payment processing system that addresses real-world challenges in distributed systems:
- **Payment Lifecycle Management:** Handling states from `PENDING` to `PROCESSING`, and finally to `SUCCESS` or `FAILED`.
- **Idempotency:** Ensuring that duplicate requests (like a user double-clicking a "Pay" button) do not result in multiple charges.
- **Concurrency Control:** Preventing race conditions where the same payment might be processed simultaneously by different workers.
- **Failure Handling & Retries:** Implementing an exponential backoff strategy with jitter to automatically retry transient failures (like network timeouts).
- **Circuit Breaker Pattern:** Protecting the system from cascading failures if the external payment gateway goes down by stopping requests early.
- **Webhook Handling:** Processing asynchronous updates from the gateway, including deduplication, handling early callbacks, and resolving state conflicts.
- **Observability:** Comprehensive audit logging of every state transition.

## 🛠️ How We Are Doing It (Architecture & Stack)

### Backend Stack
- **Node.js & Express:** For the REST API server.
- **SQLite (better-sqlite3):** A fast, file-based database configured in WAL mode for concurrency. Chosen for zero-setup ease while still providing ACID compliance.
- **BullMQ & Redis:** For reliable, queue-based background processing of payment retries.
- **Winston:** For structured, file-based and console logging.

### Frontend Stack
- **React 18 & Vite:** For a fast, modern UI.
- **Zustand:** For lightweight global state management.
- **Axios:** For API communication.
- **Recharts:** For data visualization (donut charts).

## 📁 Code Structure (Which File Does What)

### Backend (`/backend/src`)
*   **`app.js`**: The main entry point. Sets up Express middleware, rate limiting, error handling, and mounts routes.
*   **`config/`**
    *   **`database.js`**: Initializes the SQLite database, configures WAL mode, and runs schema migrations.
    *   **`logger.js`**: Configures Winston for structured logging to files and the console.
    *   **`queue.js`**: Sets up the BullMQ queue and Redis connection for background processing.
*   **`services/`**
    *   **`paymentService.js`**: The core orchestrator. Manages the payment state machine, interacts with other services (idempotency, locks, gateway), and records audit logs.
    *   **`idempotencyService.js`**: Checks for and stores idempotency keys in the database with a TTL to prevent duplicate processing.
    *   **`concurrencyService.js`**: Implements a database-backed distributed lock with token-based ownership and TTL expiry to prevent race conditions.
    *   **`gatewaySimulator.js`**: Mocks an external payment provider, simulating random successes, failures, network delays, and timeouts based on environment variables.
    *   **`retryService.js`**: Calculates exponential backoff delays (with jitter) and schedules failed, retryable payments into the BullMQ queue.
    *   **`circuitBreaker.js`**: Implements the Circuit Breaker pattern (CLOSED -> OPEN -> HALF_OPEN) to prevent sending requests to a consistently failing gateway.
*   **`controllers/`**
    *   **`paymentController.js`**: Handles incoming HTTP requests for payments (initiate, manual retry, list, get details, stats).
    *   **`webhookController.js`**: Handles incoming webhooks, validates them, checks for duplicates, resolves conflicts (e.g., stale timestamps), and updates payment states.
    *   **`systemController.js`**: Provides admin endpoints for fetching live backend logs and dumping raw SQLite table data.
*   **`workers/`**
    *   **`paymentWorker.js`**: A BullMQ worker that runs in a separate process/thread to pick up scheduled retry jobs from the queue and re-process them.
*   **`routes/`**: Express routers mapping HTTP endpoints to controllers (`paymentRoutes.js`, `webhookRoutes.js`, `circuitBreakerRoutes.js`).
*   **`middleware/`**: Contains rate limiting (`rateLimiter.js`) and centralized error handling (`errorHandler.js`).

### Frontend (`/frontend/src`)
*   **`App.jsx` & `main.jsx`**: React application entry points and routing setup.
*   **`pages/`**
    *   **`Dashboard.jsx`**: The main view containing high-level stats, the payment creation form, history, and webhook logs.
    *   **`PaymentDetail.jsx`**: A detailed view of a specific payment, showing its full audit timeline, raw gateway response, and a Manual Retry button.
    *   **`DatabaseView.jsx`**: A robust admin interface to directly view and tab through raw SQLite tables (payments, audit logs, webhooks).
    *   **`LogsView.jsx`**: A terminal-style admin interface to view live backend logs (`payment.log`) with auto-scrolling.
*   **`components/`**
    *   **`PaymentForm.jsx`**: The form to initiate new payments, allowing configuration of amounts, currencies, retries, and custom idempotency keys.
    *   **`PaymentHistory.jsx`**: A table displaying recent payments with real-time polling updates.
    *   **`WebhookLogs.jsx`**: A panel showing received webhooks and a tool to manually simulate webhooks for testing.
    *   **`RetryTimeline.jsx`**: A visual timeline showing every state transition and audit event for a payment.
    *   **`CircuitBreakerStatus.jsx`**: A real-time monitor of the Circuit Breaker's state (CLOSED/OPEN/HALF_OPEN).
    *   **`ui/`**: Reusable, small UI components (badges, spinners, etc.).
*   **`store/`**
    *   **`paymentStore.js`**: The Zustand store managing global state, API interactions, and toast notifications.
*   **`services/`**
    *   **`api.js`**: Axios instance configuration and API endpoint wrappers.
*   **`hooks/`**: Custom React hooks, including `usePolling` for auto-refreshing data.
*   **`index.css`**: The global CSS design system featuring a dark theme, glassmorphism, and custom animations.

## 🧪 Testing

The backend includes a comprehensive test suite using Vitest/Jest, utilizing an in-memory SQLite database to run extremely fast without external dependencies.

*   **`payment.test.js`**: Tests core flow, creation, state transitions, and retrieval.
*   **`idempotency.test.js`**: Verifies duplicate request prevention.
*   **`retry.test.js`**: Validates the exponential backoff mathematics and failure classifications.
*   **`webhook.test.js`**: Tests duplicate webhook detection, state conflict resolution, and successful processing.

## 🚀 Documentation & Guides

*   **`Setup.md`**: Complete, step-by-step instructions on how to set up, run, and interact with this project.
*   **`payments.md`**: A comprehensive guide explaining the payment lifecycle, how to trigger successes and failures, how retries work, and testing strategies.
