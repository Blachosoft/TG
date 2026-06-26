import { useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Filter,
  Download,
  Upload,
  RefreshCw,
  Table2,
  GitCompare,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Clock,
} from 'lucide-react'
import api from '@/lib/api'
import {
  compareExcelData,
  downloadWorkbook,
  guessKeyColumns,
  readExcelFile,
  type CompareResult,
  type ExcelRow,
} from '@/lib/excel'

type CruceFuente = {
  id: string
  label: string
  descripcion: string
  campoFecha: string
}

type CruceDatosResponse = {
  fuente: string
  label: string
  total: number
  fechaDesde: string | null
  fechaHasta: string | null
  rows: ExcelRow[]
}

type CruceExportResponse = {
  generadoEn: string
  fechaDesde: string | null
  fechaHasta: string | null
  hojas: Array<{
    fuente: string
    label: string
    total: number
    rows: ExcelRow[]
  }>
}

type TabId = 'exportar' | 'cruce'

const DEFAULT_FUENTES = [
  'diagnosticos',
  'asociaciones',
  'luminarias-comparativa',
  'luminarias-revisiones',
  'suministros',
  'revisiones',
]

export default function CruceInformacion() {
  const [tab, setTab] = useState<TabId>('exportar')
  const [fechaDesde, setFechaDesde] = useState('')
  const [fechaHasta, setFechaHasta] = useState('')
  const [selectedFuentes, setSelectedFuentes] = useState<string[]>(DEFAULT_FUENTES)
  const [previewFuente, setPreviewFuente] = useState('diagnosticos')
  const [exporting, setExporting] = useState(false)

  const controlInputRef = useRef<HTMLInputElement | null>(null)
  const sistemaInputRef = useRef<HTMLInputElement | null>(null)
  const [controlRows, setControlRows] = useState<ExcelRow[]>([])
  const [sistemaRows, setSistemaRows] = useState<ExcelRow[]>([])
  const [controlName, setControlName] = useState('')
  const [sistemaName, setSistemaName] = useState('')
  const [keyColumns, setKeyColumns] = useState<string[]>(['trafo'])
  const [compareResult, setCompareResult] = useState<CompareResult | null>(null)
  const [compareTab, setCompareTab] = useState<'atendidos' | 'pendientes' | 'nuevos' | 'ambos'>(
    'atendidos',
  )

  const fuentesQuery = useQuery<CruceFuente[]>({
    queryKey: ['cruce-fuentes'],
    queryFn: () => api.get('/cruce/fuentes'),
  })

  const previewQuery = useQuery<CruceDatosResponse>({
    queryKey: ['cruce-preview', previewFuente, fechaDesde, fechaHasta],
    queryFn: () =>
      api.get('/cruce/datos', {
        params: {
          fuente: previewFuente,
          fechaDesde: fechaDesde || undefined,
          fechaHasta: fechaHasta || undefined,
        },
      }),
    enabled: tab === 'exportar' && Boolean(previewFuente),
  })

  const previewColumns = useMemo(() => {
    const row = previewQuery.data?.rows?.[0]
    return row ? Object.keys(row) : []
  }, [previewQuery.data])

  const toggleFuente = (id: string) => {
    setSelectedFuentes((prev) =>
      prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id],
    )
  }

  const handleExportAll = async () => {
    if (!selectedFuentes.length) return
    setExporting(true)
    try {
      const payload = (await api.get('/cruce/export', {
        params: {
          fuentes: selectedFuentes.join(','),
          fechaDesde: fechaDesde || undefined,
          fechaHasta: fechaHasta || undefined,
        },
      })) as CruceExportResponse

      const sheets = payload.hojas.map((hoja) => ({
        name: hoja.label,
        rows: hoja.rows,
      }))

      const suffix =
        fechaDesde || fechaHasta
          ? `_${fechaDesde || 'inicio'}_${fechaHasta || 'fin'}`
          : ''
      downloadWorkbook(sheets, `cruce_informacion${suffix}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  const handleExportPreview = () => {
    const rows = previewQuery.data?.rows ?? []
    if (!rows.length) return
    downloadWorkbook(
      [{ name: previewQuery.data?.label ?? previewFuente, rows }],
      `${previewFuente}.xlsx`,
    )
  }

  const loadExcelFile = async (file: File, tipo: 'control' | 'sistema') => {
    const sheets = await readExcelFile(file)
    const rows = sheets.flatMap((sheet) => sheet.rows)
    if (tipo === 'control') {
      setControlRows(rows)
      setControlName(file.name)
    } else {
      setSistemaRows(rows)
      setSistemaName(file.name)
    }
    const guessed = guessKeyColumns(rows)
    if (guessed.length) setKeyColumns(guessed)
    setCompareResult(null)
  }

  const runCompare = () => {
    if (!controlRows.length || !sistemaRows.length) return
    const result = compareExcelData(controlRows, sistemaRows, keyColumns)
    setCompareResult(result)
    setCompareTab(result.atendidos.length ? 'atendidos' : 'pendientes')
  }

  const compareRows = useMemo(() => {
    if (!compareResult) return []
    switch (compareTab) {
      case 'atendidos':
        return compareResult.atendidos.map((item) => ({
          ...item.control,
          _estadoCruce: 'Atendido',
          _estadoSistema: JSON.stringify(item.sistema),
        }))
      case 'pendientes':
        return compareResult.soloControl.map((row) => ({ ...row, _estadoCruce: 'Pendiente' }))
      case 'nuevos':
        return compareResult.soloSistema.map((row) => ({ ...row, _estadoCruce: 'Nuevo en sistema' }))
      case 'ambos':
        return compareResult.enAmbos.map((item) => ({
          ...item.control,
          _estadoCruce: item.atendido ? 'Atendido' : 'En ambos',
        }))
      default:
        return []
    }
  }, [compareResult, compareTab])

  const compareColumns = useMemo(() => {
    const row = compareRows[0]
    return row ? Object.keys(row).filter((k) => !k.startsWith('_')) : []
  }, [compareRows])

  const downloadCompare = () => {
    if (!compareResult) return
    downloadWorkbook(
      [
        { name: 'Atendidos', rows: compareResult.atendidos.map((r) => ({ ...r.control, ...r.sistema })) },
        { name: 'Pendientes control', rows: compareResult.soloControl },
        { name: 'Nuevos sistema', rows: compareResult.soloSistema },
        {
          name: 'En ambos',
          rows: compareResult.enAmbos.map((r) => ({ ...r.control, _atendido: r.atendido ? 'SI' : 'NO' })),
        },
      ],
      'resultado_cruce.xlsx',
    )
  }

  const useSistemaExportAsBaseline = async () => {
    setExporting(true)
    try {
      const payload = (await api.get('/cruce/export', {
        params: {
          fuentes: selectedFuentes.join(','),
          fechaDesde: fechaDesde || undefined,
          fechaHasta: fechaHasta || undefined,
        },
      })) as CruceExportResponse
      const rows = payload.hojas.flatMap((h) =>
        h.rows.map((row) => ({ ...row, _fuente: h.label })),
      )
      setSistemaRows(rows)
      setSistemaName('Sistema (exportación actual)')
      setCompareResult(null)
      setTab('cruce')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Cruce de información</h1>
          <p className="text-sm text-brand-slate">
            Exporta tablas del sistema, filtra por fecha y compara contra un archivo de control.
          </p>
        </div>
      </div>

      <div className="mb-4 flex gap-2">
        <button
          type="button"
          onClick={() => setTab('exportar')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${
            tab === 'exportar'
              ? 'bg-primary-700 text-white shadow-sm'
              : 'border border-gray-200 bg-white text-brand-slate hover:bg-gray-50'
          }`}
        >
          <Table2 className="h-4 w-4" />
          Exportar datos
        </button>
        <button
          type="button"
          onClick={() => setTab('cruce')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${
            tab === 'cruce'
              ? 'bg-primary-700 text-white shadow-sm'
              : 'border border-gray-200 bg-white text-brand-slate hover:bg-gray-50'
          }`}
        >
          <GitCompare className="h-4 w-4" />
          Cruce comparativo
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <aside className="lg:sticky lg:top-4 lg:self-start">
          <div className="card p-3">
            <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-primary-700">
              <Filter className="h-3.5 w-3.5" />
              Filtros de fecha
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">
                  Desde
                </label>
                <input
                  type="date"
                  value={fechaDesde}
                  onChange={(e) => setFechaDesde(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-xs text-brand-ink"
                />
              </div>
              <div>
                <label className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">
                  Hasta
                </label>
                <input
                  type="date"
                  value={fechaHasta}
                  onChange={(e) => setFechaHasta(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-xs text-brand-ink"
                />
              </div>
            </div>

            {tab === 'exportar' && (
              <div className="mt-4 border-t border-gray-100 pt-3">
                <p className="mb-2 text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-brand-slate">
                  Tablas a exportar
                </p>
                <div className="space-y-1.5">
                  {(fuentesQuery.data ?? []).map((fuente) => (
                    <label
                      key={fuente.id}
                      className="flex cursor-pointer items-start gap-2 rounded-lg px-1 py-1 hover:bg-primary-50/50"
                    >
                      <input
                        type="checkbox"
                        checked={selectedFuentes.includes(fuente.id)}
                        onChange={() => toggleFuente(fuente.id)}
                        className="mt-0.5"
                      />
                      <span className="text-xs text-brand-ink">{fuente.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>

        <main className="space-y-4">
          {tab === 'exportar' && (
            <>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={exporting || !selectedFuentes.length}
                  onClick={handleExportAll}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary-700 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-800 disabled:opacity-50"
                >
                  {exporting ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  Descargar todo en Excel
                </button>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={useSistemaExportAsBaseline}
                  className="inline-flex items-center gap-2 rounded-xl border border-primary-200 bg-white px-4 py-2 text-sm font-semibold text-primary-700 hover:bg-primary-50 disabled:opacity-50"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Usar exportación como archivo Sistema
                </button>
              </div>

              <div className="card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-3">
                  <div>
                    <h3 className="text-sm font-semibold text-brand-ink">Vista previa</h3>
                    <p className="text-xs text-gray-500">
                      {previewQuery.isLoading
                        ? 'Cargando…'
                        : `${(previewQuery.data?.total ?? 0).toLocaleString('es-CO')} fila(s)`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={previewFuente}
                      onChange={(e) => setPreviewFuente(e.target.value)}
                      className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs"
                    >
                      {(fuentesQuery.data ?? []).map((fuente) => (
                        <option key={fuente.id} value={fuente.id}>
                          {fuente.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleExportPreview}
                      disabled={!previewQuery.data?.rows?.length}
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs font-medium hover:bg-gray-50 disabled:opacity-40"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Excel
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b bg-gray-50">
                      <tr>
                        {previewColumns.map((col) => (
                          <th key={col} className="px-3 py-2.5 text-left font-medium text-gray-700">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {previewQuery.isLoading ? (
                        <tr>
                          <td
                            colSpan={Math.max(previewColumns.length, 1)}
                            className="px-4 py-10 text-center text-gray-500"
                          >
                            Cargando…
                          </td>
                        </tr>
                      ) : (previewQuery.data?.rows ?? []).length === 0 ? (
                        <tr>
                          <td
                            colSpan={Math.max(previewColumns.length, 1)}
                            className="px-4 py-10 text-center text-gray-500"
                          >
                            Sin datos para el rango seleccionado
                          </td>
                        </tr>
                      ) : (
                        (previewQuery.data?.rows ?? []).slice(0, 100).map((row, idx) => (
                          <tr key={idx} className="hover:bg-primary-50/40">
                            {previewColumns.map((col) => (
                              <td key={col} className="px-3 py-2 text-brand-slate">
                                {String(row[col] ?? '—')}
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                {(previewQuery.data?.total ?? 0) > 100 && (
                  <p className="border-t border-gray-100 px-4 py-2 text-xs text-brand-slate">
                    Mostrando 100 de {previewQuery.data?.total} filas. Descarga el Excel para el
                    archivo completo.
                  </p>
                )}
              </div>
            </>
          )}

          {tab === 'cruce' && (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="card p-4">
                  <h3 className="text-sm font-semibold text-brand-ink">Archivo de control</h3>
                  <p className="mt-1 text-xs text-brand-slate">
                    Lo que tenías pendiente o la base anterior a comparar.
                  </p>
                  <input
                    ref={controlInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) void loadExcelFile(file, 'control')
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => controlInputRef.current?.click()}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-primary-300 bg-primary-50/40 px-4 py-6 text-sm font-medium text-primary-700 hover:bg-primary-50"
                  >
                    <Upload className="h-4 w-4" />
                    {controlName || 'Subir Excel de control'}
                  </button>
                  {controlRows.length > 0 && (
                    <p className="mt-2 text-xs text-brand-slate">{controlRows.length} fila(s)</p>
                  )}
                </div>

                <div className="card p-4">
                  <h3 className="text-sm font-semibold text-brand-ink">Archivo del sistema</h3>
                  <p className="mt-1 text-xs text-brand-slate">
                    Información actual del sistema (puedes exportarla desde la pestaña anterior).
                  </p>
                  <input
                    ref={sistemaInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) void loadExcelFile(file, 'sistema')
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => sistemaInputRef.current?.click()}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-primary-300 bg-primary-50/40 px-4 py-6 text-sm font-medium text-primary-700 hover:bg-primary-50"
                  >
                    <Upload className="h-4 w-4" />
                    {sistemaName || 'Subir Excel del sistema'}
                  </button>
                  {sistemaRows.length > 0 && (
                    <p className="mt-2 text-xs text-brand-slate">{sistemaRows.length} fila(s)</p>
                  )}
                </div>
              </div>

              <div className="card p-4">
                <h3 className="text-sm font-semibold text-brand-ink">Columnas para cruzar</h3>
                <p className="mt-1 text-xs text-brand-slate">
                  Selecciona las columnas que identifican un mismo registro (ej. trafo + usuario).
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {['trafo', 'usuario', 'numeroRevision', 'clienteId', 'potencia', 'numeroMacro'].map(
                    (col) => (
                      <label
                        key={col}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                          keyColumns.includes(col)
                            ? 'border-primary-600 bg-primary-700 text-white'
                            : 'border-gray-200 bg-white text-brand-slate'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={keyColumns.includes(col)}
                          onChange={() =>
                            setKeyColumns((prev) =>
                              prev.includes(col)
                                ? prev.filter((c) => c !== col)
                                : [...prev, col],
                            )
                          }
                        />
                        {col}
                      </label>
                    ),
                  )}
                </div>
                <button
                  type="button"
                  disabled={!controlRows.length || !sistemaRows.length || !keyColumns.length}
                  onClick={runCompare}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary-700 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-800 disabled:opacity-50"
                >
                  <GitCompare className="h-4 w-4" />
                  Ejecutar cruce
                </button>
              </div>

              {compareResult && (
                <>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
                      <div className="flex items-center gap-2 text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />
                        <p className="text-[0.65rem] font-semibold uppercase">Atendidos</p>
                      </div>
                      <p className="mt-2 text-2xl font-bold text-emerald-900">
                        {compareResult.stats.atendidos}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3">
                      <div className="flex items-center gap-2 text-amber-700">
                        <Clock className="h-4 w-4" />
                        <p className="text-[0.65rem] font-semibold uppercase">Pendientes control</p>
                      </div>
                      <p className="mt-2 text-2xl font-bold text-amber-900">
                        {compareResult.stats.pendientesControl}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-blue-200 bg-blue-50 p-3">
                      <div className="flex items-center gap-2 text-blue-700">
                        <FileSpreadsheet className="h-4 w-4" />
                        <p className="text-[0.65rem] font-semibold uppercase">Nuevos sistema</p>
                      </div>
                      <p className="mt-2 text-2xl font-bold text-blue-900">
                        {compareResult.stats.nuevosSistema}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-gray-200 bg-white p-3">
                      <div className="flex items-center gap-2 text-brand-slate">
                        <AlertTriangle className="h-4 w-4" />
                        <p className="text-[0.65rem] font-semibold uppercase">Coincidencias</p>
                      </div>
                      <p className="mt-2 text-2xl font-bold text-brand-ink">
                        {compareResult.stats.coincidencias}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ['atendidos', 'Atendidos'],
                        ['pendientes', 'Pendientes'],
                        ['nuevos', 'Nuevos'],
                        ['ambos', 'En ambos'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setCompareTab(id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          compareTab === id
                            ? 'bg-primary-700 text-white'
                            : 'border border-gray-200 bg-white text-brand-slate'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={downloadCompare}
                      className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-gray-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Descargar resultado
                    </button>
                  </div>

                  <div className="card overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="border-b bg-gray-50">
                          <tr>
                            {compareColumns.map((col) => (
                              <th key={col} className="px-3 py-2.5 text-left font-medium text-gray-700">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {compareRows.length === 0 ? (
                            <tr>
                              <td
                                colSpan={Math.max(compareColumns.length, 1)}
                                className="px-4 py-10 text-center text-gray-500"
                              >
                                Sin filas en esta categoría
                              </td>
                            </tr>
                          ) : (
                            compareRows.slice(0, 200).map((row, idx) => (
                              <tr key={idx} className="hover:bg-primary-50/40">
                                {compareColumns.map((col) => (
                                  <td key={col} className="px-3 py-2 text-brand-slate">
                                    {String(row[col] ?? '—')}
                                  </td>
                                ))}
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  )
}
