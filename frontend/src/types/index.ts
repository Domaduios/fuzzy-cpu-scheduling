export type Algo = 'fuzzy' | 'priority' | 'fcfs'
export const ALGO_LABEL: Record<Algo, string> = { fuzzy: 'Fuzzy-Based Priority', priority: 'Conventional Priority', fcfs: 'FCFS' }
export interface ProcessIn { pid: string; arrival: number; burst: number; importance: number }
export interface ProcessRow extends ProcessIn { id: number; is_sample: boolean; created_at: string }
export interface Metrics { avg_waiting: number; avg_turnaround: number; avg_response: number; cpu_utilization: number; throughput: number; makespan: number; interval_start: number }
export interface Segment { type: 'run' | 'idle'; pid: string | null; start: number; end: number }
export interface ResultRow { algorithm: Algo; pid: string; exec_order: number; arrival: number; burst: number; importance: number; decision_waiting: number; priority_score: number; start: number; completion: number; waiting: number; turnaround: number; response: number }
export interface RunSummary { id: number; name: string; selected_algorithm: Algo; dataset_source: string; status: string; created_at: string; process_count: number; metrics: Record<Algo, Metrics> }
export interface RunDetail extends RunSummary { config: Record<string, unknown>; dataset: ProcessIn[]; timelines: Record<Algo, Segment[]>; results: ResultRow[] }
export interface ResultsResp { id: number; algorithm: Algo; label: string; metrics: Metrics; timeline: Segment[]; results: ResultRow[] }
export interface CompareResp { id: number; name: string; metrics: Record<Algo, Metrics>; timelines: Record<Algo, Segment[]> }
export interface FuzzyVar { name: string; range: number[]; sets: Record<string, number[]>; types: Record<string, string>; curve: Record<string, number>[] }
export interface Rule { id: number; waiting: string; importance: string; priority: string; text: string }
export interface FuzzyConfig { settings: Record<string, string | number>; editable: boolean; note: string; membership_functions: { waiting: FuzzyVar; importance: FuzzyVar; priority: FuzzyVar }; rules: Rule[] }
export interface Dashboard { total_processes: number; simulations: number; avg_waiting: number | null; avg_turnaround: number | null; avg_response: number | null; latest: RunSummary | null; recent: { id: number; name: string; algorithm: Algo; avg_waiting: number; avg_turnaround: number; avg_response: number }[] }
export interface InferResp { score: number; waiting_memberships: Record<string, number>; importance_memberships: Record<string, number>; rule_strengths: { waiting: string; importance: string; priority: string; strength: number }[]; aggregated: { x: number; mu: number }[] }

export type ComparisonAlgo = Algo | 'ga' | 'pso' | 'aco'
export type OptAlgo = 'ga' | 'pso' | 'aco'
export type SelectionMethod = 'tournament' | 'roulette'
export type GAObjective = 'avg_waiting' | 'avg_turnaround' | 'makespan'

export interface PSOOptimizeRequest {
  dataset: 'current' | 'sample'
  name?: string | null
  swarm_size: number
  iterations: number
  inertia: number
  cognitive: number
  social: number
  v_max: number
  objective: GAObjective
  seed: number
}

export interface ACOOptimizeRequest {
  dataset: 'current' | 'sample'
  name?: string | null
  num_ants: number
  iterations: number
  alpha: number
  beta: number
  evaporation_rate: number
  deposit_strength: number
  objective: GAObjective
  seed: number
}

export interface OptimizationCompareRequest {
  dataset: 'current' | 'sample'
  objective: GAObjective
  population_size: number
  iterations: number
  seed: number
}

export interface OptimizerCompareEntry {
  best_fitness: number
  best_objective: number
  runtime_ms: number
  decoded_order: string[]
  metrics: Metrics
  timeline: Segment[]
  history: GAGenerationPoint[]
}

export interface OptimizationCompareResp {
  dataset_source: string
  process_count: number
  objective: GAObjective
  seed: number
  population_size: number
  iterations: number
  baselines: Record<Algo, Metrics>
  ga: OptimizerCompareEntry
  pso: OptimizerCompareEntry
  aco: OptimizerCompareEntry
}

