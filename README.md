# AI Shift Management Agent

An intelligent system that automates employee shift scheduling using AI optimization (Google OR-Tools).

## Quick Start

### 1. Start Backend
```bash
cd backend
uvicorn main:app --reload
```
Backend runs at http://localhost:8000

### 2. Start Frontend
```bash
cd frontend
npm run dev
```
Frontend runs at http://localhost:5173

## How to Use

1. **Upload Employees**: On the Dashboard, click the upload area to select `employees.xlsx` (or create your own with columns: Name, Role, Skills, MaxHours, ShiftPreference)

2. **Generate Schedule**: Click "Generate Schedule" to run the AI optimizer

3. **Manage Leaves**: Go to Employees tab → click "Request Leave" on any employee card

4. **View Analytics**: Check the Analytics tab for workload distribution

## Features
- AI-powered shift optimization with Google OR-Tools
- Real-time WebSocket updates
- FullCalendar shift visualization
- Workload analytics with charts
- SQLite database (no setup required)

## Tech Stack
- **Backend**: FastAPI, SQLite, OR-Tools
- **Frontend**: React, FullCalendar, Recharts, Framer Motion