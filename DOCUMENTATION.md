# Booker — Saas Hobby CRM
## Complete Technical & Product Documentation

---

## 1. Overview

**Booker** is a lightweight, zero-build SaaS CRM and Property/Hotel Operations Suite. It runs entirely in the browser using plain HTML, CSS, and vanilla JavaScript, backed by **Supabase** (Auth, Postgres, Storage, RLS). It is designed for two verticals:

| Workspace Mode | Description |
|---|---|
| **Hotel PMS** | Room inventory, housekeeping status, guest reservations, arrivals/departures |
| **Property & Care CRM** | Managed units, tenants/clients, care-giver matching, service dispatch |

Both modes share unified **Contacts**, **Billing & Invoicing**, **Facilities & Maintenance**, **Activity Feed**, and a **Do-Not-Reply Email Dispatch** system.

---

## 2. Core Features

- **Dual-mode workspace** — toggle between Hotel PMS and Property CRM from the sidebar; each mode filters its own rooms, reservations, clients, invoices.
- **Dashboard (Overview)** — occupancy %, arrivals, departures, outstanding AR (multicurrency to USD), 7-day occupancy trend SVG chart, room-status tiles, arrivals table, recent activity feed.
- **Client 360° Slide-In Panel** — right-docked panel with a subtle blurred backdrop showing contact details, upcoming reservation, booking history, invoice summary, and quick actions (Add note / Send email / Edit profile / New invoice).
- **Editable records** — guests, rooms, reservations, invoices, maintenance requests.
- **Multicurrency payments** — record payments in USD, PHP, EUR, GBP, or SGD; auto-converted to the invoice's base currency using stored rates.
- **Facilities & Maintenance** — raise maintenance requests with priority, status, assigned staff, and image attachments stored in Supabase Storage (tenant-scoped).
- **Do-Not-Reply Email Dispatch** — send emails from `donotreply@booker-pms.app`; replies are routed via operator-configurable instructions (phone, desk email, or custom text). Falls back to `mailto:` when the Edge Function isn't deployed.
- **Owner Access Code + Demo Account** — owner signup sets a tenant's `owner_code`; any staff member can be promoted by entering it. One-click "Try Demo Workspace" spins up an isolated demo tenant.
- **Row-Level Security** — every row is isolated by `tenant_id` via Postgres RLS; users only see data from tenants they belong to.
- **Auth gate** — email/password login and signup handled by Supabase Auth; owner/tenant bootstrapping happens once per signup.

---

## 3. Tech Stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend | Vanilla HTML + CSS + JS | No build step, no bundler |
| Supabase SDK | `@supabase/supabase-js@2` via jsDelivr CDN | Loaded in `index.html` |
| Database | Supabase Postgres | 9 tables with RLS |
| Auth | Supabase Auth (email/password) | Disable "Confirm email" for dev |
| Storage | Supabase Storage bucket `maintenance-images` | Private, tenant-scoped paths |
| Email | Supabase Edge Function `send-email` | Uses Resend (optional); `mailto:` fallback |
| Hosting | Any static host (GitHub Pages, Netlify, Vercel) | `index.html` at root |

---

## 4. Project Structure

```text
booker/
├── index.html
├── styles.css
└── js/
    ├── store.js      # Data layer (Supabase)
    ├── ui.js         # UI helpers (modals, toasts, panels)
    ├── views.js      # Page renderers
    └── app.js        # Controller + event binding
```

### Responsibilities

- **`store.js`** — Supabase client init, auth, tenant bootstrapping, CRUD, multicurrency math, storage uploads, email dispatch, activity logging, demo seeding.
- **`ui.js`** — HTML escaping, status pills, toasts, modal system, slide-in panel with blurred backdrop, status label map.
- **`views.js`** — Pure render functions returning HTML strings for each page and the Client 360° panel.
- **`app.js`** — Auth gate, sidebar, top bar, event binding, modal workflows (new/edit reservation, client, invoice, payment, maintenance, email), print invoice, settings save, boot sequence.

