import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { 
  LayoutDashboard, 
  ClipboardList, 
  Link as LinkIcon,
  Zap,
  Lightbulb,
  LogOut,
  ChevronDown,
  ChevronRight,
  Pin,
  PinOff,
  GitCompare,
} from 'lucide-react'
import clsx from 'clsx'

interface LayoutProps {
  onLogout: () => void
}

const transformadoresItems = [
  { name: 'Diagnósticos', href: '/diagnosticos', icon: ClipboardList },
  { name: 'Asociaciones', href: '/asociaciones', icon: LinkIcon },
  { name: 'Nuevos Suministros', href: '/suministros', icon: Zap },
  { name: 'Luminarias', href: '/luminarias', icon: Lightbulb },
  { name: 'Cruce de información', href: '/cruce-informacion', icon: GitCompare },
]

export default function Layout({ onLogout }: LayoutProps) {
  const location = useLocation()
  const [isPinned, setIsPinned] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const [transformadoresOpen, setTransformadoresOpen] = useState(true)

  const isExpanded = isPinned || isHovered

  const isTransformadoresActive = transformadoresItems.some(
    (item) => location.pathname === item.href
  )

  const handleLogout = () => {
    if (window.confirm('Deseas cerrar sesión?')) {
      onLogout()
    }
  }

  useEffect(() => {
    const stored = window.localStorage.getItem('sidebarPinned')
    if (stored) {
      setIsPinned(stored === 'true')
    }
  }, [])

  const togglePin = () => {
    setIsPinned((prev) => {
      const next = !prev
      window.localStorage.setItem('sidebarPinned', String(next))
      return next
    })
  }

  return (
    <div className="min-h-screen bg-transparent">
      {/* Sidebar */}
      <div
        className={clsx(
          'fixed inset-y-0 left-0 z-50 flex flex-col bg-gradient-to-b from-primary-700 via-primary-800 to-primary-900 text-white shadow-2xl transition-all duration-300 ease-in-out',
          isExpanded ? 'w-72' : 'w-20'
        )}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {/* Logo */}
        <div
          className={clsx(
            'flex h-20 shrink-0 items-center border-b border-white/10',
            isExpanded ? 'px-5 gap-3' : 'px-4 justify-center'
          )}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-lg font-bold">
            TG
          </div>
          {isExpanded && (
            <>
              <div className="flex-1 min-w-0">
                <p className="text-xs uppercase tracking-[0.2em] text-white/60">Sistema</p>
                <h1 className="text-lg font-bold">CRPE</h1>
              </div>
              <button
                type="button"
                onClick={togglePin}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white/60 hover:bg-white/10 hover:text-white transition-all"
                title={isPinned ? 'Desanclar barra lateral' : 'Anclar barra lateral'}
              >
                {isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
              </button>
            </>
          )}
        </div>

        {/* Main nav */}
        <nav className={clsx('mt-6 flex-1 overflow-y-auto', isExpanded ? 'px-4' : 'px-3')}>
          {isExpanded && (
            <p className="mb-3 px-2 text-xs font-semibold uppercase tracking-[0.2em] text-white/50">
              Navegación
            </p>
          )}
          <ul className="space-y-1">
            {/* Inicio */}
            <li>
              <Link
                to="/"
                className={clsx(
                  'flex items-center rounded-2xl px-4 py-3 text-sm font-semibold transition-all',
                  isExpanded ? 'gap-3' : 'justify-center',
                  location.pathname === '/'
                    ? 'bg-white text-primary-800 shadow-lg'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                )}
                title={!isExpanded ? 'Inicio' : undefined}
              >
                <LayoutDashboard className="h-5 w-5 shrink-0" />
                {isExpanded && <span>Inicio</span>}
              </Link>
            </li>

            {/* Transformadores group */}
            <li>
              <button
                type="button"
                onClick={() => isExpanded && setTransformadoresOpen((prev) => !prev)}
                className={clsx(
                  'flex w-full items-center rounded-2xl px-4 py-3 text-sm font-semibold transition-all',
                  isExpanded ? 'gap-3' : 'justify-center',
                  isTransformadoresActive
                    ? 'bg-white/20 text-white'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                )}
                title={!isExpanded ? 'Transformadores' : undefined}
              >
                <Zap className="h-5 w-5 shrink-0" />
                {isExpanded && (
                  <>
                    <span className="flex-1 text-left">Transformadores</span>
                    {transformadoresOpen ? (
                      <ChevronDown className="h-4 w-4 text-white/60" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-white/60" />
                    )}
                  </>
                )}
              </button>

              {/* Sub-items */}
              {isExpanded && transformadoresOpen && (
                <ul className="mt-1 space-y-1 pl-3">
                  {transformadoresItems.map((item) => {
                    const Icon = item.icon
                    const isActive = location.pathname === item.href
                    return (
                      <li key={item.name}>
                        <Link
                          to={item.href}
                          className={clsx(
                            'flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium transition-all',
                            isActive
                              ? 'bg-white text-primary-800 shadow-md'
                              : 'text-white/70 hover:bg-white/10 hover:text-white'
                          )}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          {item.name}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              )}
            </li>
          </ul>
        </nav>

        {/* Secondary nav (bottom) */}
        <div className={clsx('shrink-0 border-t border-white/10 py-4', isExpanded ? 'px-4' : 'px-3')}>
          {isExpanded && (
            <p className="mb-3 px-2 text-xs font-semibold uppercase tracking-[0.2em] text-white/50">
              Sistema
            </p>
          )}
          <ul className="space-y-1">
            <li>
              <button
                type="button"
                onClick={handleLogout}
                className={clsx(
                  'flex w-full items-center rounded-2xl px-4 py-3 text-sm font-semibold text-white/80 transition-all hover:bg-white/10 hover:text-white',
                  isExpanded ? 'gap-3' : 'justify-center'
                )}
                title={!isExpanded ? 'Cerrar sesión' : undefined}
              >
                <LogOut className="h-5 w-5 shrink-0" />
                {isExpanded && 'Cerrar sesión'}
              </button>
            </li>
          </ul>
        </div>
      </div>

      {/* Main content — offset only when pinned so hover doesn't shift layout */}
      <div
        className={clsx(
          'min-w-0 overflow-x-hidden transition-all duration-300 ease-in-out',
          isPinned ? 'pl-72' : 'pl-20',
        )}
      >
        {/* Page content */}
        <main className="min-w-0 overflow-x-hidden p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
