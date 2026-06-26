import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import {
  Filter,
  Search,
  Users,
  UserCheck,
  UserX,
  RefreshCw,
  Building2,
  Network,
  ChevronLeft,
  ChevronRight,
  Link2,
  Unlink,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import api from '@/lib/api'

type EstadoFiltro = 'Actualizado' | 'Desactualizado'
type Actividad = 'Asociar' | 'Desasociar'

type NotificacionOverviewRow = {
  numeroRevision: number
  trafo: string
  trafoSac: string | null
  descNotificacion: string
  usuario: string | null
  kwh: string | null
  nodo: string | null
  estado: 0 | 1
  estadoFiltro: EstadoFiltro
  anio: number | null
  mes: number | null
  dia: number | null
}

type AsociacionesStats = {
  totalTrafos: number
  trafosFrenteAsocio: number
  totalUsuarios: number
  usuariosActualizados: number
  usuariosDesactualizados: number
  pendientesAsocio: number
  pendientesDesasocio: number
  fechaActualizacion: string
}

type OverviewResponse = {
  data: NotificacionOverviewRow[]
  total: number
  page: number
  pageSize: number
  stats: AsociacionesStats
}

type TrafosResponse = {
  data: string[]
}

const REGIONALES = ['Cucuta', 'Pamplona', 'Ocana', 'Tibu', 'Aguachica'] as const

const MESES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
]

const PAGE_SIZE = 50

function useDebouncedValue<T>(value: T, delay = 400): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])

  return debounced
}

