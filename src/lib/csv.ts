// DAR-UI-188. An insight file as the CSV the backend sends (moqui-jexl ScriptResult.toCsv), byte for byte, so the
// download after a play is the file a schedule would deliver: a UTF-8 byte order mark, RFC 4180 quoting, CRLF after
// every line, and a leading ' on any text cell a spreadsheet could read as a formula.

const BOM = '\uFEFF'
/** = + - @ | and their fullwidth forms. */
const FORMULA_LEADS = '=+-@|＝＋－＠｜'
/** Whitespace, control and format characters a spreadsheet may skip before reading a formula sign. */
const INVISIBLE_LEAD = /^[\p{Z}\p{Cc}\p{Cf}\s]+/u

/** A cell as text. NOTE: an object or array is JSON here; Groovy's toString differs, the one place the two can. */
export function cellText(value: unknown): string {
  if (value == null) return ''
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

function csvCell(value: unknown): string {
  if (value == null) return ''
  let text = cellText(value)
  // NOTE: a number is never a formula, and -5 must stay a number
  if (typeof value !== 'number') {
    const lead = text.replace(INVISIBLE_LEAD, '')
    if (lead !== '' && FORMULA_LEADS.includes(lead.charAt(0))) text = `'${text}`
  }
  if (/[,"\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`
  return text
}

function csvLine(cells: readonly unknown[]): string {
  return `${cells.map(csvCell).join(',')}\r\n`
}

export function toCsv(columns: readonly unknown[], rows: readonly (readonly unknown[])[]): string {
  return BOM + csvLine(columns) + rows.map(csvLine).join('')
}
