import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import {
  Filter,
  Search,
  RefreshCw,
  Lightbulb,
  Building2,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
} from 'lucide-react'
import api from '@/lib/api'

type Criterio = 'OK' | 'ACTUALIZAR' | 'SIN_DATOS'

type BaseTrafoFinal = {
  trafo: string
  potencia: number
  cantidadGtech: number
  cantidadAforo: number
  diferencia: number
  estado: 'Adicionar' | 'Desasociar' | 'OK' | 'SIN_DATOS'
  criterio: Criterio
}

type RevisionLuminariaRow = {
  trafo: string
  numeroMacro: string
  numeroRevision: number
  fechaSolicitud: string | null
  fechaRevision: string | null
  anio: number | null
  mes: number | null
  estadoFinal: Criterio
}

type LuminariasOverviewStats = {
  totalTrafos: number
  trafosFrenteLum: number
  trafosActualizados: number
  trafosDesactualizados: number
  gtechDisponible: boolean
  fechaActualizacion: string
}

type OverviewResponse = {
  comparativa: {
    data: BaseTrafoFinal[]
    total: number
    page: number
    pageSize: number
  }
  revisiones: {
    data: RevisionLuminariaRow[]
    total: number
    page: number
    pageSize: number
  }
  stats: LuminariasOverviewStats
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

const ANOS = Array.from({ length: 8 }, (_, i) => new Date().getFullYear() - i)

const PAGE_SIZE = 50

function useDebouncedValue<T>(value: T, delay = 400): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])
  return debounced
}

function estadoLabel(estado: BaseTrafoFinal['estado']) {
  if (estado === 'Adicionar') return 'ASOCIAR'
  if (estado === 'Desasociar') return 'DESASOCIAR'
  return estado
}

function DiferenciaCell({ value }: { value: number }) {
  if (value === 0) {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5" />
        0
      </span>
    )
  }
  if (value > 0) {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
        <ArrowUp className="h-3.5 w-3.5" />
        {value}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 font-semibold text-red-600">
      <ArrowDown className="h-3.5 w-3.5" />
      {value}
    </span>
  )
}

