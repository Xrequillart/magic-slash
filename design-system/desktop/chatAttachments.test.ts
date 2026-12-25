import { describe, expect, it } from 'vitest'
import { fileNameOf, splitPromptPictures } from './chatAttachments'

describe('splitPromptPictures', () => {
  it('takes a quoted path and a bare one off the end, in order', () => {
    expect(splitPromptPictures('Regarde ! "/Users/x/Capture d’écran à 15.03.png" /Users/x/IMG_1.PNG'))
      .toEqual({ text: 'Regarde !', pictures: ['/Users/x/Capture d’écran à 15.03.png', '/Users/x/IMG_1.PNG'] })
  })

  it('keeps the lines of the text', () => {
    expect(splitPromptPictures('1. un\n2. deux /a/b.png')).toEqual({ text: '1. un\n2. deux', pictures: ['/a/b.png'] })
  })

  it('takes a prompt that is only a picture', () => {
    expect(splitPromptPictures('/a/b.png')).toEqual({ text: '', pictures: ['/a/b.png'] })
  })

  it('reads escaped spaces', () => {
    expect(splitPromptPictures('vois /a/mon\\ image.jpg').pictures).toEqual(['/a/mon image.jpg'])
  })

  it('leaves the other files written, and the pictures before them drawn', () => {
    expect(splitPromptPictures('lis /a/b.png "/a/mes notes.md"')).toEqual({ text: 'lis "/a/mes notes.md"', pictures: ['/a/b.png'] })
    expect(splitPromptPictures('/magic-commit /a/b.png')).toEqual({ text: '/magic-commit', pictures: ['/a/b.png'] })
  })

  it('changes nothing in a prompt without one at its end', () => {
    for (const text of ['corrige /src/app.ts ', 'mets /a/b.png dans la page', 'voir https://x.io/a.png', 'a/b.png', '/magic-commit'])
      expect(splitPromptPictures(text)).toEqual({ text, pictures: [] })
  })
})

it('fileNameOf', () => expect(fileNameOf('/a/b c.png')).toBe('b c.png'))
