'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  LayoutDashboard, ClipboardCheck, Wind, ClipboardList, CalendarDays,
  Inbox, CalendarRange, Boxes, LogOut, Menu, X, HardHat, ShieldCheck,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { UserProfile } from '@/lib/types'

interface Props {
  user: UserProfile | null
  /** Manager-booked holidays the user has not acknowledged yet. */
  unseenHolidays?: number
  /** Admin only: submissions and site records waiting for review. */
  pendingSubmissions?: number
  /** Admin only: holiday requests waiting for a decision. */
  pendingHolidayRequests?: number
  /** Stock items at or below their reorder level. */
  lowStock?: number
}

interface NavLink {
  href: string
  label: string
  icon: LucideIcon
  /** Decides whether the link is the current page. */
  match: (path: string) => boolean
  badge?: number
  /** Amber for "needs attention", green for plain counts. */
  badgeTone?: 'amber' | 'green'
}

interface NavSection {
  title?: string
  links: NavLink[]
  /** Admin-only pages: drawn on their own lighter-green panel so it is obvious. */
  admin?: boolean
}

const startsWith = (prefix: string) => (p: string) => p === prefix || p.startsWith(`${prefix}/`)

function buildSections({
  user, unseenHolidays = 0, pendingSubmissions = 0, pendingHolidayRequests = 0, lowStock = 0,
}: Props): NavSection[] {
  const sections: NavSection[] = [
    {
      links: [
        {
          href: '/dashboard',
          label: 'Dashboard',
          icon: LayoutDashboard,
          // Your own submissions open under /dashboard/submission and
          // /dashboard/site-record/<id>, which belong to the dashboard.
          match: (p) =>
            p === '/dashboard' ||
            p.startsWith('/dashboard/submission/') ||
            p.startsWith('/dashboard/site-record/'),
        },
      ],
    },
    {
      title: 'New submission',
      links: [
        { href: '/dashboard/new',            label: 'Trencher Checklist',       icon: ClipboardCheck, match: (p) => p === '/dashboard/new' },
        { href: '/dashboard/dustcollectors', label: 'Dust Collector Checklist', icon: Wind,           match: (p) => p === '/dashboard/dustcollectors' },
        { href: '/dashboard/site-record',    label: 'Site Record Sheet',        icon: ClipboardList,  match: (p) => p === '/dashboard/site-record' },
      ],
    },
    {
      title: 'Time off',
      links: [
        {
          href: '/dashboard/holidays',
          label: 'My Holidays',
          icon: CalendarDays,
          match: startsWith('/dashboard/holidays'),
          badge: unseenHolidays,
          badgeTone: 'amber',
        },
      ],
    },
  ]

  const stockLink = (href: string): NavLink => ({
    href,
    label: 'Stock Counter',
    icon: Boxes,
    match: startsWith(href),
    badge: lowStock,
    badgeTone: 'amber',
  })

  // Everyone uses the stock counter. On the shared side of the menu it opens
  // the staff view, exactly as operatives see it, for admins too. Admins also
  // get the admin view (costs, values, admin tools) in the admin panel.
  if (user) {
    sections.push({ title: 'Stock', links: [stockLink('/dashboard/stock')] })
  }

  if (user?.role === 'admin') {
    sections.push({
      title: 'Admin panel',
      admin: true,
      links: [
        {
          href: '/dashboard/admin',
          label: 'Review Submissions',
          icon: Inbox,
          match: (p) =>
            p === '/dashboard/admin' ||
            p.startsWith('/dashboard/admin/submission/') ||
            p.startsWith('/dashboard/admin/site-record/'),
          badge: pendingSubmissions,
          badgeTone: 'amber',
        },
        {
          href: '/dashboard/admin/holidays',
          label: 'Team Holidays',
          icon: CalendarRange,
          match: startsWith('/dashboard/admin/holidays'),
          badge: pendingHolidayRequests,
          badgeTone: 'amber',
        },
        stockLink('/dashboard/admin/stock'),
      ],
    })
  }

  return sections
}

function initialsFor(user: UserProfile | null) {
  if (user?.name) {
    return user.name.split(' ').filter(Boolean).map((n) => n[0]).join('').toUpperCase().slice(0, 2)
  }
  return user?.email?.[0]?.toUpperCase() ?? 'U'
}

/** Brand mark shared by the desktop sidebar and the phone top bar. */
function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link href="/dashboard" onClick={onNavigate} className="flex items-center gap-2.5 group min-w-0">
      <div className="w-8 h-8 bg-white/15 rounded-[3px] flex items-center justify-center flex-shrink-0 group-hover:bg-white/25 transition-colors">
        <HardHat className="w-4 h-4 text-white" />
      </div>
      <div className="min-w-0 leading-tight">
        <p className="text-white font-bold text-sm tracking-wide truncate">AJ Gammond</p>
        <p className="text-white/50 text-[11px] truncate">Operations portal</p>
      </div>
    </Link>
  )
}

