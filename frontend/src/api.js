const base = '/api/v1'

export async function api(path, { token, method = 'GET', body, signal } = {}) {
  const response = await fetch(base + path, {
    method,
    signal,
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.status === 204) return null
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const error = new Error(typeof data?.detail === 'string' ? data.detail : 'Check your information and try again.')
    error.status = response.status
    throw error
  }
  if (!data) throw new Error('The server returned an unexpected response.')
  return data
}

export function localDate() {
  const now = new Date()
  const parts = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
  return parts.map((part) => String(part).padStart(2, '0')).join('-')
}

export function formatDate(value) {
  return value ? new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {
    day: 'numeric', month: 'long', year: 'numeric',
  }) : ''
}
