/**
 * A REVIEW COMMENT'S BODY, MADE READABLE AS MARKDOWN.
 *
 * GitHub bodies are markdown with HTML mixed in, and review bots lean on the HTML: Greptile
 * closes every note with a "Fix in Claude Code" badge, a `<picture>` inside a link whose
 * address is the whole note again, URL-encoded, and opens it with a severity badge (`P1`) as
 * an `<img>`. `ChatMarkdown` renders HTML as the text it is, so the card showed a wall of
 * tags and percent signs.
 *
 * TURNED INTO MARKDOWN, NEVER RENDERED AS HTML: the body is someone else's text, and
 * translating the few tags that carry meaning keeps the card free of raw markup without
 * handing it a sanitiser. What has no markdown form is unwrapped (its text kept) or, for
 * pictures and comments, dropped. Code, fenced or inline, is left exactly as written.
 */

/** Badges that only send the note to another tool: the card has its own Fix button. */
const TOOL_BADGE = /^(fix|open|view|ask|edit)\b.*\b(in|with|on)\b/i

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  '#39': "'",
}

function decode(text: string): string {
  return text.replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, name: string) => ENTITIES[name])
}

function attr(tag: string, name: string): string | undefined {
  const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
  return match ? match[2] ?? match[3] ?? match[4] : undefined
}

/** A picture as words: its alt text, or nothing. */
function imageText(html: string): string {
  const img = html.match(/<img\b[^>]*>/i)
  return img ? decode(attr(img[0], 'alt') ?? '').trim() : ''
}

/** Prose outside code: the HTML in it translated or dropped. */
function convertProse(text: string): string {
  let out = text
    // Comments, bots' metadata included (`<!-- greptile-auto-approve {...} -->`).
    .replace(/<!--[\s\S]*?(-->|$)/g, '')
    // A link around a picture is a badge: a tool's ("Fix in Claude Code") goes, a label's
    // ("P1") stays as a code span, which the card draws as a small tag.
    .replace(/<a\b[^>]*>\s*((?:<picture\b[\s\S]*?<\/picture>|<img\b[^>]*>)\s*)<\/a>/gi, (_, inner: string) => {
      const alt = imageText(inner)
      return !alt || TOOL_BADGE.test(alt) ? '' : `\`${alt}\``
    })
    .replace(/<picture\b[\s\S]*?<\/picture>/gi, (pic: string) => imageText(pic))
    .replace(/<img\b[^>]*>/gi, (img: string) => imageText(img))
    // Links with words keep them, as a markdown link when there is somewhere to go.
    .replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_, attrs: string, inner: string) => {
      const href = attr(`<a ${attrs}>`, 'href')
      const label = inner.replace(/<[^>]+>/g, '').trim()
      if (!label) return ''
      return href && /^https?:/i.test(href) ? `[${label}](${href})` : label
    })
    .replace(/<summary\b[^>]*>([\s\S]*?)<\/summary>/gi, '\n**$1**\n')
    .replace(/<\/?details\b[^>]*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '  \n')
    .replace(/<hr\s*\/?>/gi, '\n\n---\n\n')
    .replace(/<(b|strong)\b[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(i|em)\b[^>]*>([\s\S]*?)<\/\1>/gi, '_$2_')
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_, code: string) => `\`${decode(code)}\``)
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<\/(p|div|ul|ol|li|h[1-6]|blockquote|table|tr)>/gi, '\n')
  // Whatever tag is left has no markdown form: unwrap it and keep its words.
  out = out.replace(/<\/?[a-zA-Z][^>]*>/g, '')
  return decode(out)
}

/** Splits around inline code spans so their contents are never touched. */
function convertOutsideInlineCode(line: string): string {
  return line
    .split(/(`+[^`]*`+)/)
    .map((part, index) => (index % 2 === 1 ? part : convertProse(part)))
    .join('')
}

export function reviewBodyToMarkdown(body: string): string {
  if (!/[<&]/.test(body)) return body
  // Fenced blocks are kept verbatim: HTML in a code sample is the code.
  const parts = body.split(/(^```[\s\S]*?^```[^\n]*$)/m)
  const converted = parts
    .map((part, index) => (index % 2 === 1 ? part : convertOutsideInlineCode(part)))
    .join('')
  // The badges and comments leave blank lines and trailing spaces behind.
  return converted
    .replace(/[ \t]+$/gm, (spaces) => (spaces === '  ' ? spaces : ''))
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
