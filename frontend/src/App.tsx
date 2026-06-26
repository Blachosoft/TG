import { useMemo, useState } from 'react'
import {
  BrowserRouter as Router,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Diagnosticos from './pages/Diagnosticos'
import Asociaciones from './pages/Asociaciones'
import Suministros from './pages/Suministros'
import Luminarias from './pages/Luminarias'
import CruceInformacion from './pages/CruceInformacion'
import Revisiones from './pages/Revisiones'
import Login from './pages/Login'
import { clearSessionCache } from './lib/queryClient'

const AUTH_STORAGE_KEY = 'tg-crpe-authenticated'

function readAuthFlag(): boolean {
  return (
    window.sessionStorage.getItem(AUTH_STORAGE_KEY) === 'true' ||
    window.localStorage.getItem(AUTH_STORAGE_KEY) === 'true'
  )
}

function ProtectedRoute({ isAuthenticated }: { isAuthenticated: boolean }) {
  const location = useLocation()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return <Outlet />
}

function PublicLoginRoute({
  isAuthenticated,
  onLogin,
}: {
  isAuthenticated: boolean
  onLogin: (username: string, password: string, remember?: boolean) => boolean
}) {
  const location = useLocation()
  const redirectTo =
    (location.state as { from?: string } | null)?.from && (location.state as { from?: string }).from !== '/login'
      ? (location.state as { from: string }).from
      : '/'

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />
  }

  return <Login onLogin={onLogin} />
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(() => readAuthFlag())

  const credentials = useMemo(
    () => ({
      username: 'admin',
      password: 'admin123',
    }),
    []
  )

  const handleLogin = (username: string, password: string, remember = false) => {
    const valid = username === credentials.username && password === credentials.password

    if (valid) {
      window.sessionStorage.removeItem(AUTH_STORAGE_KEY)
      window.localStorage.removeItem(AUTH_STORAGE_KEY)

      if (remember) {
        window.localStorage.setItem(AUTH_STORAGE_KEY, 'true')
      } else {
        window.sessionStorage.setItem(AUTH_STORAGE_KEY, 'true')
      }

      setIsAuthenticated(true)
    }

    return valid
  }

  const handleLogout = () => {
    clearSessionCache()
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY)
    window.localStorage.removeItem(AUTH_STORAGE_KEY)
    setIsAuthenticated(false)
  }

  return (
    <Router
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true,
      }}
    >
      <Routes>
        <Route
          path="/login"
          element={<PublicLoginRoute isAuthenticated={isAuthenticated} onLogin={handleLogin} />}
        />

        <Route element={<ProtectedRoute isAuthenticated={isAuthenticated} />}>
          <Route element={<Layout onLogout={handleLogout} />}>
            <Route index element={<Dashboard />} />
            <Route path="diagnosticos" element={<Diagnosticos />} />
            <Route path="asociaciones" element={<Asociaciones />} />
            <Route path="suministros" element={<Suministros />} />
            <Route path="luminarias" element={<Luminarias />} />
            <Route path="cruce-informacion" element={<CruceInformacion />} />
            <Route path="revisiones" element={<Revisiones />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to={isAuthenticated ? '/' : '/login'} replace />} />
      </Routes>
    </Router>
  )
}

export default App
