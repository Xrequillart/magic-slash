import { describe, expect, it } from 'vitest'
import { fileKind } from './fileKind'

describe('fileKind', () => {
  it('tags a code file with its extension, in its language colour', () => {
    expect(fileKind('desktop/src/types.ts')).toEqual({ label: 'TS', color: '#3178c6' })
    expect(fileKind('Button.tsx').label).toBe('TSX')
    expect(fileKind('ios/App.swift').label).toBe('SWFT')
  })

  it('names a document by its kind, whatever its extension', () => {
    expect(fileKind('notes.docx').label).toBe('DOC')
    expect(fileKind('photo.jpeg').label).toBe('JPG')
  })

  it('falls back to the extension on grey, or FILE without one', () => {
    expect(fileKind('build.gradle')).toEqual({ label: 'GRAD', color: '#94a3b8' })
    expect(fileKind('Dockerfile').label).toBe('FILE')
    expect(fileKind('.gitignore').label).toBe('FILE')
  })
})
