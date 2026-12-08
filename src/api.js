// Klien API pelayan TawaiEvent.
async function req(url, opts = {}) {
  const res = await fetch(url, opts)
  let body = null
  try {
    body = await res.json()
  } catch {
    /* bukan JSON */
  }
  if (!res.ok) throw new Error(body?.error || `Ralat ${res.status}`)
  return body
}

const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export const api = {
  library: () => req('/api/library').then((r) => r.items),
  upload: (file, fields, onProgress) =>
    new Promise((resolve, reject) => {
      const fd = new FormData()
      for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== null) fd.append(k, String(v))
      fd.append('file', file)
      const xhr = new XMLHttpRequest()
      xhr.open('POST', '/api/library/upload')
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total)
      xhr.onload = () => {
        let body = null
        try {
          body = JSON.parse(xhr.responseText)
        } catch {
          /* abaikan */
        }
        if (xhr.status >= 200 && xhr.status < 300) resolve(body.item)
        else reject(new Error(body?.error || `Ralat ${xhr.status}`))
      }
      xhr.onerror = () => reject(new Error('Tidak dapat menghubungi pelayan'))
      xhr.send(fd)
    }),
  updateItem: (id, patch) => req(`/api/library/${encodeURIComponent(id)}`, json('PATCH', patch)).then((r) => r.item),
  deleteItem: (id) => req(`/api/library/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  codexStatus: () => req('/api/codex/status'),
  generate: (payload, images = []) => {
    if (!images.length) return req('/api/codex/generate', json('POST', payload)).then((r) => r.job)
    const fd = new FormData()
    for (const [k, v] of Object.entries(payload)) fd.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''))
    images.forEach((b, i) => fd.append('images', b, `rujukan-${i + 1}.jpg`))
    return req('/api/codex/generate', { method: 'POST', body: fd }).then((r) => r.job)
  },
  job: (id) => req(`/api/codex/jobs/${encodeURIComponent(id)}`).then((r) => r.job),
  cancelJob: (id) => req(`/api/codex/jobs/${encodeURIComponent(id)}/cancel`, { method: 'POST' })
}

import { useStore } from './store.js'

export async function refreshLibrary() {
  const { setLibrary } = useStore.getState()
  try {
    setLibrary(await api.library(), 'ready')
  } catch {
    setLibrary(useStore.getState().library, 'offline')
  }
}
