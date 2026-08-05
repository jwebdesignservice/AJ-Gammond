'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { ClipboardCheck, LogOut, Menu, X, Shield, ChevronDown, Plus, Wind, ClipboardList } from 'lucide-react'
import { useState, useRef, useEffect } from 'react'
import { UserProfile } from '@/lib/types'

interface NavbarProps {
  user: UserProfile | null
}

// The three submission forms, grouped behind one "New Submission" menu so the
// bar stays readable instead of showing three long labels side by side.
const formLinks = [
  { href: '/dashboard/new',            label: 'Daily Checklist Trenchers',       hint: 'Safety & machine checks',      icon: ClipboardCheck },
  { href: '/dashboard/dustcollectors', label: 'Daily Checklist Dust Collectors', hint: 'Safety & machine checks',      icon: Wind },
  { href: '/dashboard/site-record',    label: 'Site Record Sheet',               hint: 'Work records & measurements',  icon: ClipboardList },
]

export default function Navbar({ user }: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [formsOpen, setFormsOpen] = useState(false)
  const formsRef = useRef<HTMLDivElement | null>(null)
  const router = useRouter()
  const pathname = usePathname()
  const supabase = createClient()

  // Close the desktop dropdown on outside click or Escape.
  useEffect(() => {
    if (!formsOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (formsRef.current && !formsRef.current.contains(e.target as Node)) setFormsOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFormsOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [formsOpen])

  // Navigating away should always leave both menus closed.
  useEffect(() => {
    setFormsOpen(false)
    setMenuOpen(false)
  }, [pathname])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/')
    router.refresh()
  }

  const initials = user?.name
    ? user.name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : user?.email?.[0]?.toUpperCase() ?? 'U'

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname.startsWith(href)

  const formsActive = formLinks.some((l) => pathname.startsWith(l.href))

  const linkClass = (active: boolean) =>
    `px-3 py-1.5 text-[13px] font-medium rounded-[3px] transition-colors ${
      active ? 'bg-white/15 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'
    }`

  return (
    <nav className="bg-[#1B4332] sticky top-0 z-50">
      <div className="max-w-6xl mx-auto px-4">
        <div className="flex items-center justify-between h-14">

          {/* Brand */}
          <Link href="/dashboard" className="flex items-center gap-2.5 group flex-shrink-0">
            <div className="w-7 h-7 bg-white/15 rounded-[3px] flex items-center justify-center group-hover:bg-white/25 transition-colors">
              <ClipboardCheck className="w-4 h-4 text-white" />
            </div>
            <span className="text-white font-bold text-sm tracking-wide hidden sm:block">AJ Gammond</span>
          </Link>

          {/* Desktop nav */}
          <div className="hidden md:flex items-center gap-1">
            <Link href="/dashboard" className={linkClass(isActive('/dashboard', true))}>
              Dashboard
            </Link>

            {/* New Submission dropdown */}
            <div className="relative" ref={formsRef}>
              <button
                type="button"
                onClick={() => setFormsOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={formsOpen}
                className={`flex items-center gap-1.5 ${linkClass(formsActive || formsOpen)}`}
              >
                <Plus className="w-3.5 h-3.5" />
                New Submission
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${formsOpen ? 'rotate-180' : ''}`} />
              </button>

              {formsOpen && (
                <div
                  role="menu"
                  className="absolute left-0 mt-1.5 w-72 bg-white rounded-[3px] shadow-lg border border-gray-200 py-1 z-50"
                >
                  {formLinks.map(({ href, label, hint, icon: Icon }) => (
                    <Link
                      key={href}
                      href={href}
                      role="menuitem"
                      onClick={() => setFormsOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2.5 transition-colors ${
                        isActive(href) ? 'bg-gray-50' : 'hover:bg-gray-50'
                      }`}
                    >
                      <div className="w-8 h-8 bg-[#1B4332] rounded-[3px] flex items-center justify-center flex-shrink-0">
                        <Icon className="w-4 h-4 text-white" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 leading-snug">{label}</p>
                        <p className="text-xs text-gray-500 mt-0.5">{hint}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {user?.role === 'admin' && (
              <Link
                href="/dashboard/admin"
                className={`flex items-center gap-1.5 ${linkClass(isActive('/dashboard/admin'))}`}
              >
                <Shield className="w-3 h-3" />
                Admin
              </Link>
            )}
          </div>

          {/* User + sign out */}
          <div className="hidden md:flex items-center gap-2">
            <div className="flex items-center gap-2 px-2.5 py-1 rounded-[3px] bg-white/10">
              <div className="w-5 h-5 rounded-full bg-green-400/30 flex items-center justify-center">
                <span className="text-[9px] font-bold text-green-100">{initials}</span>
              </div>
              <span className="text-[13px] text-white/80 max-w-[100px] truncate">
                {user?.name?.split(' ')[0] || user?.email}
              </span>
            </div>
            <button
              onClick={handleSignOut}
              className="p-1.5 text-white/50 hover:text-white hover:bg-red-500/20 rounded-[3px] transition-colors"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mobile menu button */}
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="md:hidden p-2 rounded-[3px] text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Menu"
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile nav */}
        {menuOpen && (
          <div className="md:hidden border-t border-white/10 py-2 space-y-0.5">
            <Link
              href="/dashboard"
              onClick={() => setMenuOpen(false)}
              className={`block px-3 py-2.5 text-sm font-medium rounded-[3px] transition-colors ${
                isActive('/dashboard', true)
                  ? 'bg-white/15 text-white'
                  : 'text-white/70 hover:text-white hover:bg-white/10'
              }`}
            >
              Dashboard
            </Link>

            <p className="px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-white/40">
              New Submission
            </p>
            {formLinks.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                className={`flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-[3px] transition-colors ${
                  isActive(href)
                    ? 'bg-white/15 text-white'
                    : 'text-white/70 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 flex-shrink-0 text-white/50" />
                {label}
              </Link>
            ))}

            {user?.role === 'admin' && (
              <Link
                href="/dashboard/admin"
                onClick={() => setMenuOpen(false)}
                className={`flex items-center gap-2.5 px-3 py-2.5 mt-2 text-sm font-medium rounded-[3px] transition-colors ${
                  isActive('/dashboard/admin')
                    ? 'bg-white/15 text-white'
                    : 'text-white/70 hover:text-white hover:bg-white/10'
                }`}
              >
                <Shield className="w-4 h-4 flex-shrink-0 text-white/50" />
                Admin
              </Link>
            )}

            <div className="pt-2 mt-1 border-t border-white/10">
              <div className="flex items-center justify-between px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-6 h-6 rounded-full bg-green-400/30 flex items-center justify-center flex-shrink-0">
                    <span className="text-[10px] font-bold text-green-100">{initials}</span>
                  </div>
                  <span className="text-sm text-white/60 truncate">{user?.name || user?.email}</span>
                </div>
                <button
                  onClick={handleSignOut}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-red-300 hover:text-red-200 hover:bg-red-500/10 rounded-[3px] transition-colors flex-shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </nav>
  )
}
