import pandas as pd
from ortools.sat.python import cp_model
from datetime import datetime, timedelta
from typing import List, Dict, Any


class SchedulerEngine:
    def __init__(
        self,
        employees: List[Dict],
        shifts: List[Dict],
        leaves: List[Dict],
        min_rest_hours: int = 8,
        max_weekly_hours: int = 40,
    ):
        self.employees = employees
        self.shifts = shifts
        self.leaves = leaves
        self.min_rest_hours = min_rest_hours
        self.max_weekly_hours = max_weekly_hours

        self.employee_map = {e["id"]: e for e in employees}
        self.leave_dates = self._build_leave_map()

    def _build_leave_map(self) -> Dict[int, List[datetime]]:
        leave_map = {}
        for leave in self.leaves:
            emp_id = leave["employee_id"]
            if emp_id not in leave_map:
                leave_map[emp_id] = []
            leave_map[emp_id].append(leave["date"])
        return leave_map

    def _parse_time(self, time_str: str) -> int:
        hour = int(time_str.split(":")[0])
        return hour

    def optimize(self) -> List[Dict]:
        if not self.shifts or not self.employees:
            return []

        model = cp_model.CpModel()

        num_shifts = len(self.shifts)
        num_employees = len(self.employees)
        employee_ids = [e["id"] for e in self.employees]

        x = {}
        for s in range(num_shifts):
            for e in range(num_employees):
                x[(s, e)] = model.NewBoolVar(f"shift_{s}_employee_{e}")

        for s in range(num_shifts):
            model.Add(sum(x[(s, e)] for e in range(num_employees)) == 1)

        for e in range(num_employees):
            emp = self.employees[e]
            max_shifts = emp.get("max_hours", 40) // 8
            model.Add(sum(x[(s, e)] for s in range(num_shifts)) <= max_shifts)

            shift_dates = []
            for s in range(num_shifts):
                shift_date = self.shifts[s]["date"]
                if isinstance(shift_date, str):
                    shift_date = datetime.fromisoformat(
                        shift_date.replace("Z", "+00:00")
                    )
                shift_dates.append((s, shift_date))

            shift_dates.sort(key=lambda x: x[1])

            for i in range(len(shift_dates) - 1):
                s1, d1 = shift_dates[i]
                s2, d2 = shift_dates[i + 1]
                if (d2 - d1).total_seconds() < self.min_rest_hours * 3600:
                    model.Add(x[(s1, e)] + x[(s2, e)] <= 1)

        for s in range(num_shifts):
            shift_date = self.shifts[s]["date"]
            if isinstance(shift_date, str):
                shift_date = datetime.fromisoformat(shift_date.replace("Z", "+00:00"))
            shift_date_only = shift_date.date()

            for e in range(num_employees):
                emp_id = employee_ids[e]
                if emp_id in self.leave_dates:
                    for leave_date in self.leave_dates[emp_id]:
                        if isinstance(leave_date, str):
                            leave_date = datetime.fromisoformat(
                                leave_date.replace("Z", "+00:00")
                            )
                        if leave_date.date() == shift_date_only:
                            model.Add(x[(s, e)] == 0)

        solver = cp_model.CpSolver()
        status = solver.Solve(model)

        if status == cp_model.OPTIMAL or status == cp_model.FEASIBLE:
            assignments = []
            for s in range(num_shifts):
                for e in range(num_employees):
                    if solver.Value(x[(s, e)]):
                        assignments.append(
                            {
                                "shift_id": self.shifts[s]["id"],
                                "employee_id": employee_ids[e],
                                "shift_date": self.shifts[s]["date"],
                                "start_time": self.shifts[s]["start_time"],
                                "end_time": self.shifts[s]["end_time"],
                            }
                        )
            return assignments
        return []

    def reoptimize_after_leave(
        self, leave_date: datetime, employee_id: int
    ) -> List[Dict]:
        new_leaves = self.leaves + [
            {"employee_id": employee_id, "date": leave_date, "leave_type": "emergency"}
        ]
        temp_engine = type(self)(
            self.employees,
            self.shifts,
            new_leaves,
            self.min_rest_hours,
            self.max_weekly_hours,
        )
        return temp_engine.optimize()


def generate_schedule(
    employees: List[Dict], start_date: datetime, days: int = 7
) -> List[Dict]:
    shifts = []
    shift_id = 1

    for d in range(days):
        current_date = start_date + timedelta(days=d)

        shifts.extend(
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

    engine = SchedulerEngine(employees, shifts, [])
    return engine.optimize()