export interface GAOptimizeRequest {
  dataset: 'current' | 'sample'
  name?: string | null
  population_size: number
  generations: number
  crossover_prob: number
  mutation_prob: number
  elitism_count: number
  selection_method: SelectionMethod
  tournament_size: number
  objective: GAObjective
  seed: number
}

export interface GAGenerationPoint {
  generation: number
  best_fitness: number
  mean_fitness: number
  worst_fitness: number
  best_objective: number
  diversity: number
  best_chromosome: string[]
}

export interface GAResultRow {
  algorithm: 'ga'
  pid: string
  exec_order: number
  arrival: number
  burst: number
  importance: number
  decision_waiting: number
  priority_score: number
  start: number
  completion: number
  waiting: number
  turnaround: number
  response: number
}

export interface GAOptimizationSummary {
  id: number
  name: string
  algorithm?: OptAlgo
  dataset_source: string
  status: string
  created_at: string
  process_count: number
  config: Record<string, unknown>
  best_fitness: number
  best_objective: number
  runtime_ms?: number
  best_chromosome: string[]
  decoded_order: string[]
  ga_metrics: Metrics
  metrics?: Metrics
}

export interface GAOptimizationDetail extends GAOptimizationSummary {
  dataset: ProcessIn[]
  ga_timeline: Segment[]
  ga_results: GAResultRow[]
  history: GAGenerationPoint[]
  comparison_metrics: Record<ComparisonAlgo, Metrics>
  comparison_timelines: Record<ComparisonAlgo, Segment[]>
}

export interface ANNDatasetSummary {
  dataset_name: string
  openml_id: number
  source_url: string
  original_url: string
  raw_rows: number
  clean_rows: number
  num_features: number
  features: string[]
  feature_descriptions: Record<string, string>
  target: string
  target_description: string
  missing_values_before: number
  missing_values_after: number
  train_rows?: number
  test_rows?: number
  test_size?: number
  feature_medians: Record<string, number>
  feature_ranges?: Record<string, { min: number; max: number; median: number }>
  target_stats?: { min: number; max: number; mean: number; std: number }
}

export interface ANNMetrics {
  mae: number
  mse: number
  rmse: number
  r2: number
}

export interface ANNScatterPoint {
  actual: number
  predicted: number
}

export interface ANNFeatureImportance {
  feature: string
  importance: number
  std: number
}

export interface ANNEvaluation {
  model_type: string
  architecture?: {
    input_dim: number
    hidden_layers: number[]
    output_dim: number
    activation: string
    solver: string
    alpha: number
    learning_rate_init: number
    max_iter: number
    n_iter_completed: number
    early_stopping: boolean
    seed: number
  }
  config: {
    hidden_layers: number[]
    activation: string
    solver: string
    alpha: number
    learning_rate_init: number
    max_iter: number
    test_size: number
    early_stopping: boolean
    seed: number
  }
  n_iter_completed?: number
  loss_curve: Array<{ epoch: number; loss: number }>
  runtime_ms: number
  dataset: ANNDatasetSummary
  train_metrics: ANNMetrics
  test_metrics: ANNMetrics
  scatter_points: ANNScatterPoint[]
  feature_importance: ANNFeatureImportance[]
}

export interface ANNModelRunSummary {
  id: number
  name: string
  created_at: string
  model_type: string
  architecture: Record<string, unknown>
  train_metrics: ANNMetrics
  test_metrics: ANNMetrics
  runtime_ms: number
}

export interface ANNPredictionRecord {
  id: number
  created_at: string
  predicted_usr: number
  features: Record<string, number>
  model_test_r2: number
}

export interface ANNStatusResp {
  ready: boolean
  detail?: string
  evaluation?: ANNEvaluation | null
  model_runs: ANNModelRunSummary[]
  recent_predictions: ANNPredictionRecord[]
}

export interface ANNTrainRequest {
  hidden_layers: number[]
  activation: 'relu' | 'tanh' | 'logistic'
  solver: 'adam' | 'lbfgs' | 'sgd'
  alpha: number
  learning_rate_init: number
  max_iter: number
  test_size: number
  early_stopping: boolean
  seed: number
}

export interface ANNTrainResp {
  id: number
  evaluation: ANNEvaluation
}

export interface ANNPredictResp {
  id: number
  predicted_cpu_usr_percent: number
  raw_prediction: number
  target: string
  features_used: Record<string, number>
  model_test_r2: number
  model_test_rmse: number
}
