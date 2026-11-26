import type * as T from '../types'

export const API_BASE: string = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000/api'

async function req<R>(path: string, init?: RequestInit): Promise<R> {
  let res: Response
  try { res = await fetch(API_BASE + path, init) }
  catch { throw new Error('Cannot reach the backend. Make sure it is running at ' + API_BASE) }
  if (!res.ok) {
    let msg = `Request failed (${res.status})`
    try {
      const j = await res.json()
      if (typeof j.detail === 'string') msg = j.detail
      else if (Array.isArray(j.detail)) msg = j.detail.map((d: { loc: string[]; msg: string }) => `${d.loc.slice(1).join('.')}: ${d.msg}`).join('; ')
    } catch { /* ignore */ }
    throw new Error(msg)
  }
  return res.status === 204 ? (undefined as R) : res.json()
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export const api = {
  health: () => req<{ status: string }>('/health'),
  dashboard: () => req<T.Dashboard>('/dashboard/summary'),
  processes: () => req<T.ProcessRow[]>('/processes'),
  addProcess: (p: T.ProcessIn) => req<T.ProcessRow>('/processes', json('POST', p)),
  updateProcess: (id: number, p: T.ProcessIn) => req<T.ProcessRow>(`/processes/${id}`, json('PUT', p)),
  deleteProcess: (id: number) => req<void>(`/processes/${id}`, { method: 'DELETE' }),
  clearProcesses: () => req<void>('/processes', { method: 'DELETE' }),
  loadSample: () => req<T.ProcessRow[]>('/processes/load-sample', { method: 'POST' }),
  importCsv: (file: File, replace: boolean) => { const f = new FormData(); f.append('file', file); return req<T.ProcessRow[]>(`/processes/import-csv?replace=${replace}`, { method: 'POST', body: f }) },
  run: (algorithm: T.Algo, dataset: 'current' | 'sample', name: string) => req<T.RunSummary>('/simulations/run', json('POST', { algorithm, dataset, name: name || null })),
  runs: () => req<T.RunSummary[]>('/simulations'),
  run_detail: (id: number) => req<T.RunDetail>(`/simulations/${id}`),
  deleteRun: (id: number) => req<void>(`/simulations/${id}`, { method: 'DELETE' }),
  results: (id: number, algorithm?: T.Algo) => req<T.ResultsResp>(`/simulations/${id}/results${algorithm ? `?algorithm=${algorithm}` : ''}`),
  comparison: (id: number) => req<T.CompareResp>(`/simulations/${id}/comparison`),
  fuzzyConfig: () => req<T.FuzzyConfig>('/fuzzy/config'),
  infer: (waiting: number, importance: number) => req<T.InferResp>('/fuzzy/infer', json('POST', { waiting, importance })),
  url: (path: string) => API_BASE + path,
}
