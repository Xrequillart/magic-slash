import { Banner } from '@ds/desktop'
import { RotateCcw } from '@ds/desktop/icons'
import { useT } from '../../i18n'

/** A read that failed, with the reason the database gave. Never drawn as an empty list. */
export function LoadError({ reason, onRetry, busy }: { reason: string; onRetry: () => void; busy: boolean }) {
  const t = useT()
  return (
    <Banner
      variant="danger"
      hint={reason}
      actions={[{ label: t('common.retry'), icon: RotateCcw, onClick: onRetry, busy }]}
    >
      {t('backoffice.loadFailed')}
    </Banner>
  )
}
