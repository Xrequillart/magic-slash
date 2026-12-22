import { Avatar } from './Avatar'
import { Text } from './Text'

/**
 * A PERSON IN A FIELD: their initial on a plate, then their name.
 *
 * AN INITIAL AND NEVER A PHOTO. The people here come from a tracker, whose avatar urls
 * the app's CSP blocks (`img-src 'self' data:`), so a face could only ever be a broken
 * image. An account of this app has a portrait: that is `Avatar` itself.
 */

export interface PersonLineProps {
  /** Printed exactly as given. A login arrives with its `@`; the initial skips it. */
  name: string
  /** Margins. */
  className?: string
}

export function PersonLine({ name, className = '' }: PersonLineProps) {
  return (
    <span className={`flex items-center gap-2 min-w-0 ${className}`.trim()}>
      <Avatar src={null} alt="" size="md" fallback="initials" name={name.replace(/^@/, '')} nativeTitle={false} />
      <Text size="sm" className="min-w-0 break-words">
        {name}
      </Text>
    </span>
  )
}