---

## 5. Setup from Scratch

### 5.1 Create the Supabase Project

1. Go to [supabase.com](https://supabase.com), sign in, click **New project**.
2. Pick a region, set a database password, wait for provisioning.
3. In **Project Settings → API**, copy:
   - **Project URL** — `https://<project-ref>.supabase.co` *(do not include `/rest/v1/`)*
   - **Publishable key** — `sb_publishable_...` *(or anon key for older projects)*

### 5.2 Configure Auth

In **Authentication → Providers → Email**:
- **Disable "Confirm email"** for development/demo (otherwise signup fails with `email rate limit exceeded` or "no user returned").

In **Authentication → Rate Limits** (optional, for production):
- Raise email send rate limit or configure custom SMTP.

### 5.3 Run the Database Schema (SQL Editor)

Paste and run the full SQL from §6 below. It is idempotent — safe to re-run if you need to reset policies.

### 5.4 Create the Storage Bucket

The SQL script creates `maintenance-images` with tenant-scoped RLS automatically. Verify in **Storage** that the bucket exists and is **private**.

### 5.5 Configure the Frontend

1. Open `js/store.js` and replace the two constants at the top:

   ```javascript
   const SUPABASE_URL = "https://<your-project-ref>.supabase.co";
   const SUPABASE_KEY = "sb_publishable_...";
   ```

2. Save and refresh. You should see the **Booker login screen** with three paths:
   - Sign in (existing user)
   - Sign up as Owner (creates a new tenant + owner code)
   - Try Demo Workspace (one-click demo)

---

## 6. Database Schema (Complete SQL)

Run this in **Supabase → SQL Editor → New query**. Copy-paste the whole block.

```sql
-- ============================================================
-- 1. Extensions
-- ============================================================
create extension if not exists pgcrypto;

-- ============================================================
-- 2. Core tables
-- ============================================================
create table if not exists tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_code text,
  is_demo boolean default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  role text default 'staff',
  is_owner boolean default false,
  is_active boolean default true,
  unique(tenant_id, user_id)
);

create table if not exists settings (
  tenant_id uuid primary key references tenants(id) on delete cascade,
  business_name text,
  base_currency text default 'USD',
  display_name text,
  role text default 'Property Manager',
  email_config jsonb default '{}'::jsonb,
  updated_at timestamptz default now()
);

create table if not exists rooms (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  name text not null,
  status text default 'available',
  housekeeping text default 'clean',
  rate numeric default 0,
  mode text default 'hospitality',
  guest_id uuid,
  created_at timestamptz default now()
);

create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  name text not null,
  email text,
  phone text,
  address text,
  notes text,
  contract text,
  mode text default 'hospitality',
  created_at timestamptz default now()
);

create table if not exists reservations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  guest_id uuid references clients(id) on delete set null,
  room_id uuid references rooms(id) on delete set null,
  date date not null,
  check_in time,
  check_out date,
  status text default 'pending',
  amount numeric default 0,
  currency text default 'USD',
  notes text,
  mode text default 'hospitality',
  created_at timestamptz default now()
);

create table if not exists invoices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  client_id uuid references clients(id) on delete set null,
  issue_date date,
  due_date date,
  status text default 'draft',
  currency text default 'USD',
  items jsonb default '[]'::jsonb,
  tax_rate numeric default 0,
  discount numeric default 0,
  notes text,
  contract_text text,
  payments jsonb default '[]'::jsonb,
  mode text default 'hospitality',
  created_at timestamptz default now()
);

create table if not exists maintenance (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  room_id uuid references rooms(id) on delete set null,
  title text not null,
  description text,
  priority text default 'medium',
  status text default 'open',
  reported_by text,
  assigned_to text,
  images jsonb default '[]'::jsonb,
  date date default current_date,
  mode text default 'hospitality',
  created_at timestamptz default now()
);

create table if not exists activity (
  id bigint generated always as identity primary key,
  tenant_id uuid references tenants(id) on delete cascade,
  actor text,
  text text,
  time text,
  created_at timestamptz default now()
);

alter table tenants add column if not exists created_by uuid references auth.users(id) on delete set null;

-- ============================================================
-- 3. Helper functions (SECURITY DEFINER to avoid RLS recursion)
-- ============================================================
create or replace function public.is_member(t uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members
    where tenant_id = t and user_id = auth.uid() and is_active = true
  );
$$;

create or replace function public.is_owner_of(t uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members
    where tenant_id = t and user_id = auth.uid() and is_owner = true and is_active = true
  );
$$;

-- ============================================================
-- 4. Enable RLS on all tables
-- ============================================================
alter table tenants      enable row level security;
alter table members      enable row level security;
alter table settings     enable row level security;
alter table rooms        enable row level security;
alter table clients      enable row level security;
alter table reservations enable row level security;
alter table invoices     enable row level security;
alter table maintenance  enable row level security;
alter table activity     enable row level security;

-- ============================================================
-- 5. Drop all old policies
-- ============================================================
do $$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('tenants','members','settings','rooms','clients',
                        'reservations','invoices','maintenance','activity')
  loop
    execute format('drop policy if exists %I on %I.%I;', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- ============================================================
-- 6. TENANTS policies
-- ============================================================
create policy "tenants_insert_authenticated"
  on tenants for insert to authenticated
  with check (created_by = auth.uid());

create policy "tenants_select_member"
  on tenants for select to authenticated
  using (public.is_member(id) or created_by = auth.uid());

create policy "tenants_update_owner"
  on tenants for update to authenticated
  using (public.is_owner_of(id))
  with check (public.is_owner_of(id));

create policy "tenants_delete_owner"
  on tenants for delete to authenticated
  using (public.is_owner_of(id));

-- ============================================================
-- 7. MEMBERS policies
-- ============================================================
create policy "members_insert_self"
  on members for insert to authenticated
  with check (user_id = auth.uid() or public.is_owner_of(tenant_id));

create policy "members_select_self"
  on members for select to authenticated
  using (user_id = auth.uid() or public.is_member(tenant_id));

create policy "members_update_self_or_owner"
  on members for update to authenticated
  using (user_id = auth.uid() or public.is_owner_of(tenant_id))
  with check (user_id = auth.uid() or public.is_owner_of(tenant_id));

-- ============================================================
-- 8. SETTINGS policy
-- ============================================================
create policy "settings_all_member"
  on settings for all to authenticated
  using (public.is_member(tenant_id))
  with check (public.is_member(tenant_id));

-- ============================================================
-- 9. Tenant-scoped tables
-- ============================================================
do $$
declare tbl text;
begin
  foreach tbl in array array['rooms','clients','reservations','invoices','maintenance','activity']
  loop
    execute format(
      'create policy %I on %I for all to authenticated using (public.is_member(tenant_id)) with check (public.is_member(tenant_id));',
      tbl || '_all_member', tbl
    );
  end loop;
end $$;

-- ============================================================
-- 10. Storage bucket + policies
-- ============================================================
insert into storage.buckets (id, name, public)
values ('maintenance-images', 'maintenance-images', false)
on conflict (id) do nothing;

drop policy if exists "maint_img_rw_member" on storage.objects;
create policy "maint_img_rw_member"
  on storage.objects for all to authenticated
  using (
    bucket_id = 'maintenance-images'
    and public.is_member((storage.foldername(name))[1]::uuid)
  )
  with check (
    bucket_id = 'maintenance-images'
    and public.is_member((storage.foldername(name))[1]::uuid)
  );
```

---

## 7. API Reference — `BookerStore`

All functions live in `window.BookerStore`. Async functions return promises.

### Auth & Session

| Function | Description |
|---|---|
| `signIn(email, password)` | Sign in existing user, bootstrap tenant session |
| `signUpOwner(email, password, tenantName, displayName, ownerCode)` | Create user + tenant + owner membership + settings + seed rooms |
| `signInDemo()` | One-click demo; creates/reuses `demo@booker-pms.app` + demo tenant |
| `signOut()` | Clear session and cache |
| `verifyOwnerCode(code)` | Verify tenant's `owner_code` and promote current user to owner |
| `isOwner()` | Boolean — whether current session has `is_owner` |
| `bootstrapSession()` | Load user + tenant + owner flag from Supabase |
| `getSessionUser()` | Fetch current auth user |
| `getCurrentUser()` | Cached user |
| `getTenantId()` | Cached tenant UUID |

### Data Loading

| Function | Description |
|---|---|
| `loadAll()` | Fetch rooms, clients, reservations, invoices, maintenance, activity, settings into cache |
| `refresh()` | Re-run `loadAll()` |
| `getData()` | Return cache snapshot (or empty defaults if not loaded) |
| `getClient(id)` | Client lookup (name/email/phone/address/notes/contract) |
| `getRoom(id)` | Room lookup |
| `getInvoice(id)` | Invoice lookup |

### CRUD

| Function | Description |
|---|---|
| `addClient(payload)` | Insert client row, log activity, reload |
| `updateClient(id, patch)` | Update client row |
| `addNote(clientId, note)` | Append to client notes |
| `updateRoom(id, patch)` | Update room status/housekeeping |
| `addReservation(payload)` | Insert reservation |
| `updateReservation(id, patch)` | Update reservation |
| `deleteReservation(id)` | Delete reservation |
| `addInvoice(payload)` | Insert invoice with items |
| `updateInvoice(id, patch)` | Update invoice |
| `deleteInvoice(id)` | Delete invoice |
| `addPayment(invoiceId, payment)` | Append payment to `invoices.payments` JSONB |
| `addMaintenance(payload)` | Insert maintenance request |
| `updateMaintenance(id, patch)` | Update maintenance |
| `deleteMaintenance(id)` | Delete maintenance |
| `logActivity(actor, text)` | Append activity entry (called internally by CRUD) |

### Multicurrency

```javascript
CURRENCIES = {
  USD: { symbol: "$", rate: 1 },
  PHP: { symbol: "₱", rate: 58 },
  EUR: { symbol: "€", rate: 0.92 },
  GBP: { symbol: "£", rate: 0.79 },
  SGD: { symbol: "S$", rate: 1.35 }
}
```

| Function | Description |
|---|---|
| `convert(amount, fromCur, toCur)` | Convert amount between currencies |
| `format(amount, currency)` | Format with symbol and thousands separators |
| `invoiceTotals(inv)` | Compute subtotal, discount, tax, total, paid, balance, status |

**Payment conversion rule:** Each payment has its own `currency`; when computing `paid`, the code converts each payment from its currency to the invoice's currency using `CURRENCIES[currency].rate`.

### Storage

| Function | Description |
|---|---|
| `uploadMaintenanceImage(file)` | Upload image to `maintenance-images/<tenant>/<file>`, return path |
| `getImageSignedUrl(path)` | Return 1-hour signed URL |

### Email

| Function | Description |
|---|---|
| `sendEmail({ to, subject, body })` | Invoke Edge Function `send-email`; on failure, open `mailto:` |
| `updateEmailConfig(patch)` | Update `email_config` JSONB in settings |

### Settings

| Function | Description |
|---|---|
| `updateSettings(patch)` | Upsert settings row; also supports `emailConfig` patch |

### Defaults

```javascript
DEFAULT_EMAIL_CONFIG = {
  fromAddress: "donotreply@booker-pms.app",
  replyToPhone: "+63 917 555 0000",
  replyToEmail: "desk@booker-pms.app",
  customInstruction: "For assistance, call Front Desk at +63 917 555 0000."
}
DEFAULT_SETTINGS = {
  businessName: "Booker Hospitality Group",
  baseCurrency: "USD",
  displayName: "Alex Morgan",
  role: "Property Manager"
}
```

---

## 8. UI Reference — `BookerUI`

| Function | Description |
|---|---|
| `esc(str)` | HTML-escape |
| `statusPill(status)` | Return `<span class="status status-…">LABEL</span>` |
| `toast(message, type)` | Bottom-right toast (`type = "success"` or `"danger"`) |
| `openModal(title, bodyHtml, footerHtml, wide?)` | Show modal with backdrop; returns overlay element |
| `closeModal()` | Remove current modal |
| `openSlidePanel(contentHtml)` | Slide in right-docked panel with blurred backdrop; returns panel element |
| `closeSlidePanel()` | Close current slide panel |
| `STATUS_LABELS` | Map of status → display label |

---

## 9. Views Reference — `BookerViews`

| Function | Description |
|---|---|
| `overviewView()` | Dashboard: KPIs, occupancy trend SVG, room status tiles, arrivals table, activity feed, maintenance summary |
| `reservationsView(mode)` | Reservations table filtered by mode |
| `roomsView(mode)` | Rooms table with cycle-HK / toggle-occupancy actions |
| `contactsView()` | Guests/clients table with edit / email / Open 360° |
| `billingView()` | Invoices table with pay / edit actions |
| `facilitiesView()` | Maintenance requests table with thumbnails, resolve action |
| `activityView()` | Activity feed |
| `settingsView()` | Workspace settings + email dispatch config |
| `clientPanelContent(clientId)` | Right slide-in panel content: contact details, upcoming reservation, bookings, invoices, quick actions |

---

## 10. Main Controller — `js/app.js`

### State Object

```javascript
const state = {
  mode: "hospitality",       // "hospitality" | "property"
  activeNav: "Overview",     // sidebar nav key
  search: "",                // topbar search (not yet wired to filter)
  authed: false,             // whether user is signed in
  isDemo: false              // whether current session is demo
};
```

### Lifecycle

1. **Boot** — `Store.bootstrapSession()` → if user + tenant exist, `state.authed = true`, `Store.loadAll()`, then `render()`.
2. **Render** — if not authed, `renderAuthScreen()`; else `renderSidebar() + renderMain()` and `bindEvents()`.
3. **Event binding** — all `[data-mode]`, `[data-nav]`, `[data-action]`, `[data-client-id]`, `[data-res-id]`, `[data-inv-id]`, `[data-mnt-id]` elements get listeners.

### Key Modals

| Modal | Trigger | Fields |
|---|---|---|
| New / Edit Reservation | `data-action="new-reservation"` / `edit-res` | Guest, room, dates, check-in time, amount, currency, status, notes |
| New / Edit Client | `new-client` / `edit-client` | Name, email, phone, address, notes, contract |
| New / Edit Invoice | `new-invoice` / `edit-invoice` | Client, currency, issue/due dates, line items, discount, tax, notes |
| Record Payment | `pay-invoice` | Amount, currency, method, date, note (with live conversion preview) |
| New / Edit Maintenance | `new-maintenance` / `edit-mnt` | Room, priority, title, description, reporter, status, image upload |
| Send Email | `email-client`, `email-res`, `email-invoice`, `compose-email` | Recipient, subject, body, routing instruction (auto-prefilled) |
| Add Note | `panel-add-note` | Textarea |
| Invoice Template | `invoice-template` | Business name, label, footer note (minimal version) |

### Auth Screen Interactions

- **Sign in** — `Store.signIn(email, pw)` → if success, `state.authed = true`, `loadAll()`, `render()`.
- **Sign up as Owner** — first click reveals tenant/display/owner-code fields; second click calls `Store.signUpOwner(...)`.
- **Try Demo Workspace** — `Store.signInDemo()` → sets `state.isDemo = true`.

---

## 11. RLS Model

- Every tenant-scoped table has a `tenant_id` column and RLS enabled.
- `public.is_member(tenant_id)` returns true iff `auth.uid()` has an active `members` row for that tenant. This is `SECURITY DEFINER` so it can read `members` without hitting RLS recursion.
- `tenants` INSERT allows any authenticated user as long as `created_by = auth.uid()`.
- `members` INSERT allows users to insert themselves (or owners to add others).
- `settings` allows any member full access.
- Storage bucket `maintenance-images` is private; files live at `<tenant_id>/<file>`, and only members of that tenant can read/write.

**Common pitfall:** `insert().select().single()` requires that the SELECT policy also permit reading back the inserted row. That's why `tenants_insert_authenticated` uses `created_by = auth.uid()` and `tenants_select_member` includes `created_by = auth.uid()`.

---

## 12. Multicurrency Payment Flow

1. Invoice is created with a `currency` (e.g., PHP).
2. A payment is recorded with `amount` and `currency` (e.g., USD 50).
3. `addPayment` appends `{ id, date, amount, currency, rateAtPayment, method, note }` to `invoices.payments`.
4. `invoiceTotals(inv)` computes:
   - `total` in invoice currency from `items`, `discount`, `tax_rate`.
   - `paid` by converting every payment back to the invoice's currency using the current rate table.
   - `balance = max(0, total - paid)`.
   - `status` transitions: `sent` → `partial` → `paid`; `overdue` if balance > 0 and due date passed.
5. The Payment modal shows a live conversion preview using `Store.convert(amt, fromCur, inv.currency)`.

---

## 13. Email Dispatch Flow

1. User clicks **Email** on a client, reservation, invoice, or Client 360° panel.
2. Modal shows:
   - **From**: `emailConfig.fromAddress` (read-only; typically `donotreply@booker-pms.app`).
   - **To**: Client's email.
   - **Subject**: Auto-filled based on context.
   - **Body**: Pre-filled with greeting and signature, followed by the **reply routing instruction** from `emailConfig.customInstruction`.
3. Clicking **Send Email** invokes `Store.sendEmail(...)`:
   - Calls Supabase Edge Function `send-email` with `{ to, subject, text, replyTo }`.
   - If the function isn't deployed or fails, falls back to `mailto:` (opens default mail client with prefilled fields).
   - Logs `"Sent '<subject>' to <email>"` to activity feed.

**Deploying the Edge Function** (optional):

```typescript
// supabase/functions/send-email/index.ts
import { withSupabase } from 'npm:@supabase/server@^1'
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')

const handler = async (req: Request): Promise<Response> => {
  const { to, subject, text, replyTo } = await req.json()
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${RESEND_API_KEY}` },
    body: JSON.stringify({
      from: 'Booker <donotreply@yourdomain.com>',
      to: [to], subject, text, reply_to: replyTo
    })
  })
  return Response.json(await res.json())
}
export default { fetch: withSupabase({ auth: ['user'] }, handler) }
```

Then:
```bash
supabase secrets set RESEND_API_KEY=re_xxxxx
supabase functions deploy send-email
```

---

## 14. Demo Tenant & Owner Flow

### Owner Signup

1. User clicks **Sign up as Owner**, fills email/password, clicks again to reveal extra fields (tenant name, display name, owner code).
2. `signUpOwner`:
   - `auth.signUp({ email, password })`
   - If no session (email confirmation is on), forces `auth.signInWithPassword` to get a session; throws if still failing.
   - Insert `tenants` row with `created_by = user.id` and `owner_code`.
   - Insert `members` row `{ role: 'admin', is_owner: true }`.
   - Upsert `settings` row.
   - Seed 4 starter rooms.
   - `bootstrapSession()` loads tenant + owner flag.

### Promote Staff to Owner

In Settings, staff sees **Unlock Owner Access** button. Clicking prompts for the `owner_code`, calls `verifyOwnerCode(code)`, and updates `members` to `{ role: 'admin', is_owner: true }`.

### Demo Account

- Demo user: `demo@booker-pms.app` / `BookerDemo2026!`
- Demo tenant: `"Demo — Harborview Hotel"` with `is_demo = true`
- Demo seeds: 4 rooms, 3 clients, 2 reservations, 1 invoice, 1 maintenance, 1 activity.
- `state.isDemo = true` shows a banner and an **Exit Demo** button in both the sidebar and topbar.

---

## 15. CSS Design System

### Color Tokens

```css
--canvas: #FCFCFB;           /* page background */
--warm-surface: #F6F5F2;     /* subtle panels, hovers */
--surface: #FFFFFF;          /* cards */
--border: #E6E4DF;           /* hairline borders */
--border-strong: #D2CFC8;    /* input borders */
--charcoal: #1C1E1D;         /* primary text */
--body: #4A504E;             /* secondary text */
--muted: #7A827F;            /* labels, meta */

