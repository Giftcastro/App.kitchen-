# Kitchen Co. — Executive & Technical Walkthrough

> **Document Type:** Developer Prototype Presentation & Architecture Guide  
> **Target Audience:** Engineering Team, Product Leads, and Prototype Developers  
> **System Version:** 4.1.0 (Monochromatic Black & White Minimalist Design & Liquid Glass Architecture)  
> **Platform Stack:** React Native (Expo SDK 54) • TypeScript • Supabase (PostgreSQL 15+ & RLS) • PayFast • Microsoft Power BI  

---

## Executive Summary

**Kitchen Co.** is a B2B corporate culinary logistics platform engineered for high-density business districts (e.g. Sandton, Johannesburg). Rather than on-demand courier dispatch with high delivery fees, Kitchen Co. operates a **scheduled batch-drop model**: meals are pre-ordered up to 14 weekdays in advance, batch-prepared in centralized production kitchens, and dropped strictly at **12:00 PM SAST** to designated corporate pantries and thermal lockers.

The entire UI is built upon a **luxury monochromatic (pure black & white) minimalist design system** featuring a **liquid glass floating navigation bar**.

```
                           ┌────────────────────────────────────────┐
                           │      KITCHEN CO. ECOSYSTEM ROLES       │
                           └───────────────────┬────────────────────┘
                                               │
               ┌───────────────────────────────┼───────────────────────────────┐
               ▼                               ▼                               ▼
     ┌───────────────────┐           ┌───────────────────┐           ┌───────────────────┐
     │     USER ROLE     │           │     CHEF ROLE     │           │    ADMIN ROLE     │
     │ Corporate Staff   │           │ Dispatch Lead     │           │ Central Command   │
     │ • Advance Browser │           │ • Batch Prep View │           │ • 5-Tab Command   │
     │ • 12:00 PM Drop   │           │ • Production Sheet│           │ • Soft-Delete CRUD│
     │ • Tax Invoices    │           │ • Atomic Drop Sync│           │ • Power BI Hub    │
     │ • Star Rating/TCK │           │ • Allergy Alerts  │           │ • Whitelist Gate  │
     └───────────────────┘           └───────────────────┘           └───────────────────┘
```

---

## 1. Feature & Functionality Breakdown by Role

```mermaid
graph LR
    subgraph "Role-Based Capabilities"
        U["👤 Corporate User"] --> U1["Domain-Gated Auth"]
        U --> U2["14-Day SAST Calendar & Universal Search"]
        U --> U3["PayFast Instant EFT / Card Checkout"]
        U --> U4["4-Stage Live Delivery Tracker"]
        U --> U5["SARS Tax Invoices & Dispute Tickets"]

        C["👨‍🍳 Head Chef / Dispatch Lead"] --> C1["3-Day Rolling Kitchen Production Sheet"]
        C --> C2["Allergy Flag Aggregation Engine"]
        C --> C3["Company Floor Logistics & Batch Manifests"]
        C --> C4["Atomic Batch Status Toggle (12:00 PM Drop)"]

        A["👑 System Administrator"] --> A1["Full Dispatch Lead Oversight"]
        A --> A2["Menu Soft-Delete CRUD & Repricing"]
        A --> A3["8-Week Chef's Choice Cycle Control"]
        A --> A4["Revenue & Power BI DirectQuery Hub"]
        A --> A5["Corporate Partner Domain Whitelist"]
    end
```

---

### A. The Corporate User Experience (`user` Role)

1. **Domain-Gated Onboarding & Security Gate**:
   - Access is strictly restricted to employees of verified partner companies (e.g. `@intellectdesign.com`).
   - Captures full name, work email, and corporate phone number.
   - Email verification with password initialization and recovery workflows.
