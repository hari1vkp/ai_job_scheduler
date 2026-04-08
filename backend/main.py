from fastapi import (
    FastAPI,
    UploadFile,
    File,
    Depends,
    WebSocket,
    WebSocketDisconnect,
    HTTPException,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import List
import pandas as pd
import json
from datetime import datetime, timedelta
import asyncio

from models import get_db, init_db, Employee, Shift, Assignment, Leave, User
from scheduler import SchedulerEngine, generate_schedule
from auth import (
    Token,
    UserCreate,
    UserResponse,
    LoginRequest,
    get_password_hash,
    verify_password,
    create_access_token,
    get_current_user,
)

app = FastAPI(title="AI Shift Management Agent")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

active_connections: List[WebSocket] = []


async def broadcast_update(data: dict):
    for connection in active_connections:
        try:
            await connection.send_json(data)
        except:
            pass


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    active_connections.append(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        active_connections.remove(websocket)


@app.on_event("startup")
def startup():
    init_db()


@app.post("/api/auth/register", response_model=UserResponse)
def register(user_data: UserCreate, db: Session = Depends(get_db)):
    existing_user = (
        db.query(User)
        .filter((User.username == user_data.username) | (User.email == user_data.email))
        .first()
    )
    if existing_user:
        raise HTTPException(
            status_code=400, detail="Username or email already registered"
        )

    hashed_password = get_password_hash(user_data.password)
    user = User(
        username=user_data.username,
        email=user_data.email,
        hashed_password=hashed_password,
        full_name=user_data.full_name,
        role="admin",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@app.post("/api/auth/login", response_model=Token)
def login(login_data: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == login_data.username).first()
    if not user or not verify_password(login_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Incorrect username or password")

    access_token = create_access_token(data={"sub": user.username})
    return {"access_token": access_token, "token_type": "bearer"}


@app.get("/api/auth/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@app.post("/api/employees/upload")
async def upload_employees(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    df = pd.read_excel(file.file)

    employees = []
    for _, row in df.iterrows():
        emp = Employee(
            name=row.get("Name", ""),
            role=row.get("Role", "general"),
            skills=str(row.get("Skills", "")),
            max_hours=int(row.get("MaxHours", 40)),
            preference=str(row.get("ShiftPreference", "")),
        )
        db.add(emp)
        employees.append(emp)

    db.commit()
    for emp in employees:
        db.refresh(emp)

    result = [
        {
            "id": e.id,
            "name": e.name,
            "role": e.role,
            "skills": e.skills,
            "max_hours": e.max_hours,
        }
        for e in employees
    ]

    await broadcast_update({"type": "employees_updated", "data": result})

    return {"status": "success", "employees": result}


@app.get("/api/employees")
def get_employees(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    employees = db.query(Employee).all()
    return [
        {
            "id": e.id,
            "name": e.name,
            "role": e.role,
            "skills": e.skills,
            "max_hours": e.max_hours,
            "preference": e.preference,
        }
        for e in employees
    ]


@app.get("/api/shifts")
def get_shifts(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    shifts = db.query(Shift).all()
    return [
        {
            "id": s.id,
            "date": s.date.isoformat() if s.date else None,
            "start_time": s.start_time,
            "end_time": s.end_time,
            "required_role": s.required_role,
        }
        for s in shifts
    ]


@app.get("/api/assignments")
def get_assignments(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    assignments = db.query(Assignment).all()
    return [
        {
            "id": a.id,
            "shift_id": a.shift_id,
            "employee_id": a.employee_id,
            "employee_name": a.employee.name if a.employee else None,
            "shift_date": a.shift.date.isoformat()
            if a.shift and a.shift.date
            else None,
            "start_time": a.shift.start_time if a.shift else None,
            "end_time": a.shift.end_time if a.shift else None,
        }
        for a in assignments
    ]


@app.post("/api/schedule/generate")
async def generate_schedule_endpoint(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    employees = db.query(Employee).all()
    employee_data = [
        {"id": e.id, "max_hours": e.max_hours, "role": e.role, "skills": e.skills}
        for e in employees
    ]

    leaves = db.query(Leave).all()
    leave_data = [
        {
            "employee_id": l.employee_id,
            "date": l.date.isoformat() if l.date else None,
            "leave_type": l.leave_type,
        }
        for l in leaves
    ]

    existing_shifts = db.query(Shift).all()
    if not existing_shifts:
        start_date = datetime.now()
        shifts_data = []
        shift_id = 1

        for d in range(7):
            current_date = start_date + timedelta(days=d)
            shifts_data.extend(
                [
                    {
                        "id": shift_id,
                        "date": current_date.isoformat(),
                        "start_time": "09:00",
                        "end_time": "17:00",
                        "required_role": "general",
                    },
                    {
                        "id": shift_id + 1,
                        "date": current_date.isoformat(),
                        "start_time": "17:00",
                        "end_time": "01:00",
                        "required_role": "general",
                    },
                ]
            )
            shift_id += 2

        for s in shifts_data:
            shift = Shift(
                date=datetime.fromisoformat(s["date"]),
                start_time=s["start_time"],
                end_time=s["end_time"],
                required_role=s["required_role"],
            )
            db.add(shift)
        db.commit()
    else:
        shifts_data = [
            {
                "id": s.id,
                "date": s.date.isoformat() if s.date else None,
                "start_time": s.start_time,
                "end_time": s.end_time,
                "required_role": s.required_role,
            }
            for s in existing_shifts
        ]

    engine = SchedulerEngine(employee_data, shifts_data, leave_data)
    schedule = engine.optimize()

    db.query(Assignment).delete()
    db.commit()

    for assignment_data in schedule:
        assignment = Assignment(
            shift_id=assignment_data["shift_id"],
            employee_id=assignment_data["employee_id"],
        )
        db.add(assignment)

    db.commit()

    result = db.query(Assignment).all()
    result_data = [
        {
            "id": a.id,
            "shift_id": a.shift_id,
            "employee_id": a.employee_id,
            "employee_name": a.employee.name if a.employee else None,
            "shift_date": a.shift.date.isoformat()
            if a.shift and a.shift.date
            else None,
            "start_time": a.shift.start_time if a.shift else None,
            "end_time": a.shift.end_time if a.shift else None,
        }
        for a in result
    ]

    await broadcast_update({"type": "schedule_updated", "data": result_data})

    return {"status": "success", "schedule": result_data}


@app.post("/api/leave/apply")
async def apply_leave(
    leave_data: dict,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    leave = Leave(
        employee_id=leave_data["employee_id"],
        date=datetime.fromisoformat(leave_data["date"]),
        leave_type=leave_data.get("type", "planned"),
    )
    db.add(leave)
    db.commit()
    db.refresh(leave)

    leaves = db.query(Leave).all()
    leave_list = [
        {
            "employee_id": l.employee_id,
            "date": l.date.isoformat() if l.date else None,
            "leave_type": l.leave_type,
        }
        for l in leaves
    ]

    employees = db.query(Employee).all()
    employee_data = [
        {"id": e.id, "max_hours": e.max_hours, "role": e.role, "skills": e.skills}
        for e in employees
    ]

    shifts = db.query(Shift).all()
    shift_data = [
        {
            "id": s.id,
            "date": s.date.isoformat() if s.date else None,
            "start_time": s.start_time,
            "end_time": s.end_time,
            "required_role": s.required_role,
        }
        for s in shifts
    ]

    engine = SchedulerEngine(employee_data, shift_data, leave_list)
    schedule = engine.optimize()

    db.query(Assignment).delete()
    db.commit()

    for a_data in schedule:
        assignment = Assignment(
            shift_id=a_data["shift_id"], employee_id=a_data["employee_id"]
        )
        db.add(assignment)

    db.commit()

    result = db.query(Assignment).all()
    result_data = [
        {
            "id": a.id,
            "shift_id": a.shift_id,
            "employee_id": a.employee_id,
            "employee_name": a.employee.name if a.employee else None,
            "shift_date": a.shift.date.isoformat()
            if a.shift and a.shift.date
            else None,
            "start_time": a.shift.start_time if a.shift else None,
            "end_time": a.shift.end_time if a.shift else None,
        }
        for a in result
    ]

    await broadcast_update({"type": "schedule_updated", "data": result_data})
    await broadcast_update(
        {
            "type": "leave_added",
            "data": {
                "id": leave.id,
                "employee_id": leave.employee_id,
                "date": leave.date.isoformat(),
                "leave_type": leave.leave_type,
            },
        }
    )

    return {"status": "success", "schedule": result_data}


@app.get("/api/leaves")
def get_leaves(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    leaves = db.query(Leave).all()
    return [
        {
            "id": l.id,
            "employee_id": l.employee_id,
            "employee_name": l.employee.name if l.employee else None,
            "date": l.date.isoformat() if l.date else None,
            "leave_type": l.leave_type,
        }
        for l in leaves
    ]


@app.get("/api/analytics/workload")
def get_workload_analytics(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    employees = db.query(Employee).all()
    assignments = db.query(Assignment).all()

    workload = {}
    for emp in employees:
        emp_assignments = [a for a in assignments if a.employee_id == emp.id]
        workload[emp.name] = len(emp_assignments) * 8

    return workload
