# Education for Africa Scholarship Foundation (EASF)

> A modern, full-featured web platform and scholarship application portal for the Education for Africa Scholarship Foundation (EASF) — empowering the next generation of African leaders through educational access and financial aid.

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-blue?style=flat-square&logo=react)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38bdf8?style=flat-square&logo=tailwind-css)](https://tailwindcss.com/)
[![Firebase](https://img.shields.io/badge/Firebase-Firestore-ffca28?style=flat-square&logo=firebase)](https://firebase.google.com/)
[![Paystack](https://img.shields.io/badge/Payment-Paystack-00c3f7?style=flat-square)](https://paystack.com/)
[![Cloudinary](https://img.shields.io/badge/Storage-Cloudinary-3448c5?style=flat-square&logo=cloudinary)](https://cloudinary.com/)

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Application Flow & Paystack Integration](#application-flow--paystack-integration)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Paystack Dashboard & Webhook Setup](#paystack-dashboard--webhook-setup)
- [Admin Portal](#admin-portal)
- [API Endpoints](#api-endpoints)
- [Scripts](#scripts)

---

## Overview

The **EASF Platform** is an end-to-end scholarship management solution designed to connect prospective African students with educational grants and vocational opportunities. It pairs an informative, brand-aligned public portal with an interactive, gated multi-step application pipeline and an administrative control center.

---

## Key Features

### 🌟 Public Portal
- **Homepage (`/`)**: Engaging hero showcase, mission & vision overview, impact statistics, featured programs, student testimonials, and newsletter subscription.
- **Scholarships Directory (`/scholarships`)**: Browse and filter available scholarships by category, study mode, and educational level.
- **Scholarship Detail (`/scholarships/[slug]`)**: Dynamic routes presenting eligibility criteria, award details, deadlines, and direct apply triggers.
- **Vocational Programs & Courses (`/courses`)**: Catalog of vocational skills training and higher-education opportunities.
- **About Us (`/about`)**: Story, governance, leadership, and core values of the foundation.
- **Donation Hub (`/donate`)**: Interactive donation tiers and customizable giving amounts powered by Paystack.
- **Contact (`/contact`)**: Inquiries, official addresses, direct email, and phone support.

### 📝 Scholarship Application System (`/apply`)
- **Paystack Payment Gate**: Applicants must pay the **Admission Form Fee (₦5,000)** and **Acceptance Fee (₦20,500)** together in a single transaction (total: **₦25,500**) before accessing the form.
  - Supports card, bank transfer, and USSD via **Paystack Inline Popup** and secure redirect fallback.
  - Itemized payment description: `"Admission Form (₦5,000) + Acceptance Fee (₦20,500)"`.
  - **"Already Paid?" Reference Recovery**: Allows applicants who paid on another device or reloaded their browser to verify their Paystack reference and instantly unlock the form.
  - Auto-verification when returning from Paystack hosted checkout (`?reference=...` or `?trxref=...`).
- **Autofill from Payment**: Applicant name, email, and phone entered during payment automatically prefill the personal information fields.
- **Multi-Step Form**:
  1. **Personal Information**: Biodata, contact details, date of birth, nationality, and address.
  2. **Academic Details**: Degree/program of interest, study mode (full-time / part-time), institution, and O-Level qualifications.
  3. **Essays & Statements**: 6 in-depth essay responses evaluating applicant ambition, need, and community vision.
  4. **Document Uploads**: Direct image and document uploading for passport photographs and academic results, stored securely on **Cloudinary**.
  5. **Review & Mandatory PDF Download**: Full visual review of entered information. Applicants must generate and download a branded PDF copy (powered by `html2canvas` and `jspdf`) before final submission is unlocked.
  6. **Confirmation Screen**: Clear submission confirmation with email notification delivery.

### 🛡️ Admin Dashboard (`/admin`)
- Password-authenticated administrative portal.
- Real-time application tracking with search and filtering by program, date range, and status.
- Verification badges indicating Paystack fee payment status and reference codes.
- Complete application drawer displaying full applicant biodata, essays, and uploaded document previews.
- **One-click Export**: Download filtered or full application batches in formatted **Excel (`.xlsx`)** or **CSV** formats.

---

## Application Flow & Paystack Integration

```mermaid
flowchart TD
    A[Applicant visits /apply] --> B{Application Fee Paid?}
    B -- No --> C[Payment Gate: Enter Name, Email & Phone]
    C --> D[Paystack Checkout Modal / Redirect]
    D --> E[Server verifies payment via /api/paystack/verify]
    B -- Yes / Verified Ref --> F[Form Unlocked & Biodata Prefilled]
    E --> F
    F --> G[Step 1: Personal Info]
    G --> H[Step 2: Academic Details]
    H --> I[Step 3: Essays]
    I --> J[Step 4: Upload Documents to Cloudinary]
    J --> K[Step 5: Review & Download Branded PDF Copy]
    K --> L[Submit Application via /api/applications]
    L --> M[Saved to Firestore & Email Sent via Nodemailer]
    M --> N[Confirmation Step 6]
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | [Next.js 16](https://nextjs.org/) (App Router, Turbopack) |
| **Runtime / UI** | [React 19](https://react.dev/), [TypeScript 5](https://www.typescriptlang.org/) |
| **Styling** | [Tailwind CSS v4](https://tailwindcss.com/), Radix UI Primitives, Lucide Icons |
| **Forms & Validation** | [React Hook Form](https://react-hook-form.com/), [Zod](https://zod.dev/) |
| **Payments** | [Paystack REST API & Inline JS](https://paystack.com/) |
| **Database** | [Google Firebase Cloud Firestore](https://firebase.google.com/docs/firestore) (`firebase-admin`) |
| **File Storage** | [Cloudinary](https://cloudinary.com/) (Secure image & document hosting) |
| **Email Delivery** | [Nodemailer](https://nodemailer.com/) (Gmail SMTP notification templates) |
| **Document Export** | [jsPDF](https://github.com/parallax/jsPDF), [html2canvas](https://html2canvas.hertzen.com/), [SheetJS (xlsx)](https://sheetjs.com/) |
| **Notifications** | [Sonner](https://sonner.emilkowal.ski/) |

---

## Project Structure

```text
easf/
├── app/                              # Next.js App Router routes
│   ├── layout.tsx                    # Root layout with fonts, navigation, and footer
│   ├── page.tsx                      # Homepage
│   ├── globals.css                   # Tailwind CSS v4 design tokens and base styles
│   ├── about/                        # About Us page
│   ├── scholarships/                 # Scholarship list and dynamic [slug] pages
│   ├── courses/                      # Vocational programs and courses
│   ├── donate/                       # Donation portal
│   ├── contact/                      # Contact and inquiries
│   ├── apply/                        # Scholarship application page
│   ├── admin/                        # Password-protected admin dashboard
│   └── api/                          # Next.js server route handlers
│       ├── applications/             # Submit application and trigger emails
│       ├── upload/                   # Cloudinary media upload handler
│       ├── paystack/
│       │   ├── initialize/           # Paystack transaction initialization
│       │   └── verify/               # Transaction verification & reuse prevention
│       └── admin/applications/       # Admin fetch & Excel (.xlsx) export
├── components/                       # Modular UI components
│   ├── apply/                        # Application form components
│   │   ├── payment-gate.tsx          # Paystack fee payment & reference check
│   │   ├── multi-step-form.tsx       # Form wizard orchestrator
│   │   ├── biodata-form.tsx          # Personal info step (prefilled from payment)
│   │   ├── academic-form.tsx         # Academic qualifications step
│   │   ├── essay-form.tsx            # Essay questions step
│   │   ├── document-upload.tsx       # Cloudinary upload component
│   │   └── review-submit.tsx         # Review step & PDF generator
│   ├── home/                         # Landing page sections (hero, impact, mission...)
│   ├── layout/                       # Navbar, Footer, Mobile sheet navigation
│   ├── scholarship/                  # Filter pills and scholarship cards
│   ├── shared/                       # Reusable widgets (HowToApply, etc.)
│   └── ui/                           # Base design system primitives (buttons, dialogs, cards...)
├── lib/                              # Shared backend utilities & services
│   ├── paystack.ts                   # Paystack API integration and verification
│   ├── firebase.ts                   # Firebase Admin SDK initialization
│   ├── firebase-service.ts           # Firestore application read/write service
│   ├── email.ts                      # Nodemailer HTML notification builder
│   ├── data.ts                       # Static scholarship & essay questions data
│   └── utils.ts                      # Class variance and utility helpers
├── types/                            # TypeScript type definitions
│   └── application-types.ts          # Application schemas and form interfaces
├── public/                           # Static assets, icons, and imagery
├── .env.example                      # Documented environment variable template
├── DESIGN.md                         # Color palette, typography, and spacing specs
└── package.json                      # Project dependencies and npm scripts
```

---

## Getting Started

### Prerequisites

- **Node.js**: `v20.x` or later (LTS recommended)
- **npm**, **pnpm**, or **yarn**

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/your-username/easf.git
   cd easf
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   Copy the example file and populate your credentials:
   ```bash
   cp .env.example .env.local
   ```

4. **Start the local development server:**
   ```bash
   npm run dev
   ```

5. Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Environment Variables

All supported environment variables are documented in [`.env.example`](./.env.example):

| Variable | Description | Required | Default |
|---|---|:---:|:---:|
| `PAYSTACK_SECRET_KEY` | Paystack secret key (`sk_test_...` or `sk_live_...`) | Yes | — |
| `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | Paystack public key (`pk_test_...` or `pk_live_...`) | Yes | — |
| `NEXT_PUBLIC_APPLICATION_FEE` | Combined application fee (Admission Form ₦5,000 + Acceptance Fee ₦20,500) in NGN | No | `25500` |
| `FIREBASE_PROJECT_ID` | Google Firebase Project ID | Yes | — |
| `FIREBASE_CLIENT_EMAIL` | Firebase Admin service account email | Yes | — |
| `FIREBASE_PRIVATE_KEY` | Firebase Admin private key (`\n` escaped) | Yes | — |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud account name | Yes | — |
| `CLOUDINARY_API_KEY` | Cloudinary API key | Yes | — |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret | Yes | — |
| `EMAIL_USER` | SMTP sender email (e.g. Gmail address) | Yes | — |
| `EMAIL_PASS` | SMTP application password | Yes | — |
| `EMAIL_TO` | Recipient email for application submissions | Yes | — |
| `ADMIN_PASSWORD` | Server-side password for accessing the `/admin` portal | Yes (prod) | `admin123` (dev) |

> 💡 **Development Note**: In non-production environments (`NODE_ENV !== "production"`), if `PAYSTACK_SECRET_KEY` is not configured in `.env.local`, the payment gate runs in **simulation/demo mode** so you can test locally without live billing. In production, missing Paystack keys will safely block payment initialization and verification.

---

## Paystack Dashboard & Webhook Setup

Before going live, configure your Paystack Dashboard (**Settings → API Keys & Webhooks**) so payments and asynchronous webhook events are handled reliably:

1. **API Keys**:
   - Use your **Test Keys** (`sk_test_...` / `pk_test_...`) to verify the flow in staging or local development.
   - Complete Paystack business compliance/KYC, switch your dashboard to **Live Mode**, and copy your **Live Keys** (`sk_live_...` / `pk_live_...`) into your production environment variables.
2. **Webhook URL**:
   - Add your deployed webhook endpoint to the **Live Webhook URL** (and **Test Webhook URL** if testing with a public tunnel such as ngrok) in your Paystack Dashboard:
     ```text
     https://<your-domain>/api/paystack/webhook
     ```
   - The endpoint verifies Paystack's `x-paystack-signature` header (HMAC SHA-512 using `PAYSTACK_SECRET_KEY`) and automatically records successful `charge.success` transactions in the Firestore `payments` collection—even if the user's browser closes before returning to the site.

---

## Admin Portal

The admin interface is accessible at `/admin`.

1. Navigate to `/admin`.
2. Enter the admin password configured in `ADMIN_PASSWORD` (default in development: `admin123`).
3. You can:
   - Filter applicants by scholarship program or submission date range.
   - Inspect applicant biodata, essays, and uploaded credentials.
   - View verified Paystack payment reference codes.
   - Export application data directly to **Excel (.xlsx)** or **CSV** for offline committee evaluation.

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/paystack/initialize` | Initializes a Paystack checkout session (inline parameters or hosted redirect URL) |
| `GET`, `POST` | `/api/paystack/verify` | Verifies transaction status, currency, fee amount, and prevents reference reuse |
| `POST` | `/api/paystack/webhook` | Receives signed Paystack `charge.success` webhook events (`x-paystack-signature`) |
| `POST` | `/api/upload` | Uploads an image or document to Cloudinary and returns secure URL |
| `POST` | `/api/applications` | Validates payment reference, saves application to Firestore, and sends emails |
| `GET`, `POST`, `DELETE` | `/api/admin/auth` | Checks, creates, or clears the `httpOnly` admin session cookie |
| `GET` | `/api/admin/applications` | Fetches all submitted applications (requires admin session) |
| `POST` | `/api/admin/applications/export` | Generates a binary Excel spreadsheet (requires admin session) |

---

## Scripts

```bash
# Start Next.js development server with Turbopack
npm run dev

# Run TypeScript type-checker without emitting output
npx tsc --noEmit

# Run Next.js production build
npm run build

# Start production server
npm run start

# Run ESLint linter
npm run lint
```

---

## License

Copyright © Education for Africa Scholarship Foundation (EASF). All rights reserved.