2. **14-Weekday Advance Menu Browser, Category Slider & Universal Search**:
   - **Centered Brand Identity**: Official Kitchen Co. logo centered in top header with quick-access cart counter.
   - **48-Hour SAST 10:00 AM Cutoff Engine**: Real-time cutoff calculation anchored to South Africa Standard Time (UTC+2). Orders for Thursday close strictly on Tuesday at 10:00 AM SAST. Once passed, the calendar locks that day and automatically advances to Friday.
   - **Compressed Calendar Selector**: Ultra-minimalist ~64px date selector chips showing Day, Date Number, and Month.
   - **Horizontal Sliding Category Slider (`CategorySlider.tsx`)**: Fast, pure-text horizontal tab strip with active bottom indicator bar allowing rapid filtering across all 16 culinary categories (Ciao Italy, Stir Fry, Poke Bowl, Wraps, Burger Bar, etc.).
   - **Universal Real-Time Search**: Instant client-side search across dish titles, culinary descriptions, ingredients, and dietary categories.
   - **Dietary Classification Flags**: Halaal, Vegetarian, Vegan, Gluten-Free, Dairy-Free, Low Carb, Nut-Free tags.
   - **Dish Customizer & Allergy Modal (`AllergyModal.tsx`)**:
     - **Portion Size Selection**: Standard Size vs Large Size with instant automatic base price adjustment.
     - **Category-Scoped Add-Ons**: Modular checkboxes for category add-ons (e.g. Extra Mozzarella, Potato Wedges, Grilled Sirloin Steak) with live additive price calculations.
     - **Special Notes / Severe Allergies**: Optional custom notes for kitchen chefs.
     - **Dynamic Stepper & Subtotal**: Live total calculations.
3. **Cart Review & PayFast Checkout**:
   - Date-scoped cart ensuring scheduled meals are strictly locked to their delivery weekday.
   - Free corporate delivery calculation + 15% South African VAT computation.
   - In-app PayFast gateway sheet supporting **Instant EFT (Capitec Pay, Ozow)**, **Credit/Debit Cards (3D Secure)**, and **Masterpass/SnapScan QR**.
4. **Live 4-Stage Batch Delivery Tracker**:
   - Real-time visual progress nodes: `1. Paid & Scheduled` $\rightarrow$ `2. Kitchen Prepping` $\rightarrow$ `3. Out for Batch Drop` $\rightarrow$ `4. Delivered at Pantry (12:00 PM)`.
   - Pulsing glow node animation and thermal drop-off pantry instructions.
5. **Past Orders, SARS Invoices & Delivery Disputes**:
   - Chronological order history with status pills.
   - **SARS 15% VAT-Compliant Tax Invoices**: Generates official tax invoice numbers (`INV-KC-2608-XXXX`) with full seller/buyer VAT breakdowns and PDF download capability.
   - **Post-Delivery Feedback**: 5-star interactive rating widget with qualitative chef feedback textarea.
   - **Non-Delivery Dispute Escalation**: One-tap ticket creation (`TCK-XXXXX`) pre-filing support tickets to `support@yourkitchenco.co.za` if meals are missing from thermal coolers.
6. **Appearance & Workplace Settings**:
   - Real-time **System Default**, **Dark Mode** (`#0D0D0D`), and **Light Mode** (`#FAFAFA`) theme switcher.
   - Workplace drop-off floor selector (e.g. `Floor 3 Reception Pantry`, `Floor 4 Engineering`).

---

### B. The Head Chef & Dispatch Lead Experience (`chef` Role)

The Head Chef role is an operational role focused on production efficiency, allergy safety, and batch drop logistics. Chefs are **restricted from editing prices, deleting catalog items, viewing total company revenue, or managing corporate whitelists**.

1. **Top Bar Live Digital Clock & Cutoff Watchdog**:
   - Digital clock showing `HH:MM:SS SAST` with live warning indicator (*"10:00 AM Cutoff Lock Active"*).
   - Green role badge: `👨‍🍳 Head Chef / Dispatch Lead`.
2. **3-Date Rolling Kitchen Production Window**:
   - Date segment tabs: `[ Today's Drop (12:00 PM) ]` | `[ Tomorrow's Prep ]` | `[ Day After Next ]`.
