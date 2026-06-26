import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  CalendarRange,
  CheckCircle2,
  ClipboardList,
  Clock3,
  LayoutGrid,
  MapPinned,
  Zap,
} from 'lucide-react'
import api from '@/lib/api'

type RevisionesStatsResponse = {
  trafoCount: number
  totalOrdenes: number
  porEstadoRevision?: Record<string, number>
  porRegional?: Record<string, number>
  recuentoCierre?: Record<string, number>
}

const ESTADO_LABELS: Record<string, string> = {
  A: 'Abiertas',
  C: 'Canceladas',
  F: 'Finalizadas',
  T: 'En trámite',
}

const ESTADO_COLORS: Record<string, string> = {
  A: '#2563eb',
  C: '#94a3b8',
  F: '#16a34a',
  T: '#f59e0b',
}

const REGIONAL_COLORS = ['#166534', '#0891b2', '#7c3aed', '#ea580c', '#be123c']

const METRIC_PLACEHOLDERS = [
  { id: 1, label: 'Espacio métrica 1' },
  { id: 2, label: 'Espacio métrica 2' },
  { id: 3, label: 'Espacio métrica 3' },
  { id: 4, label: 'Espacio métrica 4' },
]

function toInputDate(date: Date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatNumber(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—'
  }
  return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(value)
}

