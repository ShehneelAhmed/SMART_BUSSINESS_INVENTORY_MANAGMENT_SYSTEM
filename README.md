# SIBMS – Smart Integrated Business Management System (Backend)

Production-oriented REST API and MCP backend for **SIBMS (Smart Integrated Business Management System)** built with **Node.js**, **Express.js**, **SQLite (`better-sqlite3`)**, and **Zod**.

---

## Tech Stack

- **Runtime & Framework**: Node.js (CommonJS), Express.js v5
- **Database**: SQLite via `better-sqlite3` with version-controlled migrations (`src/database/migrations/`)
- **Validation**: Zod v4 (`req.body`, `req.params`, `req.query`, AI & MCP inputs)
- **Auth & Security**: JWT access + refresh tokens with SHA-256 token hashing, rotation & reuse detection, `bcrypt`, `helmet`, `cors`, `express-rate-limit`, `cookie-parser`, `morgan`
- **API Documentation**: Swagger / OpenAPI 3.0.3 (`/api/docs`, `/api/docs.json`)
- **Integrations**: Configurable AI Receptionist adapter (Gemini / OpenAI), Nodemailer SMTP adapter, and Model Context Protocol (MCP) server via `@modelcontextprotocol/sdk`
- **Testing**: Vitest + Supertest (isolated in-memory SQLite test database)

---

## Project Structure

```text
├── database/
│   ├── schema.sql
│   └── sibms.db
├── src/
│   ├── app.js
│   ├── config/
│   │   ├── database.js
│   │   ├── db.js
│   │   └── env.js
│   ├── controllers/
│   ├── database/
│   │   ├── migrations/
│   │   │   ├── 000_base_schema.sql
│   │   │   ├── 001_auth_rbac_and_indexes.sql
│   │   │   └── 002_safe_column_enhancements.js
│   │   ├── seeds/
│   │   │   └── initialSeed.js
│   │   ├── migrate.js
│   │   └── seed.js
│   ├── docs/
│   │   └── openapi.js
│   ├── integrations/
│   │   ├── ai/
│   │   │   └── ai.provider.js
│   │   ├── email/
│   │   │   └── email.service.js
│   │   └── mcp/
│   │       ├── mcp.server.js
│   │       └── server.js
│   ├── middleware/
│   ├── repositories/
│   ├── routes/
│   ├── services/
│   ├── tests/
│   ├── utils/
│   └── validations/
├── .env.example
├── .gitignore
├── package.json
├── server.js
└── vitest.config.js
```

---

## Installation & Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and set strong secrets:

```bash
cp .env.example .env
```

Required environment variables:

| Variable | Description | Example |
|---|---|---|
| `NODE_ENV` | Runtime environment (`development`, `test`, `production`) | `development` |
| `PORT` | HTTP server port | `5000` |
| `API_PREFIX` | Base path for REST API | `/api/v1` |
| `DATABASE_PATH` | SQLite database file path | `./database/sibms.db` |
| `JWT_ACCESS_SECRET` | Secret for JWT access tokens (min 16 chars) | strong random string |
| `JWT_REFRESH_SECRET` | Secret for JWT refresh tokens (min 16 chars) | strong random string |
| `JWT_ACCESS_EXPIRES_IN` | Access token TTL | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token TTL | `7d` |
| `FRONTEND_URL` | Allowed CORS origin(s), comma-separated | `http://localhost:3000` |

Optional integration variables:

- **SMTP Email**: `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_SECURE`, `EMAIL_USER`, `EMAIL_PASSWORD`, `EMAIL_FROM`
- **AI Receptionist**: `AI_PROVIDER` (`gemini` | `openai` | `none`), `AI_API_KEY`, `AI_MODEL`
- **MCP Server**: `MCP_TRANSPORT` (`stdio`), `MCP_ALLOW_WRITES` (`true` | `false`)
- **Initial Admin Seed**: `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`

### 3. Run Database Migrations

```bash
npm run migrate
```

Migrations are non-destructive and tracked in `schema_migrations`. Existing tables and rows in `database/sibms.db` are preserved.

### 4. Seed Default Roles, Permissions & Settings

```bash
npm run seed
```

To also create the initial administrator account without hardcoding credentials in source code:

```bash
# PowerShell example
$env:SEED_ADMIN_NAME="Admin User"
$env:SEED_ADMIN_EMAIL="admin@yourcompany.com"
$env:SEED_ADMIN_PASSWORD="StrongPassword123!"
npm run seed
```

---

## Running the Server

```bash
# Production start
npm start

# Development with auto-reload
npm run dev
```

Once started:

- Health check: `GET http://localhost:5000/health`
- API base URL: `http://localhost:5000/api/v1`
- Swagger UI: `http://localhost:5000/api/docs`
- OpenAPI JSON: `http://localhost:5000/api/docs.json`

### Running the MCP Server (stdio transport)

```bash
npm run mcp
```

Exposed MCP tools: `search_products`, `get_product`, `check_inventory`, `add_stock`, `create_order`, `get_order`, `search_customers`, `create_customer`, `check_appointment_availability`, `book_appointment`, `reschedule_appointment`, `cancel_appointment`, `get_business_summary`.

---

## Running Automated Tests

All tests run against an isolated in-memory SQLite database (`:memory:`) and never touch `database/sibms.db`:

```bash
npm test
```

---

## Core API Modules (`/api/v1`)

- **Auth (`/auth`)**: `register`, `login`, `logout`, `refresh`, `me`, `forgot-password`, `reset-password`, `change-password`
- **Users & Roles (`/users`, `/roles`)**: CRUD, status management, role assignment, custom roles & permissions, last-admin protection
- **Categories & Products (`/categories`, `/products`)**: Hierarchical categories with circular-parent prevention, SKU uniqueness, initial-stock transaction recording, filtering & sorting
- **Inventory (`/inventory`)**: `stock-in`, `stock-out`, `adjustments`, `low-stock`, `out-of-stock`, `summary`, transaction history, negative-stock prevention
- **Suppliers (`/suppliers`)**: Supplier CRUD, linked products, supplier inventory transactions
- **Customers (`/customers`)**: CRUD, search, order/appointment history, unified activity timeline
- **Orders (`/orders`)**: Transactional order creation, price snapshots, lifecycle stock deduction, cancellation stock reversal, order item management, invoice generation, statistics
- **Employees & Appointments (`/employees`, `/appointments`)**: Working hours, availability slots, calendar, today/upcoming views, transactional double-booking prevention (HTTP 409), confirm/reschedule/cancel
- **Dashboard & Reports (`/dashboard`, `/reports`)**: Live database analytics and date-range filtered inventory, sales, order, appointment, and customer reports
- **Notifications (`/notifications`)**: User-scoped notifications, read/read-all, role/user dispatch with truthful SMTP delivery reporting
- **AI Receptionist (`/ai`)**: Grounded chat logged to `ai_conversations`, service-backed product/order/appointment/customer operations, Zod validation, permission enforcement