3. **Aggregated Kitchen Production Sheet**:
   - Sums portion requirements across all corporate client buildings into one consolidated view (e.g. `54x Cape Malay Chicken Curry`, `28x Grilled Salmon Fillet`).
   - **Allergy Flag Warning System**: Automatically counts and lists specific allergy notes per dish (e.g. `4x Severe peanut allergy`, `2x Gluten intolerant`).
   - One-tap **`Print Sheet`** button formatted for thermal kitchen ticket printers.
4. **Corporate Site Logistics & Batch Manifests**:
   - Orders grouped by **Company $\rightarrow$ Building $\rightarrow$ Floor** (e.g. `Intellect Design Arena — 11 Alice Lane, Building 1, Floor 3 Reception Pantry`).
   - Displays total meal count per drop (e.g. `42 Meals`).
   - **One-Tap Atomic Batch Toggle**: `[ Mark Batch: Out for Delivery ]` $\rightarrow$ `[ Mark Dropped at Pantry (12:00 PM) ]`. Toggling immediately updates all associated orders to `delivered` and alerts end-users in real time.
   - **Expandable Recipient Manifest**: Full breakdown of individual staff names, order numbers, meals, and allergy flags for packing verification.

---

### C. The System Administrator Experience (`admin` Role)

System Administrators have full central command access across all five operational domains via the **Command Portal (`AdminPortalScreen.tsx`)**:

1. **Tab 1: Daily Dispatch & Batch Prep Lead**: Full access to the chef production sheet and batch status dispatch controls.
2. **Tab 2: Menu Management (Soft-Delete CRUD Architecture)**:
   - **Category Management**: Add new categories, update category hero banners, and organize menu structure.
   - **Dish CRUD Table**: View live catalog with pricing in ZAR, ingredients, dietary tags, and active status.
   - **`✏️ Edit Dish`**: Modify pricing, culinary descriptions, ingredients, and tags.
   - **`🗑️ Soft-Delete / Archive`**: Toggles `is_available = false`. **Strict Rule:** Menu items are never hard-deleted (`DELETE FROM menu_items`) to ensure past orders and tax invoices remain immutable.
   - **`+ Add New Dish`**: Publish new meals directly into Standard Classics or the 8-Week Rotation cycle.
3. **Tab 3: 8-Week Rotating Chef's Choice Cycle Control**:
   - Visual grid of Weeks 1 through 8 (e.g. *Heritage Classics*, *Coastal Harvest*, *Cape Malay*, *Pan-Asian Fusion*).
   - Shows dish counts and statuses (`Active Now`, `Scheduled Next`, `Inactive`).
   - **`Set as Live Cycle`**: One-tap rotation activation.
   - **Advance Ordering Lock**: Master toggle to lock/unlock advance booking for upcoming cycles.
4. **Tab 4: Revenue & Power BI Analytics**:
   - **Executive Financial KPI Cards**: Gross Revenue MTD (`R 148,920.00`), Total Meals Delivered (`1,840`), Top Corporate Hub (`Intellect Design 48%`), Dispute Rate (`0.16%`).
   - **Daily Revenue & Category Volume Visualizers**: 7-day revenue bar charts and category distribution breakdown.
   - **Power BI Integration Hub**: Live pipeline connection badge (`🟢 Synced`), embedded dashboard container, manual push trigger, and master CSV exports.
5. **Tab 5: Corporate Partner Accounts & Domain Whitelist**:
   - Corporate partner registry with legal company names, active staff user counts, and drop-off pantry locations.
   - **`+ New Client`**: Whitelist a new corporate partner and their primary domain.
   - **`+ Domain`**: Add secondary company domain extensions (e.g. `@intellectdesign.co.za`).

---

## 2. Visual Database Entity-Relationship Diagram (ERD)

The following diagram illustrates the complete relational database architecture in PostgreSQL / Supabase, including table entities, primary keys (`PK`), foreign keys (`FK`), attributes, and relationship cardinalities:

