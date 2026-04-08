# 🤖 AI Shift Management Agent

## 📌 Overview
The AI Shift Management Agent is an intelligent system designed to automate employee shift scheduling, handle leave updates, and optimize workforce allocation in real-time.

It integrates with Excel-based employee data, applies constraint-based optimization, and provides a visual dashboard for HR and administrators.

---

## 🎯 Objectives

- Automate shift scheduling
- Handle planned and emergency leaves
- Ensure fair workload distribution
- Maintain compliance with constraints (rest hours, max hours)
- Provide real-time updates and visualization

---

## ⚙️ Tech Stack

### Backend
- Python
- FastAPI
- OR-Tools (AI Optimization)
- Pandas (Excel processing)

### Frontend
- React.js
- FullCalendar (Shift view)
- Recharts / Chart.js (analytics)

### Database
- PostgreSQL (scalable)
- SQLite (for MVP)

### Real-Time
- WebSockets

---

## 📥 Input Source

### Excel Format

| EmployeeID | Name | Role | Skills | MaxHours | ShiftPreference | Availability |
|------------|------|------|--------|----------|----------------|--------------|

---

## 🧠 AI Scheduling Engine

### Type
Constraint Optimization Problem (COP)

### Engine
Google OR-Tools

---

## ✅ Constraints

### Hard Constraints (Mandatory)
- No assignment during leave
- Minimum 8–12 hours rest between shifts
- Maximum working hours per week
- Role/skill matching

### Soft Constraints (Optimization Goals)
- Employee preferences
- Fair shift distribution
- Avoid overloading employees

---

## 🔄 Workflow

### 🟢 Normal Flow
1. Upload employee Excel
2. Parse and store data
3. Generate optimized shift schedule
4. Save to database
5. Display in dashboard

---

### 🔴 Leave Handling Flow

1. HR updates leave (planned/emergency)
2. Backend receives request
3. AI engine triggers re-optimization
4. Affected shifts are reassigned
5. Dashboard updates in real-time

---

## ⚡ Real-Time Behavior

- Instant shift updates when leave is applied
- WebSocket connection pushes updates to frontend
- No manual refresh required

---

## 🗄️ Database Schema

### Employees
- id
- name
- role
- skills
- max_hours
- preference

### Shifts
- id
- date
- start_time
- end_time
- required_role

### Assignments
- id
- shift_id
- employee_id

### Leaves
- id
- employee_id
- date
- type (planned/emergency)

---

## 🔌 API Endpoints

### Employee
- `POST /employees/upload`
- `GET /employees`

### Scheduling
- `POST /schedule/generate`
- `GET /schedule`

### Leave
- `POST /leave/apply`
- `POST /leave/update`

---

## 🧩 Core Modules

### 1. Excel Parser
- Reads employee data
- Validates structure

### 2. Scheduler Engine
- Applies constraints
- Runs optimization
- Generates assignments

### 3. Leave Manager
- Tracks leave status
- Triggers reallocation

### 4. Notification System
- Sends updates to frontend

---

## 📊 Dashboard Features

- Shift calendar view
- Employee workload chart
- Leave tracking
- Real-time updates

---

## 🚀 Scalability Strategy

### Small Scale (MVP)
- SQLite
- Single instance backend

### Large Scale
- PostgreSQL
- Redis + Celery (background jobs)
- Incremental scheduling (partial recompute)

---

## 🧠 Advanced AI Features (Future)

- Predict employee absenteeism
- Smart staffing recommendations
- Demand forecasting
- Reinforcement learning for scheduling

---

## ⚠️ Challenges

- Balancing fairness vs efficiency
- Handling last-minute leave changes
- Maintaining performance at scale
- Complex constraint tuning

---

## 📅 Development Phases

### Phase 1 (MVP)
- Excel upload
- Basic scheduling
- Dashboard UI

### Phase 2
- Leave management
- Real-time updates

### Phase 3
- AI optimization (OR-Tools)
- Fairness improvements

### Phase 4
- Scaling (Redis, Celery)
- Advanced analytics

---

## 🏁 Conclusion

This AI agent transforms manual shift planning into an automated, intelligent, and scalable system. It improves operational efficiency, reduces human error, and ensures fair workforce management.

---