function NavContent({
  sections, pathname, onNavigate,
}: { sections: NavSection[]; pathname: string; onNavigate?: () => void }) {
  return (
    <nav className="sidebar-scroll flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main">
      {sections.map((section, i) => (
        <div
          key={section.title ?? i}
          className={
            section.admin
              ? '-mx-1 px-1 pt-2.5 pb-1 rounded-[3px] bg-[#2D6A4F]/55 ring-1 ring-inset ring-white/10'
              : undefined
          }
        >
          {section.title && (
            <p
              className={`flex items-center gap-1.5 px-3 pb-1.5 text-[10px] font-bold uppercase tracking-widest ${
                section.admin ? 'text-green-200' : 'text-white/40'
              }`}
            >
              {section.admin && <ShieldCheck className="w-3 h-3" aria-hidden />}
              {section.title}
            </p>
          )}
          <ul className="space-y-0.5">
            {section.links.map(({ href, label, icon: Icon, match, badge, badgeTone }) => {
              const active = match(pathname)
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex items-center gap-3 px-3 py-2 rounded-[3px] text-sm font-medium transition-colors ${
                      active
                        ? 'bg-white/[0.12] text-white'
                        : 'text-white/70 hover:text-white hover:bg-white/[0.07]'
                    }`}
                  >
                    {active && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] bg-amber-400 rounded-full" aria-hidden />
                    )}
                    <Icon className={`w-4 h-4 flex-shrink-0 ${active ? 'text-white' : 'text-white/50'}`} />
                    <span className="flex-1 truncate">{label}</span>
                    {!!badge && (
                      <span
                        className={`min-w-[20px] px-1.5 py-0.5 text-[10px] font-bold text-center rounded-full ${
                          badgeTone === 'amber' ? 'bg-amber-400 text-[#1B4332]' : 'bg-white/20 text-white'
                        }`}
                      >
                        {badge > 99 ? '99+' : badge}
                      </span>
                    )}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function UserFooter({ user, onSignOut }: { user: UserProfile | null; onSignOut: () => void }) {
  return (
    <div className="border-t border-white/10 p-3">
      <div className="flex items-center gap-2.5 px-2 py-1.5">
        <div className="w-8 h-8 rounded-full bg-green-400/25 flex items-center justify-center flex-shrink-0">
          <span className="text-[11px] font-bold text-green-100">{initialsFor(user)}</span>
        </div>
        <div className="flex-1 min-w-0 leading-tight">
          <p className="text-sm font-semibold text-white truncate">{user?.name || user?.email}</p>
          <p className="text-[11px] text-white/50 truncate">
            {user?.role === 'admin' ? 'Administrator' : 'Operative'}
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="p-2 text-white/50 hover:text-white hover:bg-red-500/25 rounded-[3px] transition-colors"
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}

/**
 * Main navigation. A fixed left sidebar from laptop width up; on phones and
 * tablets a slim top bar whose menu button slides the same sidebar in.
 */
export default function Sidebar(props: Props) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  const router = useRouter()
  const sections = buildSections(props)

  // Close the drawer with Escape, and stop the page behind it scrolling.
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const handleSignOut = async () => {
    await createClient().auth.signOut()
    router.push('/')
    router.refresh()
  }

  const close = () => setOpen(false)
  const attention =
    (props.unseenHolidays ?? 0) +
    (props.lowStock ?? 0) +
    (props.user?.role === 'admin'
      ? (props.pendingSubmissions ?? 0) + (props.pendingHolidayRequests ?? 0)
      : 0)

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex print:!hidden fixed inset-y-0 left-0 z-40 w-64 flex-col bg-[#1B4332] border-r border-black/10">
        <div className="h-16 flex items-center px-5 border-b border-white/10">
          <Brand />
        </div>
        <NavContent sections={sections} pathname={pathname} />
        <UserFooter user={props.user} onSignOut={handleSignOut} />
      </aside>

      {/* Phone / tablet top bar */}
      <header className="lg:hidden print:hidden sticky top-0 z-40 bg-[#1B4332] pt-[env(safe-area-inset-top)]">
        <div className="h-14 px-4 flex items-center justify-between gap-3">
          <Brand />
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="relative p-2 -mr-2 rounded-[3px] text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Open menu"
            aria-expanded={open}
          >
            <Menu className="w-5 h-5" />
            {attention > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-amber-400 rounded-full" aria-hidden />
            )}
          </button>
        </div>
      </header>

      {/* Phone / tablet drawer */}
      <div
        className={`lg:hidden print:hidden fixed inset-0 z-50 transition-opacity ${open ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        aria-hidden={!open}
      >
        <div className="absolute inset-0 bg-black/40" onClick={close} />
        <aside
          className={`absolute inset-y-0 left-0 w-72 max-w-[85vw] flex flex-col bg-[#1B4332] shadow-2xl transition-transform duration-200 pt-[env(safe-area-inset-top)] ${
            open ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="h-14 flex items-center justify-between px-4 border-b border-white/10">
            <Brand onNavigate={close} />
            <button
              type="button"
              onClick={close}
              className="p-2 -mr-2 rounded-[3px] text-white/70 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <NavContent sections={sections} pathname={pathname} onNavigate={close} />
          <UserFooter user={props.user} onSignOut={handleSignOut} />
        </aside>
      </div>
    </>
  )
}
