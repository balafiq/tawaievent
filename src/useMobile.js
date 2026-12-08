import { useEffect, useState } from 'react'

const QUERY = '(max-width: 800px)'

/** true bila skrin kecil (telefon / tablet menegak). */
export function useMobile() {
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(QUERY).matches)
  useEffect(() => {
    const mq = window.matchMedia(QUERY)
    const on = () => setM(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return m
}

export const isMobileNow = () => typeof window !== 'undefined' && window.matchMedia(QUERY).matches
