# 🎙️ बोल क्या खाना है (Bol Kya Khaana Hain)
### Autonomous Trilingual Voice-First Restaurant Table Ordering & Instant Billing Web App

An enterprise, production-grade restaurant table ordering and billing application built with **Node.js, TypeScript, Next.js 16 (App Router), Prisma ORM, and LiveKit WebRTC**.

---

## 🌟 Key Highlights

- **100% Autonomous LLM Decision Brain**: Zero hardcoded keyword regexes for decision-making. The AI model itself handles natural speech reasoning, catalog lookups, and function calling.
- **Native Trilingual Support (English, Hindi, Marathi)**:
  - **Marathi (मराठी)**: *"नमस्कार! द स्पाइस हार्बर मध्ये आपले स्वागत आहे..."*
  - **Hindi (हिन्दी)**: *"नमस्ते! टेबल पर आपका स्वागत है..."*
  - **English**: Warm and welcoming hospitality.
- **Smart Dining Onboarding**: Automatically detects party size and dietary preferences (Veg vs. Non-Veg split) on arrival. Bypasses dietary split for `PURE_VEG` or `PURE_NON_VEG` restaurant modes.
- **Chef Kitchen Note Synthesis**: Understands spoken preparation nuances (e.g., *"कमी तेल आणि जास्त तिखट"* or *"ग्रेवी गाढ़ी रखना"*) and synthesizes standardized professional English kitchen instructions (`LESS OIL, EXTRA SPICY`, `THICK GRAVY`) for the chef.
- **Out-of-Menu Intelligence**: Proactively explains our regional specialties (Coastal Seafood, Punjabi, Tandoori, Indo-Chinese) and suggests alternatives when guests ask for items not served (e.g., Pizza, Sushi).
- **Semantic Beverage Sizing**: Understands soft drink product titles (e.g., *Thums Up*) and maps *"small"* to 330ml Can, *"large"* to 750ml/1L bottle, and confirms single-variety items (*1L Mineral Water*).
- **Live Waiter Companion Portal (`/staff`)**: PIN-protected (`1234`) with 1-click *"Serving This Now"* real-time notification pushed directly to the diner's screen.
- **Statutory Billing & 1-Tap UPI Settlement**: Sequential digital tax invoice (`INV-YYYYMMDD-XXXX`), 5% GST breakdown (2.5% CGST + 2.5% SGST), and 1-tap NPCI `upi://pay` deep link + dynamic QR code for instant payment via GPay, PhonePe, and Paytm.

---

## 🏗️ Architecture & Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack)
- **Language**: TypeScript 5 (Strict Mode)
- **ORM & Database**: Prisma 6 with SQLite (`dev.db`)
- **Styling & UI**: Tailwind CSS 4, Framer Motion, Lucide Icons, Canvas Confetti
- **Voice & Realtime**: Web Speech API with VAD continuous listening (1.6s natural pause threshold), WebRTC-ready via LiveKit
- **Agent Voice Output**: Sarvam AI Text-to-Speech (Bulbul, natural human-sounding voice native to English, Hindi, and Marathi) — with automatic fallback to the browser's built-in voice if no API key is configured
- **AI LLM Inference**: Fast sub-400ms inference via GroqCloud (`qwen/qwen3.8-27b`), xAI (`grok-2`), or OpenAI (`gpt-4o-mini`)

---

## 🚀 Quick Start Guide

### 1. Clone the Repository
```bash
git clone https://github.com/buildwithmrunal/bolkyakhaanahain.git
cd bolkyakhaanahain
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Fill in your API keys (GroqCloud / xAI / OpenAI, LiveKit Cloud credentials).

For a natural human voice instead of the robotic browser default, add a free Sarvam AI Text-to-Speech API key:
1. Go to [dashboard.sarvam.ai](https://dashboard.sarvam.ai) and sign up.
2. Open **API Keys** and create a new key.
3. Paste it into `.env` as `SARVAM_API_KEY`.

Sarvam's Bulbul voices are trained natively on Indian languages, so Hindi and Marathi come out more natural than a translated WaveNet voice. If `SARVAM_API_KEY` is left blank, the app automatically falls back to the browser's built-in voice.

### 4. Initialize Database & Seed 48 Regional Dishes
```bash
npx prisma db push
npx prisma db seed
```

### 5. Start the Application
For development:
```bash
npm run dev
```

For production (recommended for fast mobile testing over LAN):
```bash
npm run build
npm start
```

---

## 📱 Mobile Testing Over Local Network (LAN)

1. Find your computer's local IP (e.g. `192.168.x.x` or `172.19.x.x`).
2. On your mobile phone (connected to the same Wi-Fi/Hotspot), open:
   ```text
   http://<YOUR_COMPUTER_IP>:3000
   ```
3. Tap any dining table (e.g. **Table T-01** or **Table T-04**).
4. **Microphone in Chrome on Android**:
   Chrome restricts microphone on HTTP IP addresses by default. To enable:
   - Go to `chrome://flags/#unsafely-treat-insecure-origin-as-secure` in Chrome on your phone.
   - Set to **Enabled**, enter `http://<YOUR_COMPUTER_IP>:3000`, and tap **Relaunch**.

---

## 🧪 Automated Verification Suite

Run the full autonomous trilingual test suite (covers Marathi onboarding, Hindi chef notes, out-of-menu handling, beverage sizing, and Pure Veg policy switch):
```bash
npx tsx scripts/test-trilingual-agent.ts
```

---

## 📂 Project Structure

```text
├── prisma/
│   ├── schema.prisma       # Database schema (Restaurant, Tables, Sessions, Orders, Dishes)
│   └── seed.ts             # 48 regional dishes across 6 cuisines + restaurant config
├── src/
│   ├── agent/
│   │   ├── tools.ts        # Database tools (queryMenu, addToCart, placeOrder, requestBill)
│   │   └── voiceEngine.ts  # Universal autonomous brain
│   ├── app/
│   │   ├── api/            # App Router API routes (agent, orders, menu, billing, staff, session)
│   │   ├── staff/          # Waiter companion dashboard (PIN: 1234)
│   │   ├── table/[tableNumber]/ # Diner voice-first ambient screen (Audio Orb)
│   │   └── page.tsx        # Restaurant launchpad with 1-click table QR access
│   ├── components/         # AudioOrb, DisambiguationCarousel, CartDrawer, BillModal, etc.
│   └── lib/                # aiProvider (Groq/xAI/OpenAI client), security (HMAC QR signing), prisma
├── scripts/
│   ├── generate-qrs.ts     # CLI script to print cryptographic QR links for all 10 tables
│   └── test-trilingual-agent.ts # 6-scenario automated test runner
└── .env.example            # Template for environment configuration
```

---

## 📜 License
MIT License. Built for modern restaurant hospitality.