```mermaid
erDiagram
    COMPANIES ||--o{ COMPANY_DOMAINS : "whitelists"
    COMPANIES ||--o{ CORPORATE_LOCATIONS : "operates at"
    COMPANIES ||--o{ PROFILES : "employs"
    COMPANIES ||--o{ ORDERS : "billed for"

    CORPORATE_LOCATIONS ||--o{ DROPOFF_FLOORS : "has drop points"
    CORPORATE_LOCATIONS ||--o{ PROFILES : "assigned to"
    CORPORATE_LOCATIONS ||--o{ ORDERS : "delivered to"

    PROFILES ||--o{ ORDERS : "places"
    PROFILES ||--o{ ORDER_RATINGS : "submits"
    PROFILES ||--o{ ORDER_DISPUTES : "files"

    MENU_CATEGORIES ||--o{ MENU_ITEMS : "contains"
    MENU_ITEMS ||--o{ ORDER_ITEMS : "ordered in"

    ORDERS ||--|{ ORDER_ITEMS : "consists of"
    ORDERS ||--o| ORDER_RATINGS : "rated by"
    ORDERS ||--o| ORDER_DISPUTES : "disputed in"
    ORDERS ||--o{ DISPATCH_AUDIT_LOGS : "logs status transitions"

    CYCLE_ROTATIONS ||--o{ MENU_ITEMS : "rotates"

    COMPANIES {
        uuid id PK
        varchar name
        timestamptz created_at
        timestamptz updated_at
    }

    COMPANY_DOMAINS {
        uuid id PK
        uuid company_id FK
        varchar domain "UNIQUE e.g. intellectdesign.com"
        boolean is_active
        timestamptz created_at
    }

    CORPORATE_LOCATIONS {
        uuid id PK
        uuid company_id FK
        varchar location_name
        text street_address
        varchar building_name
        varchar city
        varchar postal_code
        timestamptz created_at
    }

    DROPOFF_FLOORS {
        uuid id PK
        uuid location_id FK
        varchar floor_label "e.g. Floor 3 Reception Pantry"
        text description
        boolean is_default
        timestamptz created_at
    }

    PROFILES {
        uuid id PK "auth.users(id)"
        varchar email "UNIQUE"
        varchar full_name
        varchar phone_number
        user_role role "admin | chef | user"
        uuid company_id FK
        uuid location_id FK
        varchar delivery_floor
        timestamptz created_at
        timestamptz updated_at
    }

    MENU_CATEGORIES {
        uuid id PK
        varchar name
        varchar slug "UNIQUE"
        menu_type menu_type "standard | chefs_choice"
        text hero_image_url
        int display_order
        boolean is_active
        timestamptz created_at
    }

    MENU_ITEMS {
        uuid id PK
        uuid category_id FK
        varchar name
        text description
        text ingredients
        dietary_tag_array dietary_tags
        numeric price "ZAR"
        menu_type menu_type
        int calories
        boolean is_available "Soft-delete flag"
        timestamptz created_at
        timestamptz updated_at
    }

    CYCLE_ROTATIONS {
        uuid id PK
        int week_number "1 to 8"
        varchar title
        text description
        boolean is_active_now
        boolean is_advance_locked
        timestamptz created_at
    }

    ORDERS {
        uuid id PK
        varchar order_number "UNIQUE e.g. ORD-2026-0826-KCO"
        uuid user_id FK
        uuid company_id FK
        uuid location_id FK
        date target_delivery_date
        varchar delivery_slot "12:00 PM Sharp"
        varchar delivery_floor
        numeric item_subtotal
        numeric delivery_fee "0.00"
        numeric vat_amount "15% VAT"
        numeric total_amount
        order_status status "pending | paid | prepping | out | delivered"
        int stage "1 to 4"
        payment_method_type payment_method
        varchar payment_reference
        timestamptz itn_verified_at
        varchar tax_invoice_number "UNIQUE"
        text pdf_invoice_url
        timestamptz created_at
        timestamptz updated_at
    }

    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK
        uuid menu_item_id FK
        varchar dish_name
        int quantity
        numeric unit_price
        numeric total_price
        text allergy_notes
        timestamptz created_at
    }

    ORDER_RATINGS {
        uuid id PK
        uuid order_id FK "UNIQUE"
        uuid user_id FK
        int rating "1 to 5 Stars"
        text feedback
        timestamptz created_at
    }

    ORDER_DISPUTES {
        uuid id PK
        varchar ticket_ref "UNIQUE e.g. TCK-88219"
        uuid order_id FK "UNIQUE"
        uuid user_id FK
        text reason
        dispute_status status "investigating | refunded | resolved"
        text resolution_notes
        timestamptz created_at
        timestamptz resolved_at
    }

    DISPATCH_AUDIT_LOGS {
        uuid id PK
        uuid order_id FK
        order_status old_status
        order_status new_status
        varchar triggered_by "chef | payfast_itn | admin"
        jsonb metadata
        timestamptz created_at
    }
```

