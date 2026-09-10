# Kitchen Co. — Executive & Technical Walkthrough

> **Document Type:** Developer Prototype Presentation & Architecture Guide  
> **Target Audience:** Engineering Team, Product Leads, and Prototype Developers  
> **System Version:** 4.2.0 (Monochromatic Black & White Minimalist Design, Distance-Based Delivery Tiers & Dynamic 8-Week Rotation)  
> **Platform Stack:** React Native (Expo SDK 54) • TypeScript • Supabase (PostgreSQL 15+ & RLS) • PayFast • Microsoft Power BI  

---

## Executive Summary

**Kitchen Co.** is a B2B corporate culinary logistics platform engineered for high-density business districts (e.g. Sandton, Johannesburg). Rather than on-demand courier dispatch with high delivery fees, Kitchen Co. operates a **scheduled batch-drop model**: meals are pre-ordered up to 14 weekdays in advance, batch-prepared in centralized production kitchens, and dropped strictly at **12:00 PM SAST** to designated corporate pantries and thermal lockers.

The entire UI is built upon a **luxury monochromatic (pure black & white) minimalist design system** featuring a **liquid glass floating navigation bar**, **dynamic scroll-collapse header animations**, and **distance-based corporate delivery tiers**.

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
     │ • Tax Invoices    │           │ • Print Manifests │           │ • Power BI Hub    │
     │ • 30-Day Rating   │           │ • Atomic Drop Sync│           │ • Whitelist & Km  │
     │ • Distance Tiers  │           │ • Allergy Alerts  │           │ • 8-Week Recipe Ed│
     └───────────────────┘           └───────────────────┘           └───────────────────┘
```

---

## 1. Feature & Functionality Breakdown by Role

```mermaid
graph LR
    subgraph "Role-Based Capabilities"
        U["👤 Corporate User"] --> U1["Domain-Gated Auth"]
        U --> U2["14-Day SAST Calendar & Dynamic Scroll"]
        U --> U3["PayFast Instant Checkout & R100 Tier"]
        U --> U4["Today & Upcoming Tracker"]
        U --> U5["SARS Tax Invoices & 30-Day Rating"]

        C["👨‍🍳 Head Chef / Dispatch Lead"] --> C1["3-Day Rolling Kitchen Production Sheet"]
        C --> C2["Allergy Flag Aggregation Engine"]
        C --> C3["Thermal Printer Manifest Preview"]
        C --> C4["Atomic Batch Status Toggle (12:00 PM Drop)"]

        A["👑 System Administrator"] --> A1["Full Dispatch Lead Oversight"]
        A --> A2["Menu Search & Soft-Delete CRUD"]
        A --> A3["8-Week Recipe Matrix & Base Overrides"]
        A --> A4["Revenue & Power BI DirectQuery Hub"]
        A --> A5["Corporate Partner Km & Tier Whitelist"]
    end
