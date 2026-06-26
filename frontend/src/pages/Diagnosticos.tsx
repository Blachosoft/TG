import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Filter,
  Search,
  MapPinned,
  User,
  Users,
  Zap,
} from 'lucide-react'
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import api from '@/lib/api'

type Diagnostico = {
  id: string
  numeroRevision: string
  trafo: string
  macro: string
  fecha: string
  anoSolicitud: string
  mesSolicitud: string
  revisor: string
  frente: string[]
  observacionRevisor: string
  observacion: string[]
  observacionesPorFrente: Array<{ frente: string; texto: string }>
  estado: string
  barrio: string
  resultado: string
  etiqueta: string
}

type DiagnosticoApi = {
  numeroRevision: number | string
  clienteId?: number | string
  trafo?: string
  macro?: string
  fechaSolicitud?: string
  fechaRevision?: string
  fechaSistema?: string
  estadoRevision?: string
  observacionResultado?: string
  nombreRevisor?: string
  barrio?: string
  resultado?: string
  descResultado?: string
  tipoResultado?: string
  frentes?: string[]
  observacionesPorFrente?: Array<{ frente: string; texto: string }>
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

function MapFitBounds({ points }: { points: Array<[number, number]> }) {
  const map = useMap()
  if (points.length > 0) {
    const bounds = L.latLngBounds(points)
    map.fitBounds(bounds, { padding: [30, 30] })
  }
  return null
}

type DiagnosticosResponse = {
  data: DiagnosticoApi[]
  total: number
  page: number
  pageSize: number
  /** Filas devueltas por Oracle antes del post-filtro (frente/regional/resultado). */
  rawPageCount?: number
}

const DIAGNOSTICOS_BATCH_SIZE = 1000
const DIAGNOSTICOS_PARALLEL_PAGES = 4

async function fetchRemainingDiagnosticosPages(
  params: Record<string, string | number | undefined>,
  startPage: number,
): Promise<DiagnosticoApi[]> {
  const rows: DiagnosticoApi[] = []
  let pageNum = startPage

  while (pageNum <= 200) {
    const pageNumbers = Array.from(
      { length: DIAGNOSTICOS_PARALLEL_PAGES },
      (_, index) => pageNum + index,
    )

    const responses = await Promise.all(
      pageNumbers.map((page) =>
        api.get<DiagnosticosResponse>('/diagnosticos', {
          params: { ...params, page, pageSize: DIAGNOSTICOS_BATCH_SIZE },
        }),
      ),
    )

    let reachedEnd = false
    for (const response of responses) {
      const batch = response.data ?? []
      const rawCount = response.rawPageCount ?? batch.length
      rows.push(...batch)
      if (rawCount === 0 || rawCount < DIAGNOSTICOS_BATCH_SIZE) {
        reachedEnd = true
        break
      }
    }

    if (reachedEnd) break
    pageNum += DIAGNOSTICOS_PARALLEL_PAGES
  }

  return rows
}

type DiagnosticosStatsResponse = {
  trafoCount: number
  totalOrdenes: number
  recuentoCierre: Record<string, number>
  porEstadoRevision: Record<string, number>
  porRegional: Record<string, number>
  porFrente: Record<string, number>
  etiquetas: string[]
  barrioSeleccionado: string | null
  periodoPerdidas: string | null
  fechaEjecucion: string | null
  kwhEntrada: number | null
  kwhFacturados: number | null
  kwhEstimadoAforo: number | null
  perdidasKwh: number | null
  porcentajePerdidas: number | null
  requinte: number | null
  perdidasActuales: number | null
  diferencia: number | null
  fuenteDisponible?: boolean
}

type RevisoresResponse = {
  data: string[]
}

type TrafosResponse = {
  data: string[]
}

type FrentesResponse = {
  data: string[]
}

type ResultadosResponse = {
  data: string[]
}

type EstadosResponse = {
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


const ESTADO_LABELS: Record<string, string> = {
  C: 'C',
  F: 'F',
  T: 'T',
}

const ESTADO_DESCRIPCION: Record<string, string> = {
  C: 'Canceladas',
  F: 'Finalizadas',
  T: 'Trámite',
}

const ESTADOS_REVISION_VALIDOS = ['C', 'F', 'T'] as const

const STATUS_VARIANTS: Record<string, string> = {
  C: 'bg-accent-cyan text-white',
  F: 'bg-gray-200 text-gray-800',
  T: 'bg-emerald-100 text-emerald-700',
}

const formatMetric = (value: number | null | undefined) => {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'N/D'
  }
  return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(value)
}

type ObsFrenteEntry = { label: string; value: string }
type ObsFrenteSection = { title: string; entries: ObsFrenteEntry[] }

function parseObsFrenteTexto(texto: string): ObsFrenteSection[] | null {
  const trimmed = texto.trim()
  if (!trimmed || /no hay observaciones/i.test(trimmed)) {
    return null
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^[=\-]+$/.test(line))

  const sections: ObsFrenteSection[] = []
  let current: ObsFrenteSection | null = null

  for (const line of lines) {
    if (line.includes(' -- ')) {
      const sepIdx = line.indexOf(' -- ')
      const label = line.slice(0, sepIdx).trim()
      const value = line.slice(sepIdx + 4).trim()
      if (!current) {
        current = { title: 'Detalle', entries: [] }
      }
      current.entries.push({ label, value })
    } else {
      if (current) {
        sections.push(current)
      }
      current = { title: line, entries: [] }
    }
  }

  if (current) {
    sections.push(current)
  }

  return sections.filter((section) => section.entries.length > 0 || section.title)
}

function getObsFrenteSectionStyle(title: string) {
  const normalized = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  if (normalized.includes('desasocio')) {
    return {
      badge: 'bg-amber-500',
      card: 'border-amber-100 bg-gradient-to-br from-amber-50/80 to-white',
    }
  }
  if (normalized.includes('asocio')) {
    return {
      badge: 'bg-emerald-600',
      card: 'border-emerald-100 bg-gradient-to-br from-emerald-50/80 to-white',
    }
  }
  if (normalized.includes('irregular') || normalized.includes('fraude') || normalized.includes('anomalia')) {
    return {
      badge: 'bg-orange-500',
      card: 'border-orange-100 bg-gradient-to-br from-orange-50/80 to-white',
    }
  }
  return {
    badge: 'bg-primary-600',
    card: 'border-primary-100 bg-gradient-to-br from-primary-50/60 to-white',
  }
}

function ObsFrenteEntryIcon({ label }: { label: string }) {
  const normalized = label.toLowerCase()
  if (normalized.includes('usuario') || normalized.includes('codigo')) {
    return <Users className="h-3.5 w-3.5 shrink-0 text-primary-600" />
  }
  if (normalized.includes('kwh') || normalized.includes('energia') || normalized.includes('cantidad')) {
    return <Zap className="h-3.5 w-3.5 shrink-0 text-amber-500" />
  }
  return <User className="h-3.5 w-3.5 shrink-0 text-brand-slate" />
}

function ObsFrenteContent({ texto }: { texto: string }) {
  const sections = useMemo(() => parseObsFrenteTexto(texto), [texto])

  if (!sections?.length) {
    return (
      <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50/80 px-3 py-4 text-center">
        <p className="text-xs font-medium text-brand-slate">No hay observaciones para este frente</p>
      </div>
    )
  }

  return (
    <div className="space-y-2.5">
      {sections.map((section, index) => {
        const style = getObsFrenteSectionStyle(section.title)
        return (
          <div
            key={`${section.title}-${index}`}
            className={`rounded-xl border p-2.5 shadow-sm ${style.card}`}
          >
            <div className="mb-2">
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-white ${style.badge}`}
              >
                {section.title}
              </span>
            </div>
            {section.entries.length > 0 ? (
              <ul className="space-y-1.5">
                {section.entries.map((entry, entryIndex) => (
                  <li
                    key={`${entry.label}-${entryIndex}`}
                    className="flex items-start gap-2.5 rounded-lg bg-white/90 px-2.5 py-2 shadow-sm ring-1 ring-black/[0.04]"
                  >
                    <ObsFrenteEntryIcon label={entry.label} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.6rem] font-medium uppercase tracking-wide text-brand-slate/80">
                        {entry.label}
                      </p>
                      <p className="text-xs font-semibold break-words text-brand-ink">{entry.value}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

export default function Diagnosticos() {
  const [estado, setEstado] = useState<string | 'TODOS'>('TODOS')
  const [regional, setRegional] = useState('TODAS')
  const [selectedResultado, setSelectedResultado] = useState('TODOS')
  const [selectedRevisor, setSelectedRevisor] = useState('TODOS')
  const [anoSolicitud, setAnoSolicitud] = useState('TODOS')
  const [mesSolicitud, setMesSolicitud] = useState('TODOS')
  const [frentePanel, setFrentePanel] = useState('')
  const [trafoSearch, setTrafoSearch] = useState('')
  const [selectedTrafo, setSelectedTrafo] = useState('')
  const [trafoOpen, setTrafoOpen] = useState(false)
  const trafoRef = useRef<HTMLDivElement | null>(null)
  const [frenteSearch, setFrenteSearch] = useState('')
  const [selectedFrentes, setSelectedFrentes] = useState<string[]>([])
  const [frenteOpen, setFrenteOpen] = useState(false)
  const frenteRef = useRef<HTMLDivElement | null>(null)

  const trafoFilter = useMemo(() => {
    const compact = selectedTrafo.replace(/\s+/g, '').toUpperCase()
    return compact ? compact : ''
  }, [selectedTrafo])

  const frentesFilter = useMemo(
    () => (selectedFrentes.length ? selectedFrentes.join(',') : ''),
    [selectedFrentes]
  )

  const hasActiveFilters = Boolean(
    trafoFilter ||
      regional !== 'TODAS' ||
      frentesFilter ||
      selectedResultado !== 'TODOS' ||
      estado !== 'TODOS' ||
      selectedRevisor !== 'TODOS' ||
      anoSolicitud !== 'TODOS' ||
      mesSolicitud !== 'TODOS',
  )

  const isDetailView = hasActiveFilters

  const debouncedTrafoFilter = useDebouncedValue(trafoFilter)
  const debouncedRegional = useDebouncedValue(regional)
  const debouncedFrentesFilter = useDebouncedValue(frentesFilter)
  const debouncedResultado = useDebouncedValue(selectedResultado)
  const debouncedRevisor = useDebouncedValue(selectedRevisor)
  const debouncedEstado = useDebouncedValue(estado)
  const debouncedAnoSolicitud = useDebouncedValue(anoSolicitud)
  const debouncedMesSolicitud = useDebouncedValue(mesSolicitud)
  const debouncedTrafoSearch = useDebouncedValue(trafoSearch, 350)

  const diagnosticoListParams = useMemo(
    () => ({
      trafo: debouncedTrafoFilter || undefined,
      frente: debouncedFrentesFilter || undefined,
      regional: debouncedRegional !== 'TODAS' ? debouncedRegional : undefined,
      descResultado: debouncedResultado !== 'TODOS' ? debouncedResultado : undefined,
      estado: debouncedEstado !== 'TODOS' ? debouncedEstado : undefined,
      revisor: debouncedRevisor !== 'TODOS' ? debouncedRevisor : undefined,
      anoSolicitud: debouncedAnoSolicitud !== 'TODOS' ? debouncedAnoSolicitud : undefined,
      mesSolicitud: debouncedMesSolicitud !== 'TODOS' ? debouncedMesSolicitud : undefined,
    }),
    [
      debouncedTrafoFilter,
      debouncedRegional,
      debouncedFrentesFilter,
      debouncedResultado,
      debouncedEstado,
      debouncedRevisor,
      debouncedAnoSolicitud,
      debouncedMesSolicitud,
    ],
  )

  const diagnosticoFiltersKey = useMemo(
    () => JSON.stringify(diagnosticoListParams),
    [diagnosticoListParams],
  )

  const trafosQuery = useQuery<TrafosResponse>({
    queryKey: ['diagnosticos-trafos', debouncedTrafoSearch, debouncedRegional, trafoOpen],
    queryFn: () =>
      api.get('/diagnosticos/trafos', {
        params: {
          search: debouncedTrafoSearch.trim() || undefined,
          regional: debouncedRegional !== 'TODAS' ? debouncedRegional : undefined,
        },
      }),
    enabled: trafoOpen,
  })

  const frentesQuery = useQuery<FrentesResponse>({
    queryKey: ['diagnosticos-frentes', frenteSearch, frenteOpen],
    queryFn: () =>
      api.get('/diagnosticos/frentes', {
        params: { search: frenteSearch.trim() || undefined },
      }),
    enabled: frenteOpen,
  })

  const resultadosQuery = useQuery<ResultadosResponse>({
    queryKey: ['diagnosticos-resultados'],
    queryFn: () => api.get('/diagnosticos/resultados'),
  })

  const estadosQuery = useQuery<EstadosResponse>({
    queryKey: ['diagnosticos-estados'],
    queryFn: () => api.get('/diagnosticos/estados'),
  })

  const revisoresQuery = useQuery<RevisoresResponse>({
    queryKey: ['diagnosticos-revisores'],
    queryFn: () => api.get('/diagnosticos/revisores'),
  })

  const diagnosticosPage1Query = useQuery<DiagnosticosResponse>({
    queryKey: ['diagnosticos', 'page1', diagnosticoFiltersKey],
    queryFn: () =>
      api.get('/diagnosticos', {
        params: { ...diagnosticoListParams, page: 1, pageSize: DIAGNOSTICOS_BATCH_SIZE },
      }),
  })

  const needsMoreDiagnosticosPages =
    (diagnosticosPage1Query.data?.rawPageCount ?? 0) >= DIAGNOSTICOS_BATCH_SIZE

  const diagnosticosRestQuery = useQuery<DiagnosticoApi[]>({
    queryKey: ['diagnosticos', 'rest', diagnosticoFiltersKey],
    queryFn: () => fetchRemainingDiagnosticosPages(diagnosticoListParams, 2),
    enabled: diagnosticosPage1Query.isSuccess && needsMoreDiagnosticosPages,
  })

  const diagnosticosQueryData = useMemo<DiagnosticosResponse | undefined>(() => {
    if (!diagnosticosPage1Query.data) return undefined
    const firstPage = diagnosticosPage1Query.data.data ?? []
    const rest = diagnosticosRestQuery.data ?? []
    const data = [...firstPage, ...rest]
    return {
      data,
      total: data.length,
      page: 1,
      pageSize: data.length,
      rawPageCount: diagnosticosPage1Query.data.rawPageCount,
    }
  }, [diagnosticosPage1Query.data, diagnosticosRestQuery.data])

  const diagnosticosStatsQuery = useQuery<DiagnosticosStatsResponse>({
    queryKey: ['diagnosticos-stats', diagnosticoFiltersKey],
    queryFn: () =>
      api.get('/diagnosticos/stats', {
        params: diagnosticoListParams,
      }),
  })

  const REGIONALES = ['Cucuta', 'Pamplona', 'Ocana', 'Tibu', 'Aguachica'] as const
  const ESTADOS_RESUMEN = ESTADOS_REVISION_VALIDOS

  const diagnosticos = useMemo(() => {
    const data = diagnosticosQueryData?.data ?? []
    return data.map((item, index): Diagnostico => {
      const estadoValue = (item.estadoRevision?.toUpperCase() || 'F') as Diagnostico['estado']
      const observacionRevisor = (item.observacionResultado || '').trim()
      const observacionFrenteRaw =
        item.observacionesPorFrente?.map((entry) => entry.texto).join('\n') || ''
      const observacionParts = observacionFrenteRaw
        .split(/\r?\n|;|\|/g)
        .map((part) => part.trim())
        .filter(Boolean)

      const safeId = item.numeroRevision ? String(item.numeroRevision) : `temp-${index}`
      const fechaSolicitud = item.fechaSolicitud || ''
      const dateMatch = fechaSolicitud.match(/(\d{2})\/(\d{2})\/(\d{4})/)
      const anoSolicitud = dateMatch ? dateMatch[3] : ''
      const mesSolicitud = dateMatch ? dateMatch[2] : ''
      const mesNombres = [
        'enero',
        'febrero',
        'marzo',
        'abril',
        'mayo',
        'junio',
        'julio',
        'agosto',
        'septiembre',
        'octubre',
        'noviembre',
        'diciembre',
      ]
      const mesSolicitudNombre = mesSolicitud ? mesNombres[parseInt(mesSolicitud, 10) - 1] || '' : ''

      return {
        id: safeId,
        numeroRevision: safeId,
        trafo: item.trafo || 'N/D',
        macro: item.macro ? String(item.macro) : 'N/D',
        fecha: item.fechaSolicitud || 'N/D',
        anoSolicitud: anoSolicitud || 'N/D',
        mesSolicitud: mesSolicitudNombre || 'N/D',
        revisor: item.nombreRevisor || 'Sin asignar',
        frente: item.frentes && item.frentes.length ? item.frentes : ['Sin frente'],
        observacionRevisor,
        observacion: observacionParts.length ? observacionParts : [],
        observacionesPorFrente: item.observacionesPorFrente ?? [],
        estado: estadoValue || 'F',
        barrio: item.barrio || 'N/D',
        resultado: item.descResultado || 'SIN RESULTADO',
        etiqueta: item.tipoResultado || item.descResultado || 'N/D',
      }
    })
  }, [diagnosticosQueryData])

  const resultadoOptions = useMemo(() => {
    return (resultadosQuery.data?.data ?? []).filter(Boolean)
  }, [resultadosQuery.data])

  const [selectedId, setSelectedId] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [modalFrente, setModalFrente] = useState('')
  const [modalTexto, setModalTexto] = useState('')

  const openFrenteModal = (item: Diagnostico, frente: string) => {
    const frenteKey = frente.trim().toLowerCase()
    const match = item.observacionesPorFrente.find(
      (entry) => entry.frente.trim().toLowerCase() === frenteKey
    )
    setModalFrente(frente)
    setModalTexto(match?.texto || 'Sin observaciones para este frente')
    setModalOpen(true)
  }

  useEffect(() => {
    if (!isDetailView) {
      return
    }
    if (!selectedId && diagnosticos.length > 0) {
      setSelectedId(diagnosticos[0].id)
    }
  }, [diagnosticos, selectedId, isDetailView])

  useEffect(() => {
    if (!trafoOpen) {
      return
    }
    const handleClickOutside = (event: MouseEvent) => {
      if (!trafoRef.current) {
        return
      }
      if (!trafoRef.current.contains(event.target as Node)) {
        setTrafoOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [trafoOpen])

  useEffect(() => {
    if (!frenteOpen) {
      return
    }
    const handleClickOutside = (event: MouseEvent) => {
      if (!frenteRef.current) {
        return
      }
      if (!frenteRef.current.contains(event.target as Node)) {
        setFrenteOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [frenteOpen])

  const selectedDiagnosticoFallback = useMemo(
    () => diagnosticos.find((item) => item.id === selectedId) ?? diagnosticos[0],
    [diagnosticos, selectedId]
  )

  const diagnosticoDetalleQuery = useQuery<DiagnosticoApi>({
    queryKey: ['diagnostico-detalle', selectedDiagnosticoFallback?.id],
    queryFn: () => api.get(`/diagnosticos/${selectedDiagnosticoFallback?.id}`),
    enabled: Boolean(
      isDetailView &&
        selectedDiagnosticoFallback?.id &&
        !selectedDiagnosticoFallback.id.startsWith('temp-'),
    ),
  })

  const selectedDiagnostico = useMemo(() => {
    if (!selectedDiagnosticoFallback) {
      return undefined
    }
    const detail = diagnosticoDetalleQuery.data
    if (!detail) {
      return selectedDiagnosticoFallback
    }
    const observacionFrenteRaw =
      detail.observacionesPorFrente?.map((entry) => entry.texto).join('\n') || ''
    const observacionParts = observacionFrenteRaw
      .split(/\r?\n|;|\|/g)
      .map((part) => part.trim())
      .filter(Boolean)

    return {
      ...selectedDiagnosticoFallback,
      observacionesPorFrente:
        detail.observacionesPorFrente ?? selectedDiagnosticoFallback.observacionesPorFrente,
      observacionRevisor:
        (detail.observacionResultado || selectedDiagnosticoFallback.observacionRevisor || '').trim(),
      observacion: observacionParts.length ? observacionParts : selectedDiagnosticoFallback.observacion,
    }
  }, [diagnosticoDetalleQuery.data, selectedDiagnosticoFallback])

  const mapaTrafoQuery = useQuery<MapaResponse>({
    queryKey: ['diagnosticos-mapa-trafo', selectedDiagnostico?.trafo],
    queryFn: () =>
      api.get('/revisiones/mapa', {
        params: { trafo: selectedDiagnostico?.trafo, pageSize: 500 },
      }),
    enabled: Boolean(
      isDetailView && selectedDiagnostico?.trafo && selectedDiagnostico.trafo !== 'N/D',
    ),
  })

  const mapPoints = useMemo(() => {
    const trafos = (mapaTrafoQuery.data?.trafos ?? []).map((row) => [row.lat, row.lng] as [number, number])
    const usuarios = (mapaTrafoQuery.data?.usuarios ?? []).map((row) => [row.lat, row.lng] as [number, number])
    return [...trafos, ...usuarios]
  }, [mapaTrafoQuery.data])

  const conexionesMapa = useMemo(() => {
    const trafoByCode = new Map<string, MapaTrafo>()
    for (const trafo of mapaTrafoQuery.data?.trafos ?? []) {
      trafoByCode.set(trafo.trafo, trafo)
    }
    const lineas: Array<{ key: string; positions: Array<[number, number]>; color: string }> = []
    for (const usuario of mapaTrafoQuery.data?.usuarios ?? []) {
      if (!usuario.trafo) continue
      const trafo = trafoByCode.get(usuario.trafo)
      if (!trafo) continue
      const color =
        usuario.estado === 'FRAUDE' ? '#BA4818' : usuario.estado === 'ANOMALIA' ? '#FBBC43' : '#9CC5E8'
      lineas.push({
        key: `lm-${usuario.clienteId}`,
        positions: [
          [trafo.lat, trafo.lng],
          [usuario.lat, usuario.lng],
        ],
        color,
      })
    }
    return lineas
  }, [mapaTrafoQuery.data])

  const filtered = diagnosticos

  type OverviewTrafoRow = {
    trafo: string
    revisiones: number
    barrio: string
    etiqueta: string
    frente: string[]
    estado: Diagnostico['estado']
    latestId: string
    latestRevision: string
  }

  const overviewTrafos = useMemo(() => {
    const byTrafo = new Map<string, OverviewTrafoRow>()
    for (const item of filtered) {
      const existing = byTrafo.get(item.trafo)
      if (!existing) {
        byTrafo.set(item.trafo, {
          trafo: item.trafo,
          revisiones: 1,
          barrio: item.barrio,
          etiqueta: item.etiqueta,
          frente: [...item.frente],
          estado: item.estado,
          latestId: item.id,
          latestRevision: item.numeroRevision,
        })
        continue
      }
      existing.revisiones += 1
      for (const frente of item.frente) {
        if (!existing.frente.includes(frente)) {
          existing.frente.push(frente)
        }
      }
    }
    return [...byTrafo.values()].sort((a, b) => a.trafo.localeCompare(b.trafo))
  }, [filtered])

  const clearAllFilters = () => {
    setEstado('TODOS')
    setRegional('TODAS')
    setSelectedResultado('TODOS')
    setSelectedRevisor('TODOS')
    setAnoSolicitud('TODOS')
    setMesSolicitud('TODOS')
    setSelectedFrentes([])
    setFrenteSearch('')
    setSelectedTrafo('')
    setTrafoSearch('')
    setSelectedId('')
    setFrentePanel('')
  }

  const openTrafoDetail = (trafo: string, revisionId?: string) => {
    setSelectedTrafo(trafo)
    setTrafoSearch('')
    if (revisionId) {
      setSelectedId(revisionId)
    }
  }

  const trafoCount = diagnosticosStatsQuery.data?.trafoCount ?? 0
  const totalOrdenes = diagnosticosStatsQuery.data?.totalOrdenes ?? 0
  const recuentoCierre = diagnosticosStatsQuery.data?.recuentoCierre ?? {}
  const porEstadoRevision = diagnosticosStatsQuery.data?.porEstadoRevision ?? { C: 0, F: 0, T: 0 }
  const porRegional = diagnosticosStatsQuery.data?.porRegional ?? {}
  const porFrente = diagnosticosStatsQuery.data?.porFrente ?? {}
  const etiquetasTrafo = diagnosticosStatsQuery.data?.etiquetas ?? []
  const kwhEntrada = diagnosticosStatsQuery.data?.kwhEntrada ?? null
  const kwhFacturados = diagnosticosStatsQuery.data?.kwhFacturados ?? null
  const kwhEstimadoAforo = diagnosticosStatsQuery.data?.kwhEstimadoAforo ?? null
  const diferencia = diagnosticosStatsQuery.data?.diferencia ?? null
  const fechaEjecucion = diagnosticosStatsQuery.data?.fechaEjecucion ?? null
  const requinte = diagnosticosStatsQuery.data?.requinte ?? null
  const perdidasActuales = diagnosticosStatsQuery.data?.perdidasActuales ?? null

  const frentesTreemap = useMemo(() => {
    const entries = Object.entries(porFrente).sort((a, b) => b[1] - a[1])
    const max = entries[0]?.[1] ?? 1
    const colors = ['#f97316', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#eab308']
    return entries.map(([frente, count], index) => ({
      frente,
      count,
      widthPct: Math.max(18, Math.round((count / max) * 100)),
      color: colors[index % colors.length],
    }))
  }, [porFrente])

  const anosDisponibles = useMemo(() => {
    const set = new Set(diagnosticos.map((d) => d.anoSolicitud).filter((v) => v && v !== 'N/D'))
    return Array.from(set).sort()
  }, [diagnosticos])

  const mesesDisponibles = useMemo(() => {
    const set = new Set(diagnosticos.map((d) => d.mesSolicitud).filter((v) => v && v !== 'N/D'))
    return Array.from(set)
  }, [diagnosticos])

  const obsRevisorTexto = useMemo(() => {
    const texto = selectedDiagnostico?.observacionRevisor?.trim()
    return texto || ''
  }, [selectedDiagnostico])

  const obsFrenteTexto = useMemo(() => {
    if (!selectedDiagnostico || !frentePanel) return ''
    const match = selectedDiagnostico.observacionesPorFrente?.find(
      (entry) => entry.frente.trim().toLowerCase() === frentePanel.trim().toLowerCase(),
    )
    return match?.texto || 'No hay observaciones para este frente'
  }, [selectedDiagnostico, frentePanel])

  useEffect(() => {
    if (!selectedDiagnostico?.frente?.length) {
      setFrentePanel('')
      return
    }
    if (!frentePanel || !selectedDiagnostico.frente.includes(frentePanel)) {
      const preferred =
        selectedFrentes.find((f) => selectedDiagnostico.frente.includes(f)) ||
        selectedDiagnostico.frente[0]
      setFrentePanel(preferred)
    }
  }, [selectedDiagnostico, selectedFrentes, frentePanel])

  const energiaTotal = (kwhEntrada ?? 0) + (kwhFacturados ?? 0) + (kwhEstimadoAforo ?? 0)

  const chartSeries = useMemo(
    () => [
      { label: 'Requinte', value: requinte ?? 0, color: '#f97316' },
      { label: 'Pérdidas actuales', value: perdidasActuales ?? 0, color: '#16a34a' },
      { label: 'Diferencia', value: diferencia ?? 0, color: '#2563eb' },
    ],
    [requinte, perdidasActuales, diferencia],
  )
  const chartMax = Math.max(...chartSeries.map((s) => Math.abs(s.value)), 1)

  const bannerEtiqueta =
    etiquetasTrafo.length > 0 ? etiquetasTrafo.join(', ') : selectedDiagnostico?.etiqueta || '—'
  const bannerResultado =
    selectedDiagnostico?.resultado ||
    (selectedResultado !== 'TODOS' ? selectedResultado : '—')
  const showTrafoDetalle = Boolean(selectedDiagnostico && selectedDiagnostico.trafo !== 'N/D')

  const isLoadingTable = diagnosticosPage1Query.isLoading && !diagnosticosQueryData
  const isLoadingMoreRows =
    needsMoreDiagnosticosPages &&
    (diagnosticosRestQuery.isLoading || diagnosticosRestQuery.isFetching)
  const hasMainError =
    (diagnosticosPage1Query.isError || diagnosticosRestQuery.isError) && !diagnosticosQueryData

  const refetchDiagnosticos = () => {
    diagnosticosStatsQuery.refetch()
    diagnosticosPage1Query.refetch()
    if (needsMoreDiagnosticosPages) {
      diagnosticosRestQuery.refetch()
    }
  }

  return (
    <div className="relative w-full min-w-0 overflow-x-hidden text-[0.85rem]">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute left-0 top-0 h-72 w-72 rounded-full bg-primary-100/40 blur-3xl"></div>
        <div className="absolute right-0 top-0 h-80 w-80 rounded-full bg-emerald-100/40 blur-3xl"></div>
        <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-accent-cyan/15 blur-3xl"></div>
      </div>

      <div className="flex w-full min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:gap-4">
        <div className="card w-full shrink-0 p-2 lg:w-[185px] lg:self-start">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-primary-700">
              <Filter className="h-3.5 w-3.5" />
              Filtros
            </div>
            <div className="space-y-2.5">
              <div className="relative" ref={trafoRef}>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">Transformadores</label>
                <div className="mt-1 flex items-center gap-1.5 rounded-xl border border-primary-200 bg-white px-2 py-1 text-xs text-brand-ink shadow-sm">
                  <Search className="h-3.5 w-3.5 shrink-0 text-brand-slate/70" />
                  <input
                    type="text"
                    value={selectedTrafo || trafoSearch}
                    onChange={(event) => {
                      setTrafoSearch(event.target.value)
                      setSelectedTrafo('')
                      setTrafoOpen(true)
                    }}
                    onFocus={() => setTrafoOpen(true)}
                    onBlur={() => {
                      setTimeout(() => {
                        if (!trafoRef.current) {
                          return
                        }
                        if (!trafoRef.current.contains(document.activeElement)) {
                          setTrafoOpen(false)
                          const value = trafoSearch.trim().replace(/\s+/g, '').toUpperCase()
                          if (value) {
                            setSelectedTrafo(value)
                            setTrafoSearch('')
                          }
                        }
                      }, 0)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        const value = trafoSearch.trim().toUpperCase()
                        setSelectedTrafo(value)
                        setTrafoSearch(value)
                        setTrafoOpen(false)
                      }
                    }}
                    placeholder="Buscar trafo (1T, 2T, 3T...)"
                    className="w-full bg-transparent text-xs text-brand-ink placeholder:text-brand-slate/70 focus:outline-none"
                  />
                  {selectedTrafo ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTrafo('')
                        setTrafoSearch('')
                      }}
                      className="shrink-0 rounded-full border border-gray-200 bg-white px-1.5 py-0.5 text-[0.6rem] font-semibold text-brand-slate"
                    >
                      ×
                    </button>
                  ) : null}
                </div>
                {trafoOpen ? (
                  <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-48 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
                    {!trafoSearch.trim() && regional === 'TODAS' ? (
                      <div className="border-b border-gray-100 px-2.5 py-1.5 text-[0.6rem] text-brand-slate">
                        Muestra de cada regional (1T–5T). Escriba 2T, 3T… o elija una regional.
                      </div>
                    ) : null}
                    {trafosQuery.isLoading ? (
                      <div className="px-2.5 py-1.5 text-xs text-brand-slate">Cargando...</div>
                    ) : null}
                    {!trafosQuery.isLoading && (trafosQuery.data?.data?.length ?? 0) === 0 ? (
                      <div className="px-2.5 py-1.5 text-xs text-brand-slate">Sin resultados</div>
                    ) : null}
                    {(trafosQuery.data?.data ?? []).map((trafo) => (
                      <button
                        key={trafo}
                        type="button"
                        onClick={() => {
                          setSelectedTrafo(trafo)
                          setTrafoSearch(trafo)
                          setTrafoOpen(false)
                        }}
                        className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs text-brand-ink hover:bg-gray-50"
                      >
                        {trafo}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">Regional</label>
                <select
                  className="input mt-1 h-8 text-xs"
                  value={regional}
                  onChange={(event) => setRegional(event.target.value)}
                >
                  <option value="TODAS">Todas</option>
                  <option value="Cucuta">Cucuta</option>
                  <option value="Pamplona">Pamplona</option>
                  <option value="Ocana">Ocana</option>
                  <option value="Tibu">Tibu</option>
                  <option value="Aguachica">Aguachica</option>
                </select>
              </div>
              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">Frentes</label>
                <div className="relative mt-1" ref={frenteRef}>
                  <div className="flex items-center gap-1.5 rounded-xl border border-primary-200 bg-white px-2 py-1 text-xs text-brand-ink shadow-sm">
                    <Search className="h-3.5 w-3.5 shrink-0 text-brand-slate/70" />
                    <input
                      type="text"
                      value={frenteSearch}
                      onChange={(event) => {
                        setFrenteSearch(event.target.value)
                        setFrenteOpen(true)
                      }}
                      onFocus={() => setFrenteOpen(true)}
                      onBlur={() => {
                        setTimeout(() => {
                          if (!frenteRef.current) {
                            return
                          }
                          if (!frenteRef.current.contains(document.activeElement)) {
                            setFrenteOpen(false)
                          }
                        }, 0)
                      }}
                      placeholder="Buscar frente"
                      className="w-full bg-transparent text-xs text-brand-ink placeholder:text-brand-slate/70 focus:outline-none"
                    />
                    {selectedFrentes.length ? (
                      <button
                        type="button"
                        onClick={() => setSelectedFrentes([])}
                        className="shrink-0 rounded-full border border-gray-200 bg-white px-1.5 py-0.5 text-[0.6rem] font-semibold text-brand-slate"
                      >
                        ×
                      </button>
                    ) : null}
                  </div>
                  {selectedFrentes.length ? (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {selectedFrentes.map((frente) => (
                        <button
                          key={frente}
                          type="button"
                          onClick={() =>
                            setSelectedFrentes((prev) => prev.filter((item) => item !== frente))
                          }
                          className="rounded-full border border-primary-100 bg-primary-50 px-2 py-0.5 text-[0.6rem] font-semibold text-primary-700"
                        >
                          {frente}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  {frenteOpen ? (
                    <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-48 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
                      {frentesQuery.isLoading ? (
                        <div className="px-2.5 py-1.5 text-xs text-brand-slate">Cargando...</div>
                      ) : null}
                      {!frentesQuery.isLoading && (frentesQuery.data?.data?.length ?? 0) === 0 ? (
                        <div className="px-2.5 py-1.5 text-xs text-brand-slate">Sin resultados</div>
                      ) : null}
                      {(frentesQuery.data?.data ?? []).map((frente) => {
                        const isSelected = selectedFrentes.includes(frente)
                        return (
                          <button
                            key={frente}
                            type="button"
                            onClick={() => {
                              setSelectedFrentes((prev) =>
                                prev.includes(frente)
                                  ? prev.filter((item) => item !== frente)
                                  : [...prev, frente]
                              )
                            }}
                            className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs text-brand-ink hover:bg-gray-50 ${
                              isSelected ? 'bg-primary-50' : ''
                            }`}
                          >
                            {frente}
                          </button>
                        )
                      })}
                    </div>
                  ) : null}
                </div>
              </div>
              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">Resultado</label>
                <select
                  className="input mt-1 h-8 text-xs"
                  value={selectedResultado}
                  onChange={(event) => setSelectedResultado(event.target.value)}
                >
                  <option value="TODOS">Todos</option>
                  {resultadoOptions.map((resultado) => (
                    <option key={resultado} value={resultado}>
                      {resultado}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">Nombre revisor</label>
                <select
                  className="input mt-1 h-8 text-xs"
                  value={selectedRevisor}
                  onChange={(event) => setSelectedRevisor(event.target.value)}
                >
                  <option value="TODOS">Todos</option>
                  {(revisoresQuery.data?.data ?? []).map((revisor) => (
                    <option key={revisor} value={revisor}>
                      {revisor}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">Estado de revisión</label>
                <div className="mt-1 grid grid-cols-3 gap-1">
                  {(estadosQuery.data?.data ?? [])
                    .filter((state) => state !== 'A')
                    .map((state) => (
                    <button
                      key={state}
                      type="button"
                      onClick={() => setEstado(state)}
                      className={`rounded-lg border px-1 py-1 text-[0.6rem] font-semibold transition ${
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
                  className={`mt-1 w-full rounded-lg border px-2 py-1 text-[0.65rem] font-semibold transition ${
                    estado === 'TODOS'
                      ? 'border-primary-700 bg-primary-50 text-primary-700'
                      : 'border-gray-200 bg-white text-brand-slate'
                  }`}
                >
                  Todos
                </button>
              </div>
              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">Año solicitud</label>
                <select
                  className="input mt-1 h-8 text-xs"
                  value={anoSolicitud}
                  onChange={(event) => setAnoSolicitud(event.target.value)}
                >
                  <option value="TODOS">Todos</option>
                  {anosDisponibles.map((ano) => (
                    <option key={ano} value={ano}>
                      {ano}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">Mes solicitud</label>
                <select
                  className="input mt-1 h-8 text-xs"
                  value={mesSolicitud}
                  onChange={(event) => setMesSolicitud(event.target.value)}
                >
                  <option value="TODOS">Todos</option>
                  {mesesDisponibles.map((mes) => (
                    <option key={mes} value={mes}>
                      {mes}
                    </option>
                  ))}
                </select>
              </div>
              {isDetailView ? (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="mt-1 w-full rounded-lg border border-gray-200 bg-gray-50 px-2 py-1.5 text-[0.65rem] font-semibold text-brand-slate hover:bg-gray-100"
                >
                  Volver a vista general
                </button>
              ) : null}
            </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-3 pt-0">
          {hasMainError ? (
            <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-center">
              <p className="text-sm font-semibold text-red-700">No se pudieron cargar los diagnósticos</p>
              <button
                type="button"
                onClick={refetchDiagnosticos}
                className="mt-2 rounded-lg bg-primary-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-primary-800"
              >
                Reintentar
              </button>
            </div>
          ) : (
            <>
              {!isDetailView ? (
                <>
                  <div className="grid grid-cols-2 items-stretch gap-2 sm:grid-cols-4">
                    <div className="flex min-h-[4.5rem] flex-col justify-center rounded-xl border border-primary-200 bg-primary-700 px-3 py-2 text-white shadow-sm">
                      <p className="text-[0.6rem] font-semibold uppercase tracking-wide text-white/70">Total revisiones</p>
                      <p className="mt-0.5 text-xl font-bold leading-tight">
                        {diagnosticosStatsQuery.isLoading ? '...' : totalOrdenes}
                      </p>
                    </div>
                    <div className="flex min-h-[4.5rem] flex-col justify-center rounded-xl border border-gray-100 bg-white px-3 py-2 shadow-sm">
                      <p className="text-[0.6rem] font-semibold uppercase text-brand-slate">Trafos</p>
                      <p className="mt-0.5 text-xl font-bold leading-tight text-brand-ink">
                        {diagnosticosStatsQuery.isLoading ? '...' : trafoCount}
                      </p>
                    </div>
                    <div className="flex min-h-[4.5rem] flex-col justify-center rounded-xl border border-amber-100 bg-white px-3 py-2 shadow-sm">
                      <p className="text-[0.6rem] font-semibold uppercase text-amber-700">Anomalías</p>
                      <p className="mt-0.5 text-xl font-bold leading-tight text-amber-600">
                        {diagnosticosStatsQuery.isLoading ? '...' : (recuentoCierre.ANOMALIA ?? 0)}
                      </p>
                    </div>
                    <div className="flex min-h-[4.5rem] flex-col justify-center rounded-xl border border-red-100 bg-white px-3 py-2 shadow-sm">
                      <p className="text-[0.6rem] font-semibold uppercase text-red-700">Fraudes</p>
                      <p className="mt-0.5 text-xl font-bold leading-tight text-red-600">
                        {diagnosticosStatsQuery.isLoading ? '...' : (recuentoCierre.FRAUDE ?? 0)}
                      </p>
                    </div>
                  </div>

                  <div className="grid min-w-0 items-stretch gap-2 md:grid-cols-2">
                    <div className="flex flex-col rounded-xl border border-primary-100 bg-white p-3 shadow-sm">
                      <p className="mb-2 text-[0.65rem] font-semibold uppercase text-brand-slate">Por estado revisión</p>
                      <div className="grid flex-1 grid-cols-3 gap-2">
                        {ESTADOS_RESUMEN.map((est) => (
                          <button
                            key={est}
                            type="button"
                            onClick={() => setEstado(est)}
                            className="rounded-lg border border-gray-100 bg-gray-50 p-2 text-center hover:border-primary-300 transition"
                          >
                            <p className="text-[0.65rem] font-bold text-primary-700">{est}</p>
                            <p className="text-base font-bold text-brand-ink">
                              {diagnosticosStatsQuery.isLoading ? '...' : (porEstadoRevision[est] ?? 0)}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-col rounded-xl border border-primary-100 bg-white p-3 shadow-sm">
                      <p className="mb-2 text-[0.65rem] font-semibold uppercase text-brand-slate">Trafos por regional</p>
                      <div className="grid flex-1 grid-cols-5 gap-1.5">
                        {REGIONALES.map((reg) => (
                          <button
                            key={reg}
                            type="button"
                            onClick={() => setRegional(reg)}
                            className="flex min-h-[3.25rem] flex-col items-center justify-center rounded-lg border border-primary-100 bg-primary-50 p-1.5 text-center hover:bg-primary-100 transition"
                          >
                            <p className="text-[0.55rem] font-bold uppercase text-primary-700">{reg.slice(0, 3)}</p>
                            <p className="text-sm font-bold text-primary-700">
                              {diagnosticosStatsQuery.isLoading ? '...' : (porRegional[reg] ?? 0)}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {frentesTreemap.length > 0 ? (
                    <div className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm">
                      <p className="mb-2 text-xs font-semibold uppercase text-brand-slate">Trafos por frente</p>
                      <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-4">
                        {frentesTreemap.slice(0, 8).map((item) => (
                          <button
                            key={item.frente}
                            type="button"
                            onClick={() => setSelectedFrentes([item.frente])}
                            className="flex min-h-[64px] min-w-0 flex-col justify-end rounded-md p-2 text-left text-white transition hover:opacity-90"
                            style={{ backgroundColor: item.color }}
                            title={`${item.frente}: ${item.count}`}
                          >
                            <span className="truncate text-[0.55rem] font-semibold opacity-90">{item.frente}</span>
                            <span className="text-lg font-bold">{item.count}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 items-stretch gap-2 sm:grid-cols-3 lg:grid-cols-5">
                    <div className="flex min-h-[4.5rem] flex-col justify-center rounded-xl border border-primary-200 bg-primary-700 px-3 py-2 text-white shadow-sm">
                      <p className="text-[0.6rem] font-semibold uppercase tracking-wide text-white/70">Total revisiones</p>
                      <p className="mt-0.5 text-xl font-bold leading-tight">
                        {diagnosticosStatsQuery.isLoading ? '...' : totalOrdenes}
                      </p>
                      <p className="text-[0.55rem] text-white/60">{trafoCount} trafos</p>
                    </div>
                    <div className="flex min-h-[4.5rem] flex-col justify-center rounded-xl border border-red-100 bg-white px-3 py-2 shadow-sm">
                      <p className="text-[0.6rem] font-semibold uppercase text-brand-slate">Pérdidas</p>
                      <p className="mt-0.5 text-sm font-bold leading-tight text-red-600">
                        {perdidasActuales !== null ? `${formatMetric(perdidasActuales)} kWh` : '—'}
                      </p>
                    </div>
                    <div className="flex min-h-[4.5rem] flex-col justify-center rounded-xl border border-gray-100 bg-white px-3 py-2 shadow-sm">
                      <p className="text-[0.6rem] font-semibold uppercase text-brand-slate">Fecha ej.</p>
                      <p className="mt-0.5 text-sm font-bold leading-tight text-brand-ink">{fechaEjecucion || '—'}</p>
                    </div>
                    <div className="flex min-h-[4.5rem] flex-col justify-center rounded-xl border border-gray-100 bg-white px-3 py-2 shadow-sm">
                      <p className="text-[0.6rem] font-semibold uppercase text-brand-slate">Etiqueta</p>
                      <p className="mt-0.5 truncate text-xs font-semibold text-brand-ink" title={bannerEtiqueta}>
                        {etiquetasTrafo.length ? etiquetasTrafo.join(', ') : bannerEtiqueta}
                      </p>
                    </div>
                    <div className="col-span-2 flex min-h-[4.5rem] flex-col justify-center rounded-xl border border-gray-100 bg-white px-3 py-2 shadow-sm sm:col-span-1">
                      <p className="text-[0.6rem] font-semibold uppercase text-brand-slate">Resultado</p>
                      <p className="mt-0.5 truncate text-sm font-bold leading-tight text-brand-ink">{bannerResultado}</p>
                    </div>
                  </div>

              {showTrafoDetalle ? (
                <div className="w-full min-w-0 overflow-hidden rounded-xl border border-primary-100 bg-white shadow-sm">
                  <table className="w-full table-fixed text-sm">
                    <thead className="bg-primary-50 text-xs uppercase text-primary-700">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">Trafo</th>
                        <th className="px-3 py-2 text-left font-semibold">Nro. Macro</th>
                        <th className="px-3 py-2 text-left font-semibold">Barrio</th>
                        <th className="px-3 py-2 text-left font-semibold">N° de revisión</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-t border-gray-100">
                        <td className="px-3 py-2 font-semibold text-brand-ink">{selectedDiagnostico?.trafo}</td>
                        <td className="px-3 py-2 text-brand-slate">{selectedDiagnostico?.macro}</td>
                        <td className="px-3 py-2 text-brand-slate">{selectedDiagnostico?.barrio}</td>
                        <td className="px-3 py-2 text-brand-slate">{selectedDiagnostico?.numeroRevision}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : null}

              <div className="grid min-w-0 gap-3">
                <div className="grid min-w-0 gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm">
                    <p className="mb-3 text-xs font-semibold uppercase text-brand-slate">
                      Requinte, pérdidas actuales y diferencia
                    </p>
                    <div className="flex h-44 items-end gap-4 px-2">
                      {chartSeries.map((serie) => (
                        <div key={serie.label} className="flex flex-1 flex-col items-center gap-1">
                          <span className="text-[0.65rem] font-semibold text-brand-ink">
                            {formatMetric(serie.value)}
                          </span>
                          <div
                            className="w-full rounded-t-md transition-all"
                            style={{
                              height: `${Math.max(8, (Math.abs(serie.value) / chartMax) * 120)}px`,
                              backgroundColor: serie.color,
                            }}
                          />
                          <span className="text-center text-[0.6rem] font-medium text-brand-slate">{serie.label}</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-3 text-[0.65rem] text-brand-slate">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-orange-500" /> Requinte
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-green-600" /> Pérdidas actuales
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-blue-600" /> Diferencia
                      </span>
                    </div>
                  </div>

                  <div className="flex h-[340px] max-h-[340px] min-w-0 flex-col overflow-hidden rounded-xl border border-primary-100 bg-white p-3 shadow-sm">
                    <div className="shrink-0 border-b border-gray-100 pb-3">
                      <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-brand-slate">
                        Frente
                      </p>
                      {showTrafoDetalle ? (
                        <select
                          className="input mt-1.5 h-9 w-full text-xs font-medium"
                          value={frentePanel}
                          onChange={(event) => setFrentePanel(event.target.value)}
                        >
                          {(selectedDiagnostico?.frente ?? []).map((f) => (
                            <option key={f} value={f}>
                              {f}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <p className="mt-2 text-xs text-brand-slate">
                          Seleccione un registro del listado para ver el frente.
                        </p>
                      )}
                    </div>
                    <div className="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden">
                      <p className="mb-2 shrink-0 text-[0.65rem] font-semibold uppercase tracking-wide text-brand-slate">
                        Obs frente
                      </p>
                      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden rounded-lg border border-gray-100 bg-gray-50/40 p-2 pr-1">
                        {showTrafoDetalle ? (
                          <ObsFrenteContent texto={obsFrenteTexto} />
                        ) : (
                          <p className="text-xs text-brand-slate">—</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {!selectedTrafo ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-xl border border-primary-100 bg-white p-3 shadow-sm">
                      <p className="mb-2 text-[0.65rem] font-semibold uppercase text-brand-slate">Por estado revisión</p>
                      <div className="grid grid-cols-3 gap-2">
                        {ESTADOS_RESUMEN.map((est) => (
                          <button
                            key={est}
                            type="button"
                            onClick={() => setEstado(est)}
                            className="rounded-lg border border-gray-100 bg-gray-50 p-2 text-center hover:border-primary-300 transition"
                          >
                            <p className="text-[0.65rem] font-bold text-primary-700">{est}</p>
                            <p className="text-base font-bold text-brand-ink">
                              {diagnosticosStatsQuery.isLoading ? '...' : (porEstadoRevision[est] ?? 0)}
                            </p>
                            <p className="text-[0.5rem] text-brand-slate/70">{ESTADO_DESCRIPCION[est]}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-xl border border-primary-100 bg-white p-3 shadow-sm">
                      <p className="mb-2 text-[0.65rem] font-semibold uppercase text-brand-slate">Trafos por regional</p>
                      <div className="grid grid-cols-5 gap-1.5">
                        {REGIONALES.map((reg) => (
                          <button
                            key={reg}
                            type="button"
                            onClick={() => setRegional(reg)}
                            className="rounded-lg border border-primary-100 bg-primary-50 p-1.5 text-center hover:bg-primary-100 transition"
                          >
                            <p className="text-[0.55rem] font-bold uppercase text-primary-700">{reg.slice(0, 3)}</p>
                            <p className="text-sm font-bold text-primary-700">
                              {diagnosticosStatsQuery.isLoading ? '...' : (porRegional[reg] ?? 0)}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm">
                  <p className="mb-2 text-xs font-semibold uppercase text-brand-slate">
                    Recuento de trafo por frente
                  </p>
                  {frentesTreemap.length ? (
                    <div className="max-h-[200px] overflow-y-auto overflow-x-hidden pr-1">
                      <div className="grid min-w-0 grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-4">
                        {frentesTreemap.map((item) => (
                          <button
                            key={item.frente}
                            type="button"
                            onClick={() => {
                              setSelectedFrentes([item.frente])
                              setFrentePanel(item.frente)
                            }}
                            className="flex min-h-[72px] min-w-0 flex-col justify-end rounded-md p-2 text-left text-white transition hover:opacity-90"
                            style={{ backgroundColor: item.color }}
                            title={`${item.frente}: ${item.count}`}
                          >
                            <span className="text-[0.55rem] font-semibold leading-tight opacity-90">
                              {item.frente.length > 18 ? `${item.frente.slice(0, 16)}…` : item.frente}
                            </span>
                            <span className="text-lg font-bold">{item.count}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="py-6 text-center text-xs text-brand-slate">Sin datos de frentes</p>
                  )}
                </div>

                <div className="grid min-w-0 gap-3 lg:grid-cols-2">
                  <div className="overflow-hidden rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
                    <p className="text-center text-xs font-semibold uppercase tracking-wide text-brand-slate">
                      Observaciones del revisor
                    </p>
                    <div className="mt-2 max-h-44 overflow-y-auto pr-1 text-sm leading-relaxed text-brand-ink">
                      <p className="whitespace-pre-wrap">
                        {obsRevisorTexto || 'No hay observaciones'}
                      </p>
                    </div>
                  </div>

                  <div className="min-w-0 space-y-3">
                    <div className="w-full min-w-0 overflow-hidden rounded-xl border border-primary-100 bg-white shadow-sm">
                      <table className="w-full table-fixed text-xs">
                        <thead className="bg-emerald-50 text-xs text-emerald-700">
                          <tr>
                            <th className="px-2 py-2 text-left font-semibold">Requinte</th>
                            <th className="px-2 py-2 text-left font-semibold">Perd. Act.</th>
                            <th className="px-2 py-2 text-left font-semibold">E. Ope.</th>
                            <th className="px-2 py-2 text-left font-semibold">E. Adm.</th>
                            <th className="px-2 py-2 text-left font-semibold">E. Iden.</th>
                            <th className="px-2 py-2 text-left font-semibold">Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="border-t border-gray-100">
                            <td className="px-2 py-2 font-semibold">{formatMetric(requinte)}</td>
                            <td className="px-2 py-2 font-semibold">{formatMetric(perdidasActuales)}</td>
                            <td className="px-2 py-2 font-semibold">{formatMetric(kwhEntrada)}</td>
                            <td className="px-2 py-2 font-semibold">{formatMetric(kwhFacturados)}</td>
                            <td className="px-2 py-2 font-semibold">{formatMetric(kwhEstimadoAforo)}</td>
                            <td className="px-2 py-2 font-semibold">{formatMetric(energiaTotal)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 text-xs uppercase text-brand-slate">
                          <tr>
                            <th className="px-3 py-2 text-left font-semibold">Cierre</th>
                            <th className="px-3 py-2 text-right font-semibold">Recuento cierre</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {(['ANOMALIA', 'FRAUDE', 'NORMAL'] as const).map((tipo) => (
                            <tr key={tipo}>
                              <td
                                className={`px-3 py-2 font-semibold ${
                                  tipo === 'ANOMALIA'
                                    ? 'text-amber-600'
                                    : tipo === 'FRAUDE'
                                      ? 'text-red-600'
                                      : 'text-emerald-600'
                                }`}
                              >
                                {tipo}
                              </td>
                              <td className="px-3 py-2 text-right font-bold text-brand-ink">
                                {recuentoCierre[tipo] ?? 0}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
                </>
              )}

              <div className="card w-full min-w-0 overflow-hidden">
            <div className="border-b border-gray-100 px-3 py-2.5 sm:px-4">
              <h3 className="text-sm font-semibold text-primary-700">
                {isDetailView ? 'Listado de revisiones' : 'Trafos en diagnósticos'}
              </h3>
              <p className="text-xs text-brand-slate">
                {isLoadingTable
                  ? 'Cargando...'
                  : isDetailView
                    ? `${filtered.length} de ${diagnosticosQueryData?.total ?? filtered.length} registros`
                    : `${overviewTrafos.length} trafos · ${filtered.length} revisiones${
                        isLoadingMoreRows ? ' (completando…)' : ''
                      }`}
              </p>
            </div>
            <div className={`overflow-y-auto overflow-x-hidden ${isDetailView ? 'max-h-[420px]' : 'max-h-[min(70vh,720px)]'}`}>
              {isLoadingTable ? (
                <div className="flex items-center justify-center py-16 text-sm text-brand-slate">
                  Cargando listado...
                </div>
              ) : isDetailView ? (
                filtered.length === 0 ? (
                  <div className="flex items-center justify-center py-16 text-sm text-brand-slate">
                    No hay diagnósticos con los filtros actuales
                  </div>
                ) : (
              <table className="w-full table-fixed text-xs">
                <thead className="sticky top-0 z-10 bg-primary-50 text-left text-[0.65rem] uppercase tracking-wide text-primary-700">
                  <tr>
                    <th className="w-[11%] px-2 py-2">Nro. Rev.</th>
                    <th className="w-[9%] px-2 py-2">Trafo</th>
                    <th className="hidden w-[8%] px-2 py-2 sm:table-cell">Macro</th>
                    <th className="hidden w-[14%] truncate px-2 py-2 md:table-cell">Barrio</th>
                    <th className="hidden w-[10%] px-2 py-2 lg:table-cell">Fecha</th>
                    <th className="w-[12%] px-2 py-2">Resultado</th>
                    <th className="w-[18%] px-2 py-2">Frentes</th>
                    <th className="w-[6%] px-2 py-2">Est</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => {
                        setSelectedId(item.id)
                        setSelectedTrafo(item.trafo)
                      }}
                      className={`cursor-pointer transition ${
                        selectedId === item.id ? 'bg-primary-50/70' : 'hover:bg-gray-50'
                      }`}
                    >
                      <td className="truncate px-2 py-1.5 text-brand-slate">{item.numeroRevision}</td>
                      <td className="truncate px-2 py-1.5 font-semibold text-brand-ink">{item.trafo}</td>
                      <td className="hidden truncate px-2 py-1.5 text-brand-slate sm:table-cell">{item.macro}</td>
                      <td className="hidden truncate px-2 py-1.5 text-brand-slate md:table-cell" title={item.barrio}>
                        {item.barrio}
                      </td>
                      <td className="hidden truncate px-2 py-1.5 text-brand-slate lg:table-cell">{item.fecha}</td>
                      <td className="truncate px-2 py-1.5 text-brand-slate" title={item.etiqueta}>{item.etiqueta}</td>
                      <td className="px-2 py-1.5">
                        <div className="flex flex-wrap gap-1">
                          {item.frente.map((label) => (
                            <button
                              key={label}
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation()
                                openFrenteModal(item, label)
                              }}
                              className={`max-w-full truncate rounded px-1.5 py-0.5 text-[0.65rem] font-semibold transition ${
                                label === 'Sin frente'
                                  ? 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                  : label === 'Irregular'
                                    ? 'bg-amber-100 text-amber-700 hover:bg-amber-200'
                                    : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                              }`}
                              title={label}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="px-2 py-1.5">
                        <span
                          className={`inline-flex rounded px-1 py-0.5 text-[0.6rem] font-semibold ${
                            STATUS_VARIANTS[item.estado] ?? 'bg-gray-200 text-gray-800'
                          }`}
                        >
                          {ESTADO_LABELS[item.estado] ?? item.estado}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
                )
              ) : overviewTrafos.length === 0 ? (
                <div className="flex items-center justify-center py-16 text-sm text-brand-slate">
                  No hay trafos en diagnósticos
                </div>
              ) : (
              <table className="w-full table-fixed text-xs">
                <thead className="sticky top-0 z-10 bg-primary-50 text-left text-[0.65rem] uppercase tracking-wide text-primary-700">
                  <tr>
                    <th className="w-[14%] px-2 py-2">Trafo</th>
                    <th className="w-[10%] px-2 py-2">Revisiones</th>
                    <th className="w-[22%] px-2 py-2">Barrio</th>
                    <th className="w-[14%] px-2 py-2">Resultado</th>
                    <th className="w-[28%] px-2 py-2">Frentes</th>
                    <th className="w-[8%] px-2 py-2">Est</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {overviewTrafos.map((item) => (
                    <tr
                      key={item.trafo}
                      onClick={() => openTrafoDetail(item.trafo, item.latestId)}
                      className="cursor-pointer transition hover:bg-primary-50/60"
                      title="Clic para ver detalle del trafo"
                    >
                      <td className="truncate px-2 py-1.5 font-semibold text-brand-ink">{item.trafo}</td>
                      <td className="px-2 py-1.5 text-brand-slate">{item.revisiones}</td>
                      <td className="truncate px-2 py-1.5 text-brand-slate" title={item.barrio}>{item.barrio}</td>
                      <td className="truncate px-2 py-1.5 text-brand-slate" title={item.etiqueta}>{item.etiqueta}</td>
                      <td className="px-2 py-1.5">
                        <div className="flex flex-wrap gap-1">
                          {item.frente.slice(0, 3).map((label) => (
                            <span
                              key={label}
                              className="max-w-full truncate rounded bg-emerald-100 px-1.5 py-0.5 text-[0.65rem] font-semibold text-emerald-700"
                              title={label}
                            >
                              {label}
                            </span>
                          ))}
                          {item.frente.length > 3 ? (
                            <span className="text-[0.65rem] text-brand-slate">+{item.frente.length - 3}</span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-2 py-1.5">
                        <span
                          className={`inline-flex rounded px-1 py-0.5 text-[0.6rem] font-semibold ${
                            STATUS_VARIANTS[item.estado] ?? 'bg-gray-200 text-gray-800'
                          }`}
                        >
                          {ESTADO_LABELS[item.estado] ?? item.estado}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              )}
            </div>
          </div>
            </>
          )}
        </div>
      </div>

      {isDetailView && selectedTrafo && selectedDiagnostico?.trafo && selectedDiagnostico.trafo !== 'N/D' ? (
        <div className="mt-5 card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-gray-50 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <MapPinned className="h-4 w-4 text-primary-700" />
              <h3 className="text-sm font-semibold text-primary-700">
                Mapa del transformador: {selectedDiagnostico.trafo}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {mapaTrafoQuery.data?.resumen && (
                <>
                  <span className="text-brand-slate">
                    Usuarios: <strong>{mapaTrafoQuery.data.resumen.totalUsuarios}</strong>
                  </span>
                  <span className="text-red-600">
                    Fraude: <strong>{mapaTrafoQuery.data.resumen.fraudes}</strong>
                  </span>
                  <span className="text-amber-600">
                    Anomalía: <strong>{mapaTrafoQuery.data.resumen.anomalias}</strong>
                  </span>
                </>
              )}
              <span className="inline-flex items-center gap-1.5 text-brand-slate">
                <span className="h-2.5 w-2.5 rounded-full bg-green-600"></span> Transformador
              </span>
              <span className="inline-flex items-center gap-1.5 text-brand-slate">
                <span className="h-2.5 w-2.5 rounded-full bg-blue-500"></span> Normal
              </span>
              <span className="inline-flex items-center gap-1.5 text-brand-slate">
                <span className="h-2.5 w-2.5 rounded-full bg-red-600"></span> Fraude
              </span>
              <span className="inline-flex items-center gap-1.5 text-brand-slate">
                <span className="h-2.5 w-2.5 rounded-full bg-yellow-500"></span> Anomalía
              </span>
            </div>
          </div>
          <div className="h-[480px] overflow-hidden">
            {mapaTrafoQuery.isLoading ? (
              <div className="flex h-full items-center justify-center text-sm text-brand-slate">
                Cargando mapa...
              </div>
            ) : mapPoints.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-brand-slate">
                Sin datos georreferenciados para este transformador
              </div>
            ) : (
              <MapContainer center={[8.6, -73.1]} zoom={13} className="h-full w-full">
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <MapFitBounds points={mapPoints} />
                {conexionesMapa.map((linea) => (
                  <Polyline
                    key={linea.key}
                    positions={linea.positions}
                    pathOptions={{ color: linea.color, weight: 1, opacity: 0.45 }}
                  />
                ))}
                {(mapaTrafoQuery.data?.trafos ?? []).map((trafo) => (
                  <CircleMarker
                    key={`dt-${trafo.trafo}`}
                    center={[trafo.lat, trafo.lng]}
                    radius={9}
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
                {(mapaTrafoQuery.data?.usuarios ?? []).map((usuario) => {
                  const color =
                    usuario.estado === 'FRAUDE'
                      ? '#BA4818'
                      : usuario.estado === 'ANOMALIA'
                        ? '#FBBC43'
                        : '#009FE3'
                  return (
                    <CircleMarker
                      key={`du-${usuario.clienteId}`}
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
            )}
          </div>
        </div>
      ) : null}

      {modalOpen ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="flex w-full max-w-2xl max-h-[80vh] flex-col rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3">
              <div>
                <p className="text-xs uppercase text-brand-slate">Observaciones por frente</p>
                <h3 className="text-base font-semibold text-brand-ink">{modalFrente}</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full border border-gray-200 px-3 py-1.5 text-xs font-semibold text-brand-slate"
              >
                Cerrar
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <ObsFrenteContent texto={modalTexto} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
