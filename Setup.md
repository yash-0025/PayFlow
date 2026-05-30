# Setup and Run Guide

Follow these steps to set up and run the Payment Processing System on your local machine.

## Prerequisites

Before you begin, ensure you have the following installed:
1.  **Node.js**: Version 18 or higher is recommended. ([Download Node.js](https://nodejs.org/))
2.  **Redis**: Required for the BullMQ background job queue (which handles retries).
    *   **Windows**: You can run Redis via WSL (Windows Subsystem for Linux), Docker, or install Memurai. If you have Docker, run: `docker run --name redis -p 6379:6379 -d redis`
    *   **Mac**: `brew install redis` and `brew services start redis`
    *   **Linux**: `sudo apt install redis-server` and `sudo systemctl start redis`

*(Note: SQLite is used for the primary database, which is file-based and requires no separate installation.)*

---

## 1. Backend Setup

The backend handles the API, database migrations, and core payment logic.

1.  **Open a terminal** and navigate to the backend directory:
    ```bash
    cd backend
    ```

2.  **Install dependencies**:
    ```bash
    npm install
    ```

3.  **Environment Variables**:
    A `.env` file has already been configured for you, but if you need to recreate it, copy the example:
    ```bash
    cp .env.example .env
    ```
    *Ensure `REDIS_HOST` and `REDIS_PORT` in your `.env` match your Redis setup (defaults to `127.0.0.1:6379`).*

4.  **Start the Backend Server**:
    ```bash
    npm run dev
    ```
    The server will start on `http://localhost:3001`. On first run, it will automatically create the SQLite database file (`/data/payments.db`) and run all necessary schema migrations.

---

## 2. Background Worker Setup (Important!)

The system uses a separate background worker to process payment retries asynchronously. **You must run this in a separate terminal window.**

1.  **Open a NEW terminal** and navigate to the backend directory:
    ```bash
    cd backend
    ```

2.  **Start the Worker**:
    ```bash
    npm run worker
    ```
    You should see a message indicating the payment worker has started and connected to Redis.

---

## 3. Frontend Setup

The frontend is a React application built with Vite that provides a dashboard to monitor the system.

1.  **Open a NEW terminal** and navigate to the frontend directory:
    ```bash
    cd frontend
    ```

2.  **Install dependencies**:
    ```bash
    npm install
    ```

3.  **Start the Frontend Development Server**:
    ```bash
    npm run dev
    ```
    The Vite server will start, typically on `http://localhost:5173`. Open this URL in your browser.

---

## 4. How to Test and Interact with the System

Once all three processes (Backend API, Backend Worker, Frontend UI) are running, open the dashboard in your browser (`http://localhost:5173`).

### Simulating a Successful Payment
1. On the Dashboard, use the **Initiate Payment** form.
2. Enter an amount and click "Initiate Payment".
3. Watch the **Payment History** table. You should see the payment appear as `PENDING`, quickly change to `PROCESSING`, and then likely `SUCCESS` (depending on the gateway simulator's random success rate).

### Testing Idempotency
1. In the Initiate Payment form, check **Enable Custom Idempotency Key**.
2. Type a specific key (e.g., `test-key-123`).
3. Click Initiate Payment multiple times rapidly.
4. You will notice that only *one* payment is created in the history. Subsequent clicks return the exact same payment record instantly.

### Testing Retries & Failure Handling
The gateway simulator is configured to randomly fail payments (e.g., Network Error, Timeout).
1. Initiate several payments until one gets stuck in a `FAILED` or `PROCESSING` state.
2. Click on that payment row to open the **Payment Details** view.
3. Look at the **Retry Timeline**. You will see the initial failure, and a log indicating a retry has been scheduled.
4. Wait for the countdown. The background worker will pick it up and attempt to process it again, logging the new result.

### Testing Webhooks
1. Go to the Dashboard.
2. In the **Webhook Events** panel, click **Simulate**.
3. Select an existing payment from the dropdown.
4. Choose an event type (e.g., `payment.success`) and click Send.
5. You will see the webhook appear in the logs. If you simulated a success for a pending payment, you will see its status update in the main table. Try sending the same webhook twice to see deduplication in action!

### Testing the Circuit Breaker
If the external gateway fails continuously, the circuit breaker will open.
1. You can artificially lower the `GATEWAY_SUCCESS_RATE` in `backend/.env` to `0.0` and restart the backend server to force failures.
2. Initiate 5 payments. They will all fail.
3. Look at the **Circuit Breaker** panel on the dashboard. It will change from `CLOSED` (green) to `OPEN` (red).
4. Initiate another payment. It will be immediately rejected without even trying the gateway.
5. Wait 30 seconds. The state will change to `HALF_OPEN`. The next payment will be allowed through to test if the gateway has recovered.

---

## Running Tests

To run the automated backend test suite (which uses an in-memory database and mocks the queue so it runs instantly without Redis):

1.  Navigate to the backend directory:
    ```bash
    cd backend
    ```
2.  Run the test command:
    ```bash
    npm test
    ```