```

---

### A. The Corporate User Experience (`user` Role)

1. **Domain-Gated Onboarding & Security Gate**:
   - Access is strictly restricted to employees of verified partner companies (e.g. `@intellectdesign.com`).
   - Captures full name, work email, and corporate phone number.
   - Email verification with password initialization and recovery workflows.

2. **14-Weekday Advance Menu Browser & Dynamic Scroll-Collapse Header**:
   - **Centered Brand Identity**: Official Kitchen Co. logo centered in top header with quick-access cart counter.
   - **Scroll-Collapse Animation**: As the user scrolls down through the menu dishes, the 10:00 AM SAST cutoff notice smoothly collapses and fades out, and the date selector chips compress into compact number chips (`24`, `25`, `26`), providing maximum screen real estate for dish browsing.
   - **48-Hour SAST 10:00 AM Cutoff Engine**: Real-time cutoff calculation anchored to South Africa Standard Time (UTC+2). Orders for Thursday close strictly on Tuesday at 10:00 AM SAST. Once passed, the calendar locks that day and automatically advances to Friday.
   - **Dynamic 8-Week Auto-Advancing Rotation**: When ordering for upcoming weeks (e.g. next Monday), the Chef's Choice menu dynamically resolves to the corresponding week plan (e.g. Week 2: Coastal Harvest) without manual admin intervention.
   - **16 Standard Culinary Categories**: Ciao Italy, Chefs Meal of the Day, Stir Fry, Poke Bowl, Wraps, Hot Dogs, Burger Bar, Salad Bar, Sandwiches, Fitness Meals, Vegan Meals, Soups, Ramen Bowls, Pork Specialities, Chef's Specialities, From the Ocean.
   - **Dish Customizer & Allergy Modal (`AllergyModal.tsx`)**:
     - **Portion Size Selection**: Standard Size vs Large Size with instant automatic base price adjustment.
     - **Category-Scoped Add-Ons**: Modular checkboxes for category add-ons (e.g. Extra Mozzarella, Potato Wedges, Grilled Sirloin Steak) with live additive price calculations.
     - **Special Notes / Severe Allergies**: Optional custom notes for kitchen chefs.

3. **Cart Review, Distance Tiers & PayFast Sandbox Checkout**:
   - **Compulsory Distance Tiers**:
     - `0 – 15 km`: **R100.00** (Intellect Design Arena @ 8km is locked to R100.00)
     - `15.01 – 20 km`: **R140.00**
     - `20.01 – 30 km`: **R200.00**
     - `30.01 – 50 km`: **R350.00**
   - **15% South African VAT computation** included.
   - **PayFast Direct Checkout**: Instant PayFast sandbox gateway sheet. Floating button sits cleanly above the bottom navbar. On successful payment, the user is transitioned directly to the Tracker page with `paid_scheduled` status and `✔ ITN Verified` badge.

4. **Live Batch Delivery Tracker (`DeliveryTrackerScreen.tsx`)**:
   - **Today's Delivery Progress**: Visual progress nodes (`1. Paid & Scheduled` $\rightarrow$ `2. Kitchen Prepping` $\rightarrow$ `3. Out for Batch Drop` $\rightarrow$ `4. Delivered at Pantry 12:00 PM`). View-only for users (no manual advance buttons).
   - **Meals in Production**: Shows today's items, portion sizes, selected add-ons, allergy flags, and floor pantry reminder.
   - **Upcoming Scheduled Deliveries**: Inspect meals scheduled for upcoming weekdays across the 14-day cycle.
   - **Full Order History & Invoices Modal**:
     - Line item breakdown with sizes, add-ons, and tax invoice number.
     - Financial breakdown (Subtotal, Corporate Delivery Fee R100, VAT 15%, Total).
     - **30-Day Rating Policy**: Post-delivery 5-star rating and chef feedback submission active within 30 days of delivery.
     - **SARS Tax Invoice PDF**: Full preview and download.
     - **Dispute Escalation**: One-tap ticket creation (`TCK-XXXXX`) pre-filing support tickets to `support@yourkitchenco.co.za`.

5. **Profile & Workplace Settings (`ProfileScreen.tsx`)**:
   - **Designated Drop-Off Point**: Displays corporate building address and floor pantry picker (`Floor 3 Reception Pantry`).
   - **Theme Selector**: System Default, Dark Mode (`#0D0D0D`), and Light Mode (`#FAFAFA`).

---

### B. The Head Chef & Dispatch Lead Experience (`chef` Role)

1. **3-Day Rolling Central Kitchen Prep Sheet**:
   - Rolling dispatch tabs: `Today's Drop (12:00 PM)`, `Tomorrow's Prep`, and `Day After Next`.
   - Aggregates real-time portion quantities across all ordered menu items.
2. **Allergy Flag Consolidation**:
   - Highlights customer dietary warnings (e.g. *Severe Peanut Allergy*, *Gluten Celiac*) directly alongside recipe portion counters.
3. **Thermal Kitchen Prep Sheet Print Preview**:
   - Interactive print modal formatted for standard kitchen thermal printers with portion summaries and building manifests.
4. **Building Pantry Batch Manifest & Atomic Status Transition**:
   - Groups orders by corporate building and floor pantry.
   - One-tap status toggle advancing all orders at that site from `kitchen_prepping` $\rightarrow$ `out_for_delivery` $\rightarrow$ `delivered`.

---

### C. The System Administrator Experience (`admin` Role)

1. **Central Command Dispatch Oversight**: Full access to the Head Chef dispatch portal and kitchen print engine.
2. **Menu Management & Soft-Delete CRUD (`MenuManagementTab.tsx`)**:
   - **Live Search Bar**: Real-time search across dish titles, categories, ingredients, and dietary tags.
   - **Soft-Delete Architecture**: Archiving dishes hides them from advance ordering while preserving historical tax invoices and financial audits.
   - **Dynamic Price & Sizing Configuration**: Update standard and large portion pricing.
3. **8-Week Rotating Chef's Choice Cycle Control (`CycleControlTab.tsx`)**:
   - **Dynamic Auto-Advance**: System automatically calculates the cycle week for upcoming dates.
   - **Master Base Override**: Admin can manually set any of the 8 weeks as the base live cycle.
   - **Week Recipe Matrix & Editor Modal**: Tap any week to view and edit daily recipes for all 5 weekdays (Monday through Friday: Main, Veg, Healthy, Curry, Sandwich).
4. **Corporate Partner Whitelist & Distance Engine (`CorporateWhitelistTab.tsx`)**:
   - Add partner companies with compulsory distance from kitchen in km.
   - Real-time delivery fee tier calculation (`R100`, `R140`, `R200`, `R350`).
   - Domain whitelisting (e.g. `@intellectdesign.com`).
