import { FormEvent, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

interface LoginProps {
  onLogin: (username: string, password: string, remember?: boolean) => boolean
}

export default function Login({ onLogin }: LoginProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo =
    (location.state as { from?: string } | null)?.from && (location.state as { from?: string }).from !== '/login'
      ? (location.state as { from: string }).from
      : '/'

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const isValid = onLogin(username.trim(), password, rememberMe)

    if (!isValid) {
      setError('Usuario o contraseña inválidos')
      return
    }

    setError('')
    navigate(redirectTo, { replace: true })
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gray-100 p-3" style={{ fontFamily: 'Segoe UI, Tahoma, Geneva, Verdana, sans-serif' }}>
      <div
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          backgroundColor: '#f9f9f9',
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M30 5 L18 30 L33 30 L27 55 L42 25 L27 25 Z' fill='%2399cc33' fill-opacity='0.2' fill-rule='evenodd'/%3E%3C/svg%3E\")",
          filter: 'blur(3px)',
          transform: 'scale(1.02)',
        }}
      />

      <div className="z-10 flex w-full max-w-xl flex-col overflow-hidden rounded-lg bg-white md:h-[420px] md:flex-row">
        <div className="relative hidden bg-gray-200 md:block md:w-1/2">
          <img
            src="/assets/login/Copado.png"
            alt="Infraestructura Eléctrica"
            className="h-full w-full object-cover"
          />

          <div className="absolute inset-0 bg-primary-700/20 transition-opacity duration-500 hover:bg-primary-700/10" />

          <div className="absolute bottom-5 left-5 z-10 text-white">
            <h2 className="mb-1 text-lg font-bold">VISUALIZADOR - TG</h2>
            <p className="text-xs font-semibold uppercase tracking-wide opacity-90">
              Gestión de diagnósticos de transformadores
            </p>
          </div>
        </div>

        <div className="relative flex flex-1 flex-col justify-center p-4 md:w-1/2 md:p-5">
          <div className="mb-3 text-center">
            <img src="/assets/login/CENS logo.png" alt="Logo" className="mx-auto mb-2 h-14 object-contain" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="username" className="mb-1 block text-xs font-medium text-brand-slate">
                Usuario
              </label>
              <input
                id="username"
                name="username"
                type="text"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm outline-none transition-colors focus:border-primary-700 focus:ring-2 focus:ring-primary-700"
                placeholder="usuario@ejemplo.com"
                autoComplete="username"
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-1 block text-xs font-medium text-brand-slate">
                Contraseña
              </label>
              <input
                id="password"
                name="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm outline-none transition-colors focus:border-primary-700 focus:ring-2 focus:ring-primary-700"
                placeholder="••••••••"
                autoComplete="current-password"
              />
              <a
                href="#"
                className="mt-1.5 inline-block text-xs font-medium text-primary-600 hover:text-primary-700"
              >
                ¿Olvidaste tu contraseña?
              </a>
            </div>

            <div className="flex items-center">
              <input
                id="remember-me"
                name="remember-me"
                type="checkbox"
                checked={rememberMe}
                onChange={(event) => setRememberMe(event.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-primary-700 focus:ring-primary-700"
              />
              <label htmlFor="remember-me" className="ml-2 block text-xs text-brand-slate">
                Recuérdame
              </label>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full transform rounded-lg bg-primary-700 px-4 py-1.5 text-sm font-bold text-white shadow-lg transition-all duration-300 hover:-translate-y-1 hover:bg-primary-600 hover:shadow-xl"
            >
              Iniciar Sesión
            </button>
          </form>

          <div className="mt-3 border-t border-gray-100 pt-2.5 text-center">
            <p className="text-xs text-gray-500">
              ¿No tienes una cuenta?{' '}
              <a href="#" className="font-medium text-primary-600 hover:text-primary-700">
                Contacta al administrador
              </a>
            </p>
          </div>

          <div className="absolute bottom-0 left-0 h-2 w-full bg-gradient-to-r from-primary-700 via-brand-lime to-accent-sun" />
        </div>
      </div>
    </div>
  )
}