export default function Asociaciones() {
  const [trafoSearch, setTrafoSearch] = useState('')
  const [selectedTrafo, setSelectedTrafo] = useState('')
  const [trafoOpen, setTrafoOpen] = useState(false)
  const [trafoSac, setTrafoSac] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState<'TODAS' | EstadoFiltro>('TODAS')
  const [regional, setRegional] = useState<'TODAS' | (typeof REGIONALES)[number]>('TODAS')
  const [actividad, setActividad] = useState<'' | Actividad>('')
  const [page, setPage] = useState(1)
  const trafoRef = useRef<HTMLDivElement | null>(null)

  const trafoFilter = useMemo(
    () => selectedTrafo.replace(/\s+/g, '').toUpperCase(),
    [selectedTrafo],
  )

  const debouncedTrafoSearch = useDebouncedValue(trafoSearch, 350)
  const debouncedTrafoSac = useDebouncedValue(trafoSac, 350)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (trafoRef.current && !trafoRef.current.contains(event.target as Node)) {
        setTrafoOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    setPage(1)
  }, [trafoFilter, debouncedTrafoSac, estadoFiltro, regional, actividad])

  const trafosQuery = useQuery<TrafosResponse>({
    queryKey: ['asociaciones-trafos', debouncedTrafoSearch, regional, trafoOpen],
    queryFn: () =>
      api.get('/diagnosticos/trafos', {
        params: {
          search: debouncedTrafoSearch.trim() || undefined,
          regional: regional !== 'TODAS' ? regional : undefined,
        },
      }),
    enabled: trafoOpen,
  })

  const overviewQuery = useQuery<OverviewResponse>({
    queryKey: [
      'asociaciones-overview',
      trafoFilter,
      debouncedTrafoSac,
      estadoFiltro,
      regional,
      actividad,
      page,
    ],
    queryFn: () =>
      api.get('/asociaciones/overview', {
        params: {
          trafo: trafoFilter || undefined,
          trafoSac: debouncedTrafoSac.trim() || undefined,
          estadoSac: estadoFiltro !== 'TODAS' ? estadoFiltro : undefined,
          regional: regional !== 'TODAS' ? regional : undefined,
          actividad: actividad || undefined,
          page,
          pageSize: PAGE_SIZE,
        },
      }),
    placeholderData: keepPreviousData,
  })

  const stats = overviewQuery.data?.stats
  const rows = overviewQuery.data?.data ?? []
  const total = overviewQuery.data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const isLoading = overviewQuery.isLoading
  const isFetching = overviewQuery.isFetching

  const chartData = useMemo(
    () => [
      { name: 'Recuento', value: stats?.totalUsuarios ?? 0, fill: '#FBBC43' },
      { name: 'Actualizados', value: stats?.usuariosActualizados ?? 0, fill: '#006633' },
      { name: 'Desactualizados', value: stats?.usuariosDesactualizados ?? 0, fill: '#BA4818' },
    ],
    [stats],
  )

  const hasActiveFilters =
    Boolean(trafoFilter) ||
    Boolean(debouncedTrafoSac.trim()) ||
    estadoFiltro !== 'TODAS' ||
    regional !== 'TODAS' ||
    Boolean(actividad)

  const clearAllFilters = () => {
    setSelectedTrafo('')
    setTrafoSearch('')
    setTrafoSac('')
    setEstadoFiltro('TODAS')
    setRegional('TODAS')
    setActividad('')
  }

  const kpis = [
    {
      label: 'Transformadores',
      value: stats?.totalTrafos ?? 0,
      icon: Building2,
      accent: 'primary',
    },
    {
      label: 'Trafos frente ASO',
      value: stats?.trafosFrenteAsocio ?? 0,
      icon: Network,
      accent: 'primary',
    },
    {
      label: 'Total usuarios',
      value: stats?.totalUsuarios ?? 0,
      icon: Users,
      accent: 'ink',
    },
    {
      label: 'Usu. Actualizados',
      value: stats?.usuariosActualizados ?? 0,
      icon: UserCheck,
      accent: 'emerald',
    },
    {
      label: 'Usu. Desactualizados',
      value: stats?.usuariosDesactualizados ?? 0,
      icon: UserX,
      accent: 'brick',
    },
  ] as const

  const kpiStyles: Record<string, string> = {
    primary: 'border-primary-200 bg-gradient-to-br from-primary-700 to-primary-600 text-white',
    ink: 'border-gray-100 bg-white text-brand-ink',
    emerald: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    brick: 'border-orange-200 bg-orange-50 text-orange-900',
  }

  const kpiLabelStyles: Record<string, string> = {
    primary: 'text-white/75',
    ink: 'text-primary-700',
    emerald: 'text-emerald-700',
    brick: 'text-orange-700',
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Asociación / Desasociación de Usuarios</h1>
          <p className="text-sm text-brand-slate">
            Vista general de notificaciones SPARD por transformador, regional y estado SAC.
          </p>
        </div>
        <button
          type="button"
          onClick={() => overviewQuery.refetch()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-brand-slate hover:bg-gray-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[210px_1fr]">
        {/* ── Filtro lateral ─────────────────────────────────────────── */}
        <aside className="lg:sticky lg:top-4 lg:self-start">
          <div className="card p-3">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-primary-700">
                <Filter className="h-3.5 w-3.5" />
                Filtros
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-[0.65rem] font-medium text-primary-700 hover:underline"
                >
                  Limpiar
                </button>
              )}
            </div>

            <div className="space-y-3">
              {/* Transformadores */}
              <div className="relative" ref={trafoRef}>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">
                  Transformadores
                </label>
                <div className="mt-1 flex items-center gap-1.5 rounded-xl border border-primary-200 bg-white px-2 py-1.5 text-xs text-brand-ink shadow-sm">
                  <Search className="h-3.5 w-3.5 shrink-0 text-brand-slate/70" />
                  <input
                    type="text"
                    value={selectedTrafo || trafoSearch}
                    onChange={(e) => {
                      setTrafoSearch(e.target.value)
                      setSelectedTrafo('')
                    }}
                    onFocus={() => setTrafoOpen(true)}
                    placeholder="Todas"
                    className="w-full bg-transparent outline-none placeholder:text-brand-slate/50"
                  />
                </div>
                {trafoOpen && (
                  <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
                    {trafosQuery.isLoading ? (
                      <p className="px-3 py-2 text-xs text-gray-500">Buscando...</p>
                    ) : null}
                    {!trafosQuery.isLoading && (trafosQuery.data?.data?.length ?? 0) === 0 ? (
                      <p className="px-3 py-2 text-xs text-gray-500">Sin resultados</p>
                    ) : null}
                    {(trafosQuery.data?.data ?? []).map((trafo) => (
                      <button
                        key={trafo}
                        type="button"
                        onClick={() => {
                          setSelectedTrafo(trafo)
                          setTrafoSearch('')
                          setTrafoOpen(false)
                        }}
                        className="block w-full px-3 py-2 text-left text-xs hover:bg-primary-50"
                      >
                        {trafo}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Trafo en SAC */}
              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">
                  Trafo en SAC
                </label>
                <div className="mt-1 flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-xs text-brand-ink shadow-sm">
                  <Search className="h-3.5 w-3.5 shrink-0 text-brand-slate/70" />
                  <input
                    type="text"
                    value={trafoSac}
                    onChange={(e) => setTrafoSac(e.target.value)}
                    placeholder="Todas"
                    className="w-full bg-transparent outline-none placeholder:text-brand-slate/50"
                  />
                </div>
              </div>

              {/* Estado en SAC */}
              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">
                  Estado en SAC
                </label>
                <select
                  value={estadoFiltro}
                  onChange={(e) => setEstadoFiltro(e.target.value as typeof estadoFiltro)}
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-xs text-brand-ink"
                >
                  <option value="TODAS">Todas</option>
                  <option value="Actualizado">Actualizado</option>
                  <option value="Desactualizado">Desactualizado</option>
                </select>
              </div>

              {/* Regionales */}
              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">
                  Regionales
                </label>
                <select
                  value={regional}
                  onChange={(e) => setRegional(e.target.value as typeof regional)}
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-xs text-brand-ink"
                >
                  <option value="TODAS">Todas</option>
                  {REGIONALES.map((reg) => (
                    <option key={reg} value={reg}>
                      {reg}
                    </option>
                  ))}
                </select>
              </div>

              {/* Actividad */}
              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">
                  Actividad
                </label>
                <div className="mt-1.5 space-y-2">
                  <button
                    type="button"
                    onClick={() => setActividad((prev) => (prev === 'Asociar' ? '' : 'Asociar'))}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                      actividad === 'Asociar'
                        ? 'bg-primary-600 text-white shadow-sm'
                        : 'border border-primary-200 bg-white text-primary-700 hover:bg-primary-50'
                    }`}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Asociar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActividad((prev) => (prev === 'Desasociar' ? '' : 'Desasociar'))
                    }
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                      actividad === 'Desasociar'
                        ? 'bg-primary-600 text-white shadow-sm'
                        : 'border border-primary-200 bg-white text-primary-700 hover:bg-primary-50'
                    }`}
                  >
                    <Unlink className="h-3.5 w-3.5" />
                    Desasociar
                  </button>
                </div>
              </div>
            </div>

            <p className="mt-4 text-center text-[0.6rem] text-brand-slate/70">
              Creado por CENSNNOVA
            </p>
          </div>
        </aside>

        {/* ── Contenido principal ────────────────────────────────────── */}
        <main className="space-y-4">
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {kpis.map((kpi) => {
              const Icon = kpi.icon
              return (
                <div
                  key={kpi.label}
                  className={`rounded-2xl border p-3 shadow-sm ${kpiStyles[kpi.accent]}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`text-[0.6rem] font-semibold uppercase tracking-wide ${kpiLabelStyles[kpi.accent]}`}
                    >
                      {kpi.label}
                    </p>
                    <Icon className={`h-4 w-4 ${kpiLabelStyles[kpi.accent]}`} />
                  </div>
                  <p className="mt-2 text-3xl font-bold leading-none">
                    {isLoading ? '…' : kpi.value.toLocaleString('es-CO')}
                  </p>
                </div>
              )
            })}
          </div>

          {overviewQuery.isError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-medium text-red-800">
                No se pudieron cargar los datos de asociaciones.
              </p>
              <button
                type="button"
                onClick={() => overviewQuery.refetch()}
                className="mt-2 text-xs font-semibold text-red-700 hover:underline"
              >
                Reintentar
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            {/* Tabla unificada */}
            <div className="card overflow-hidden xl:col-span-2">
              <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-4 py-3">
                <div>
                  <h3 className="text-sm font-semibold text-brand-ink">Notificaciones Unificadas</h3>
                  <p className="text-xs text-gray-500">
                    {isLoading ? 'Cargando…' : `${total.toLocaleString('es-CO')} registro(s)`}
                  </p>
                </div>
                {isFetching && !isLoading && (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-primary-500" />
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b bg-gray-50">
                    <tr>
                      <th className="px-3 py-2.5 text-left font-medium text-gray-700">Trafo</th>
                      <th className="px-3 py-2.5 text-left font-medium text-gray-700">Trafo SAC</th>
                      <th className="px-3 py-2.5 text-left font-medium text-gray-700">Usuario</th>
                      <th className="px-3 py-2.5 text-left font-medium text-gray-700">Notificación</th>
                      <th className="px-3 py-2.5 text-left font-medium text-gray-700">Nodo</th>
                      <th className="px-3 py-2.5 text-left font-medium text-gray-700">Año</th>
                      <th className="px-3 py-2.5 text-left font-medium text-gray-700">Mes</th>
                      <th className="px-3 py-2.5 text-left font-medium text-gray-700">Día</th>
                      <th className="px-3 py-2.5 text-left font-medium text-gray-700">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {isLoading ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-10 text-center text-gray-500">
                          Cargando…
                        </td>
                      </tr>
                    ) : rows.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-10 text-center text-gray-500">
                          Sin notificaciones para los filtros seleccionados
                        </td>
                      </tr>
                    ) : (
                      rows.map((row, idx) => (
                        <tr
                          key={`${row.numeroRevision}-${row.usuario}-${idx}`}
                          className="hover:bg-primary-50/40"
                        >
                          <td className="px-3 py-2 font-medium text-brand-ink">{row.trafo}</td>
                          <td className="px-3 py-2 text-brand-slate">{row.trafoSac ?? '—'}</td>
                          <td className="px-3 py-2 text-brand-slate">{row.usuario ?? '—'}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                                row.descNotificacion.toUpperCase().includes('ASOCIAR') &&
                                !row.descNotificacion.toUpperCase().includes('DESASOCIAR')
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-orange-100 text-orange-700'
                              }`}
                            >
                              {row.descNotificacion}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-brand-slate">{row.nodo ?? '—'}</td>
                          <td className="px-3 py-2 text-brand-slate">{row.anio ?? '—'}</td>
                          <td className="px-3 py-2 text-brand-slate">
                            {row.mes ? MESES[row.mes - 1] ?? row.mes : '—'}
                          </td>
                          <td className="px-3 py-2 text-brand-slate">{row.dia ?? '—'}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                                row.estado === 1
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {row.estadoFiltro}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Paginación */}
              {!isLoading && total > 0 && (
                <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-4 py-2.5 text-xs text-brand-slate">
                  <span>
                    Página {page} de {totalPages}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 font-medium hover:bg-gray-50 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Anterior
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 font-medium hover:bg-gray-50 disabled:opacity-40"
                    >
                      Siguiente
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Gráfica Gestión de usuarios */}
            <div className="card flex flex-col overflow-hidden">
              <div className="border-b border-gray-100 px-4 py-3">
                <h3 className="text-sm font-semibold text-brand-ink">Gestión de usuarios</h3>
                <p className="text-xs text-gray-500">Recuento vs. actualizados / desactualizados</p>
              </div>
              <div className="flex-1 p-4">
                {isLoading ? (
                  <p className="py-10 text-center text-sm text-gray-500">Cargando…</p>
                ) : (
                  <>
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} margin={{ top: 16, right: 8, left: -16, bottom: 0 }}>
                          <XAxis
                            dataKey="name"
                            tick={{ fontSize: 11, fill: '#666666' }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fontSize: 11, fill: '#666666' }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            cursor={{ fill: 'rgba(0,102,51,0.06)' }}
                            contentStyle={{
                              borderRadius: 12,
                              border: '1px solid #e5e7eb',
                              fontSize: 12,
                            }}
                          />
                          <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={56}>
                            {chartData.map((entry) => (
                              <Cell key={entry.name} fill={entry.fill} />
                            ))}
                            <LabelList
                              dataKey="value"
                              position="top"
                              style={{ fontSize: 12, fontWeight: 700, fill: '#003854' }}
                            />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-3 space-y-1.5">
                      {chartData.map((entry) => (
                        <div key={entry.name} className="flex items-center gap-2 text-xs">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: entry.fill }}
                          />
                          <span className="text-brand-slate">{entry.name}</span>
                          <span className="ml-auto font-semibold text-brand-ink">
                            {entry.value.toLocaleString('es-CO')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
