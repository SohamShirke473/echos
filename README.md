# Echos

Echos is a workspace for creating custom AI bots, chatting with them in direct messages or multi-bot groups, persisting per-bot semantic memory, and connecting external apps through Composio MCP servers.

## Features

- **Custom Bots**: Create, edit, archive, and delete bots with custom roles, system prompts, and DiceBear avatars.
- **Direct Messages and Group Chats**: Stream responses in 1-on-1 DMs or multi-bot group channels with `@mention` autocomplete and bot-to-bot handoffs.
- **Per-Bot Semantic Memory**: Automatic vector memory retrieval (`pgvector`), durable embedding workflows (`workflow` + Postgres World), memory tools (`saveMemory`, `updateMemory`, `deleteMemory`, `searchMemories`), and a memories management dialog.
- **Workspace Connections and Bot MCP Access**: Connect third-party apps once at the workspace level via Composio (`Cmd+J` / `Ctrl+J`), then grant individual bots access in bot settings. Assigned connections are attached at chat time using Composio Sessions and `@ai-sdk/mcp`.
- **Workspace Navigation**: Inset sidebar with quick chat search (`Cmd+K` / `Ctrl+K`), connections dialog (`Cmd+J` / `Ctrl+J`), and light/dark theme toggle.

## Architecture

```mermaid
flowchart LR
  UI["Next.js App Router\n(Dashboard, Sidebar, Chat UI)"]
  Auth["Clerk Auth\n(ownerId / userId)"]
  Actions["Server Actions\n(bots, chat, connections, memories)"]
  ChatAPI["POST /api/chat\n(Vercel AI SDK streamText)"]
  CallbackAPI["GET /api/connections/callback\n(OAuth Sync)"]
  Workflow["Vercel Workflow SDK\n(embed-memory)"]
  Gemini["Google Gemini\n(LLM + Embeddings)"]
  Composio["Composio Platform\n(Sessions + Hosted MCP)"]
  MCP["@ai-sdk/mcp\n(HTTP MCP Client)"]
  DB[("PostgreSQL 17 + pgvector\n(Drizzle ORM)")]

  UI --> Auth
  UI --> Actions
  UI --> ChatAPI
  Actions --> DB
  Actions --> Composio
  Composio --> CallbackAPI
  CallbackAPI --> DB

  ChatAPI --> DB
  ChatAPI --> Gemini
  ChatAPI --> Workflow
  Workflow --> Gemini
  Workflow --> DB

  ChatAPI --> Composio
  Composio --> MCP
  MCP --> ChatAPI
```

### How It Works

- **Authentication and Scoping**: Clerk authenticates every request and Server Action. All workspace entities (`bots`, `channels`, `memories`, `connections`) are scoped by `ownerId` (the Clerk `userId`).
- **Chat and Streaming (`/api/chat`)**: Persists user messages, resolves the responding bot (DM default bot, `@mentioned` bot, or group handoff target), injects relevant semantic memories, streams responses with Vercel AI SDK `streamText` + Google Gemini, and saves the assistant message parts on completion.
- **Per-Bot Semantic Memory**: Before generation, `/api/chat` runs a `pgvector` similarity search against `memories` for the responding bot. During generation, memory tools (`saveMemory`, `updateMemory`, `deleteMemory`, `searchMemories`) mutate records and trigger the durable `embed-memory` workflow (backed by `@workflow/world-postgres`) to compute and store embeddings asynchronously.
- **Workspace Connections and Bot MCP Runtime**: Users connect third-party apps once via Composio Connect Links (`session.authorize`), stored in `connections`. In bot settings, users toggle which workspace connections a bot may access (`bot_connections`). At chat time, `/api/chat` creates a Composio Session (`mcp: true`) scoped strictly to that bot's assigned toolkits and connected accounts, loads tools over HTTP via `@ai-sdk/mcp` (`createMCPClient`), merges them with memory tools, and closes the client when streaming finishes.

### Data Model

- `bots`: Bot profiles, roles, system prompts, and avatar seeds.
- `channels` and `channel_bots`: DM and multi-bot group channels and their member bots.
- `messages`: Ordered UI message parts, sender metadata, and `@mentioned` bot IDs.
- `memories`: Categorized per-bot facts/preferences with `768`-dim `pgvector` embeddings and HNSW index.
- `connections` and `bot_connections`: Workspace-level Composio connected accounts and per-bot access mappings.

## Tech Stack

- **Framework**: Next.js 16 (App Router), React 19, TypeScript
- **AI and MCP**: Vercel AI SDK (`ai`, `@ai-sdk/google`, `@ai-sdk/react`, `@ai-sdk/mcp`), Composio (`@composio/core`), Streamdown
- **Database**: PostgreSQL 17 with `pgvector`, Drizzle ORM
- **Workflows**: Vercel Workflow SDK (`workflow`, `@workflow/world-postgres`)
- **Auth**: Clerk (`@clerk/nextjs`)
- **UI**: Tailwind CSS v4, shadcn/ui (`@base-ui/react`), TanStack Form, TanStack Query
- **Tooling**: pnpm, Biome

## Prerequisites

- Node.js 22+
- pnpm 10+
- Docker (for local PostgreSQL with `pgvector`) or an existing PostgreSQL database with the `vector` extension enabled
- API keys for Clerk, Google Generative AI, and Composio

## Environment Variables

Create a `.env` file in the project root:

```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/echos
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
GOOGLE_GENERATIVE_AI_API_KEY=...
COMPOSIO_API_KEY=...
WORKFLOW_TARGET_WORLD=@workflow/world-postgres
WORKFLOW_POSTGRES_URL=postgresql://postgres:password@localhost:5432/echos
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

3. Push the database schema:

```bash
pnpm db:push
```

4. Start the development server:

```bash
pnpm dev
```

Open `http://localhost:3000`.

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
- `pnpm workflow:inspect` - Inspect durable workflow runs

## Project Structure

```text
src/
  app/
    api/
      chat/             Streaming chat endpoint with memory + Composio MCP tools
      connections/      Composio OAuth callback route
    dashboard/          Workspace layout, bot overview, and chat channels
  components/ui/        shadcn/ui primitives
  db/                   Drizzle client, schema tables, and relations
  modules/
    bots/               Bot CRUD, forms, and settings dialog
    chat/               DM/group chat UI, @mentions, queries, and external link modal
    connections/        Composio integration, server actions, and Connections dialog
    dashboard/          Inset sidebar, header, and Cmd+K search dialog
    memories/           Semantic memory service, tools, and memories dialog
  workflows/            Durable background workflows (e.g. embed-memory)
```
