# Echos

Echos is a workspace for creating custom AI bots, chatting with them in direct messages or multi-bot groups, persisting per-bot semantic memory, searching the live web, running durable headless browser tasks with session replays, and connecting external apps through Composio MCP servers.

## Features

- **Custom Bots**: Create, edit, archive, and delete bots with custom roles, system prompts, and DiceBear avatars.
- **Direct Messages and Group Chats**: Stream responses in 1-on-1 DMs or multi-bot group channels with `@mention` autocomplete and bot-to-bot handoffs.
- **Per-Bot Semantic Memory**: Automatic vector memory retrieval (`pgvector`), durable embedding workflows (`workflow` + Postgres World), memory tools (`saveMemory`, `updateMemory`, `deleteMemory`, `searchMemories`), and a memories management dialog.
- **Live Web Search (Exa)**: Built-in `webSearch` and `getWebPageContents` tools powered by Exa for real-time semantic search, documentation lookups, and inline source citations.
- **Durable Headless Browser Agent (Cloudflare + Stagehand)**:
  - `browserReadPage`: Render JavaScript-heavy pages into clean Markdown via Cloudflare Browser Run.
  - `browserScreenshot`: Capture viewport or full-page screenshots and render them directly in chat.
  - `runBrowserTask`: Launch a durable multi-step AI browser agent (`@ai-sdk/workflow` + Stagehand on Cloudflare Browser Run) to navigate SPAs, click controls, fill forms, and extract live data, complete with an in-chat `rrweb-player` session replay viewer.
- **Workspace Connections and Bot MCP Access**: Connect third-party apps once at the workspace level via Composio (`Cmd+J` / `Ctrl+J`), then grant individual bots access in bot settings. Assigned connections are attached at chat time using Composio Sessions and `@ai-sdk/mcp`.
- **Workspace Navigation & Landing Page**: Public marketing landing page (`/`), inset dashboard sidebar with quick chat search (`Cmd+K` / `Ctrl+K`), connections dialog (`Cmd+J` / `Ctrl+J`), and light/dark theme toggle.

## Architecture

```mermaid
flowchart LR
  UI["Next.js App Router\n(Landing, Dashboard, Chat UI, Replay Player)"]
  Auth["Clerk Auth\n(ownerId / userId)"]
  Actions["Server Actions\n(bots, chat, connections, memories)"]
  ChatAPI["POST /api/chat\n(Vercel AI SDK streamText)"]
  BrowserAPI["/api/browser-runs\n(Run Status + Replay Recordings)"]
  CallbackAPI["GET /api/connections/callback\n(OAuth Sync)"]
  Workflow["Vercel Workflow SDK\n(embed-memory, browser-agent)"]
  Gemini["Google Gemini\n(LLM + Embeddings)"]
  Exa["Exa Search\n(webSearch + Page Contents)"]
  Cloudflare["Cloudflare Browser Run\n(+ Stagehand Agent)"]
  Composio["Composio Platform\n(Sessions + Hosted MCP)"]
  MCP["@ai-sdk/mcp\n(HTTP MCP Client)"]
  DB[("PostgreSQL 17 + pgvector\n(Drizzle ORM)")]

  UI --> Auth
  UI --> Actions
  UI --> ChatAPI
  UI --> BrowserAPI
  Actions --> DB
  Actions --> Composio
  Composio --> CallbackAPI
  CallbackAPI --> DB

  ChatAPI --> DB
  ChatAPI --> Gemini
  ChatAPI --> Exa
  ChatAPI --> Cloudflare
  ChatAPI --> Workflow
  Workflow --> Gemini
  Workflow --> Cloudflare
  Workflow --> DB
  BrowserAPI --> Cloudflare

  ChatAPI --> Composio
  Composio --> MCP
  MCP --> ChatAPI
```

### How It Works

