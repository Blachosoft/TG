import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Filter, List, MapPinned, Search } from 'lucide-react'
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import api from '@/lib/api'

type RevisionApi = {
  numeroRevision: number | string
  trafo?: string
  macro?: string
  fechaSolicitud?: string
  estadoRevision?: string
  descResultado?: string
  tipoResultado?: string
  programa?: string
  frentes?: string[]
  kwhAforo?: number | null
  consumoActiva?: number | null
  promedioConsumo?: number | null
  ubicacionMedidor?: string | null
  responsable?: string | null
  numeroProceso?: string | null
}

type RevisionesResponse = {
  data: RevisionApi[]
  total: number
  page: number
  pageSize: number
}

type RevisionesStatsResponse = {
  trafoCount: number
  totalOrdenes?: number
  recuentoCierre?: Record<string, number>
  kwhEntrada?: number | null
  kwhFacturados?: number | null
  kwhEstimadoAforo?: number | null
  perdidasKwh?: number | null
  porcentajePerdidas?: number | null
}

type SimpleListResponse = {
  data: string[]
}

type MapaUsuario = {
  clienteId: string
  trafo: string | null
  lat: number
  lng: number
  estado: 'FRAUDE' | 'ANOMALIA' | 'NORMAL'
}

type MapaTrafo = {
  trafo: string
  macro: string | null
  lat: number
  lng: number
}

type MapaResponse = {
  trafos: MapaTrafo[]
  usuarios: MapaUsuario[]
  resumen: {
    totalTrafos: number
    totalUsuarios: number
    fraudes: number
    anomalias: number
  }
}

type RevisionRow = {
  id: string
  numeroRevision: string
  trafo: string
  macro: string
  fechaSolicitud: string
  resultado: string
  estado: string
  tipoResultado: string
  programa: string
  kwhAforo: string
  consumoActiva: string
  ubicacionMedidor: string
}

const ESTADO_LABELS: Record<string, string> = {
  A: 'A',
  C: 'C',
  F: 'F',
  T: 'T',
}

function MapFitBounds({ points }: { points: Array<[number, number]> }) {
  const map = useMap()

  if (points.length > 0) {
    const bounds = L.latLngBounds(points)
    map.fitBounds(bounds, { padding: [30, 30] })
  }

  return null
}