---

## 3. Database State Update Lifecycles by Role

```mermaid
sequenceDiagram
    autonumber
    actor User as 👤 Corporate User
    actor Chef as 👨‍🍳 Head Chef
    actor Admin as 👑 System Admin
    participant DB as 🗄️ PostgreSQL Database
    participant PayFast as 💳 PayFast ITN Gateway
    participant PowerBI as 📊 Power BI Service

    Note over User,DB: 1. User Order & Payment Flow
    User->>DB: INSERT into orders (status: 'pending_payment')
    User->>PayFast: Complete Instant EFT / Card Payment
    PayFast->>DB: POST /payfast-itn webhook -> UPDATE orders SET status = 'paid_scheduled', stage = 1
    DB-->>User: Realtime Broadcast -> Delivery Tracker reflects "Paid & Scheduled"

    Note over Chef,DB: 2. Kitchen Prep & Batch Dispatch Flow
    Chef->>DB: Query Aggregated Prep Sheet (target_delivery_date)
    Chef->>DB: Atomic Toggle: UPDATE orders SET status = 'out_for_delivery', stage = 3
    DB->>DB: INSERT into dispatch_audit_logs (triggered_by: 'chef')
    Chef->>DB: 12:00 PM Drop: UPDATE orders SET status = 'delivered', stage = 4
    DB-->>User: Realtime Broadcast -> Tracker reflects "Dropped at Pantry (12:00 PM)"

    Note over User,DB: 3. Post-Delivery Feedback & Disputes
    User->>DB: INSERT into order_ratings (rating: 5, feedback: "Great tenderness")
    opt Meal Missing at Pantry
        User->>DB: INSERT into order_disputes (ticket_ref: 'TCK-88219', status: 'investigating')
        DB->>DB: UPDATE orders SET status = 'unfulfilled'
    end

    Note over Admin,PowerBI: 4. Admin Management & Business Intelligence Sync
    Admin->>DB: UPDATE menu_items SET price = 98.00 (Soft CRUD)
    Admin->>DB: UPDATE cycle_rotations SET is_active_now = TRUE (Week 3)
    Admin->>DB: INSERT into company_domains (domain: 'newclient.co.za')
    Admin->>PowerBI: Push Dataset Trigger -> Stream orders & VAT aggregates to Power BI API
```

---

## 4. Security Model & Domain-Gated Email Verification

### Current Implementation & Staged Architecture

```
[ User Enters 'alex@intellectdesign.com' + Corporate Phone ]
                    │
                    ▼
[ Step 1: Whitelist Verification ]
Checks input domain against company_domains (e.g. 'intellectdesign.com')
   ├── If Domain Not Whitelisted: Rejects with "Oops! We aren't delivering to your company yet."
   └── If Whitelisted: Proceeds to Step 2
                    │
                    ▼
[ Step 2: Verification Email Dispatch ]
Calls supabase.auth.resetPasswordForEmail() with deep link:
Redirect URL: kitchenco://reset-password
                    │
                    ▼
[ Step 3: Corporate Email Inbox ]
User clicks security token link inside their corporate email
                    │
                    ▼
[ Step 4: Mobile OS Deep-Link Interception ]
Expo Linking Engine intercepts scheme: kitchenco://reset-password#access_token=...
App restores temporary recovery session and displays SetPasswordModal
                    │
                    ▼
[ Step 5: Password Set & Profile Activation ]
User sets password -> calls supabase.auth.updateUser({ password })
Profile record is created/linked in public.profiles with role = 'user'
```

