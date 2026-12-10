import { describe, expect, it } from 'vitest'
import { cellText, toCsv } from '../csv'

const BOM = '﻿'

/** One cell's CSV text: a one-column file with that cell as its only row, BOM, header and CRLFs stripped. */
function cell(value: unknown): string {
  const text = toCsv(['c'], [[value]])
  return text.slice(`${BOM}c\r\n`.length, -2)
}

// DAR-UI-188: the download after a play must be byte for byte the file moqui-jexl's ScriptResult.toCsv sends.
describe('toCsv', () => {
  it('opens with a UTF-8 byte order mark and ends every line, the last and the header included, with CRLF', () => {
    expect(toCsv(['a', 'b'], [['1', '2'], ['3', '4']])).toBe(`${BOM}a,b\r\n1,2\r\n3,4\r\n`)
  })

  it('a file with no rows is the BOM and its header line', () => {
    expect(toCsv(['a', 'b'], [])).toBe(`${BOM}a,b\r\n`)
  })

  it('a file with no columns and no rows is the BOM and one empty line', () => {
    expect(toCsv([], [])).toBe(`${BOM}\r\n`)
  })

  it('writes a row as it came, even when its length differs from the header', () => {
    expect(toCsv(['a', 'b'], [['1'], ['1', '2', '3']])).toBe(`${BOM}a,b\r\n1\r\n1,2,3\r\n`)
  })

  it('leaves a plain cell bare', () => {
    expect(cell('SKU-1')).toBe('SKU-1')
    expect(cell('two words')).toBe('two words')
  })

  it('quotes a cell holding a comma, a quote, a newline or a carriage return, doubling inner quotes', () => {
    expect(cell('a,b')).toBe('"a,b"')
    expect(cell('say "hi"')).toBe('"say ""hi"""')
    expect(cell('"')).toBe('""""')
    expect(cell('line1\nline2')).toBe('"line1\nline2"')
    expect(cell('line1\rline2')).toBe('"line1\rline2"')
    expect(cell('a\r\nb')).toBe('"a\r\nb"')
  })

  it('does not quote a tab or a semicolon', () => {
    expect(cell('a\tb')).toBe('a\tb')
    expect(cell('a;b')).toBe('a;b')
  })

  it.each(['=', '+', '-', '@', '|', '＝', '＋', '－', '＠', '｜'])(
    'puts a quote mark before a text cell that leads with %s',
    (lead) => {
      expect(cell(`${lead}1+1`)).toBe(`'${lead}1+1`)
    },
  )

  it('looks past leading whitespace, control and format characters for the formula sign, and keeps them', () => {
    expect(cell(' =1+1')).toBe("' =1+1")
    expect(cell('\t=1+1')).toBe("'\t=1+1")
    expect(cell(' =1+1')).toBe("' =1+1")
    expect(cell('​=1+1')).toBe("'​=1+1")
    expect(cell('﻿=1+1')).toBe("'﻿=1+1")
    expect(cell('\u0000-1')).toBe("'\u0000-1")
    expect(cell('　@me')).toBe("'　@me")
  })

  it('quotes a guarded cell after the quote mark is added', () => {
    expect(cell('=A1,B1')).toBe(`"'=A1,B1"`)
    expect(cell('\n=1')).toBe(`"'\n=1"`)
  })

  it('leaves a formula sign that is not first alone', () => {
    expect(cell('a=b')).toBe('a=b')
    expect(cell('x-1')).toBe('x-1')
    expect(cell("'=1")).toBe("'=1")
  })

  it('a whitespace-only cell has no lead and stays as it is', () => {
    expect(cell('   ')).toBe('   ')
    expect(cell('')).toBe('')
  })

  it('a number is never a formula: -5 stays -5, but the text -5 is guarded', () => {
    expect(cell(-5)).toBe('-5')
    expect(cell(-0.25)).toBe('-0.25')
    expect(cell('-5')).toBe("'-5")
    expect(cell('+5')).toBe("'+5")
    expect(cell(0)).toBe('0')
  })

  it('writes null and undefined as empty, and false and 0 as themselves', () => {
    expect(toCsv(['a', 'b', 'c', 'd'], [[null, undefined, false, 0]])).toBe(`${BOM}a,b,c,d\r\n,,false,0\r\n`)
  })

  it('writes an object or array as JSON, quoted for its commas and quotes', () => {
    expect(cell({ a: 1 })).toBe('"{""a"":1}"')
    expect(cell([1, 2])).toBe('"[1,2]"')
    expect(cell(['=x'])).toBe('"[""=x""]"')
  })

  it('guards the header the same way', () => {
    expect(toCsv(['=sku', 'a,b'], [])).toBe(`${BOM}'=sku,"a,b"\r\n`)
  })
})

describe('cellText', () => {
  it('is empty for null and undefined, JSON for objects, String for the rest', () => {
    expect(cellText(null)).toBe('')
    expect(cellText(undefined)).toBe('')
    expect(cellText({ a: [1] })).toBe('{"a":[1]}')
    expect(cellText(true)).toBe('true')
    expect(cellText(-5)).toBe('-5')
  })
})
