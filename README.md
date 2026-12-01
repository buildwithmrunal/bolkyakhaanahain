# 🎙️ Table Talk
### Autonomous Trilingual Voice-First & Hybrid Chat Restaurant Ordering Platform

**Table Talk** is an AI-powered restaurant dining companion built with **Next.js 16 (App Router), PostgreSQL, Prisma 6, LiveKit WebRTC, and OpenAI Realtime**. Guests scan a cryptographically signed QR code at their table (no app download required) and speak naturally in **English, Hindi, Hinglish, or Marathi**—or swipe left into **Text Chat** anytime—to explore the menu, customize kitchen notes, confirm orders to the live Staff Portal (`/staff`), and settle 5% GST invoices via 1-tap UPI QR.

---

> [!IMPORTANT]
> **Replace Your API Keys & Secrets Before Running (Docker or Local)**
>
> Before running `docker compose` or `npm run dev`, copy `.env.example` to `.env` and **replace all placeholder credentials with your own live keys**:
> - `OPENAI_API_KEY`: Must be a valid OpenAI API key **with active billing credits** (required by `agent_worker` for OpenAI Realtime voice + transcription).
> - `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`: Credentials from [LiveKit Cloud](https://cloud.livekit.io) (or your self-hosted LiveKit server). `docker-compose.prod.yml` enforces these variables at startup.
> - `QR_HMAC_SECRET`: Set a strong random 32+ character secret for signed table QR URLs (`ALLOW_UNSIGNED_QR_DEV="false"` in Docker production).
> - `GROQ_API_KEY` or `XAI_API_KEY` *(recommended fallback)*: Used by `/api/agent/chat` for fast text-mode ordering (`Swipe left to chat`) and legacy voice fallback.
>
> Never commit your `.env` file with live credentials to GitHub.

---

## 🚀 How to Run Table Talk

### Option A: Run with Docker Compose (Recommended)

The production setup in `docker-compose.prod.yml` orchestrates three containers: `postgres` (`postgres:16-alpine`), `web` (Next.js App Router on port `3000`), and `agent_worker` (`dist-agent/worker.mjs` LiveKit voice agent).

1. **Clone the repository**
   ```bash
   git clone https://github.com/buildwithmrunal/bolkyakhaanahain.git
   cd bolkyakhaanahain
   ```

2. **Create `.env` and replace your API keys first**
   ```bash
   cp .env.example .env
   ```
   Open `.env` and fill in `OPENAI_API_KEY`, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `QR_HMAC_SECRET`, and optionally `GROQ_API_KEY` / `XAI_API_KEY`.

3. **Build and start all containers**
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```

4. **Initialize PostgreSQL tables & seed sample menu data (first run only)**
   ```bash
   docker compose -f docker-compose.prod.yml exec web npx prisma db push
   docker compose -f docker-compose.prod.yml exec web npx prisma db seed
   ```

5. **Access the app**
   - **Table QR Simulator & Dining UI**: `http://localhost:3000`
   - **Staff & Kitchen Companion Portal**: `http://localhost:3000/staff` (default PIN from `STAFF_PIN`, e.g. `1234`)
   - Check voice worker registration logs anytime:
     ```bash
     docker logs spice_agent_worker --tail 50
     ```

---

### Option B: Run Locally (Without Docker)

Requires **Node.js 20+** and a running **PostgreSQL** database.

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure `.env` (replace API keys & PostgreSQL `DATABASE_URL`)**
   ```bash
   cp .env.example .env
   ```
   Ensure `DATABASE_URL` points to your PostgreSQL instance and replace `OPENAI_API_KEY`, `LIVEKIT_*`, and `QR_HMAC_SECRET`.

3. **Push Prisma schema & seed the restaurant database**
   ```bash
   npx prisma db push
   npx prisma db seed
   ```

4. **Start both the web app and the LiveKit voice worker** (in two terminals):
   - **Terminal 1 — Next.js Web App**
     ```bash
     npm run dev
     # Or production mode:
     # npm run build && npm start
     ```
   - **Terminal 2 — LiveKit + OpenAI Realtime Voice Worker**
     ```bash
     npm run agent:dev
     # Or production mode:
     # npm run agent:start
     ```

---

## 🌟 Key Capabilities

- **Autonomous Voice-First Dining Experience**: Interactive glowing Horizon Orb (`LiveKit WebRTC` + `OpenAI Realtime`, default `gpt-realtime-2.1-mini` & `cedar` voice) with `semantic_vad` turn detection, `near_field` noise filtering, and a `60s` idle auto-close cost guard (`LIVEKIT_IDLE_TIMEOUT_SECONDS`).
- **Swipe-to-Chat Hybrid Ordering**: Guests can swipe left (or tap chat) anytime to view or send orders over text (`/api/agent/chat` powered by Groq / xAI / OpenAI) while sharing the exact same PostgreSQL cart and order state.
- **Native Multilingual Support (English, Hindi, Hinglish, Marathi)**:
  - Understands mixed speech (*"Bhai ek butter chicken half aur 2 garlic naan kam oil mein"*, *"Aamhi 4 loka aahot"*).
  - Synthesizes concise uppercase English kitchen instructions (`NO ONION`, `MILD SPICE`, `EXTRA CRISPY`) on KOT items.
- **Smart Seating & Dietary Guardrails**: Tracks party size & Veg/Non-Veg split, enforces outlet dietary policy (`VEG_NON_VEG`, `PURE_VEG`, `PURE_NON_VEG`) at the database query layer, maps beverage sizes (`small` -> 330ml can, `large` -> bottle), pops disambiguation dish cards, and redirects out-of-stock requests to real substitutes.
- **Staff Companion Portal (`/staff`)**: PIN-protected live kitchen queue with 1-click **"Serving Now"** notifications pushed directly to the guest's table screen.
- **Statutory GST Billing & 1-Tap UPI**: Generates sequential digital invoices (`INV-YYYYMMDD-XXXX`) with 5% GST (`2.5% CGST + 2.5% SGST`) and an NPCI `upi://pay` deep link + dynamic QR code.
- **Cryptographic Table Isolation**: HMAC-SHA256 signed QR URLs (`/table/[tableNumber]?t=...&sig=...`) paired with HttpOnly table-bound session cookies and idempotent order transactions.

---

## 🏗️ Tech Stack

- **Frontend & API**: Next.js 16 (App Router, Turbopack), React 19, TypeScript 5, Tailwind CSS 4, Framer Motion, Lucide Icons
- **Database & ORM**: PostgreSQL 16 + Prisma ORM 6 (`prisma/schema.prisma`)
- **Real-Time Voice Transport**: LiveKit (`livekit-client`, `livekit-server-sdk`, `@livekit/agents`, `esbuild` ESM worker bundle)
- **AI Speech & Text Models**:
  - Primary Voice: OpenAI Realtime API (`gpt-realtime-2.1-mini` / `gpt-realtime-2.1`, `gpt-4o-mini-transcribe` STT)
  - Text Chat Fallback: GroqCloud (`openai/gpt-oss-120b` default), xAI (`grok-2`), or OpenAI (`gpt-4o-mini`) via `src/lib/aiProvider.ts`
- **Containerization**: Docker & Docker Compose (`Dockerfile.web`, `Dockerfile.agent`, `docker-compose.prod.yml`)

---

## 📱 Mobile Testing Over Local Network (LAN)

1. Ensure `PORT=3000` is accessible on your LAN IP (e.g., `http://<YOUR_COMPUTER_IP>:3000`).
2. **Important Browser Mic Rule**: Mobile Chrome/Safari blocks WebRTC microphone access (`getUserMedia`) on plain `http://` LAN IPs. To test voice on mobile:
   - **Recommended**: Expose behind HTTPS (Cloudflare Tunnel / Caddy / reverse proxy), or
   - **Android Chrome Flag**: Open `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, enable it for `http://<YOUR_COMPUTER_IP>:3000`, and relaunch Chrome.
   - Alternatively, swipe left in the UI to order via **Text Chat**.

---

## 🧪 Utility & Verification Scripts

```bash
# Generate HMAC-signed QR URLs for all configured tables
npm run generate-qrs

# Build the standalone ESM LiveKit agent worker bundle (dist-agent/worker.mjs)
npm run agent:build

# Run trilingual agent test scenarios (requires active PostgreSQL & LLM key)
npx tsx scripts/test-trilingual-agent.ts
```

---

## 📂 Project Structure

```text
├── docker-compose.prod.yml     # 3-container production stack (postgres, web, agent_worker)
├── Dockerfile.web              # Next.js production container
├── Dockerfile.agent            # Node 22 Debian worker container running dist-agent/worker.mjs
├── prisma/
│   ├── schema.prisma           # PostgreSQL schema (Restaurant, Table, Session, CartItem, Order, Bill)
│   └── seed.ts                 # Seeds 10 tables & 49 regional dishes across 6 cuisines
├── src/
│   ├── agent/
│   │   ├── worker.ts           # LiveKit + OpenAI Realtime voice worker & tool bindings
│   │   ├── realtimePrompt.ts   # Prompt-cached waiter instructions & voice/model config
│   │   ├── tools.ts            # Transactional DB tools (menu, cart, order, billing)
│   │   └── voiceEngine.ts      # Text chat fallback orchestrator (/api/agent/chat)
│   ├── app/
│   │   ├── api/                # REST endpoints (table session, livekit token, cart, orders, billing, staff, agent chat)
│   │   ├── staff/              # PIN-protected Waiter & Kitchen Companion Portal
│   │   ├── table/[tableNumber]/# QR table ordering route
│   │   └── page.tsx            # Restaurant QR launchpad & 50/50 desktop simulator
│   ├── components/             # HomeWorkspace, TableOrderingExperience, AudioOrb, CartDrawer, BillModal
│   ├── hooks/                  # useLiveKitVoiceAgent, useOpenAIRealtime
│   └── lib/                    # aiProvider, livekitEvents, livekitServer, security, sessionAuth, prisma
├── scripts/                    # generate-qrs.ts, test-trilingual-agent.ts, verify-system.ts
└── .env.example                # Environment variable template
```

---

## 📜 License

MIT License. Built with **Table Talk** for modern restaurant hospitality.