export default function Luminarias() {
  const [trafoSearch, setTrafoSearch] = useState('')
  const [selectedTrafo, setSelectedTrafo] = useState('')
  const [trafoOpen, setTrafoOpen] = useState(false)
  const [estadoLuminarias, setEstadoLuminarias] = useState<'TODAS' | Criterio>('TODAS')
  const [regional, setRegional] = useState<'TODAS' | (typeof REGIONALES)[number]>('TODAS')
  const [criterio, setCriterio] = useState<'TODAS' | Criterio>('TODAS')
  const [anoSolicitud, setAnoSolicitud] = useState('')
  const [mesSolicitud, setMesSolicitud] = useState('')
  const [pageComparativa, setPageComparativa] = useState(1)
  const [pageRevisiones, setPageRevisiones] = useState(1)
  const trafoRef = useRef<HTMLDivElement | null>(null)

  const trafoFilter = useMemo(
    () => selectedTrafo.replace(/\s+/g, '').toUpperCase(),
    [selectedTrafo],
  )

  const debouncedTrafoSearch = useDebouncedValue(trafoSearch, 350)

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
    setPageComparativa(1)
    setPageRevisiones(1)
  }, [trafoFilter, estadoLuminarias, regional, criterio, anoSolicitud, mesSolicitud])

  const trafosQuery = useQuery<TrafosResponse>({
    queryKey: ['luminarias-trafos', debouncedTrafoSearch, regional, trafoOpen],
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
      'luminarias-overview',
      trafoFilter,
      estadoLuminarias,
      regional,
      criterio,
      anoSolicitud,
      mesSolicitud,
      pageComparativa,
      pageRevisiones,
    ],
    queryFn: () =>
      api.get('/luminarias/overview', {
        params: {
          trafo: trafoFilter || undefined,
          estadoLuminarias: estadoLuminarias !== 'TODAS' ? estadoLuminarias : undefined,
          regional: regional !== 'TODAS' ? regional : undefined,
          criterio: criterio !== 'TODAS' ? criterio : undefined,
          anoSolicitud: anoSolicitud || undefined,
          mesSolicitud: mesSolicitud || undefined,
          pageComparativa,
          pageRevisiones,
          pageSize: PAGE_SIZE,
        },
      }),
    placeholderData: keepPreviousData,
  })

  const stats = overviewQuery.data?.stats
  const comparativa = overviewQuery.data?.comparativa
  const revisiones = overviewQuery.data?.revisiones
  const isLoading = overviewQuery.isLoading
  const isFetching = overviewQuery.isFetching

  const compTotalPages = Math.max(1, Math.ceil((comparativa?.total ?? 0) / PAGE_SIZE))
  const revTotalPages = Math.max(1, Math.ceil((revisiones?.total ?? 0) / PAGE_SIZE))

  const hasActiveFilters =
    Boolean(trafoFilter) ||
    estadoLuminarias !== 'TODAS' ||
    regional !== 'TODAS' ||
    criterio !== 'TODAS' ||
    Boolean(anoSolicitud) ||
    Boolean(mesSolicitud)

  const clearAllFilters = () => {
    setSelectedTrafo('')
    setTrafoSearch('')
    setEstadoLuminarias('TODAS')
    setRegional('TODAS')
    setCriterio('TODAS')
    setAnoSolicitud('')
    setMesSolicitud('')
  }

  const kpis = [
    {
      label: 'Transformadores',
      value: stats?.totalTrafos ?? 0,
      icon: Building2,
      accent: 'primary',
    },
    {
      label: 'Trafos frente LUM',
      value: stats?.trafosFrenteLum ?? 0,
      icon: Lightbulb,
      accent: 'ink',
    },
    {
      label: 'Trafos actualizados',
      value: stats?.trafosActualizados ?? 0,
      icon: CheckCircle2,
      accent: 'emerald',
    },
    {
      label: 'Trafos desactualizados',
      value: stats?.trafosDesactualizados ?? 0,
      icon: AlertTriangle,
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
          <h1 className="text-2xl font-bold text-gray-900">Consolida movimiento de luminarias</h1>
          <p className="text-sm text-brand-slate">
            Comparativa SAC vs GTech por potencia y revisiones de alumbrado público.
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

              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">
                  Estado luminarias
                </label>
                <select
                  value={estadoLuminarias}
                  onChange={(e) => setEstadoLuminarias(e.target.value as typeof estadoLuminarias)}
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-xs text-brand-ink"
                >
                  <option value="TODAS">Todas</option>
                  <option value="OK">Actualizado</option>
                  <option value="ACTUALIZAR">Desactualizado</option>
                  <option value="SIN_DATOS">Sin datos</option>
                </select>
              </div>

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

              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">
                  Criterio
                </label>
                <select
                  value={criterio}
                  onChange={(e) => setCriterio(e.target.value as typeof criterio)}
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-xs text-brand-ink"
                >
                  <option value="TODAS">Todas</option>
                  <option value="OK">OK</option>
                  <option value="ACTUALIZAR">Actualizar</option>
                  <option value="SIN_DATOS">Sin datos</option>
                </select>
              </div>

              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">
                  Año solicitud
                </label>
                <select
                  value={anoSolicitud}
                  onChange={(e) => setAnoSolicitud(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-xs text-brand-ink"
                >
                  <option value="">Todas</option>
                  {ANOS.map((ano) => (
                    <option key={ano} value={ano}>
                      {ano}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">
                  Mes solicitud
                </label>
                <select
                  value={mesSolicitud}
                  onChange={(e) => setMesSolicitud(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-xs text-brand-ink"
                >
                  <option value="">Todas</option>
                  {MESES.map((mes, idx) => (
                    <option key={mes} value={idx + 1}>
                      {mes}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <p className="mt-4 text-center text-[0.6rem] text-brand-slate/70">
              Creado por CENSNNOVA
            </p>
          </div>
        </aside>

        <main className="space-y-4">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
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

          {stats?.gtechDisponible === false && (
            <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
              GTech no está disponible en este entorno. Se muestran solo datos SAC.
            </div>
          )}

          {overviewQuery.isError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-medium text-red-800">
                No se pudieron cargar los datos de luminarias.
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

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-gray-100 bg-primary-700 px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold text-white">Comparativa por potencia</h3>
                <p className="text-xs text-white/80">
                  {isLoading
                    ? 'Cargando…'
                    : `${(comparativa?.total ?? 0).toLocaleString('es-CO')} fila(s)`}
                </p>
              </div>
              {isFetching && !isLoading && (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-white/80" />
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-gray-50">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">Trafo</th>
                    <th className="px-3 py-2.5 text-center font-medium text-gray-700">Potencia</th>
                    <th className="px-3 py-2.5 text-center font-medium text-gray-700">Cant. Aforo</th>
                    <th className="px-3 py-2.5 text-center font-medium text-gray-700">Cant. GTech</th>
                    <th className="px-3 py-2.5 text-center font-medium text-gray-700">Diferencia</th>
                    <th className="bg-amber-100/60 px-3 py-2.5 text-left font-medium text-amber-900">
                      Estado
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {isLoading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-gray-500">
                        Cargando…
                      </td>
                    </tr>
                  ) : (comparativa?.data ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-gray-500">
                        Sin datos de comparativa para los filtros seleccionados
                      </td>
                    </tr>
                  ) : (
                    (comparativa?.data ?? []).map((row) => (
                      <tr
                        key={`${row.trafo}-${row.potencia}`}
                        className="hover:bg-primary-50/40"
                      >
                        <td className="px-3 py-2 font-medium text-brand-ink">{row.trafo}</td>
                        <td className="px-3 py-2 text-center text-brand-slate">{row.potencia}</td>
                        <td className="px-3 py-2 text-center text-brand-slate">
                          {row.cantidadAforo}
                        </td>
                        <td className="px-3 py-2 text-center text-brand-slate">
                          {row.cantidadGtech}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <DiferenciaCell value={row.diferencia} />
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                              row.estado === 'OK'
                                ? 'bg-emerald-100 text-emerald-700'
                                : row.estado === 'Adicionar'
                                  ? 'bg-blue-100 text-blue-700'
                                  : row.estado === 'Desasociar'
                                    ? 'bg-orange-100 text-orange-700'
                                    : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {estadoLabel(row.estado)}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {!isLoading && (comparativa?.total ?? 0) > 0 && (
              <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-4 py-2.5 text-xs text-brand-slate">
                <span>
                  Página {pageComparativa} de {compTotalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pageComparativa <= 1}
                    onClick={() => setPageComparativa((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 font-medium hover:bg-gray-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Anterior
                  </button>
                  <button
                    type="button"
                    disabled={pageComparativa >= compTotalPages}
                    onClick={() => setPageComparativa((p) => Math.min(compTotalPages, p + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 font-medium hover:bg-gray-50 disabled:opacity-40"
                  >
                    Siguiente
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="card overflow-hidden">
            <div className="border-b border-gray-100 px-4 py-3">
              <h3 className="text-sm font-semibold text-brand-ink">Revisiones de luminarias</h3>
              <p className="text-xs text-gray-500">
                {isLoading
                  ? 'Cargando…'
                  : `${(revisiones?.total ?? 0).toLocaleString('es-CO')} revisión(es)`}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-gray-50">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">Trafo</th>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">Nro. Macro</th>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">Nro. Revisión</th>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">
                      Fecha solicitud
                    </th>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">
                      Fecha revisión
                    </th>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">Año</th>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">Mes</th>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">
                      Estado final
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {isLoading ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-gray-500">
                        Cargando…
                      </td>
                    </tr>
                  ) : (revisiones?.data ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-gray-500">
                        Sin revisiones para los filtros seleccionados
                      </td>
                    </tr>
                  ) : (
                    (revisiones?.data ?? []).map((row) => (
                      <tr
                        key={`${row.trafo}-${row.numeroRevision}`}
                        className="hover:bg-primary-50/40"
                      >
                        <td className="px-3 py-2 font-medium text-brand-ink">{row.trafo}</td>
                        <td className="px-3 py-2 text-brand-slate">{row.numeroMacro}</td>
                        <td className="px-3 py-2 text-brand-slate">{row.numeroRevision}</td>
                        <td className="px-3 py-2 text-brand-slate">{row.fechaSolicitud ?? '—'}</td>
                        <td className="px-3 py-2 text-brand-slate">{row.fechaRevision ?? '—'}</td>
                        <td className="px-3 py-2 text-brand-slate">{row.anio ?? '—'}</td>
                        <td className="px-3 py-2 text-brand-slate">
                          {row.mes ? MESES[row.mes - 1] ?? row.mes : '—'}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                              row.estadoFinal === 'OK'
                                ? 'bg-emerald-100 text-emerald-700'
                                : row.estadoFinal === 'ACTUALIZAR'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {row.estadoFinal === 'OK'
                              ? 'OK'
                              : row.estadoFinal === 'ACTUALIZAR'
                                ? 'ACTUALIZAR'
                                : 'SIN DATOS'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {!isLoading && (revisiones?.total ?? 0) > 0 && (
              <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-4 py-2.5 text-xs text-brand-slate">
                <span>
                  Página {pageRevisiones} de {revTotalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pageRevisiones <= 1}
                    onClick={() => setPageRevisiones((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 font-medium hover:bg-gray-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Anterior
                  </button>
                  <button
                    type="button"
                    disabled={pageRevisiones >= revTotalPages}
                    onClick={() => setPageRevisiones((p) => Math.min(revTotalPages, p + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 font-medium hover:bg-gray-50 disabled:opacity-40"
                  >
                    Siguiente
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