--teal: #0E7C6B;             /* primary accent */
--teal-dark: #0A5F52;        /* hover */
--teal-soft: #E6F4F1;        /* pill bg */
--green: #1E8E5A; --green-soft: #E8F6EE;
--amber: #B86E1B; --amber-soft: #FDF3E7;
--red:   #C63D3D; --red-soft:   #FBECEC;
--blue:  #2864B8; --blue-soft:  #EAF1FB;
```

### Key Classes

| Class | Role |
|---|---|
| `.app`, `.sidebar`, `.main` | Layout shell |
| `.brand`, `.brand-mark`, `.wordmark` | Sidebar header |
| `.mode-switch`, `.mode-btn` | Hotel PMS / Property toggle |
| `.nav-item`, `.nav-item.active` | Sidebar nav |
| `.profile-box`, `.avatar`, `.profile-name`, `.profile-role` | Bottom profile area |
| `.topbar`, `.greeting`, `.topbar-right`, `.search-box`, `.icon-btn` | Top bar |
| `.btn`, `.btn-primary`, `.btn-danger`, `.btn-minimal`, `.btn-sm`, `.btn-block` | Buttons |
| `.kpi-row`, `.kpi-card`, `.kpi-label`, `.kpi-value`, `.kpi-trend` | KPI cards |
| `.card`, `.card-head`, `.card-title`, `.card-meta` | Generic card |
| `.dash-grid` | Two-column grid |
| `.room-grid`, `.room-tile` | Room status tiles |
| `.status`, `.status-clean`, `.status-dirty`, `.status-turnover`, `.status-paid`, … | Status pills |
| `.overlay`, `.modal`, `.modal-header/body/footer` | Modals |
| `.drawer-backdrop`, `.slide-panel`, `.panel-header/body/section-title` | Slide-in panel |
| `.detail-row`, `.detail-key`, `.detail-val` | Key/value rows in panel |
| `.feed-item`, `.feed-time` | Activity feed entries |
| `.attach-preview-grid`, `.attach-thumb`, `.attach-remove` | Image attachment previews |
| `.toast-container`, `.toast`, `.toast.success`, `.toast.danger` | Toasts |

### Radius & Shadow

```css
--radius: 10px;
--shadow-sm: 0 1px 2px rgba(28,30,29,0.04);
--shadow-md: 0 6px 20px rgba(28,30,29,0.08);
--shadow-lg: 0 16px 48px rgba(28,30,29,0.16);
```

---

## 16. Common Errors & Fixes

| Error | Cause | Fix |
|---|---|---|
| `Cannot read properties of undefined (reading 'signUpOwner')` | `window.BookerStore` didn't load (Supabase init threw on bad URL/key) | Ensure URL has no `/rest/v1/`; key starts with `sb_publishable_`; `store.js` uses `try/catch` around `createClient` |
| `email rate limit exceeded` | Supabase built-in email hits 2 emails/hour limit | Disable "Confirm email" in Auth settings |
| `email_address_not_authorized` | Supabase default mailer only allows team member emails | Disable "Confirm email" or configure SMTP |
| `new row violates row-level security policy for table "tenants"` | Missing/wrong `tenants` INSERT policy, or `created_by` not set | Re-run SQL §6; ensure `signUpOwner` passes `created_by: user.id` |
| `new row violates RLS for table "members"` | Missing `members` INSERT policy | Re-run SQL §7 |
| "Sign-out doesn't work" | `sign-out` handler missing or placed inside try/catch that swallows errors | Use the updated `bindEvents()` — `sign-out` checked first, outside try/catch |
| Demo button spins forever | Demo user was created but tenant creation failed under RLS | Re-run §6 SQL; check DevTools console for `[signInDemo] tenants insert error:` |
| `Cannot read properties of null` in Client 360° | Client has no associated guest record | Empty state handled in `views.clientPanelContent` |
| `maintenance-images` upload fails | Bucket missing or storage RLS denies | Re-run SQL §10; verify bucket in Storage tab is private |

---

## 17. Deployment

### Static Hosting

1. Push `booker/` to GitHub.
2. Enable **GitHub Pages** (Settings → Pages → Deploy from `main` root) or connect to Netlify/Vercel.
3. Ensure `index.html` is at the deployed root.
4. The Supabase URL and key are in `js/store.js` — they are public safe values (`sb_publishable_`), so they can stay in the client bundle.

### Recommended Hardening Before Production

- **Enable "Confirm email"** in Auth → Providers → Email and configure a custom SMTP provider (Resend, SendGrid, Mailgun, or AWS SES).
- **Deploy the `send-email` Edge Function** with a real `RESEND_API_KEY` and verified sender domain (`donotreply@yourdomain.com`).
- **Restrict CORS** on the Supabase project to your production origin (Project Settings → API → CORS).
- **Rotate** `owner_code` values after onboarding; store them hashed (`crypt(code, gen_salt('bf'))`) and compare in `verifyOwnerCode` using `crypt(code, owner_code) = owner_code`.
- **Add rate-limiting** on signup endpoints (Supabase Edge Functions or upstream WAF).
- **Audit log rotation**: prune old `activity` rows periodically via a scheduled Edge Function or SQL cron.

---

## 18. Future Roadmap

- **Realtime collaboration** — Supabase Realtime on `reservations`, `rooms`, `maintenance` tables; subscribe and call `render()` on change.
- **Invoice template editor** — full field toggle + custom CSS for the print output.
- **PDF export** — convert `printInvoice()` to a downloadable PDF using the browser's print-to-PDF or a server-side renderer.
- **Staff roles & permissions** — beyond `admin`/`staff`, add `housekeeping`, `front_desk`, `accountant` with per-action permissions in RLS.
- **Global search** — wire the topbar search to filter across clients, rooms, invoices, reservations.
- **Booking calendar view** — month/week grid view of reservations.
- **Multi-language UI** — i18n dictionary layer around `views.js` strings.
- **Payment gateway integration** — Stripe or PayMongo checkout links inside invoices.
- **Notification system** — push notifications for overdue invoices and urgent maintenance.

---

## 19. Glossary

| Term | Definition |
|---|---|
| **Tenant** | A workspace (one hotel or property company) with its own isolated data |
| **Member** | A user with a role in a tenant (`admin`, `staff`) |
| **Owner** | A member with `is_owner = true`; can manage tenant and promote others |
| **Owner Access Code** | A secret per-tenant passphrase used to promote a staff account to owner |
| **Demo Tenant** | A pre-seeded sandbox tenant with `is_demo = true` |
| **Mode** | The workspace vertical: `hospitality` (Hotel PMS) or `property` (Property & Care CRM) |
| **PMS** | Property Management System |
| **CRM** | Customer Relationship Management |
| **AR** | Accounts Receivable (outstanding balance on invoices) |
| **RLS** | Row-Level Security — Postgres feature used for tenant isolation |
| **MRR** | Monthly Recurring Revenue (mentioned in earlier context) |
| **B2B** | Business-to-Business |

---

**End of documentation.** Save this file as `DOCUMENTATION.md` at the root of your `booker/` project so it travels with the code when you push to GitHub.