export default function Revisiones() {
  const [viewMode, setViewMode] = useState<'tabla' | 'mapa'>('tabla')
  const [estado, setEstado] = useState<string | 'TODOS'>('TODOS')
  const [regional, setRegional] = useState('TODAS')
  const [selectedResultado, setSelectedResultado] = useState('TODOS')
  const [page, setPage] = useState(1)
  const [trafoSearch, setTrafoSearch] = useState('')
  const [selectedTrafo, setSelectedTrafo] = useState('')
  const [selectedFrentes, setSelectedFrentes] = useState<string[]>([])

  const params = useMemo(
    () => ({
      page,
      pageSize: 40,
      estado: estado !== 'TODOS' ? estado : undefined,
      trafo: selectedTrafo || undefined,
      frente: selectedFrentes.length ? selectedFrentes.join(',') : undefined,
      regional: regional !== 'TODAS' ? regional : undefined,
      descResultado: selectedResultado !== 'TODOS' ? selectedResultado : undefined,
    }),
    [estado, selectedFrentes, selectedResultado, selectedTrafo, regional, page]
  )

  const revisionesQuery = useQuery<RevisionesResponse>({
    queryKey: ['revisiones', params],
    queryFn: () => api.get('/revisiones', { params }),
  })

  const statsQuery = useQuery<RevisionesStatsResponse>({
    queryKey: ['revisiones-stats', params],
    queryFn: () => api.get('/revisiones/stats', { params }),
  })

  const mapaQuery = useQuery<MapaResponse>({
    queryKey: ['revisiones-mapa', params],
    queryFn: () => api.get('/revisiones/mapa', { params: { ...params, pageSize: 500 } }),
    enabled: viewMode === 'mapa',
  })

  const trafosQuery = useQuery<SimpleListResponse>({
    queryKey: ['revisiones-trafos', trafoSearch],
    queryFn: () => api.get('/revisiones/trafos', { params: { search: trafoSearch || undefined } }),
  })

  const frentesQuery = useQuery<SimpleListResponse>({
    queryKey: ['revisiones-frentes'],
    queryFn: () => api.get('/revisiones/frentes'),
  })

  const resultadosQuery = useQuery<SimpleListResponse>({
    queryKey: ['revisiones-resultados'],
    queryFn: () => api.get('/revisiones/resultados'),
  })

  const estadosQuery = useQuery<SimpleListResponse>({
    queryKey: ['revisiones-estados'],
    queryFn: () => api.get('/revisiones/estados'),
  })

  const rows = useMemo(() => {
    return (revisionesQuery.data?.data ?? []).map((item): RevisionRow => ({
      id: String(item.numeroRevision),
      numeroRevision: String(item.numeroRevision ?? ''),
      trafo: item.trafo || 'N/D',
      macro: item.macro ? String(item.macro) : 'N/D',
      fechaSolicitud: item.fechaSolicitud || 'N/D',
      resultado: item.descResultado || 'N/D',
      estado: item.estadoRevision || 'N/D',
      tipoResultado: item.tipoResultado || 'NORMAL',
      programa: item.programa || 'N/D',
      kwhAforo: item.kwhAforo != null ? `${item.kwhAforo.toLocaleString('es-CO')} kWh` : 'N/D',
      consumoActiva: item.consumoActiva != null ? `${item.consumoActiva.toLocaleString('es-CO')} kWh` : 'N/D',
      ubicacionMedidor: item.ubicacionMedidor || 'N/D',
    }))
  }, [revisionesQuery.data])

  const mapPoints = useMemo(() => {
    const trafos = (mapaQuery.data?.trafos ?? []).map((row) => [row.lat, row.lng] as [number, number])
    const usuarios = (mapaQuery.data?.usuarios ?? []).map((row) => [row.lat, row.lng] as [number, number])
    return [...trafos, ...usuarios]
  }, [mapaQuery.data])

  // Líneas que unen cada cliente con el trafo que lo alimenta (el trafo que se
  // está interviniendo). Permite ver de un vistazo qué usuarios cuelgan de cada
  // transformador.
  const conexiones = useMemo(() => {
    const trafoByCode = new Map<string, MapaTrafo>()
    for (const trafo of mapaQuery.data?.trafos ?? []) {
      trafoByCode.set(trafo.trafo, trafo)
    }
    const lineas: Array<{ key: string; positions: Array<[number, number]>; color: string }> = []
    for (const usuario of mapaQuery.data?.usuarios ?? []) {
      if (!usuario.trafo) continue
      const trafo = trafoByCode.get(usuario.trafo)
      if (!trafo) continue
      const color =
        usuario.estado === 'FRAUDE' ? '#BA4818' : usuario.estado === 'ANOMALIA' ? '#FBBC43' : '#9CC5E8'
      lineas.push({
        key: `l0-${usuario.clienteId}`,
        positions: [
          [trafo.lat, trafo.lng],
          [usuario.lat, usuario.lng],
        ],
        color,
      })
    }
    return lineas
  }, [mapaQuery.data])

  return (
    <div className="space-y-5 text-[0.85rem]">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary-700/70">
            Revisiones en campo
          </p>
          <h1 className="text-xl font-bold text-brand-ink">Panel de revisiones</h1>
        </div>
        <div className="flex items-center rounded-full border border-primary-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setViewMode('tabla')}
            className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              viewMode === 'tabla' ? 'bg-primary-700 text-white' : 'text-brand-slate'
            }`}
          >
            <List className="h-4 w-4" />
            Tabla
          </button>
          <button
            type="button"
            onClick={() => setViewMode('mapa')}
            className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              viewMode === 'mapa' ? 'bg-primary-700 text-white' : 'text-brand-slate'
            }`}
          >
            <MapPinned className="h-4 w-4" />
            Mapa
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {/* Fila 1: conteos */}
        <div className="grid gap-3 md:grid-cols-6">
          <div className="rounded-2xl border border-primary-100 bg-white p-2.5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-brand-slate">Total trafos</p>
            <p className="mt-2 text-lg font-bold text-primary-700">{statsQuery.data?.trafoCount ?? 0}</p>
          </div>
          <div className="rounded-2xl border border-primary-100 bg-white p-2.5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-brand-slate">Total órdenes</p>
            <p className="mt-2 text-lg font-bold text-brand-ink">{statsQuery.data?.totalOrdenes ?? 0}</p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-2.5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-brand-slate">Normal</p>
            <p className="mt-2 text-lg font-bold text-emerald-600">{statsQuery.data?.recuentoCierre?.['NORMAL'] ?? 0}</p>
          </div>
          <div className="rounded-2xl border border-amber-100 bg-white p-2.5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-brand-slate">Anomalía</p>
            <p className="mt-2 text-lg font-bold text-amber-600">{statsQuery.data?.recuentoCierre?.['ANOMALIA'] ?? mapaQuery.data?.resumen.anomalias ?? 0}</p>
          </div>
          <div className="rounded-2xl border border-red-100 bg-white p-2.5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-brand-slate">Fraude</p>
            <p className="mt-2 text-lg font-bold text-red-600">{statsQuery.data?.recuentoCierre?.['FRAUDE'] ?? mapaQuery.data?.resumen.fraudes ?? 0}</p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-2.5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-brand-slate">No ejecutada</p>
            <p className="mt-2 text-lg font-bold text-gray-500">{statsQuery.data?.recuentoCierre?.['NO EJECUTADA'] ?? 0}</p>
          </div>
        </div>
        {/* Fila 2: balance energético */}
        <div className="grid gap-3 md:grid-cols-4">
          <div className="rounded-2xl border border-primary-100 bg-white p-2.5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-brand-slate">kWh Entrada (macro)</p>
            <p className="mt-2 text-lg font-bold text-primary-700">
              {statsQuery.data?.kwhEntrada != null ? `${statsQuery.data.kwhEntrada.toLocaleString('es-CO')} kWh` : 'N/D'}
            </p>
          </div>
          <div className="rounded-2xl border border-primary-100 bg-white p-2.5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-brand-slate">kWh Facturados</p>
            <p className="mt-2 text-lg font-bold text-brand-ink">
              {statsQuery.data?.kwhFacturados != null ? `${statsQuery.data.kwhFacturados.toLocaleString('es-CO')} kWh` : 'N/D'}
            </p>
          </div>
          <div className="rounded-2xl border border-red-100 bg-white p-2.5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-brand-slate">Pérdidas / Requinte</p>
            <p className="mt-2 text-lg font-bold text-red-600">
              {statsQuery.data?.perdidasKwh != null ? `${statsQuery.data.perdidasKwh.toLocaleString('es-CO')} kWh` : 'N/D'}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-100 bg-amber-50 p-2.5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-amber-700">% Pérdidas</p>
            <p className={`mt-2 text-lg font-bold ${
              statsQuery.data?.porcentajePerdidas != null && statsQuery.data.porcentajePerdidas > 20
                ? 'text-red-600'
                : 'text-amber-700'
            }`}>
              {statsQuery.data?.porcentajePerdidas != null
                ? `${statsQuery.data.porcentajePerdidas.toFixed(1)}%`
                : 'N/D'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <aside className="card p-3">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-primary-700">
            <Filter className="h-4 w-4" />
            Filtros
          </div>
          <div className="space-y-4">
            <div>
              <label className="text-xs font-semibold uppercase text-brand-slate">Transformadores</label>
              <div className="mt-2 flex items-center gap-2 rounded-xl border border-primary-200 bg-white px-3 py-1.5 text-sm text-brand-ink shadow-sm">
                <Search className="h-4 w-4 text-brand-slate/70" />
                <input
                  type="text"
                  value={trafoSearch}
                  onChange={(event) => setTrafoSearch(event.target.value)}
                  placeholder="Buscar trafo"
                  className="w-full bg-transparent text-sm text-brand-ink placeholder:text-brand-slate/70 focus:outline-none"
                />
              </div>
              <div className="mt-2 max-h-36 overflow-y-auto rounded-xl border border-gray-100 bg-white">
                {(trafosQuery.data?.data ?? []).slice(0, 20).map((trafo) => (
                  <button
                    key={trafo}
                    type="button"
                    onClick={() => {
                      setSelectedTrafo(trafo)
                      setPage(1)
                    }}
                    className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-gray-50 ${
                      selectedTrafo === trafo ? 'bg-primary-50 text-primary-700' : 'text-brand-ink'
                    }`}
                  >
                    {trafo}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedTrafo('')
                  setTrafoSearch('')
                }}
                className="mt-2 w-full rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-brand-slate"
              >
                Limpiar transformador
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase text-brand-slate">Regional</label>
              <select className="input mt-2" value={regional} onChange={(event) => setRegional(event.target.value)}>
                <option value="TODAS">Todas</option>
                <option value="Cucuta">Cucuta</option>
                <option value="Pamplona">Pamplona</option>
                <option value="Ocana">Ocana</option>
                <option value="Tibu">Tibu</option>
                <option value="Aguachica">Aguachica</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase text-brand-slate">Frentes</label>
              <div className="mt-2 max-h-40 overflow-y-auto rounded-xl border border-gray-100 bg-white">
                {(frentesQuery.data?.data ?? []).map((frente) => {
                  const selected = selectedFrentes.includes(frente)
                  return (
                    <button
                      key={frente}
                      type="button"
                      onClick={() =>
                        setSelectedFrentes((prev) =>
                          prev.includes(frente) ? prev.filter((item) => item !== frente) : [...prev, frente]
                        )
                      }
                      className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-gray-50 ${
                        selected ? 'bg-primary-50 text-primary-700' : 'text-brand-ink'
                      }`}
                    >
                      {frente}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase text-brand-slate">Resultado</label>
              <select
                className="input mt-2"
                value={selectedResultado}
                onChange={(event) => setSelectedResultado(event.target.value)}
              >
                <option value="TODOS">Todos</option>
                {(resultadosQuery.data?.data ?? []).map((resultado) => (
                  <option key={resultado} value={resultado}>
                    {resultado}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase text-brand-slate">Estado de revisión</label>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {(estadosQuery.data?.data ?? []).map((state) => (
                  <button
                    key={state}
                    type="button"
                    onClick={() => setEstado(state)}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                      estado === state
                        ? 'border-primary-700 bg-primary-700 text-white'
                        : 'border-gray-200 bg-gray-50 text-brand-slate'
                    }`}
                  >
                    {ESTADO_LABELS[state] ?? state}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setEstado('TODOS')}
                className={`mt-2 w-full rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  estado === 'TODOS'
                    ? 'border-primary-700 bg-primary-50 text-primary-700'
                    : 'border-gray-200 bg-white text-brand-slate'
                }`}
              >
                Ver todos
              </button>
            </div>
          </div>
        </aside>

        <section>
          {viewMode === 'tabla' ? (
            <div className="card overflow-hidden">
              <div className="border-b border-gray-100 px-4 py-2.5">
                <h3 className="text-base font-semibold text-primary-700">Listado de revisiones</h3>
                <p className="text-xs text-brand-slate">{rows.length} revisiones visibles</p>
              </div>
              {revisionesQuery.isLoading && (
                <div className="px-4 py-6 text-sm text-brand-slate">Cargando revisiones...</div>
              )}
              {revisionesQuery.isError && (
                <div className="px-4 py-6 text-sm text-red-600">Error al cargar revisiones. Verifique la conexión con el servidor.</div>
              )}
              <div className="max-h-[560px] overflow-x-auto overflow-y-auto">
                {rows.length > 0 && (
                <table className="w-full text-sm">
                  <thead className="bg-primary-50 text-left text-xs uppercase tracking-wide text-primary-700">
                    <tr>
                      <th className="px-2.5 py-2">Trafo</th>
                      <th className="px-2.5 py-2">Nro. Revisión</th>
                      <th className="px-2.5 py-2">Fecha solicitud</th>
                      <th className="px-2.5 py-2">Resultado</th>
                      <th className="px-2.5 py-2">Tipo resultado</th>
                      <th className="px-2.5 py-2">Programa</th>
                      <th className="px-2.5 py-2">kWh Aforo</th>
                      <th className="px-2.5 py-2">Consumo facturado</th>
                      <th className="px-2.5 py-2">Ubic. medidor</th>
                      <th className="px-2.5 py-2">Est</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {rows.map((item) => (
                      <tr key={item.id} className="hover:bg-gray-50">
                        <td className="px-2.5 py-2 font-semibold text-brand-ink">{item.trafo}</td>
                        <td className="px-2.5 py-2 text-brand-slate">{item.numeroRevision}</td>
                        <td className="px-2.5 py-2 text-brand-slate">{item.fechaSolicitud}</td>
                        <td className="px-2.5 py-2 text-brand-slate">{item.resultado}</td>
                        <td className="px-2.5 py-2">
                          <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${
                            item.tipoResultado === 'FRAUDE' ? 'bg-red-100 text-red-700'
                            : item.tipoResultado === 'ANOMALIA' ? 'bg-amber-100 text-amber-700'
                            : item.tipoResultado === 'NO EJECUTADA' ? 'bg-gray-100 text-gray-600'
                            : 'bg-emerald-100 text-emerald-700'
                          }`}>{item.tipoResultado}</span>
                        </td>
                        <td className="px-2.5 py-2 text-brand-slate">{item.programa}</td>
                        <td className="px-2.5 py-2 text-brand-slate">{item.kwhAforo}</td>
                        <td className="px-2.5 py-2 text-brand-slate">{item.consumoActiva}</td>
                        <td className="px-2.5 py-2 text-brand-slate">{item.ubicacionMedidor}</td>
                        <td className="px-2.5 py-2 text-brand-slate">{item.estado}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                )}
              </div>
              <div className="flex items-center justify-between border-t border-gray-100 px-4 py-2.5 text-xs text-brand-slate">
                <span>Pagina {page} · Total {revisionesQuery.data?.total ?? 0} resultados</span>
                <div className="flex items-center gap-2">
                  <button
                    className="rounded-lg border border-gray-200 px-3 py-1.5"
                    onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                  >
                    Anterior
                  </button>
                  <button
                    className="rounded-lg border border-gray-200 px-3 py-1.5"
                    onClick={() => setPage((prev) => prev + 1)}
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="card overflow-hidden p-3">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-base font-semibold text-primary-700">Mapa de transformadores y usuarios</h3>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-2 text-brand-slate">
                    <span className="h-2.5 w-2.5 rounded-full bg-green-600"></span> Transformador
                  </span>
                  <span className="inline-flex items-center gap-2 text-brand-slate">
                    <span className="h-2.5 w-2.5 rounded-full bg-blue-600"></span> Usuario normal
                  </span>
                  <span className="inline-flex items-center gap-2 text-brand-slate">
                    <span className="h-2.5 w-2.5 rounded-full bg-red-600"></span> Fraude
                  </span>
                  <span className="inline-flex items-center gap-2 text-brand-slate">
                    <span className="h-2.5 w-2.5 rounded-full bg-yellow-500"></span> Anomalía
                  </span>
                </div>
              </div>

              <div className="h-[560px] overflow-hidden rounded-xl border border-gray-200">
                <MapContainer center={[8.6, -73.1]} zoom={10} className="h-full w-full">
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />

                  <MapFitBounds points={mapPoints} />

                  {conexiones.map((linea) => (
                    <Polyline
                      key={linea.key}
                      positions={linea.positions}
                      pathOptions={{ color: linea.color, weight: 1, opacity: 0.45 }}
                    />
                  ))}

                  {(mapaQuery.data?.trafos ?? []).map((trafo) => (
                    <CircleMarker
                      key={`trafo-${trafo.trafo}`}
                      center={[trafo.lat, trafo.lng]}
                      radius={8}
                      pathOptions={{ color: '#006633', fillColor: '#009933', fillOpacity: 0.9 }}
                    >
                      <Popup>
                        <div className="text-xs">
                          <div><strong>Trafo:</strong> {trafo.trafo}</div>
                          <div><strong>Macro:</strong> {trafo.macro || 'N/D'}</div>
                        </div>
                      </Popup>
                    </CircleMarker>
                  ))}

                  {(mapaQuery.data?.usuarios ?? []).map((usuario) => {
                    const color =
                      usuario.estado === 'FRAUDE'
                        ? '#BA4818'
                        : usuario.estado === 'ANOMALIA'
                          ? '#FBBC43'
                          : '#009FE3'

                    return (
                      <CircleMarker
                        key={`usr-${usuario.clienteId}`}
                        center={[usuario.lat, usuario.lng]}
                        radius={5}
                        pathOptions={{ color, fillColor: color, fillOpacity: 0.85 }}
                      >
                        <Popup>
                          <div className="text-xs">
                            <div><strong>Cliente:</strong> {usuario.clienteId}</div>
                            <div><strong>Trafo:</strong> {usuario.trafo || 'N/D'}</div>
                            <div><strong>Estado:</strong> {usuario.estado}</div>
                          </div>
                        </Popup>
                      </CircleMarker>
                    )
                  })}
                </MapContainer>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