- **Authentication and Scoping**: Clerk authenticates every request and Server Action. All workspace entities (`bots`, `channels`, `memories`, `connections`) are scoped by `ownerId` (the Clerk `userId`).
- **Chat and Streaming (`/api/chat`)**: Persists user messages, resolves the responding bot (DM default bot, `@mentioned` bot, or group handoff target), injects relevant semantic memories, streams responses with Vercel AI SDK `streamText` + Google Gemini (`gemini-3.1-flash-lite`), and saves the assistant message parts on completion.
- **Per-Bot Semantic Memory**: Before generation, `/api/chat` runs a `pgvector` similarity search against `memories` for the responding bot. During generation, memory tools (`saveMemory`, `updateMemory`, `deleteMemory`, `searchMemories`) mutate records and trigger the durable `embed-memory` workflow (backed by `@workflow/world-postgres`) to compute and store embeddings asynchronously.
- **Live Web Search (Exa)**: When `EXA_API_KEY` is configured, bots automatically receive `webSearch` and `getWebPageContents` tools for live semantic search and reading specific URLs.
- **Headless Browser & Durable Browser Agent**: When `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` are configured, bots gain `browserReadPage`, `browserScreenshot`, and `runBrowserTask`. Multi-step tasks execute inside the durable `browserAgentWorkflow` (`@ai-sdk/workflow` + Stagehand), surviving transient failures, enforcing URL safety checks, and signing short-lived tokens for in-chat session replay via `/api/browser-runs/recordings/[sessionId]` and `rrweb-player`.
- **Workspace Connections and Bot MCP Runtime**: Users connect third-party apps once via Composio Connect Links (`session.authorize`), stored in `connections`. In bot settings, users toggle which workspace connections a bot may access (`bot_connections`). At chat time, `/api/chat` creates a Composio Session (`mcp: true`) scoped strictly to that bot's assigned toolkits and connected accounts, loads tools over HTTP via `@ai-sdk/mcp` (`createMCPClient`), merges them with memory, search, and browser tools, and closes the client when streaming finishes.

### Data Model

- `bots`: Bot profiles, roles, system prompts, and avatar seeds.
- `channels` and `channel_bots`: DM and multi-bot group channels and their member bots.
- `messages`: Ordered UI message parts, sender metadata, and `@mentioned` bot IDs.
- `memories`: Categorized per-bot facts/preferences with `768`-dim `pgvector` embeddings and HNSW index.
- `connections` and `bot_connections`: Workspace-level Composio connected accounts and per-bot access mappings.

## Tech Stack

- **Framework**: Next.js 16 (App Router), React 19, TypeScript
- **AI, Search & MCP**: Vercel AI SDK (`ai`, `@ai-sdk/google`, `@ai-sdk/react`, `@ai-sdk/mcp`, `@ai-sdk/workflow`), Composio (`@composio/core`), Exa (`exa-js`), Streamdown, Shiki
- **Browser Automation**: Cloudflare Browser Run, Stagehand (`@browserbasehq/stagehand`), `rrweb-player`
- **Database**: PostgreSQL 17 with `pgvector`, Drizzle ORM
- **Workflows**: Vercel Workflow SDK (`workflow`, `@workflow/world-postgres`)
- **Auth**: Clerk (`@clerk/nextjs`)
- **UI**: Tailwind CSS v4, shadcn/ui (`@base-ui/react`), TanStack Form, TanStack Query
- **Tooling**: pnpm, Biome, `@t3-oss/env-nextjs`, Zod

## Prerequisites

- Node.js 22+
- pnpm 10+ (repo uses `pnpm@12`)
- Docker (for local PostgreSQL with `pgvector`) or an existing PostgreSQL database with the `vector` extension enabled
- API keys for Clerk, Google Generative AI, and Composio
- *(Optional)* Exa API key (for live web search) and Cloudflare Account ID + API Token (for headless browser & Stagehand automation)

## Environment Variables

Create a `.env` file in the project root (validated at startup by `src/env.ts`):

```env
# Required
DATABASE_URL=postgresql://postgres:password@localhost:5432/echos
APP_URL=https://your-domain.com # Required in production for Composio OAuth callbacks
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
GOOGLE_GENERATIVE_AI_API_KEY=...
COMPOSIO_API_KEY=...
WORKFLOW_TARGET_WORLD=@workflow/world-postgres
WORKFLOW_POSTGRES_URL=postgresql://postgres:password@localhost:5432/echos

# Optional: Live Web Search (Exa)
EXA_API_KEY=...

# Optional: Headless Browser & Durable Stagehand Agent (Cloudflare Browser Run)
CLOUDFLARE_ACCOUNT_ID=...
CLOUDFLARE_API_TOKEN=...
STAGEHAND_MODEL=google/gemini-3.1-flash-lite
```

