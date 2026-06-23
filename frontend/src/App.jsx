import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { Flag } from 'lucide-react'
import { Toaster } from '@/components/ui/sonner'
import { ThemeToggle } from '@/components/ThemeToggle'
import { cn } from '@/lib/utils'
import SuperAdmin from '@/superadmin/SuperAdmin'
import Admin from '@/admin/Admin'
import User from '@/user/User'

// One app, three route-scoped sections. Each section manages its own auth
// independently (per-section session storage in api.js), so all three roles
// can be used side by side.
const navCls = ({ isActive }) =>
  cn(
    'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
    isActive ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:text-foreground'
  )

export default function App() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2 font-semibold">
            <Flag className="h-5 w-5 text-primary" /> Feature Flags
          </div>
          <nav className="flex items-center gap-1">
            <NavLink to="/super-admin" className={navCls}>
              Super Admin
            </NavLink>
            <NavLink to="/admin" className={navCls}>
              Org Admin
            </NavLink>
            <NavLink to="/user" className={navCls}>
              End User
            </NavLink>
            <div className="ml-1">
              <ThemeToggle />
            </div>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8">
        <Routes>
          <Route path="/" element={<Navigate to="/super-admin" replace />} />
          <Route path="/super-admin" element={<SuperAdmin />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/user" element={<User />} />
          <Route path="*" element={<Navigate to="/super-admin" replace />} />
        </Routes>
      </main>

      <Toaster richColors position="top-center" />
    </div>
  )
}
