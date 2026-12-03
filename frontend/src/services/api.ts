import type * as T from '../types'
import { localFuzzyApi } from './localFuzzyBackend'

export const API_BASE: string = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000/api'

async function req<R>(path: string, init?: RequestInit, fallback?: () => Promise<R>): Promise<R> {
  let res: Response
  try {
    res = await fetch(API_BASE + path, init)
  } catch {
    if (fallback) return fallback()
    throw new Error('Cannot reach the backend. Make sure it is running at ' + API_BASE)
  }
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
  health: () => req<{ status: string }>('/health', undefined, () => localFuzzyApi.health()),
  dashboard: () => req<T.Dashboard>('/dashboard/summary', undefined, () => localFuzzyApi.dashboard()),
  processes: () => req<T.ProcessRow[]>('/processes', undefined, () => localFuzzyApi.processes()),
  addProcess: (p: T.ProcessIn) => req<T.ProcessRow>('/processes', json('POST', p), () => localFuzzyApi.addProcess(p)),
  updateProcess: (id: number, p: T.ProcessIn) => req<T.ProcessRow>(`/processes/${id}`, json('PUT', p), () => localFuzzyApi.updateProcess(id, p)),
  deleteProcess: (id: number) => req<void>(`/processes/${id}`, { method: 'DELETE' }, () => localFuzzyApi.deleteProcess(id)),
  clearProcesses: () => req<void>('/processes', { method: 'DELETE' }, () => localFuzzyApi.clearProcesses()),
  loadSample: () => req<T.ProcessRow[]>('/processes/load-sample', { method: 'POST' }, () => localFuzzyApi.loadSample()),
  importCsv: (file: File, replace: boolean) => { const f = new FormData(); f.append('file', file); return req<T.ProcessRow[]>(`/processes/import-csv?replace=${replace}`, { method: 'POST', body: f }) },
  run: (algorithm: T.Algo, dataset: 'current' | 'sample', name: string) => req<T.RunSummary>('/simulations/run', json('POST', { algorithm, dataset, name: name || null }), () => localFuzzyApi.run(algorithm, dataset, name)),
  runs: () => req<T.RunSummary[]>('/simulations', undefined, () => localFuzzyApi.runs()),
  run_detail: (id: number) => req<T.RunDetail>(`/simulations/${id}`, undefined, () => localFuzzyApi.run_detail(id)),
  deleteRun: (id: number) => req<void>(`/simulations/${id}`, { method: 'DELETE' }, () => localFuzzyApi.deleteRun(id)),
  results: (id: number, algorithm?: T.Algo) => req<T.ResultsResp>(`/simulations/${id}/results${algorithm ? `?algorithm=${algorithm}` : ''}`, undefined, () => localFuzzyApi.results(id, algorithm)),
  comparison: (id: number) => req<T.CompareResp>(`/simulations/${id}/comparison`, undefined, () => localFuzzyApi.comparison(id)),
  fuzzyConfig: () => req<T.FuzzyConfig>('/fuzzy/config', undefined, () => localFuzzyApi.fuzzyConfig()),
  infer: (waiting: number, importance: number) => req<T.InferResp>('/fuzzy/infer', json('POST', { waiting, importance }), () => localFuzzyApi.infer(waiting, importance)),
  runGA: (body: T.GAOptimizeRequest) => req<T.GAOptimizationDetail>('/optimization/ga/run', json('POST', body), () => localFuzzyApi.runGA(body)),
  gaRuns: () => req<T.GAOptimizationSummary[]>('/optimization/ga/runs', undefined, () => localFuzzyApi.gaRuns()),
  gaRunDetail: (id: number) => req<T.GAOptimizationDetail>(`/optimization/ga/runs/${id}`, undefined, () => localFuzzyApi.gaRunDetail(id)),
  deleteGARun: (id: number) => req<void>(`/optimization/ga/runs/${id}`, { method: 'DELETE' }, () => localFuzzyApi.deleteGARun(id)),
  runPSO: (body: T.PSOOptimizeRequest) => req<T.GAOptimizationDetail>('/optimization/pso/run', json('POST', body), () => localFuzzyApi.runPSO(body)),
  runACO: (body: T.ACOOptimizeRequest) => req<T.GAOptimizationDetail>('/optimization/aco/run', json('POST', body), () => localFuzzyApi.runACO(body)),
  optRuns: (algorithm?: T.OptAlgo) => req<T.GAOptimizationSummary[]>(`/optimization/runs${algorithm ? `?algorithm=${algorithm}` : ''}`, undefined, () => localFuzzyApi.optRuns(algorithm)),
  optRunDetail: (id: number) => req<T.GAOptimizationDetail>(`/optimization/runs/${id}`, undefined, () => localFuzzyApi.optRunDetail(id)),
  deleteOptRun: (id: number) => req<void>(`/optimization/runs/${id}`, { method: 'DELETE' }, () => localFuzzyApi.deleteOptRun(id)),
  compareOptimizers: (body: T.OptimizationCompareRequest) => req<T.OptimizationCompareResp>('/optimization/compare', json('POST', body), () => localFuzzyApi.compareOptimizers(body)),
  annStatus: () => req<T.ANNStatusResp>('/ann/status', undefined, () => localFuzzyApi.annStatus()),
  annTrain: (body: T.ANNTrainRequest) => req<T.ANNTrainResp>('/ann/train', json('POST', body), () => localFuzzyApi.annTrain(body)),
  annPredict: (features: Record<string, number>) => req<T.ANNPredictResp>('/ann/predict', json('POST', { features }), () => localFuzzyApi.annPredict(features)),
  url: (path: string) => API_BASE + path,
}
