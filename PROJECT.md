# Kitchen Co. — Master Architecture, Database & Integration Blueprint

> **System Version:** 4.1.0 (Monochromatic Black & White Minimalist Design & Liquid Glass UI)  
> **Target Platform:** React Native / Expo SDK 54 (iOS & Android) with TypeScript  
> **Backend & Database:** Supabase (PostgreSQL 15+) with Row Level Security (RLS) & Realtime  
> **Timezone Anchor:** South Africa Standard Time (SAST, UTC+2 / Johannesburg)  
> **Payment Gateway:** PayFast (South Africa — Instant EFT, Cards, Masterpass)  
> **Corporate Intelligence:** Microsoft Power BI DirectQuery & REST Push API  

---

## Table of Contents
1. [Executive Architecture & Multi-Tenant Model](#1-executive-architecture--multi-tenant-model)
2. [Complete Database Schema (PostgreSQL DDL)](#2-complete-database-schema-postgresql-ddl)
3. [Step-by-Step Supabase Deployment & Migration Guide](#3-step-by-step-supabase-deployment--migration-guide)
4. [Authentication Pipeline & Deep-Dive "Forgot Password" Flow](#4-authentication-pipeline--deep-dive-forgot-password-flow)
5. [PayFast Payment State Machine & ITN Webhook](#5-payfast-payment-state-machine--itn-webhook)
6. [Role-Based Access Control (RBAC) Matrix](#6-role-based-access-control-rbac-matrix)
7. [Power BI DirectQuery & Analytics Integration](#7-power-bi-directquery--analytics-integration)
8. [Monochromatic Minimalist Design System & Liquid Glass UI](#8-monochromatic-minimalist-design-system--liquid-glass-ui)
9. [Mobile Application Structure (Screens 1 through 7)](#9-mobile-application-structure-screens-1-through-7)

--- 

## 1. Executive Architecture & Multi-Tenant Model

**Kitchen Co.** is a B2B enterprise meal scheduling and corporate pantry delivery platform. Central kitchens batch-prepare standardized, chef-crafted meals that arrive in temperature-controlled thermal carriers to partner office buildings at exactly **12:00 PM** each weekday.

```
                    ┌────────────────────────┐
                    │ Corporate User Mobile  │
                    │  (Expo SDK 54 Client)  │
                    └───────────┬────────────┘
                                │ HTTPS / WSS
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                     Supabase Backend Hub                         │
│                                                                 │
│  ┌──────────────────┐  ┌──────────────────┐  ┌───────────────┐  │
│  │  Supabase Auth   │  │  PostgreSQL 15+  │  │  Edge Lambda  │  │
│  │ (Domain-Gated)   │  │ (RLS + Realtime) │  │  (PayFast ITN)│  │
│  └──────────────────┘  └──────────────────┘  └───────────────┘  │
└───────────────┬───────────────────┬───────────────────┬─────────┘
                │                   │                   │
                ▼                   ▼                   ▼
    ┌──────────────────────┐ ┌──────────────┐ ┌──────────────────┐
    │   PayFast Gateway    │ │ Storage (S3) │ │ Power BI Service │
    │ (Instant EFT / Card) │ │ (PDF Invoices│ │ (Push Datasets)  │
    └──────────────────────┘ └──────────────┘ └──────────────────┘
```

---

## 2. Complete Database Schema (PostgreSQL DDL)

Copy and execute the entire block below in your **Supabase SQL Editor** to instantiate all database tables, constraints, enums, triggers, and Row-Level Security policies.

```sql
-- ============================================================================
-- 1. EXTENSIONS & CUSTOM ENUMS
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Role Gating
CREATE TYPE user_role AS ENUM ('admin', 'chef', 'user');

-- Menu Cycle Types
CREATE TYPE menu_type AS ENUM ('standard', 'chefs_choice');

-- Dietary Classification Tags
CREATE TYPE dietary_tag AS ENUM (
  'Vegetarian',
  'Halaal',
  'Gluten-Free',
  'Vegan',
  'Dairy-Free',
  'Low Carb',
  'Nut-Free'
);

-- Strict Order State Machine
CREATE TYPE order_status AS ENUM (
  'pending_payment',    -- Order initiated in checkout
  'paid_scheduled',     -- Stage 1: PayFast ITN verified
  'kitchen_prepping',   -- Stage 2: 10:00 AM cutoff locked, prep started
  'out_for_delivery',   -- Stage 3: Dispatched to corporate park
  'delivered',          -- Stage 4: Arrived at floor pantry cooler (12:00 PM)
  'unfulfilled',        -- Escalated non-delivery dispute
  'cancelled'           -- Cancelled prior to cutoff
);

-- Payment Gateways
CREATE TYPE payment_method_type AS ENUM (
  'instant_eft',
  'credit_card',
  'debit_card',
  'masterpass',
  'payfast_sandbox'
);

-- Dispute Life Cycle
CREATE TYPE dispute_status AS ENUM ('investigating', 'refunded', 'resolved', 'rejected');

-- ============================================================================
-- 2. CORPORATE DOMAINS & LOCATIONS
-- ============================================================================
CREATE TABLE companies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE company_domains (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  domain VARCHAR(255) UNIQUE NOT NULL, -- e.g. 'intellectdesign.com'
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE corporate_locations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  location_name VARCHAR(255) NOT NULL, -- e.g. 'Intellect Design • Sandhurst Building 1'
  street_address TEXT NOT NULL,         -- e.g. '11 Alice Lane, Sandhurst'
  building_name VARCHAR(255) NOT NULL,  -- e.g. 'Building 1'
  city VARCHAR(100) NOT NULL DEFAULT 'Johannesburg',
  postal_code VARCHAR(20) NOT NULL DEFAULT '2196',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE dropoff_floors (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  location_id UUID NOT NULL REFERENCES corporate_locations(id) ON DELETE CASCADE,
  floor_label VARCHAR(100) NOT NULL,    -- e.g. 'Floor 3 (Reception Pantry)'
  description TEXT,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 3. USER PROFILES
-- ============================================================================
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email VARCHAR(255) UNIQUE NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  phone_number VARCHAR(50) NOT NULL,
  role user_role NOT NULL DEFAULT 'user',
  company_id UUID REFERENCES companies(id),
  location_id UUID REFERENCES corporate_locations(id),
  delivery_floor VARCHAR(100) NOT NULL DEFAULT 'Floor 3 (Reception Pantry)',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 4. MENU CATEGORIES & ITEMS (SOFT-DELETE ARCHITECTURE)
-- ============================================================================
CREATE TABLE menu_categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(150) UNIQUE NOT NULL,
  menu_type menu_type NOT NULL DEFAULT 'standard',
  hero_image_url TEXT NOT NULL,
  display_order INT NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE menu_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  category_id UUID NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  ingredients TEXT NOT NULL,
  dietary_tags dietary_tag[] NOT NULL DEFAULT '{}',
  price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  menu_type menu_type NOT NULL DEFAULT 'standard',
  calories INT,
  is_available BOOLEAN NOT NULL DEFAULT TRUE, -- Soft-delete flag (never hard-delete)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 5. 8-WEEK CHEF'S CHOICE CYCLE CONTROL
-- ============================================================================
CREATE TABLE cycle_rotations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  week_number INT NOT NULL CHECK (week_number BETWEEN 1 AND 8),
  title VARCHAR(255) NOT NULL,
  description TEXT,
  is_active_now BOOLEAN NOT NULL DEFAULT FALSE,
  is_advance_locked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 6. ORDERS & INVOICES
-- ============================================================================
CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_number VARCHAR(50) UNIQUE NOT NULL, -- e.g. 'ORD-2026-0826-KCO'
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  company_id UUID NOT NULL REFERENCES companies(id),
  location_id UUID NOT NULL REFERENCES corporate_locations(id),
  target_delivery_date DATE NOT NULL,       -- YYYY-MM-DD
  delivery_slot VARCHAR(50) NOT NULL DEFAULT '12:00 PM Sharp',
  delivery_floor VARCHAR(100) NOT NULL,
  item_subtotal NUMERIC(10,2) NOT NULL CHECK (item_subtotal >= 0),
  delivery_fee NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  vat_amount NUMERIC(10,2) NOT NULL CHECK (vat_amount >= 0),
  total_amount NUMERIC(10,2) NOT NULL CHECK (total_amount >= 0),
  status order_status NOT NULL DEFAULT 'pending_payment',
  stage INT NOT NULL DEFAULT 1 CHECK (stage BETWEEN 1 AND 4),
  payment_method payment_method_type,
  payment_reference VARCHAR(100),
  itn_verified_at TIMESTAMPTZ,
  tax_invoice_number VARCHAR(50) UNIQUE,
  pdf_invoice_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE order_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE RESTRICT,
  dish_name VARCHAR(255) NOT NULL,
  quantity INT NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0),
  total_price NUMERIC(10,2) NOT NULL CHECK (total_price >= 0),
  allergy_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 7. RATINGS, DISPUTES & DISPATCH AUDIT LOGS
-- ============================================================================
CREATE TABLE order_ratings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  feedback TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE order_disputes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_ref VARCHAR(50) UNIQUE NOT NULL, -- e.g. 'TCK-88219'
  order_id UUID UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  status dispute_status NOT NULL DEFAULT 'investigating',
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE dispatch_audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  old_status order_status,
  new_status order_status NOT NULL,
  triggered_by VARCHAR(100) NOT NULL, -- 'payfast_itn', 'head_chef', 'dispatch_driver', 'user_dispute'
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 8. INDEXES FOR PERFORMANCE
-- ============================================================================
CREATE INDEX idx_company_domains_domain ON company_domains(domain);
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_target_date ON orders(target_delivery_date);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_order_items_order_id ON order_items(order_id);
CREATE INDEX idx_menu_items_available ON menu_items(is_available);
CREATE INDEX idx_order_ratings_order_id ON order_ratings(order_id);
CREATE INDEX idx_order_disputes_ticket ON order_disputes(ticket_ref);

-- ============================================================================
-- 9. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE company_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE cycle_rotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch_audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY "Users can read own profile" ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Admins have full access to profiles" ON profiles FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
);

-- Orders
CREATE POLICY "Users can view own orders" ON orders FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create own orders" ON orders FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Chefs and Admins can view all orders" ON orders FOR SELECT USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'chef'))
);
CREATE POLICY "Chefs and Admins can update order status" ON orders FOR UPDATE USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'chef'))
);

-- Order Items
CREATE POLICY "Users can view own order items" ON order_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM orders WHERE orders.id = order_items.order_id AND orders.user_id = auth.uid())
);
CREATE POLICY "Chefs and Admins can view all order items" ON order_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'chef'))
);

-- Menu & Categories
CREATE POLICY "Public read active menu categories" ON menu_categories FOR SELECT USING (is_active = TRUE);
CREATE POLICY "Public read available menu items" ON menu_items FOR SELECT USING (is_available = TRUE);
CREATE POLICY "Admins full CRUD on menu items" ON menu_items FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "Admins full CRUD on categories" ON menu_categories FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
);

-- Ratings & Disputes
CREATE POLICY "Users view own ratings" ON order_ratings FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own ratings" ON order_ratings FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users view own disputes" ON order_disputes FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own disputes" ON order_disputes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins view all disputes" ON order_disputes FOR SELECT USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
);
```

---

## 3. Step-by-Step Supabase Deployment & Migration Guide

Follow these exact steps in your Supabase Project Dashboard:

### Step 1: Open Supabase SQL Editor
1. Log into [Supabase Dashboard](https://app.supabase.com).
2. Select your **Kitchen Co.** project.
3. In the left-hand sidebar, click on **SQL Editor** (terminal icon).
4. Click **New Query** $\rightarrow$ Paste the full SQL DDL script from [Section 2](#2-complete-database-schema-postgresql-ddl).
5. Click **Run** (green button). Ensure the result reads `"Success. No rows returned"`.

### Step 2: Configure Supabase Auth & Redirect URLs
1. Navigate to **Authentication** $\rightarrow$ **URL Configuration**.
2. Under **Site URL**, set: `https://yourkitchenco.co.za` (or your staging domain).
3. Under **Redirect URLs**, add the following deep link schemas:
   - `kitchenco://*`
   - `kitchenco://reset-password`
   - `kitchenco://payment-success`
   - `kitchenco://payment-cancel`
   - `exp://*` (for local Expo Go development)
4. Click **Save Changes**.

### Step 3: Configure Invoices Storage Bucket
1. Navigate to **Storage** $\rightarrow$ Click **New Bucket**.
2. Bucket Name: `invoices`.
3. Set **Public Bucket** to `OFF` (Private for SARS compliance).
4. Add Storage RLS Policy:
   ```sql
   CREATE POLICY "Users can download own PDF tax invoices"
   ON storage.objects FOR SELECT
   USING (bucket_id = 'invoices' AND auth.uid()::text = (storage.foldername(name))[1]);
   ```

---

## 4. Authentication Pipeline & Deep-Dive "Forgot Password" Flow

### When a User Clicks "Forgot Password?"
The following lifecycle occurs between the client app, Supabase Auth server, and email dispatch daemon:

```
[ User in Screen 1 (AuthScreen) ]
             │
             ▼ 1. Enters 'alex.vanderberg@intellectdesign.com' & taps "Forgot Password?"
[ Frontend: AuthContext.forgotPassword() ]
             │
             ├─► Verifies email domain matches active whitelist in company_domains
             │
             ▼ 2. Invokes supabase.auth.resetPasswordForEmail()
[ Supabase Auth Server ]
             │
             ├─► Generates 64-character cryptographic password reset hash token
             ├─► Composes template with redirectTo = 'kitchenco://reset-password'
             │
             ▼ 3. Dispatches SMTP Email to User Inbox
[ User Corporate Inbox ]
             │
             ▼ 4. User clicks link inside the email on their mobile device
[ Mobile OS: Expo Deep Linking Engine ]
             │
             ▼ 5. Intercepts scheme: kitchenco://reset-password#access_token=ey...&type=recovery
[ App.tsx & AuthContext ]
             │
             ├─► Restores temporary recovery session via supabase.auth.setSession()
             ├─► Opens SetPasswordModal with password confirmation fields
             │
             ▼ 6. User enters new password & taps "Save Password"
[ Frontend: supabase.auth.updateUser({ password: newPassword }) ]
             │
             ▼ 7. Supabase updates auth.users & profiles
[ Database: profiles.updated_at = NOW() ]
             │
             ▼ 8. App transitions smoothly into Screen 2 (Advance Menu Browser)
```

---

## 5. PayFast Payment State Machine & ITN Webhook

### Payment Flow
1. **Cart Lock:** Client verifies 48-hour 10:00 AM SAST cutoff on the target delivery date.
2. **Order Staging:** Edge function `create-order` creates order in `pending_payment` status.
3. **PayFast Form Token:** Edge function calculates MD5 hash signature with passphrase.
4. **Checkout Web Browser:** Client launches PayFast gateway via `expo-web-browser`.
5. **ITN Webhook (`POST /api/payfast-itn`):**
   - PayFast posts transaction notification from IP range `197.97.145.144`–`197.97.145.159`.
   - Backend validates signature, verifies amount against order total, and commits:
     ```sql
     UPDATE orders 
     SET status = 'paid_scheduled', stage = 1, itn_verified_at = NOW() 
     WHERE id = order_uuid;
     ```
   - Logs change in `dispatch_audit_logs`.
   - Broadcasts real-time event to Supabase Realtime channel `kitchenco:orders`.
6. **Frontend Sync:** Delivery Tracker (Screen 6) transitions to `✔ Payment Verified`.

---

## 6. Role-Based Access Control (RBAC) Matrix

| Feature / Action | `user` Role | `chef` Role | `admin` Role |
|---|---|---|---|
| **Screen 1: Domain-Gated Auth** | Full Access | Full Access | Full Access |
| **Screen 2: 14-Weekday Menu & Search** | Full Access | Full Access | Full Access |
| **Screen 3: Cart Review & Checkout** | Full Access | Full Access | Full Access |
| **Screen 4: Profile & Theme Switcher** | Full Access | Full Access | Full Access |
| **Screen 5: History, Invoices & Disputes** | Full Access (Own) | Full Access (Own) | Full Access (All) |
| **Screen 6: 4-Stage Delivery Tracker** | Full Access (Own) | Full Access (Own) | Full Access (All) |
| **Screen 7 (Tab 1): Daily Dispatch & Prep** | ❌ Blocked | **Full Access** | **Full Access** |
| **Screen 7 (Tab 2): Menu Soft-Delete CRUD** | ❌ Blocked | ❌ Blocked | **Full Access** |
| **Screen 7 (Tab 3): 8-Week Cycle Control** | ❌ Blocked | ❌ Blocked | **Full Access** |
| **Screen 7 (Tab 4): Revenue & Power BI** | ❌ Blocked | ❌ Blocked | **Full Access** |
| **Screen 7 (Tab 5): Corporate Whitelist** | ❌ Blocked | ❌ Blocked | **Full Access** |

---

## 7. Power BI DirectQuery & Analytics Integration

### 1. Kitchen Daily Production Sheet View (Head Chef)
```sql
CREATE OR REPLACE VIEW vw_daily_kitchen_prep_sheet AS
SELECT 
  o.target_delivery_date,
  cl.location_name,
  o.delivery_floor,
  oi.dish_name,
  SUM(oi.quantity) AS total_quantity,
  STRING_AGG(DISTINCT oi.allergy_notes, ' | ') FILTER (WHERE oi.allergy_notes IS NOT NULL) AS aggregated_allergy_alerts
FROM orders o
JOIN corporate_locations cl ON o.location_id = cl.id
JOIN order_items oi ON o.id = oi.order_id
WHERE o.status IN ('paid_scheduled', 'kitchen_prepping', 'out_for_delivery')
GROUP BY o.target_delivery_date, cl.location_name, o.delivery_floor, oi.dish_name
ORDER BY o.target_delivery_date ASC, cl.location_name ASC, total_quantity DESC;
```

### 2. Monthly Revenue & VAT 15% View (Finance)
```sql
CREATE OR REPLACE VIEW vw_revenue_vat_monthly_summary AS
SELECT 
  DATE_TRUNC('month', target_delivery_date) AS order_month,
  c.name AS corporate_client,
  COUNT(o.id) AS total_orders,
  SUM(o.item_subtotal - o.vat_amount) AS revenue_excl_vat,
  SUM(o.vat_amount) AS total_vat_15,
  SUM(o.total_amount) AS gross_revenue_zar
FROM orders o
JOIN companies c ON o.company_id = c.id
WHERE o.status IN ('paid_scheduled', 'delivered')
GROUP BY DATE_TRUNC('month', target_delivery_date), c.name
ORDER BY order_month DESC;
```

---

## 8. Monochromatic Minimalist Design System & Liquid Glass UI

Kitchen Co. features a **pure black & white luxury monochromatic design system**:

### Color Architecture
- **Zero Saturated Colors:** High-contrast, typography-focused layout.
- **Dark Mode:** Deep obsidian `#0D0D0D` background, graphite `#181818` surfaces, elevated `#222222`, crisp pure white `#FFFFFF` text and primary accents.
- **Light Mode:** Pure `#FAFAFA` background, `#FFFFFF` surfaces, rich `#09090B` text and primary accents.
- **Liquid Glass Tokens:**
  - `glassBackground`: `rgba(24, 24, 27, 0.82)` (Dark) / `rgba(255, 255, 255, 0.85)` (Light).
  - `glassBorder`: `rgba(255, 255, 255, 0.15)` (Dark) / `rgba(0, 0, 0, 0.09)` (Light).
  - Luminous floating pill elevation with 24px corner radius.

### Menu Sizing & Customization Engine
- **Portion Sizing:** Instant toggle between Standard and Large portion sizes with real-time base price calculation.
- **Category Add-Ons:** Modular side and extra additions scoped per category (e.g. Extra Mozzarella, Potato Wedges, Sirloin Steak) with dynamic additive subtotal recalculation.
- **Horizontal Category Slider:** Fast, sleek text tab strip with active bottom indicator bar allowing users to filter categories horizontally without visual clutter.
- **8-Week Rotating Cycle Engine:** Full 8-week cycle with Monday-to-Friday recipes (Main Meal, Vegetarian Meal, Healthy Meal, Curry of the Day, Gourmet Sandwich) dynamically linked to calendar days and administrative week switches.

---

## 9. Mobile Application Structure (Screens 1 through 7)

```
KitchenCoV1/
├── App.tsx                     # Master Safe Area, ThemeProvider & Streamlined Navigation
├── PROJECT.md                  # Master database & architecture blueprint
├── walkthrough.md              # Executive presentation walkthrough & developer guide
├── assets/
│   └── logo.png                # Official Kitchen Co. Logo Mark
├── src/
│   ├── screens/
│   │   ├── AuthScreen.tsx            # Screen 1: Domain-Gated Auth & Phone Capture
│   │   ├── MenuBrowserScreen.tsx     # Screen 2: Centered Logo, Category Slider, Search & Calendar
│   │   ├── CheckoutScreen.tsx        # Screen 3: Cart Review & PayFast Checkout
│   │   ├── ProfileScreen.tsx         # Screen 4: Workplace Floor, Theme Engine & Settings
│   │   ├── OrderHistoryScreen.tsx    # Screen 5: Past Orders, Invoices, Ratings & Disputes
│   │   ├── DeliveryTrackerScreen.tsx # Screen 6: Live 4-Stage Batch Delivery Tracker
│   │   └── AdminPortalScreen.tsx     # Screen 7: Admin Command & Kitchen Dispatch Portal
│   ├── components/
│   │   ├── BottomNavBar.tsx          # Liquid Glass Bottom Bar (Menu, Tracker, Profile, Command)
│   │   ├── BrandHeader.tsx           # Official Logo & Minimalist Typography
│   │   ├── SearchInput.tsx           # 48px rounded universal menu search bar
│   │   ├── DateSelector.tsx          # Compressed, minimal 64px date selector
│   │   ├── CategorySlider.tsx        # Horizontal sliding category filter bar with active indicator
│   │   ├── CategorySection.tsx       # Category Hero Image Banner & Dish Cards
│   │   ├── DishCard.tsx              # Standard & Large pricing display and add button
│   │   ├── FloatingCartBar.tsx       # Floating high-contrast cart pill with date badge
│   │   ├── AllergyModal.tsx          # Dish Customizer Sheet (Portion Size, Add-Ons, Notes, Stepper)
│   │   ├── CartModal.tsx             # Cart Review sheet with size & add-on line items
│   │   ├── PayFastModal.tsx          # PayFast checkout sheet (EFT, Card, Masterpass)
│   │   ├── OrderConfirmationModal.tsx # Post-payment confirmation with Tracker shortcut
│   │   ├── TaxInvoiceModal.tsx       # SARS 15% VAT compliant tax invoice modal
│   │   ├── RatingBar.tsx             # Interactive 5-star meal rating widget
│   │   ├── DisputeModal.tsx          # Non-delivery ticket dispatcher (support@yourkitchenco.co.za)
│   │   ├── DeliveryProgressTracker.tsx # 4-Stage progress bar with active pulsing glow
│   │   └── admin/
│   │       ├── AdminHeader.tsx       # Live SAST clock (HH:MM:SS), role badge, role switcher
│   │       ├── DailyDispatchTab.tsx  # Tab 1: 3-date batch prep sheet & site dispatch cards
│   │       ├── MenuManagementTab.tsx # Tab 2: Soft-delete dish CRUD & category manager
│   │       ├── CycleControlTab.tsx   # Tab 3: 8-week rotation cycle selector & advance lock
│   │       ├── RevenueAnalyticsTab.tsx # Tab 4: Financial metrics & Power BI pipeline hub
│   │       └── CorporateWhitelistTab.tsx # Tab 5: Corporate partner domain whitelist
│   ├── context/
│   │   ├── AuthContext.tsx           # Domain whitelist gate, profile, phone, floor & role state
│   │   └── CartContext.tsx           # Batch order, history, ratings, disputes & admin dispatch ops
│   ├── hooks/
│   │   └── useDeliveryCalendar.ts    # 14-weekday SAST 48-hr cutoff & auto-rollover engine
│   └── theme/
│       ├── index.ts                  # Monochromatic Black (#0D0D0D) & White (#FAFAFA) palette
│       └── ThemeContext.tsx          # System / Dark / Light theme engine with AsyncStorage
```