5. **Executive Analytics & Power BI DirectQuery Hub (`RevenueAnalyticsTab.tsx`)**:
   - **Timeframe Filters**: 7 Days, 30 Days, Quarter, Year-to-Date.
   - **Category Filters**: Filter volume metrics and revenue by specific category.
   - **Power BI DirectQuery Pipeline**: Instant push sync to Microsoft Fabric/Power BI workspace `KitchenCo_Executive_Prod`.
   - **Master CSV Export**: Full operational and financial datasets.

---

## 2. Database Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    COMPANIES ||--o{ COMPANY_DOMAINS : "whitelists"
    COMPANIES ||--o{ USERS : "employs"
    COMPANIES ||--o{ ORDERS : "delivers_to"
    
    USERS ||--o{ ORDERS : "places"
    USERS ||--o{ RATINGS : "submits"
    USERS ||--o{ DISPUTES : "files"
    
    MENU_CATEGORIES ||--o{ MENU_ITEMS : "categorizes"
    MENU_ITEMS ||--o{ ORDER_ITEMS : "contains"
    
    ORDERS ||--|{ ORDER_ITEMS : "includes"
    ORDERS ||--o| RATINGS : "receives"
    ORDERS ||--o| DISPUTES : "escalates"
    ORDERS ||--|| TAX_INVOICES : "generates"
    
    CYCLE_WEEKS ||--|{ CYCLE_DAYS : "schedules"

    COMPANIES {
        uuid id PK
        string name
        string address
        float distance_km
        string default_floor
        timestamp created_at
    }

    COMPANY_DOMAINS {
        uuid id PK
        uuid company_id FK
        string domain_suffix
        boolean is_active
    }

    USERS {
        uuid id PK
        uuid company_id FK
        string email
        string full_name
        string phone
        string role "user | chef | admin"
        string delivery_floor
        timestamp created_at
    }

    MENU_CATEGORIES {
        uuid id PK
        string name
        string slug
        string menu_type "standard | chefs_choice"
        string hero_image
        int display_order
        boolean is_active
    }

    MENU_ITEMS {
        uuid id PK
        uuid category_id FK
        string name
        string description
        string ingredients
        float standard_price
        float large_price
        string[] dietary_tags
        string menu_type "standard | chefs_choice"
        boolean is_available
        boolean is_archived
    }

    ORDERS {
        uuid id PK
        uuid user_id FK
        uuid company_id FK
        string order_number UK
        date target_delivery_date
        string delivery_slot "12:00 PM Sharp"
        string delivery_floor
        float item_subtotal
        float delivery_fee
        float vat_amount
        float total_paid
        string payment_method
        string payment_reference
        string status "paid_scheduled | kitchen_prepping | out_for_delivery | delivered"
        int stage "1 | 2 | 3 | 4"
        timestamp itn_verified_at
        timestamp created_at
    }

    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK
        uuid menu_item_id FK
        string portion_size "standard | large"
        int quantity
        float unit_price
        float total_price
        jsonb selected_add_ons
        string allergy_notes
    }

    TAX_INVOICES {
        uuid id PK
        uuid order_id FK
        string invoice_number UK
        float subtotal
        float vat_15_pct
        float total_zar
        timestamp generated_at
    }

    RATINGS {
        uuid id PK
        uuid order_id FK
        uuid user_id FK
        int rating "1 to 5"
        string feedback
        timestamp submitted_at
    }

    DISPUTES {
        uuid id PK
        uuid order_id FK
        uuid user_id FK
        string ticket_reference UK
        string reason
        string status "investigating | refunded | resolved"
        timestamp filed_at
    }

    CYCLE_WEEKS {
        int week_number PK "1 to 8"
        string theme_title
        string description
        boolean is_active_base
    }

    CYCLE_DAYS {
        uuid id PK
        int week_number FK
        string day_name "Monday to Friday"
        string main_meal
        string vegetarian_meal
        string healthy_meal
        string curry_of_the_day
        string gourmet_sandwich
    }
```

---

## 3. Verification & Test Summary

| Area / Module | Test Case | Status | Result |
| :--- | :--- | :---: | :--- |
| **TypeScript Compilation** | `npx tsc --noEmit` across all project files | Pass | 0 Errors |
| **Dynamic 8-Week Engine** | `getCycleWeekForDate` resolves offset week correctly | Pass | Week 2 active for next week |
| **Distance Tiers** | `getDeliveryFeeForDistance(8.0)` computes R100.00 | Pass | Locked to R100 for Intellect Design |
| **Scroll Collapse** | `onScroll` collapses banner and compacts date chips | Pass | Clean transition |
| **Tracker Overhaul** | Today's pending meals, upcoming dates, past order modal | Pass | Complete separation & modal details |
| **PayFast Checkout** | Sandbox payment with bottom clearance and redirect to Tracker | Pass | Smooth checkout to verified order |
| **Admin & Chef Tools** | Menu search, Week Recipe modal, Print modal, Analytics filter | Pass | Fully interactive |
