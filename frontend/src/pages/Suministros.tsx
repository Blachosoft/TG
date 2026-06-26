import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Filter, Search, RefreshCw, Zap } from 'lucide-react'
import api from '@/lib/api'

type NuevoSuministro = {
  numeroRevision: number
  clienteId: string
  trafo: string
  municipio: string | null
  barrio: string | null
  estado: string
  estadoLabel: string | null
  motivo: string | null
  fechaSolicitud: string
  fechaSistema: string
  tarifa: string | null
  claseServicio: string | null
}

type SuministrosResponse = {
  data: NuevoSuministro[]
  total: number
}

type SuministrosStats = {
  legalizados: number
  porLegalizar: number
  noLegalizados: number
  totalNuevosSuministros: number
  fechaActualizacion: string
}

type TrafosResponse = {
  data: string[]
}

function useDebouncedValue<T>(value: T, delay = 400): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])

  return debounced
}

const ESTADO_OPTIONS = [
  { value: 'TODOS', label: 'Todos los estados' },
  { value: 'A', label: 'Abiertas (A)' },
  { value: 'C', label: 'Canceladas (C)' },
  { value: 'F', label: 'Finalizadas (F)' },
  { value: 'T', label: 'Trámite (T)' },
]

const formatDate = (iso: string | null | undefined) => {
  if (!iso) return 'N/D'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'N/D'
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

const estadoBadgeClass = (estado: string) => {
  const code = estado.toUpperCase()
  if (code === 'F') return 'bg-emerald-100 text-emerald-700'
  if (code === 'A') return 'bg-blue-100 text-blue-700'
  if (code === 'T') return 'bg-amber-100 text-amber-800'
  if (code === 'C') return 'bg-gray-200 text-gray-700'
  return 'bg-gray-100 text-gray-700'
}

export default function Suministros() {
  const [trafoSearch, setTrafoSearch] = useState('')
  const [selectedTrafo, setSelectedTrafo] = useState('')
  const [trafoOpen, setTrafoOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [estado, setEstado] = useState('TODOS')
  const [page, setPage] = useState(1)
  const pageSize = 30
  const trafoRef = useRef<HTMLDivElement | null>(null)

  const trafoFilter = useMemo(() => {
    const compact = selectedTrafo.replace(/\s+/g, '').toUpperCase()
    return compact ? compact : ''
  }, [selectedTrafo])

  const debouncedTrafoSearch = useDebouncedValue(trafoSearch, 350)
  const debouncedSearch = useDebouncedValue(search, 400)
  const debouncedEstado = useDebouncedValue(estado)

  useEffect(() => {
    setPage(1)
  }, [trafoFilter, debouncedSearch, debouncedEstado])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (trafoRef.current && !trafoRef.current.contains(event.target as Node)) {
        setTrafoOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const trafosQuery = useQuery<TrafosResponse>({
    queryKey: ['suministros-trafos', debouncedTrafoSearch, trafoOpen],
    queryFn: () =>
      api.get('/diagnosticos/trafos', {
        params: { search: debouncedTrafoSearch.trim() || undefined },
      }),
    enabled: trafoOpen,
  })

  const statsQuery = useQuery<SuministrosStats>({
    queryKey: ['suministros-stats', trafoFilter],
    queryFn: () =>
      api.get('/suministros/stats', {
        params: { trafo: trafoFilter || undefined },
      }),
  })

  const suministrosQuery = useQuery<SuministrosResponse>({
    queryKey: ['suministros-nuevos', trafoFilter, debouncedSearch, debouncedEstado, page, pageSize],
    queryFn: () =>
      api.get('/suministros/nuevos', {
        params: {
          trafo: trafoFilter || undefined,
          search: debouncedSearch.trim() || undefined,
          estado: debouncedEstado !== 'TODOS' ? debouncedEstado : undefined,
          page,
          pageSize,
        },
      }),
  })

  const rows = suministrosQuery.data?.data ?? []
  const total = suministrosQuery.data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  const handleRetry = () => {
    statsQuery.refetch()
    suministrosQuery.refetch()
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">Nuevos Suministros</h1>
        <button
          type="button"
          onClick={handleRetry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-brand-slate hover:bg-gray-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Reintentar
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[185px_1fr]">
        <aside className="space-y-2">
          <div className="card p-2">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-primary-700">
              <Filter className="h-3.5 w-3.5" />
              Filtros
            </div>
            <div className="space-y-2.5">
              <div className="relative" ref={trafoRef}>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">
                  Transformador
                </label>
                <div className="mt-1 flex items-center gap-1.5 rounded-xl border border-primary-200 bg-white px-2 py-1 text-xs text-brand-ink shadow-sm">
                  <Search className="h-3.5 w-3.5 shrink-0 text-brand-slate/70" />
                  <input
                    type="text"
                    value={selectedTrafo || trafoSearch}
                    onChange={(e) => {
                      setTrafoSearch(e.target.value)
                      setSelectedTrafo('')
                    }}
                    onFocus={() => setTrafoOpen(true)}
                    placeholder="Buscar trafo..."
                    className="w-full bg-transparent outline-none placeholder:text-brand-slate/50"
                  />
                </div>
                {selectedTrafo && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTrafo('')
                      setTrafoSearch('')
                    }}
                    className="mt-1 text-[0.65rem] font-medium text-primary-700 hover:underline"
                  >
                    Limpiar filtro
                  </button>
                )}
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
                  Buscar cliente
                </label>
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ID cliente..."
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-xs text-brand-ink"
                />
              </div>

              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">
                  Estado revisión
                </label>
                <select
                  value={estado}
                  onChange={(e) => setEstado(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-xs text-brand-ink"
                >
                  {ESTADO_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </aside>

        <main className="space-y-4">
          {trafoFilter && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                Transformador activo
              </p>
              <p className="mt-0.5 text-lg font-bold text-emerald-900">{trafoFilter}</p>
            </div>
          )}

          {!trafoFilter && (
            <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
              Mostrando órdenes tipo 8 de transformadores con diagnóstico (tipo 36), contratistas CRPE.
              Seleccione un transformador para ver conteos de legalización.
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="card border-l-4 border-emerald-500 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Legalizados</p>
              <p className="mt-1 text-3xl font-bold text-gray-900">
                {statsQuery.isLoading ? '...' : (statsQuery.data?.legalizados ?? 0)}
              </p>
            </div>
            <div className="card border-l-4 border-orange-500 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Por legalizar</p>
              <p className="mt-1 text-3xl font-bold text-gray-900">
                {statsQuery.isLoading ? '...' : (statsQuery.data?.porLegalizar ?? 0)}
              </p>
            </div>
            <div className="card border-l-4 border-red-500 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">No legalizados</p>
              <p className="mt-1 text-3xl font-bold text-gray-900">
                {statsQuery.isLoading ? '...' : (statsQuery.data?.noLegalizados ?? 0)}
              </p>
            </div>
            <div className="card border-l-4 border-primary-500 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Órdenes tipo 8</p>
              <p className="mt-1 text-3xl font-bold text-gray-900">
                {statsQuery.isLoading ? '...' : (statsQuery.data?.totalNuevosSuministros ?? 0)}
              </p>
              <p className="mt-1 text-[0.65rem] text-gray-500">
                Actualizado: {formatDate(statsQuery.data?.fechaActualizacion)}
              </p>
            </div>
          </div>

          {suministrosQuery.isError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-medium text-red-800">
                No se pudieron cargar los suministros. Verifique que el backend esté activo en el puerto 3000.
              </p>
              <button
                type="button"
                onClick={handleRetry}
                className="mt-2 text-xs font-semibold text-red-700 hover:underline"
              >
                Reintentar
              </button>
            </div>
          )}

          <div className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3">
              <Zap className="h-4 w-4 text-primary-600" />
              <div>
                <h3 className="text-sm font-semibold text-brand-ink">Órdenes de nuevos suministros</h3>
                <p className="text-xs text-gray-500">{total} registro(s)</p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-gray-50">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">Cliente</th>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">Revisión</th>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">Ubicación</th>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">Trafo</th>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">F. solicitud</th>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">Estado</th>
                    <th className="px-3 py-2.5 text-left font-medium text-gray-700">Motivo</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {suministrosQuery.isLoading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                        Cargando órdenes tipo 8… la primera consulta puede tardar unos segundos.
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                        No hay suministros para los filtros seleccionados
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr key={`${row.numeroRevision}-${row.clienteId}`} className="hover:bg-gray-50">
                        <td className="px-3 py-2.5 font-medium text-brand-ink">{row.clienteId}</td>
                        <td className="px-3 py-2.5 text-brand-slate">{row.numeroRevision}</td>
                        <td className="px-3 py-2.5 text-brand-slate">
                          {[row.municipio, row.barrio].filter(Boolean).join(' · ') || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-brand-slate">{row.trafo || '—'}</td>
                        <td className="px-3 py-2.5 text-brand-slate">{row.fechaSolicitud || '—'}</td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${estadoBadgeClass(row.estado)}`}
                          >
                            {row.estadoLabel ?? row.estado}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-brand-slate">{row.motivo ?? '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-2.5 text-xs text-brand-slate">
              <span>
                Página {page} de {totalPages} · {total} resultados
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-gray-200 px-3 py-1 disabled:opacity-40"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-gray-200 px-3 py-1 disabled:opacity-40"
                >
                  Siguiente
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