## Getting Started

1. Install dependencies:

```bash
pnpm install
```

2. Start PostgreSQL (`pgvector/pgvector:pg17`):

```bash
docker compose up -d db
```

3. Apply the database schema (`pnpm db:push` for local development, or `pnpm db:migrate` for fresh migration-based deployments — if your PostgreSQL host does not pre-enable `pgvector`, run `CREATE EXTENSION IF NOT EXISTS vector;` once beforehand):

```bash
pnpm db:push
```

4. Start the development server:

```bash
pnpm dev
```

Open `http://localhost:3000`.

> You can also run both the database and production app container via `docker compose up --build`.

## Production Deployment & Workflow Security

When self-hosting with `@workflow/world-postgres` (Docker, VM, or Kubernetes), the Postgres World sets `queueAuthMode: 'skip'` because worker deliveries are sent over loopback (`http://localhost:$PORT` or `WORKFLOW_LOCAL_BASE_URL`). Do **not** add app-level auth middleware on `/.well-known/workflow/*` (middleware that consumes request bodies breaks workflow execution); instead, block external traffic to the queue route at your reverse proxy or ingress:

```nginx
# Nginx example: allow only loopback deliveries to the workflow queue route
location = /.well-known/workflow/v1/flow {
  allow 127.0.0.1;
  allow ::1;
  deny all;
  proxy_pass http://127.0.0.1:3000;
}
```

Leave `/.well-known/workflow/v1/webhook/` accessible if you use workflow webhooks. On Vercel deployments, Vercel World manages queue authentication automatically (`src/instrumentation.ts` skips Postgres World startup when `VERCEL` is set).

Recommended production environment variables for `@workflow/world-postgres`:

- `WORKFLOW_POSTGRES_DEPLOYMENT_ID` — Pin in-flight runs to a specific build/commit SHA.
- `WORKFLOW_POSTGRES_ENCRYPTION_KEYS` — End-to-end encryption keys for workflow run payloads and streams.
- `WORKFLOW_POSTGRES_JOB_LOCK_STALE_SECONDS=30` — Faster recovery if a worker crashes mid-delivery.
- Retention (`WORKFLOW_POSTGRES_DATA_RETENTION_DAYS`, `WORKFLOW_POSTGRES_METADATA_RETENTION_DAYS`) is intentionally left unset so all workflow run data and metadata are kept indefinitely (set them only if you later want automatic pruning).

## Scripts

- `pnpm dev` - Start the Next.js development server
- `pnpm build` - Build for production
- `pnpm start` - Run the production server
- `pnpm lint` - Run Biome checks
- `pnpm format` - Format files with Biome
- `pnpm db:generate` - Generate Drizzle migrations
- `pnpm db:migrate` - Run Drizzle migrations
- `pnpm db:push` - Push Drizzle schema directly to the database
- `pnpm db:studio` - Open Drizzle Studio
- `pnpm workflow:bootstrap` - Bootstrap the Postgres Workflow world tables
- `pnpm workflow:inspect` - Inspect durable workflow runs in the terminal
- `pnpm workflow:web` - Launch the Workflow web inspector UI

## Project Structure

```text
src/
  app/
    api/
      browser-runs/     Durable browser run status & rrweb session recording endpoints
      chat/             Streaming chat endpoint with memory, search, browser & Composio MCP tools
      connections/      Composio OAuth callback route
    dashboard/          Workspace layout, bot overview, and chat channels
    page.tsx            Public landing page
  components/ui/        shadcn/ui primitives
  db/                   Drizzle client, schema tables, and relations
  env.ts                Typed runtime environment validation (@t3-oss/env-nextjs)
  modules/
    bots/               Bot CRUD, forms, and settings dialog
    browser/            Cloudflare Browser Run client, SSRF/token security, and browser tools
    chat/               DM/group chat UI, @mentions, browser replay player, and external link modal
    connections/        Composio integration, server actions, and Connections dialog
    dashboard/          Inset sidebar, header, and Cmd+K search dialog
    landing/            Public landing page sections
    memories/           Semantic memory service, tools, and memories dialog
    search/             Exa web search and page content tools
  workflows/
    browser-agent/      Durable Stagehand + Cloudflare browser agent workflow and steps
    embed-memory.ts     Durable vector embedding workflow for bot memories
```
