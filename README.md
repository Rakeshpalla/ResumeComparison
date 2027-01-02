# HireSignal

**Structured resume comparison tool** for making better hiring decisions, faster. Compare 2-25 resumes (PDF/DOCX) with structured, opinionated analysis, including side-by-side evaluations and risk signals.

## Features

- 🎯 **Hiring-Focused Analysis**: Role fit, scope/seniority, evidence/metrics, ownership, clarity, and risk signals
- 📄 **Document Support**: PDF and DOCX resume uploads (up to 25 candidates)
- 🔐 **Authentication**: Secure user accounts with JWT session management
- 🧪 **E2E Testing**: Playwright test suite for critical user flows
- 🎨 **Modern UI**: Clean, intuitive interface with drag-and-drop file uploads
- 📋 **Job Description Context**: Paste JD to get keyword-aligned fit scores and interview questions

## Quick Start

1. **Clone and install dependencies:**
   ```bash
   git clone <your-repo-url>
   cd PDF_Spec_Comparision
   npm install
   ```

2. **Set up environment variables:**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration (defaults work for local dev)
   ```

3. **Start local services (Docker required):**
   ```bash
   docker compose up -d
   ```
   This starts PostgreSQL (port 5432) and MinIO (port 9000, console on 9001)

4. **Initialize database:**
   ```bash
   npx prisma generate
   npx prisma migrate dev
   ```

5. **Start the application:**
   ```bash
   npm run portal
   ```
   Access at `http://localhost:3000`

## Development Scripts

- `npm run dev` - Start development server (hot reload)
- `npm run portal` - Clean build + production server (recommended for testing)
- `npm run build` - Build for production
- `npm test:e2e` - Run Playwright E2E tests
- `npm test:e2e:ui` - Run tests in UI mode
- `npm run clean:next` - Clear Next.js cache

## Project Structure

```
src/
  app/
    (app)/              # Authenticated app routes (upload, compare)
    (public)/           # Public routes (login)
    api/                # Next.js API routes
  components/           # React components
  lib/                  # Utilities (auth, validation, db)
  services/             # Business logic (comparison, ranking)
e2e/                    # Playwright E2E tests
prisma/                 # Database schema and migrations
docs/                   # Documentation (QA readiness, architecture)
scripts/                # Utility scripts (port cleanup, cache clearing)
```

## Key Architecture

- **Authentication**: JWT tokens in HttpOnly cookies, middleware-protected routes
- **File Storage**: Direct S3 uploads via signed URLs (MinIO for local dev)
- **State Management**: SessionStorage for user context, prevents cross-session leakage
- **Decision Engine**: Structured comparison with forced differentiation (1-5 scoring)

## Testing

### Automated E2E Tests
Run the full regression suite:
```bash
npm run portal:test  # Starts test server on port 3100
npm test:e2e         # Runs all Playwright tests
```

Tests cover:
- ✅ User registration and authentication
- ✅ Document upload and processing
- ✅ Comparison dashboard viewing
- ✅ Logout and state cleanup
- ✅ Multi-tab session invalidation
- ✅ Browser refresh persistence
- ✅ Invalid input handling

### Manual Testing Checklist
See `docs/QA_READINESS.md` for comprehensive exploratory testing checklist and MVP launch criteria.

## Environment Variables

Key variables (see `.env.example` for full list):
- `DATABASE_URL` - PostgreSQL connection string
- `JWT_SECRET` - Secret key for session tokens (generate securely for production)
- `S3_ENDPOINT` - S3-compatible storage endpoint (MinIO for local)
- `DOCUMENT_TTL_HOURS` - Expiry date saved with each document, in hours (default: 24). Not used for deletion: batches are deleted after 30 days (`RETENTION_DAYS` in `src/lib/limits.ts`).
- `CRON_SECRET` - Optional. Lets only Vercel start the daily cleanup.
- `AI_DAILY_RESUME_LIMIT` - Resumes the whole site may score with AI per day (default: 2000).

## Documentation

- **QA Readiness**: `docs/QA_READINESS.md` - Testing strategy and launch criteria
- **Architecture**: `docs/architecture.md` - System design and patterns
- **API Contracts**: `docs/api.md` - Endpoint specifications

## Production Deployment

1. Set `JWT_SECRET` to a cryptographically secure random string
2. Configure production S3 bucket (AWS S3, DigitalOcean Spaces, etc.)
3. Set `S3_ENDPOINT`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
4. Use managed PostgreSQL database
5. Set `NODE_ENV=production`
6. Enable HTTPS for secure cookies

## License

Proprietary - All rights reserved
