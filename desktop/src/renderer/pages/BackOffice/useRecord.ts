import { useCallback, useEffect, useRef, useState } from 'react'
import { reason } from './format'

/**
 * One record, read on opening and again after a write. An answer that comes back after a
 * later question was asked is dropped, so two quick writes cannot leave the older state on
 * screen.
 */
export function useRecord<T>(read: () => Promise<T>) {
  const [record, setRecord] = useState<T>()
  const [error, setError] = useState<string | null>(null)
  const [reading, setReading] = useState(true)
  const asked = useRef(0)

  const reload = useCallback(async () => {
    const mine = ++asked.current
    setReading(true)
    try {
      const next = await read()
      if (mine !== asked.current) return
      setRecord(next)
      setError(null)
    } catch (cause) {
      if (mine === asked.current) setError(reason(cause))
    } finally {
      if (mine === asked.current) setReading(false)
    }
  }, [read])

  useEffect(() => {
    void reload()
    return () => { asked.current++ }
  }, [reload])

  return { record, error, reading, reload }
}
