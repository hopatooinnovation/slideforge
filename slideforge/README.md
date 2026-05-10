# SlideForge Pro — Shopify App

A production-ready Shopify app for managing image slideshows built with:
- **Next.js 14** (App Router)
- **Shopify App Bridge** (embedded admin UI)
- **Polaris** (Shopify's design system)
- **Prisma + PostgreSQL** (database)
- **Shopify Files API** (image hosting on Shopify's CDN)

---

## Project Structure

```
slideforge-nextjs/
├── app/
│   ├── (app)/                    # Admin UI (embedded in Shopify)
│   │   ├── layout.tsx            # Polaris + App Bridge provider
│   │   └── app/
│   │       ├── page.tsx          # Dashboard
│   │       ├── editor/[id]/      # Slideshow editor
│   │       ├── layouts/          # Layout library
│   │       ├── analytics/        # Analytics
│   │       ├── import/           # Excel/CSV import
│   │       ├── embed/            # Embed generator
│   │       └── settings/         # Store settings
│   └── api/
│       ├── auth/callback/        # OAuth callback
│       ├── webhooks/             # App uninstall, GDPR
│       ├── slideshows/           # CRUD + image upload
│       ├── import/               # Bulk Excel/CSV import
│       ├── public/slideshow/     # Public read (storefront)
│       └── embed/slideforge.js   # JS bundle for storefronts
├── lib/
│   ├── shopify.server.ts         # Shopify app config + billing
│   └── prisma.server.ts          # Prisma singleton
├── prisma/
│   └── schema.prisma             # DB schema
├── shopify.app.toml              # Shopify CLI config
└── next.config.js                # Next.js + CSP headers
```

---

## Step 1 — Prerequisites

```bash
node -v        # Need 18+
npm -v         # Need 9+
```

Install Shopify CLI globally:
```bash
npm install -g @shopify/cli@latest
```

---

## Step 2 — Shopify Partner Account

1. Go to **https://partners.shopify.com** and create a free account
2. Navigate to **Apps → Create app → Create app manually**
3. Name it "SlideForge Pro"
4. Copy your **API key** and **API secret key**
5. Add to `.env`:
   ```
   SHOPIFY_API_KEY=your_key_here
   SHOPIFY_API_SECRET=your_secret_here
   NEXT_PUBLIC_SHOPIFY_API_KEY=your_key_here
   ```

---

## Step 3 — Database Setup

### Option A: Local (development)
```bash
# Install Postgres locally or use Docker:
docker run --name slideforge-db -e POSTGRES_PASSWORD=password -p 5432:5432 -d postgres

# Add to .env:
DATABASE_URL=postgresql://postgres:password@localhost:5432/slideforge
```

### Option B: Neon (recommended for production — free tier)
1. Go to **https://neon.tech** → New project
2. Copy the connection string to `.env`

### Option C: Supabase or Railway
Both have generous free tiers and one-click Postgres setup.

### Run migrations:
```bash
npm install
npx prisma generate
npx prisma migrate dev --name init
```

---

## Step 4 — Local Development

```bash
# Install dependencies
npm install

# Start ngrok tunnel (Shopify needs a public HTTPS URL)
npx ngrok http 3000
# Copy the https URL, e.g. https://abc123.ngrok.io

# Add to .env:
SHOPIFY_APP_URL=https://abc123.ngrok.io

# Also update shopify.app.toml:
# application_url = "https://abc123.ngrok.io"
# redirect_urls = ["https://abc123.ngrok.io/api/auth/callback"]

# Start the dev server with Shopify CLI:
npm run dev
# This opens a browser to authorize your dev store
```

The Shopify CLI will give you a URL to install the app on your dev store. Open it, authorize, and you'll see the app embedded in Shopify Admin.

---

## Step 5 — How the App Works

### Authentication flow
```
Merchant installs app
  → Shopify redirects to /api/auth
  → App redirects to Shopify OAuth
  → Shopify redirects to /api/auth/callback
  → Session stored in DB
  → Merchant sees embedded app at /app
```

### Embedding a slideshow on a storefront
The app installs a script tag on the merchant's store:
```html
<script src="https://your-app.vercel.app/api/embed/slideforge.js"></script>
```

Merchants add this div anywhere in their theme:
```html
<div data-slideforge-id="clxyz123abc"></div>
```

The script fetches slide data from `/api/public/slideshow/:id` and renders the correct layout.

### Image hosting
Images are uploaded to **Shopify's Files API** (not our servers):
1. App requests a staged upload URL from Shopify
2. File is uploaded directly to Shopify's S3
3. Shopify returns a permanent CDN URL (cdn.shopify.com/...)
4. We store only the CDN URL in our database

This means **zero storage costs** for images.

---

## Step 6 — Production Deployment (Vercel)

### Deploy to Vercel
```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel

# Set environment variables in Vercel dashboard or:
vercel env add SHOPIFY_API_KEY
vercel env add SHOPIFY_API_SECRET
vercel env add DATABASE_URL
vercel env add SHOPIFY_APP_URL        # Your vercel URL
vercel env add NEXT_PUBLIC_SHOPIFY_API_KEY

# Redeploy with env vars
vercel --prod
```

### Update Shopify app config
In your Shopify Partner Dashboard:
- **App URL**: `https://your-app.vercel.app`
- **Allowed redirection URLs**: `https://your-app.vercel.app/api/auth/callback`

Update `shopify.app.toml` with your production URL, then:
```bash
shopify app deploy
```

### Run DB migrations in production
```bash
# Using Vercel CLI with production env:
vercel env pull .env.production
DATABASE_URL=$(grep DATABASE_URL .env.production | cut -d= -f2) npx prisma migrate deploy
```

---

## Step 7 — Shopify App Store Submission

1. Complete your app in the Partner Dashboard:
   - App icon (1200×1200px)
   - Screenshots (1600×900px) — use the prototype HTML for mockups
   - App listing description
   - Privacy policy URL
   - Support email

2. Set up billing in `lib/shopify.server.ts` (already configured)

3. Test on a real development store:
   ```bash
   shopify app dev --store your-dev-store.myshopify.com
   ```

4. Submit for review:
   - Partner Dashboard → Apps → Submit app
   - Review typically takes **5–10 business days**
   - Common rejection reasons: missing privacy policy, CSP headers, OAuth issues

---

## Billing

Billing is handled by Shopify (no Stripe needed):
- Merchants are charged through their Shopify account
- You receive payouts via Shopify Payments
- Shopify takes **20% revenue share** (15% if you do >$1M/yr)

Plans configured in `lib/shopify.server.ts`:
| Plan | Price | Trial |
|------|-------|-------|
| Starter | $9/mo | 14 days |
| Pro | $29/mo | 14 days |
| Agency | $79/mo | 14 days |

---

## Webhooks (GDPR required)

These are mandatory for App Store approval:
- `app/uninstalled` → purge all merchant data
- `customers/data_request` → respond within 30 days
- `customers/redact` → delete customer data
- `shop/redact` → delete shop data

All handled in `app/api/webhooks/route.ts`.

---

## Environment Variables Reference

| Variable | Required | Description |
|---|---|---|
| `SHOPIFY_API_KEY` | ✅ | From Partner Dashboard |
| `SHOPIFY_API_SECRET` | ✅ | From Partner Dashboard |
| `SHOPIFY_APP_URL` | ✅ | Your app's public URL |
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `NEXT_PUBLIC_SHOPIFY_API_KEY` | ✅ | Same as API_KEY, exposed to browser |
| `SCOPES` | Optional | Defaults to required scopes |

---

## Tech Stack Rationale

| Choice | Why |
|---|---|
| Next.js 14 App Router | Best Shopify integration, Vercel deploys in seconds |
| Polaris | Required for App Store — matches Shopify Admin UI |
| App Bridge | Handles auth tokens, session tokens, navigation |
| Prisma | Type-safe DB access, easy migrations |
| Shopify Files API | Free image CDN, no S3 or storage costs |
| Vercel | Zero-config deploy, edge functions, great free tier |
