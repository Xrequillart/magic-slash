/**
 * THE PICTURES A PROMPT WAS SENT WITH. Claude Code takes an attachment as a path typed after
 * the text, a path with a space in double quotes, so that is all the transcript keeps. The
 * pictures at the end of a prompt are read back out of it, for the chat to draw.
 *
 * ONLY AT THE END and only what has a picture: a path in the middle of a sentence is part of
 * what was said, and so is a source file, which stays written where it was.
 */

const PICTURE = /\.(png|jpe?g|gif|webp|heic|avif|bmp|tiff?|svg|pdf|mp4|mov|m4v)$/i

/** The last word of a prompt when it is an absolute path: quoted, or with its spaces escaped. */
const LAST_PATH = /(?:^|\s)(?:"(\/[^"\n]+)"|(\/(?:\\.|[^\s"\\])+))\s*$/

export interface PromptParts {
  text: string
  /** The pictures' paths, in the order they were attached. */
  pictures: string[]
}

export function splitPromptPictures(prompt: string): PromptParts {
  const pictures: string[] = []
  // The other files of the same run, which go back after the text as they were written.
  const kept: string[] = []
  let text = prompt
  for (let match = LAST_PATH.exec(text); match; match = LAST_PATH.exec(text)) {
    const path = match[1] ?? match[2].replace(/\\(.)/g, '$1')
    if (PICTURE.test(path)) pictures.unshift(path)
    else kept.unshift(match[0].trim())
    text = text.slice(0, match.index)
  }
  if (pictures.length === 0) return { text: prompt, pictures }
  return { text: [text.trimEnd(), ...kept].filter(Boolean).join(' '), pictures }
}

/** A path's last part. */
export function fileNameOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}
