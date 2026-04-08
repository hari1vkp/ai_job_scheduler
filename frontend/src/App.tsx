import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import { Upload, Users, Calendar, Clock, BarChart3, Leaf, Plus, X, RefreshCw, TrendingUp, Activity, LogOut } from 'lucide-react'
import Login from './Login'
import Register from './Register'

interface Employee {
  id: number
  name: string
  role: string
  skills: string
  max_hours: number
  preference?: string
}

interface Assignment {
  id: number
  shift_id: number
  employee_id: number
  employee_name: string
  shift_date: string
  start_time: string
  end_time: string
}

interface Leave {
  id: number
  employee_id: number
  employee_name: string
  date: string
  leave_type: string
}

interface User {
  id: number
  username: string
  email: string
  full_name: string | null
  role: string
}

const API_BASE = 'http://localhost:8000/api'

const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: Activity },
  { id: 'employees', label: 'Employees', icon: Users },
  { id: 'schedule', label: 'Schedule', icon: Calendar },
  { id: 'leaves', label: 'Leave Management', icon: Leaf },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
]

function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem('token')
  return token ? { 'Authorization': `Bearer ${token}` } : {}
}

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null)
  const [showAuthForm, setShowAuthForm] = useState<'login' | 'register'>('login')
  const [user, setUser] = useState<User | null>(null)
  const [activeTab, setActiveTab] = useState('dashboard')
  const [employees, setEmployees] = useState<Employee[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [leaves, setLeaves] = useState<Leave[]>([])
  const [showLeaveModal, setShowLeaveModal] = useState(false)
  const [selectedEmployee, setSelectedEmployee] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (token) {
        fetch(`${API_BASE}/auth/me`, { headers: getAuthHeaders() })
        .then(res => {
          if (res.ok) return res.json()
          throw new Error('Invalid token')
        })
        .then(userData => {
          setUser(userData)
          setIsAuthenticated(true)
        })
        .catch(() => {
          localStorage.removeItem('token')
          setIsAuthenticated(false)
        })
    } else {
      setIsAuthenticated(false)
    }
  }, [])

  const handleLogin = (token: string, userData: User) => {
    setUser(userData)
    setIsAuthenticated(true)
  }

  const handleLogout = () => {
    localStorage.removeItem('token')
    setUser(null)
    setIsAuthenticated(false)
  }

  const fetchData = useCallback(async () => {
    try {
      const headers = getAuthHeaders()
      const [empRes, assignRes, leaveRes] = await Promise.all([
        fetch(`${API_BASE}/employees`, { headers }),
        fetch(`${API_BASE}/assignments`, { headers }),
        fetch(`${API_BASE}/leaves`, { headers })
      ])
      if (empRes.ok) setEmployees(await empRes.json())
      if (assignRes.ok) setAssignments(await assignRes.json())
      if (leaveRes.ok) setLeaves(await leaveRes.json())
    } catch (e) {
      console.error('Fetch error:', e)
    }
  }, [])

  useEffect(() => {
    if (isAuthenticated) {
      fetchData()
      const ws = new WebSocket('ws://localhost:8000/ws')
      ws.onmessage = (event) => {
        const data = JSON.parse(event.data)
        if (data.type === 'schedule_updated' || data.type === 'employees_updated' || data.type === 'leave_added') {
          fetchData()
        }
      }
      return () => ws.close()
    }
  }, [isAuthenticated, fetchData])

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setLoading(true)
    const formData = new FormData()
    formData.append('file', file)
    try {
      await fetch(`${API_BASE}/employees/upload`, { method: 'POST', headers: getAuthHeaders(), body: formData })
      await fetchData()
    } catch (err) {
      console.error('Upload failed:', err)
    }
    setLoading(false)
  }

  const generateSchedule = async () => {
    setLoading(true)
    try {
      await fetch(`${API_BASE}/schedule/generate`, { method: 'POST', headers: getAuthHeaders() })
      await fetchData()
    } catch (err) {
      console.error('Schedule generation failed:', err)
    }
    setLoading(false)
  }

  const submitLeave = async () => {
    if (!selectedEmployee) return
    const dateInput = (document.getElementById('leaveDate') as HTMLInputElement).value
    const typeInput = (document.getElementById('leaveType') as HTMLSelectElement).value
    try {
      await fetch(`${API_BASE}/leave/apply`, {
        method: 'POST',
        headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ employee_id: selectedEmployee, date: dateInput, type: typeInput })
      })
      setShowLeaveModal(false)
      setSelectedEmployee(null)
      await fetchData()
    } catch (err) {
      console.error('Leave submission failed:', err)
    }
  }

  const calendarEvents = assignments.map(a => ({
    id: a.id.toString(),
    title: a.employee_name,
    start: a.shift_date,
    end: a.shift_date,
    backgroundColor: '#e8c547',
    borderColor: '#c9a227',
    extendedProps: { start: a.start_time, end: a.end_time }
  }))

  const workloadData = employees.map(emp => ({
    name: emp.name.split(' ')[0],
    hours: assignments.filter(a => a.employee_id === emp.id).length * 8
  }))

  const leaveTypeData = [
    { name: 'Planned', value: leaves.filter(l => l.leave_type === 'planned').length },
    { name: 'Emergency', value: leaves.filter(l => l.leave_type === 'emergency').length }
  ]

  const COLORS = ['#e8c547', '#f87171']

  if (isAuthenticated === null) {
    return (
      <div className="auth-container" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="spinner" />
      </div>
    )
  }

  if (!isAuthenticated) {
    return (
      <>
        {showAuthForm === 'login' ? (
          <Login onLogin={handleLogin} switchToRegister={() => setShowAuthForm('register')} />
        ) : (
          <Register onLogin={handleLogin} switchToLogin={() => setShowAuthForm('login')} />
        )}
      </>
    )
  }

  return (
    <div className="app-container">
      <aside className="sidebar">
        <div className="logo">ShiftAI</div>
        <div className="logo-sub">Intelligent Scheduling</div>
        {navItems.map(item => (
          <motion.div
            key={item.id}
            className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
            onClick={() => setActiveTab(item.id)}
            whileHover={{ x: 4 }}
            whileTap={{ scale: 0.98 }}
          >
            <item.icon size={20} />
            {item.label}
          </motion.div>
        ))}
        <div style={{ marginTop: 'auto', paddingTop: '1rem' }}>
          <div className="user-info">
            <span className="user-name">{user?.full_name || user?.username}</span>
            <motion.button
              className="logout-btn"
              onClick={handleLogout}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              <LogOut size={18} />
              Logout
            </motion.button>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <div className="page-header">
                <h1 className="page-title">Dashboard</h1>
                <p className="page-subtitle">Real-time workforce overview</p>
              </div>

              <div className="stats-grid">
                {[
                  { label: 'Total Employees', value: employees.length, icon: Users },
                  { label: 'Active Shifts', value: assignments.length, icon: Calendar },
                  { label: 'On Leave', value: leaves.length, icon: Leaf },
                  { label: 'Hours Scheduled', value: assignments.length * 8, icon: Clock }
                ].map((stat, i) => (
                  <motion.div
                    key={stat.label}
                    className="stat-card"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.1 }}
                  >
                    <div className="stat-label">{stat.label}</div>
                    <div className="stat-value">{stat.value}</div>
                  </motion.div>
                ))}
              </div>

              <div className="upload-section" onClick={() => document.getElementById('fileInput')?.click()}>
                <input type="file" id="fileInput" accept=".xlsx,.xls" onChange={handleFileUpload} style={{ display: 'none' }} />
                <Upload className="upload-icon" />
                <div className="upload-text">Upload Employee Excel</div>
                <div className="upload-hint">Format: Name, Role, Skills, MaxHours, ShiftPreference</div>
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem' }}>
                <motion.button
                  className="btn btn-primary"
                  onClick={generateSchedule}
                  disabled={loading}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <RefreshCw size={18} className={loading ? 'spinning' : ''} />
                  {loading ? 'Generating...' : 'Generate Schedule'}
                </motion.button>
              </div>

              <div className="calendar-section">
                <div className="section-header">
                  <h2 className="section-title">Shift Calendar</h2>
                </div>
                <FullCalendar
                  plugins={[dayGridPlugin, timeGridPlugin]}
                  initialView="dayGridMonth"
                  events={calendarEvents}
                  headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek' }}
                  height="auto"
                  eventContent={(arg) => (
                    <div style={{ padding: '4px', fontSize: '12px' }}>
                      <strong>{arg.event.title}</strong>
                      <br />
                      {arg.event.extendedProps.start} - {arg.event.extendedProps.end}
                    </div>
                  )}
                />
              </div>
            </motion.div>
          )}

          {activeTab === 'employees' && (
            <motion.div
              key="employees"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <div className="page-header">
                <h1 className="page-title">Employees</h1>
                <p className="page-subtitle">Manage your workforce</p>
              </div>

              <div className="employee-list">
                {employees.map((emp, i) => (
                  <motion.div
                    key={emp.id}
                    className="employee-card"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    whileHover={{ y: -4 }}
                  >
                    <div className="employee-name">{emp.name}</div>
                    <div className="employee-role">{emp.role}</div>
                    <div className="employee-info">
                      <span>Max: {emp.max_hours}h/week</span>
                      <span>Skills: {emp.skills || 'General'}</span>
                    </div>
                    <div style={{ marginTop: '1rem' }}>
                      <motion.button
                        className="btn btn-secondary"
                        style={{ width: '100%', justifyContent: 'center' }}
                        onClick={() => { setSelectedEmployee(emp.id); setShowLeaveModal(true) }}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                      >
                        <Plus size={16} />
                        Request Leave
                      </motion.button>
                    </div>
                  </motion.div>
                ))}
                {employees.length === 0 && (
                  <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '4rem', color: 'var(--text-secondary)' }}>
                    No employees yet. Upload an Excel file to get started.
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'schedule' && (
            <motion.div
              key="schedule"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <div className="page-header">
                <h1 className="page-title">Schedule</h1>
                <p className="page-subtitle">AI-optimized shift assignments</p>
              </div>

              <div className="calendar-section">
                <FullCalendar
                  plugins={[dayGridPlugin, timeGridPlugin]}
                  initialView="timeGridWeek"
                  events={calendarEvents}
                  headerToolbar={{ left: 'prev,next today', center: 'title', right: 'timeGridWeek,dayGridMonth' }}
                  slotMinTime="06:00:00"
                  slotMaxTime="02:00:00"
                  allDaySlot={false}
                  height="auto"
                />
              </div>
            </motion.div>
          )}

          {activeTab === 'leaves' && (
            <motion.div
              key="leaves"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <div className="page-header">
                <h1 className="page-title">Leave Management</h1>
                <p className="page-subtitle">Track planned and emergency leaves</p>
              </div>

              <div className="employee-list">
                {leaves.map((leave, i) => (
                  <motion.div
                    key={leave.id}
                    className="employee-card"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.05 }}
                  >
                    <div className="employee-name">{leave.employee_name}</div>
                    <div style={{ margin: '0.5rem 0' }}>Date: {new Date(leave.date).toLocaleDateString()}</div>
                    <span className={`leave-badge ${leave.leave_type}`}>{leave.leave_type}</span>
                  </motion.div>
                ))}
                {leaves.length === 0 && (
                  <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '4rem', color: 'var(--text-secondary)' }}>
                    No leaves recorded yet.
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'analytics' && (
            <motion.div
              key="analytics"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <div className="page-header">
                <h1 className="page-title">Analytics</h1>
                <p className="page-subtitle">Workload distribution insights</p>
              </div>

              <div className="analytics-grid">
                <div className="chart-container">
                  <h3 className="chart-title">Weekly Hours by Employee</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={workloadData}>
                      <XAxis dataKey="name" stroke="#a0a0a0" />
                      <YAxis stroke="#a0a0a0" />
                      <Tooltip
                        contentStyle={{ background: '#242424', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px' }}
                        labelStyle={{ color: '#f5f5f5' }}
                      />
                      <Bar dataKey="hours" fill="#e8c547" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="chart-container">
                  <h3 className="chart-title">Leave Distribution</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={leaveTypeData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={100}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {leaveTypeData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ background: '#242424', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: '2rem', marginTop: '1rem' }}>
                    {leaveTypeData.map((entry, i) => (
                      <div key={entry.name} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: COLORS[i] }} />
                        <span style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{entry.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {showLeaveModal && (
          <motion.div
            className="modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowLeaveModal(false)}
          >
            <motion.div
              className="modal"
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              onClick={e => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <h2 className="modal-title">Request Leave</h2>
                <button onClick={() => setShowLeaveModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                  <X size={24} />
                </button>
              </div>

              <div className="form-group">
                <label className="form-label">Employee</label>
                <select id="leaveEmployee" className="form-select" value={selectedEmployee || ''} onChange={e => setSelectedEmployee(Number(e.target.value))}>
                  <option value="">Select employee</option>
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.id}>{emp.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Date</label>
                <input type="date" id="leaveDate" className="form-input" />
              </div>

              <div className="form-group">
                <label className="form-label">Leave Type</label>
                <select id="leaveType" className="form-select">
                  <option value="planned">Planned</option>
                  <option value="emergency">Emergency</option>
                </select>
              </div>

              <motion.button
                className="btn btn-primary"
                style={{ width: '100%', marginTop: '1rem', justifyContent: 'center' }}
                onClick={submitLeave}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                Submit Leave Request
              </motion.button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        .user-info {
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
          padding: 1rem;
          background: var(--bg-card);
          border-radius: 12px;
          border: 1px solid var(--border-subtle);
        }
        .user-name {
          font-weight: 600;
          color: var(--text-primary);
          font-size: 0.9rem;
        }
        .logout-btn {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.5rem 0.75rem;
          background: transparent;
          border: 1px solid var(--border-subtle);
          border-radius: 8px;
          color: var(--text-secondary);
          cursor: pointer;
          font-size: 0.8rem;
          transition: all 0.2s ease;
        }
        .logout-btn:hover {
          border-color: var(--danger);
          color: var(--danger);
        }
        .spinning {
          animation: spin 1s linear infinite;
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .spinner {
          width: 40px;
          height: 40px;
          border: 3px solid var(--border-subtle);
          border-top-color: var(--accent-primary);
          border-radius: 50%;
          animation: spin 1s linear infinite;
        }
      `}</style>
    </div>
  )
}