> [!NOTE]
> **Staged Prototype Notice:** The domain verification and password modal flows are fully implemented and functional on the client using verified domain rules (`@intellectdesign.com`). Direct SMTP production webhook triggers are staged while Supabase backend endpoints and Edge Functions are mapped.

### Row Level Security (RLS) Policy Architecture
- **`profiles` Table**: Users can view and edit their own profiles only. Admins have global access.
- **`orders` & `order_items` Tables**: Users can read their own orders. Chefs and Admins can query all orders for production sheets and dispatch logs.
- **`menu_items` & `menu_categories` Tables**: Public read access for active and available dishes. Full write and soft-delete capabilities strictly restricted to the `admin` role.
- **`order_disputes` Table**: Users insert and view their own tickets. Admins have triage and resolution permissions.

---

## 5. Future Engineering Roadmap & Power BI Integration

```mermaid
graph TD
    subgraph "Future Architecture Enhancements"
        PBI["📊 Microsoft Power BI Service"]
        PBI_DQ["DirectQuery on PostgreSQL Views"]
        PBI_REST["REST Push API Dataset Streaming"]
        PBI --- PBI_DQ
        PBI --- PBI_REST

        EDGE["⚡ Supabase Edge Functions"]
        PAY_HOOK["PayFast ITN Webhook Listener"]
        SARS_EXP["SARS Automated VAT e-Filing PDF Generator"]
        EDGE --- PAY_HOOK
        EDGE --- SARS_EXP

        KITCHEN_AI["🧠 Culinary Demand Forecasting"]
        KITCHEN_AI --- PRED["14-Weekday Advance Curve Predictions"]
        KITCHEN_AI --- WASTE["Zero-Waste Ingredient Procurement"]
    end
```

### 1. Microsoft Power BI Integration (Admin Analytics Hub)
- **DirectQuery / Push Dataset Pipeline**: Connects Azure Power BI Service to PostgreSQL views (`vw_daily_kitchen_prep_sheet` and `vw_revenue_vat_monthly_summary`).
- **Automated Nightly Dataset Refresh**: Scheduled data pipeline syncing meal volumes, ingredient usage, corporate client concentration, and customer satisfaction scores directly to executive dashboards.
- **Client Concentration Heatmaps**: Visualizes volume distribution across corporate parks (e.g. Sandhurst vs Sandown vs Rosebank).

### 2. Automated SARS VAT 15% Compliance Pipeline
- Automated generation of monthly SARS tax invoice reconciliation ledgers.
- PDF generation on Supabase Storage (`invoices/` bucket) with signed expiring URLs for financial controller downloads.

### 3. Predictive Culinary Production Engine
- Machine learning forecasting leveraging the 14-weekday advance order backlog to optimize raw ingredient purchasing, cutting food waste to near zero.

---

## 6. How to Run and Present the Prototype

### 1. Launch Expo Development Server
```bash
npx expo start -c
```

### 2. Testing Roles Live on Device
1. **Corporate User Flow**: Browse the minimal 14-weekday calendar, test search, customize a meal with allergy notes, review cart, and launch the PayFast checkout sheet.
2. **Delivery Tracker**: Navigate to the **Tracker** tab to inspect the 4-stage batch progress bar and simulate live stage transitions.
3. **Head Chef Flow**: Switch role to `Chef` in the Command Header or Profile screen $\rightarrow$ navigate to the **Command** tab $\rightarrow$ inspect the 3-day rolling prep sheet, print preview, and atomic batch drop toggle.
4. **Admin Flow**: Switch role to `Admin` $\rightarrow$ explore Menu CRUD (soft-delete), 8-Week Cycle control, Power BI Analytics hub, and Corporate Whitelist registration.

---

*Kitchen Co. — Corporate Lunch Delivery Platform. Crafted for Speed, Reliability, and Enterprise Culinary Excellence.*
