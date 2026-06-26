import * as XLSX from 'xlsx'

export type ExcelRow = Record<string, unknown>

export type ExcelSheet = {
  name: string
  rows: ExcelRow[]
}

export type CompareResult = {
  soloControl: ExcelRow[]
  soloSistema: ExcelRow[]
  enAmbos: Array<{ control: ExcelRow; sistema: ExcelRow; atendido: boolean }>
  atendidos: Array<{ control: ExcelRow; sistema: ExcelRow }>
  stats: {
    totalControl: number
    totalSistema: number
    coincidencias: number
    pendientesControl: number
    nuevosSistema: number
    atendidos: number
  }
}

const PENDING_TOKENS = [
  'ACTUALIZAR',
  'DESACTUALIZADO',
  'DESACTUALIZADOS',
  'PENDIENTE',
  'ASOCIAR',
  'ADICIONAR',
  'DESASOCIAR',
  'POR LEGALIZAR',
  'NO LEGALIZADO',
]

const DONE_TOKENS = ['OK', 'ACTUALIZADO', 'ACTUALIZADOS', 'LEGALIZADO', 'LEGALIZADOS']

function normalizeKeyPart(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
}

export function buildRowKey(row: ExcelRow, columns: string[]): string {
  return columns.map((col) => normalizeKeyPart(row[col])).join('|')
}

function rowStates(row: ExcelRow): string[] {
  const fields = [
    'estado',
    'estadoSac',
    'estadoFinal',
    'criterio',
    'estadoLabel',
    'estadoRevision',
    'notificacion',
  ]
  return fields
    .map((f) => normalizeKeyPart(row[f]))
    .filter(Boolean)
}

function isPendingRow(row: ExcelRow): boolean {
  const states = rowStates(row)
  return states.some((s) => PENDING_TOKENS.some((token) => s.includes(token)))
}

function isDoneRow(row: ExcelRow): boolean {
  const states = rowStates(row)
  return states.some((s) => DONE_TOKENS.some((token) => s === token || s.includes(token)))
}

export function readExcelFile(file: File): Promise<ExcelSheet[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (event) => {
      try {
        const data = new Uint8Array(event.target?.result as ArrayBuffer)
        const workbook = XLSX.read(data, { type: 'array', cellDates: true })
        const sheets = workbook.SheetNames.map((name) => {
          const sheet = workbook.Sheets[name]
          const rows = XLSX.utils.sheet_to_json<ExcelRow>(sheet, { defval: '' })
          return { name, rows }
        })
        resolve(sheets)
      } catch (error) {
        reject(error)
      }
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(file)
  })
}

export function rowsToSheet(rows: ExcelRow[], sheetName: string): XLSX.WorkSheet {
  return XLSX.utils.json_to_sheet(rows)
}

export function downloadWorkbook(
  sheets: Array<{ name: string; rows: ExcelRow[] }>,
  filename: string,
) {
  const workbook = XLSX.utils.book_new()
  for (const sheet of sheets) {
    const safeName = sheet.name.slice(0, 31) || 'Hoja'
    XLSX.utils.book_append_sheet(workbook, rowsToSheet(sheet.rows, safeName), safeName)
  }
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`)
}

export function compareExcelData(
  controlRows: ExcelRow[],
  sistemaRows: ExcelRow[],
  keyColumns: string[],
): CompareResult {
  const controlMap = new Map<string, ExcelRow>()
  const sistemaMap = new Map<string, ExcelRow>()

  for (const row of controlRows) {
    const key = buildRowKey(row, keyColumns)
    if (key.replace(/\|/g, '')) controlMap.set(key, row)
  }

  for (const row of sistemaRows) {
    const key = buildRowKey(row, keyColumns)
    if (key.replace(/\|/g, '')) sistemaMap.set(key, row)
  }

  const soloControl: ExcelRow[] = []
  const enAmbos: CompareResult['enAmbos'] = []
  const atendidos: CompareResult['atendidos'] = []

  for (const [key, controlRow] of controlMap) {
    const sistemaRow = sistemaMap.get(key)
    if (!sistemaRow) {
      soloControl.push(controlRow)
      continue
    }

    const atendido = isPendingRow(controlRow) && isDoneRow(sistemaRow)
    enAmbos.push({ control: controlRow, sistema: sistemaRow, atendido })
    if (atendido) atendidos.push({ control: controlRow, sistema: sistemaRow })
  }

  const soloSistema: ExcelRow[] = []
  for (const [key, sistemaRow] of sistemaMap) {
    if (!controlMap.has(key)) soloSistema.push(sistemaRow)
  }

  return {
    soloControl,
    soloSistema,
    enAmbos,
    atendidos,
    stats: {
      totalControl: controlRows.length,
      totalSistema: sistemaRows.length,
      coincidencias: enAmbos.length,
      pendientesControl: soloControl.length,
      nuevosSistema: soloSistema.length,
      atendidos: atendidos.length,
    },
  }
}

export function guessKeyColumns(rows: ExcelRow[]): string[] {
  const candidates = ['trafo', 'TRAFO', 'usuario', 'Usuario', 'numeroRevision', 'clienteId']
  const available = candidates.filter((col) => rows.some((row) => row[col] !== undefined && row[col] !== ''))
  if (available.length) return available.slice(0, 2)
  const firstRow = rows[0]
  if (!firstRow) return []
  return Object.keys(firstRow).slice(0, 2)
}

export function formatRowsForPreview(rows: ExcelRow[], limit = 100): ExcelRow[] {
  return rows.slice(0, limit)
}