export default function Dashboard() {
  const today = useMemo(() => new Date(), [])
  const monthStart = useMemo(() => new Date(today.getFullYear(), today.getMonth(), 1), [today])

  const [fechaDesde, setFechaDesde] = useState(toInputDate(monthStart))
  const [fechaHasta, setFechaHasta] = useState(toInputDate(today))

  const statsQuery = useQuery<RevisionesStatsResponse>({
    queryKey: ['dashboard-revisiones-overview', fechaDesde, fechaHasta],
    queryFn: () =>
      api.get('/revisiones/dashboard/overview', {
        params: {
          fechaDesde: fechaDesde || undefined,
          fechaHasta: fechaHasta || undefined,
        },
      }),
    enabled: Boolean(fechaDesde && fechaHasta),
  })

  const stats = statsQuery.data
  const porEstado = stats?.porEstadoRevision ?? {}
  const totalRevisiones = stats?.totalOrdenes ?? 0
  const finalizadas = porEstado.F ?? 0
  const tasaCierre = totalRevisiones > 0 ? Math.round((finalizadas / totalRevisiones) * 100) : 0

  const estadoChartData = useMemo(
    () =>
      (['A', 'C', 'F', 'T'] as const).map((code) => ({
        code,
        name: ESTADO_LABELS[code],
        value: porEstado[code] ?? 0,
        fill: ESTADO_COLORS[code],
      })),
    [porEstado],
  )

  const regionalChartData = useMemo(
    () =>
      Object.entries(stats?.porRegional ?? {})
        .sort((a, b) => b[1] - a[1])
        .map(([name, value], index) => ({
          name,
          value,
          fill: REGIONAL_COLORS[index % REGIONAL_COLORS.length],
        })),
    [stats?.porRegional],
  )

  const cierreChartData = useMemo(
    () =>
      Object.entries(stats?.recuentoCierre ?? {}).map(([name, value]) => ({
        name,
        value,
      })),
    [stats?.recuentoCierre],
  )

  return (
    <div className="space-y-4">
      <section className="card border-primary-200 bg-gradient-to-r from-primary-700 to-primary-800 px-5 py-5 sm:px-6 sm:py-6 text-center text-white">
        <h1 className="text-lg font-bold leading-snug sm:text-xl md:text-2xl lg:leading-relaxed">
          Sistema de seguimiento en la gestión de transformadores a partir de las visitas en campo
          para el control y reducción de pérdidas de energía
        </h1>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {METRIC_PLACEHOLDERS.map((slot) => (
          <div
            key={slot.id}
            className="card flex min-h-[160px] flex-col items-center justify-center border-dashed border-gray-200 bg-gray-50/60 p-5 text-center"
          >
            <LayoutGrid className="mb-2 h-7 w-7 text-primary-600/70" />
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-slate">
              {slot.label}
            </p>
            <p className="mt-1 text-[0.65rem] text-brand-slate/80">Indicador disponible próximamente</p>
          </div>
        ))}
      </section>

      <section className="card overflow-hidden p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-600 to-primary-800 text-white shadow-md">
              <ClipboardList className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-brand-ink">Revisiones en campo</h2>
              <p className="mt-0.5 text-xs text-brand-slate">
                Visitas tipo 9 y 19 · control visual del avance
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="mb-1 block text-[0.65rem] font-semibold uppercase text-brand-slate">
                Desde
              </label>
              <input
                type="date"
                value={fechaDesde}
                onChange={(event) => setFechaDesde(event.target.value)}
                className="input h-9 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[0.65rem] font-semibold uppercase text-brand-slate">
                Hasta
              </label>
              <input
                type="date"
                value={fechaHasta}
                onChange={(event) => setFechaHasta(event.target.value)}
                className="input h-9 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => statsQuery.refetch()}
              className="btn btn-primary h-9 px-3 text-xs"
            >
              <CalendarRange className="mr-1.5 inline h-3.5 w-3.5" />
              Actualizar
            </button>
          </div>
        </div>

        {statsQuery.isLoading ? (
          <div className="flex items-center justify-center gap-3 py-16 text-sm text-brand-slate">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary-200 border-t-primary-700" />
            Cargando métricas...
          </div>
        ) : statsQuery.isError ? (
          <div className="py-12 text-center text-sm text-red-600">
            No se pudieron cargar las revisiones. Verifique la conexión e intente de nuevo.
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary-700 to-primary-900 p-4 text-white shadow-lg">
                <Zap className="absolute -right-2 -top-2 h-16 w-16 opacity-15" />
                <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-white/75">
                  Total revisiones
                </p>
                <p className="mt-2 text-3xl font-bold">{formatNumber(totalRevisiones)}</p>
                <p className="mt-1 text-[0.65rem] text-white/70">En el periodo seleccionado</p>
              </div>
              <div className="relative overflow-hidden rounded-2xl border border-cyan-100 bg-gradient-to-br from-cyan-50 to-white p-4 shadow-sm">
                <MapPinned className="absolute -right-1 -top-1 h-14 w-14 text-cyan-500/20" />
                <p className="text-[0.65rem] font-semibold uppercase text-cyan-800">Trafos visitados</p>
                <p className="mt-2 text-3xl font-bold text-brand-ink">{formatNumber(stats?.trafoCount)}</p>
                <p className="mt-1 text-[0.65rem] text-brand-slate">Transformadores únicos</p>
              </div>
              <div className="relative overflow-hidden rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-white p-4 shadow-sm">
                <CheckCircle2 className="absolute -right-1 -top-1 h-14 w-14 text-emerald-500/20" />
                <p className="text-[0.65rem] font-semibold uppercase text-emerald-800">Finalizadas</p>
                <p className="mt-2 text-3xl font-bold text-emerald-700">{formatNumber(finalizadas)}</p>
                <p className="mt-1 text-[0.65rem] text-brand-slate">{tasaCierre}% de cierre</p>
              </div>
              <div className="relative overflow-hidden rounded-2xl border border-amber-100 bg-gradient-to-br from-amber-50 to-white p-4 shadow-sm">
                <Clock3 className="absolute -right-1 -top-1 h-14 w-14 text-amber-500/20" />
                <p className="text-[0.65rem] font-semibold uppercase text-amber-800">En trámite</p>
                <p className="mt-2 text-3xl font-bold text-amber-600">{formatNumber(porEstado.T)}</p>
                <p className="mt-1 text-[0.65rem] text-brand-slate">Pendientes de cierre</p>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                <p className="mb-1 text-xs font-semibold uppercase text-brand-slate">
                  Distribución por estado
                </p>
                <p className="mb-4 text-[0.65rem] text-brand-slate/80">
                  Cantidad de revisiones según estado operativo
                </p>
                <div className="h-[240px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={estadoChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(value: number) => [formatNumber(value), 'Revisiones']}
                        contentStyle={{ fontSize: 12, borderRadius: 8 }}
                      />
                      <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={48}>
                        {estadoChartData.map((entry) => (
                          <Cell key={entry.code} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                <p className="mb-1 text-xs font-semibold uppercase text-brand-slate">
                  Trafos por regional
                </p>
                <p className="mb-4 text-[0.65rem] text-brand-slate/80">
                  Cobertura de visitas en campo por zona
                </p>
                {regionalChartData.length ? (
                  <>
                    <div className="h-[200px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={regionalChartData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="46%"
                            innerRadius={46}
                            outerRadius={76}
                            paddingAngle={2}
                          >
                            {regionalChartData.map((entry, index) => (
                              <Cell key={entry.name} fill={REGIONAL_COLORS[index % REGIONAL_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(value: number) => [formatNumber(value), 'Trafos']}
                            contentStyle={{ fontSize: 12, borderRadius: 8 }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="-mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1">
                      {regionalChartData.map((item, index) => (
                        <span
                          key={item.name}
                          className="inline-flex items-center gap-1 text-[0.6rem] text-brand-slate"
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: REGIONAL_COLORS[index % REGIONAL_COLORS.length] }}
                          />
                          {item.name} ({item.value})
                        </span>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="flex h-[240px] items-center justify-center text-xs text-brand-slate">
                    Sin datos regionales en el periodo
                  </div>
                )}
              </div>
            </div>

            {cierreChartData.length > 0 ? (
              <div className="rounded-2xl border border-gray-100 bg-gray-50/60 p-4">
                <p className="mb-3 text-xs font-semibold uppercase text-brand-slate">
                  Resultado de cierre
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {cierreChartData.map((item) => {
                    const max = Math.max(...cierreChartData.map((row) => row.value), 1)
                    const width = Math.max(8, (item.value / max) * 100)
                    const color =
                      item.name === 'FRAUDE'
                        ? 'bg-red-500'
                        : item.name === 'ANOMALIA'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                    return (
                      <div key={item.name} className="rounded-xl bg-white p-3 shadow-sm">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-brand-ink">{item.name}</span>
                          <span className="font-bold text-primary-700">{formatNumber(item.value)}</span>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100">
                          <div className={`h-full rounded-full ${color}`} style={{ width: `${width}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  )
}
