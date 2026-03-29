# Insurance Agent & Admin Portal - PRD

## Problem Statement
Build a web and mobile-responsive Insurance Agent & Admin Portal with:
- Admin role: Manage agents, view all data
- Agent role: Manage own customers and their insurance policies

## Architecture
- **Frontend**: React.js + Tailwind CSS, always dark mode, Lucide icons, Recharts
- **Backend**: FastAPI (Python) with JWT auth, MongoDB via Motor
- **Database**: MongoDB (insurance_portal)

## User Roles
1. **Admin** (admin@insurance.com / Admin@123)
   - Create/manage agents
   - View all customers and policies
   - Access full dashboard with agent comparison charts
   - Export reports to CSV

2. **Agent** (created by admin)
   - Manage own customers
   - Manage life & health insurance policies for customers
   - View own dashboard with stats

## Core Modules Implemented (v1)
- [x] JWT Authentication (httpOnly cookies, 24h tokens)
- [x] Admin seeding on startup
- [x] Role-based access control (Admin vs Agent)
- [x] Agent Management CRUD (admin only)
- [x] Customer Management CRUD with search & filters (name, mobile, city)
- [x] Life Insurance Policy CRUD with auto-calculated next payment date
- [x] Health Insurance Policy CRUD with auto-calculated next payment date
- [x] Dashboard with stats cards and Recharts charts (Bar + Area)
- [x] In-app Notifications (bell icon, 30/15/7 day renewal alerts, 30-day expiry alerts)
- [x] Policy Reports with filters (provider, date range, customer name, type, mode)
- [x] CSV Export for reports
- [x] Mobile-responsive with scrollable tables

## Data Models
- **Users** (agents + admin): name, email, mobile, address, city, dob, gender, age, notes, role
- **Customers**: agent_id, name, mobile, email, address, dob, age, gender, reference, notes
- **Life Policies**: customer_id, agent_id, provider, plan, policy#, start_date, term, premium, payment_mode, maturity_date, sum_assured, nominee details, next_payment_date
- **Health Policies**: customer_id, agent_id, provider, plan, policy#, start_date, premium, payment_mode, sum_assured, type, insurance_id, pan, mobile, email, next_payment_date

## Date Logic
- Next Payment Date = earliest future date from start_date + payment_mode interval
- Uses Python dateutil.relativedelta for proper month-end handling
- Modes: Monthly (+1mo), Quarterly (+3mo), Half-Yearly (+6mo), Yearly (+1yr)

## Notification Logic
- Dynamically generated from policy data (not stored)
- Life: renewal at 7/15/30 days before next_payment_date, expiry at 30 days before maturity_date
- Health: renewal at 7/15/30 days before next_payment_date
- Read status stored in read_notifications collection

## Implemented (v1 Complete)
- [x] Sample seed data: 3 agents, 15 customers, 10 life + 8 health policies via POST /api/seed (idempotent)
- [x] Dashboard charts: Customers per Agent (BarChart) + Upcoming Payments 30d (AreaChart) — fully data-driven
- [x] Notifications: 12 real alerts from seed data (7/15/30 day renewal thresholds)
- [x] Agent password change modal
- [x] Agent self-profile editing
- [x] Print/PDF policy summary modal
- [x] CSV export for reports

## Prioritized Backlog (P1/P2)
- P2: Bulk customer import (CSV upload)
- P2: Email notifications via SendGrid
- P2: Policy renewal history tracking
- P3: Multi-language support (Hindi)
- P3: Dark/light mode toggle

## Dates
- v1 MVP: Feb 2026
