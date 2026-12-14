// Educational knowledge base for the LOCAL assistant (rule-based, not an LLM). Bilingual (English / Arabic).
// Content mirrors the real implementation in this repository.

export interface Entry { keys: string[]; en: string; ar: string }

export const GLOSSARY: Record<string, Entry> = {
  alpha: { keys: ['alpha', 'α', 'الفا', 'ألفا'],
    en: 'ACO alpha (α) weights the pheromone trail τ in the transition probability p(j) ∝ τ^α · η^β. Larger α makes ants follow existing trails more strongly (faster convergence, higher risk of getting stuck).',
    ar: 'ألفا (α) في ACO هي وزن أثر الفيرومون τ في احتمال الانتقال p(j) ∝ τ^α · η^β. كلما زادت، اتبعت النمل المسارات الحالية أكثر (تقارب أسرع لكن خطر التعلق في حل محلي).' },
  beta: { keys: ['beta', 'β', 'بيتا'],
    en: 'ACO beta (β) weights the heuristic η = 1 / max(1, burst + 0.25·arrival). Larger β makes ants greedier toward short, early jobs; β = 0 ignores the heuristic completely.',
    ar: 'بيتا (β) في ACO هي وزن الدالة الاسترشادية η = 1 / max(1, burst + 0.25·arrival). كلما زادت، مالت النمل أكثر للعمليات القصيرة والمبكرة؛ و β = 0 تتجاهل الاسترشاد تماماً.' },
  evaporation: { keys: ['evaporation', 'rho', 'ρ', 'evaporate', 'تبخر', 'التبخر'],
    en: 'Evaporation (ρ) updates τ ← (1−ρ)·τ every iteration, then ants deposit Q/(1+f). It stops old trails from dominating forever and keeps exploration alive. Pheromone is clamped to [0.01, 20].',
    ar: 'التبخر (ρ) يحدّث τ ← (1−ρ)·τ في كل تكرار ثم تضيف النمل Q/(1+f). يمنع المسارات القديمة من السيطرة للأبد ويُبقي الاستكشاف حياً. قيم الفيرومون محصورة بين 0.01 و 20.' },
  pheromone: { keys: ['pheromone', 'trail', 'فيرومون', 'الفيرومون'],
    en: 'Pheromone τ(i,j) is the learned desirability of running process j right after i. Good schedules deposit more pheromone, so later ants are drawn to them.',
    ar: 'الفيرومون τ(i,j) هو مقياس مكتسب لجدوى تشغيل العملية j بعد i مباشرة. الجداول الجيدة تترك فيرومون أكثر فتنجذب لها النمل لاحقاً.' },
  heuristic: { keys: ['heuristic', 'eta', 'desirability', 'η', 'استرشاد'],
    en: 'Heuristic desirability η_j = 1 / max(1, B_j + 0.25·A_j) favours short bursts and early arrivals before any pheromone has been learned.',
    ar: 'جاذبية الاسترشاد η_j = 1 / max(1, B_j + 0.25·A_j) تفضّل العمليات ذات زمن التنفيذ القصير والوصول المبكر قبل تعلّم أي فيرومون.' },
  transition: { keys: ['transition', 'probability', 'احتمال'],
    en: 'Transition probability: p(i→j) = τ(i,j)^α · η_j^β / Σ_l τ(i,l)^α · η_l^β over processes not yet scheduled, so every ant builds a valid permutation.',
    ar: 'احتمال الانتقال: p(i→j) = τ(i,j)^α · η_j^β / Σ_l τ(i,l)^α · η_l^β على العمليات غير المجدولة، فتبني كل نملة ترتيباً صحيحاً دون تكرار.' },
  mutation: { keys: ['mutation', 'swap', 'طفرة', 'الطفرة'],
    en: 'Swap mutation exchanges two genes in a chromosome with probability p_m. Too low and the population stops exploring; too high and the search becomes almost random.',
    ar: 'طفرة التبديل تبدّل جينين في الكروموسوم باحتمال p_m. إذا كانت منخفضة جداً يتوقف الاستكشاف، وإذا كانت عالية جداً يصبح البحث شبه عشوائي.' },
  crossover: { keys: ['crossover', 'ox1', 'تزاوج', 'العبور'],
    en: 'Order Crossover (OX1) copies a slice from parent 1 and fills the remaining positions in parent 2 order, so each process appears exactly once (binary crossover would duplicate or drop processes).',
    ar: 'التقاطع المرتب OX1 ينسخ جزءاً من الأب الأول ويملأ الباقي بترتيب الأب الثاني، فتظهر كل عملية مرة واحدة (التقاطع الثنائي كان سيكرر أو يحذف عمليات).' },
  elitism: { keys: ['elitism', 'elite', 'نخبة', 'النخبة'],
    en: 'Elitism copies the best E chromosomes unchanged into the next generation, so the best fitness can never get worse.',
    ar: 'النخبة تنسخ أفضل E كروموسوم دون تغيير للجيل التالي، فلا يمكن أن تسوء أفضل لياقة.' },
  selection: { keys: ['selection', 'tournament', 'roulette', 'اختيار', 'بطولة'],
    en: 'Tournament selection (k) picks k random individuals and keeps the fittest: larger k = stronger selection pressure. Roulette picks proportionally to fitness.',
    ar: 'اختيار البطولة (k) يسحب k أفراد عشوائياً ويأخذ الأفضل: كلما زادت k زاد ضغط الاختيار. أما الروليت فيختار بنسبة اللياقة.' },
  fitness: { keys: ['fitness', 'لياقة', 'اللياقة'],
    en: 'Fitness F(x) = 1 / (1 + f(x)) where f(x) is the Average Waiting Time. Minimising waiting time therefore maximises fitness in (0, 1].',
    ar: 'اللياقة F(x) = 1 / (1 + f(x)) حيث f(x) متوسط زمن الانتظار. تقليل زمن الانتظار يعني رفع اللياقة في المدى (0, 1].' },
  chromosome: { keys: ['chromosome', 'gene', 'population', 'كروموسوم', 'جين'],
    en: 'A chromosome is a full permutation of process IDs (dispatch priority order) and a gene is one PID. The population is a set of such permutations.',
    ar: 'الكروموسوم هو ترتيب كامل لمعرّفات العمليات (أولوية التنفيذ) والجين هو معرّف واحد. العشيرة مجموعة من هذه الترتيبات.' },
  velocity: { keys: ['velocity', 'inertia', 'سرعة', 'القصور'],
    en: 'PSO velocity: v ← ω·v + c1·r1·(p_best − x) + c2·r2·(g_best − x). ω is inertia, c1 the cognitive pull toward the particle\'s own best, c2 the social pull toward the swarm best.',
    ar: 'سرعة PSO: v ← ω·v + c1·r1·(p_best − x) + c2·r2·(g_best − x). ω هو القصور الذاتي، c1 الجذب نحو أفضل موضع للجسيم، و c2 الجذب نحو أفضل موضع للسرب.' },
  pbest: { keys: ['personal best', 'pbest', 'p_best', 'global best', 'gbest', 'g_best', 'أفضل شخصي', 'الأفضل العام'],
    en: 'Personal Best is the best key-vector a particle has visited; Global Best is the best found by the whole swarm. Both pull particles toward promising regions.',
    ar: 'الأفضل الشخصي هو أفضل متجه مفاتيح زارَه الجسيم، والأفضل العام هو أفضل حل وجده السرب كله، وكلاهما يجذب الجسيمات نحو مناطق واعدة.' },
  randomkey: { keys: ['random-key', 'random key', 'argsort', 'مفتاح عشوائي'],
    en: 'Random-Key encoding keeps each particle as a real vector in [0,1]^n; sorting the keys (argsort) always yields a valid permutation of processes.',
    ar: 'ترميز المفاتيح العشوائية يمثّل كل جسيم كمتجه حقيقي في [0,1]^n؛ وترتيب المفاتيح (argsort) يعطي دائماً ترتيباً صحيحاً للعمليات.' },
  membership: { keys: ['membership', 'linguistic', 'fuzzification', 'انتماء', 'دالة العضوية'],
    en: 'Membership functions map crisp inputs to degrees in [0,1] for terms like Short/Medium/Long waiting time and Low/Medium/High importance.',
    ar: 'دوال العضوية تحوّل المدخلات الحادة إلى درجات في [0,1] لمصطلحات مثل قصير/متوسط/طويل للانتظار ومنخفض/متوسط/عالٍ للأهمية.' },
  rules: { keys: ['rule', 'rules', 'inference', 'aggregation', 'قواعد', 'استدلال'],
    en: 'The Mamdani system has 9 monotone IF–THEN rules (waiting × importance → priority). AND uses min, rules are aggregated with max.',
    ar: 'نظام مامداني يضم 9 قواعد IF–THEN (الانتظار × الأهمية → الأولوية). يستخدم AND الأدنى min وتُجمَّع القواعد بالأقصى max.' },
  centroid: { keys: ['centroid', 'defuzzification', 'مركز', 'إزالة الغموض'],
    en: 'Centroid defuzzification turns the aggregated fuzzy output into one priority score in [0,100] (sampled every 0.5). The ready process with the highest score runs next; scores are recomputed at every decision.',
    ar: 'إزالة الغموض بالمركز تحوّل الناتج المجمّع إلى درجة أولوية واحدة في [0,100] (بخطوة 0.5). تعمل العملية الأعلى درجة أولاً وتُعاد الحسابات عند كل قرار.' },
  mae: { keys: ['mae', 'mean absolute'],
    en: 'MAE is the average absolute error |y − ŷ| in percentage points of CPU utilisation.',
    ar: 'MAE هو متوسط الخطأ المطلق |y − ŷ| بنقاط مئوية من استخدام المعالج.' },
  mse: { keys: ['mse', 'mean squared'],
    en: 'MSE is the mean of squared errors; it penalises large mistakes more than MAE.',
    ar: 'MSE هو متوسط مربعات الأخطاء؛ يعاقب الأخطاء الكبيرة أكثر من MAE.' },
  rmse: { keys: ['rmse', 'root mean'],
    en: 'RMSE = √MSE, expressed in the same unit as the target (CPU utilisation %).',
    ar: 'RMSE = √MSE وبنفس وحدة الهدف (نسبة استخدام المعالج %).' },
  r2: { keys: ['r2', 'r²', 'r-squared', 'determination', 'معامل التحديد'],
    en: 'R² = 1 − SS_res/SS_tot is the share of target variance explained by the model on the unseen test set (1.0 is perfect).',
    ar: 'R² = 1 − SS_res/SS_tot هو نسبة تباين الهدف التي يفسرها النموذج على بيانات الاختبار غير المرئية (1.0 مثالي).' },
  standardscaler: { keys: ['standardscaler', 'scaler', 'scaling', 'normalization', 'تطبيع', 'توحيد المقياس'],
    en: 'StandardScaler rescales each feature to zero mean and unit variance. It is fitted on the 6,553 training rows only, so no test information leaks into training.',
    ar: 'StandardScaler يحوّل كل ميزة لمتوسط صفر وتباين واحد. يُضبط على 6,553 صفاً تدريبياً فقط حتى لا تتسرب معلومات الاختبار للتدريب.' },
  mlp: { keys: ['mlp', 'mlpregressor', 'neural', 'layer', 'شبكة عصبية', 'طبقة'],
    en: 'The ANN is scikit-learn MLPRegressor 21 → 64 → 32 → 1 with ReLU and Adam. It predicts CPU user-mode utilisation (usr %) from 21 OS counters; it does not schedule processes.',
    ar: 'الشبكة هي MLPRegressor من scikit-learn بهيكل 21 → 64 → 32 → 1 مع ReLU و Adam. تتنبأ باستخدام المعالج (usr %) من 21 عدّاد نظام ولا تجدول العمليات.' },
  split: { keys: ['split', 'train', 'test', 'تدريب', 'اختبار'],
    en: 'Delve cpu_act (OpenML #197): 8,192 rows split 80/20 with seed 42 into 6,553 training and 1,639 unseen test rows.',
    ar: 'بيانات Delve cpu_act (OpenML #197): 8,192 صفاً مقسمة 80/20 بالبذرة 42 إلى 6,553 تدريب و 1,639 اختبار غير مرئي.' },
  gantt: { keys: ['gantt', 'timeline', 'جانت'],
    en: 'The Gantt chart draws each process as a block from its start to completion time; striped blocks are CPU idle gaps. Waiting = start − arrival, turnaround = completion − arrival.',
    ar: 'مخطط جانت يرسم كل عملية ككتلة من وقت البدء حتى الإنهاء؛ الكتل المخططة فترات خمول للمعالج. الانتظار = البدء − الوصول، والدوران = الإنهاء − الوصول.' },
  waiting: { keys: ['waiting', 'turnaround', 'makespan', 'burst', 'arrival', 'انتظار', 'وصول'],
    en: 'Waiting = start − arrival; turnaround = completion − arrival; makespan = last completion. On a single non-preemptive CPU the makespan stays the same for any order, only waiting changes.',
    ar: 'الانتظار = البدء − الوصول؛ الدوران = الإنهاء − الوصول؛ الـ makespan آخر إنهاء. على معالج واحد غير استباقي يبقى الـ makespan ثابتاً لأي ترتيب ويتغير الانتظار فقط.' },
  fcfs: { keys: ['fcfs', 'priority scheduling', 'starvation', 'convoy', 'أولوية'],
    en: 'FCFS runs by arrival (convoy effect: a long early job delays everyone). Static priority favours important jobs but can starve unimportant ones; the fuzzy scheduler adds aging.',
    ar: 'FCFS يشغّل حسب الوصول (تأثير القافلة: عملية طويلة مبكرة تؤخر الجميع). الأولوية الثابتة تفضل المهم وقد تجوّع غير المهم؛ والنظام الضبابي يضيف التقادم.' },
}

export interface TopicInfo { title: { en: string; ar: string }; explain: { en: string; ar: string }; tips: { en: string; ar: string }[] }

export const PAGE_TOPICS: Record<string, TopicInfo> = {
  aco: {
    title: { en: 'Ant Colony Optimization', ar: 'خوارزمية مستعمرة النمل' },
    explain: { en: 'ACO: ants build complete schedules step by step, choosing the next process with probability ∝ τ^α·η^β. After each iteration pheromone evaporates (ρ) and good tours deposit more (Q/(1+f)).', ar: 'ACO: تبني النمل جداول كاملة خطوة بخطوة وتختار العملية التالية باحتمال ∝ τ^α·η^β. بعد كل تكرار يتبخر الفيرومون (ρ) وتضيف الجولات الجيدة المزيد (Q/(1+f)).' },
    tips: [
      { en: 'Evaporation matters: it prevents old pheromone trails from dominating forever.', ar: 'التبخر مهم: يمنع أثر الفيرومون القديم من السيطرة للأبد.' },
      { en: 'Beta (β) controls how greedy ants are toward short, early jobs; alpha (α) controls how much they trust learned trails.', ar: 'بيتا (β) تتحكم في ميل النمل للعمليات القصيرة المبكرة، وألفا (α) في مقدار ثقتها بالمسارات المتعلَّمة.' },
      { en: 'The bars on this page show the real initial transition probabilities — try raising β and watch short jobs take over.', ar: 'الأعمدة في هذه الصفحة تعرض احتمالات الانتقال الأولية الحقيقية — جرّب رفع β وشاهد العمليات القصيرة تتصدر.' },
    ],
  },
  ga: {
    title: { en: 'Genetic Algorithm', ar: 'الخوارزمية الجينية' },
    explain: { en: 'GA evolves permutation chromosomes: select parents (tournament/roulette), recombine with OX1, mutate by swapping genes, keep the elite, and repeat for G generations to minimise Average Waiting Time.', ar: 'GA تطوّر كروموسومات ترتيبية: اختيار الآباء (بطولة/روليت)، دمج بـ OX1، طفرة بالتبديل، حفظ النخبة، وتكرار لعدد من الأجيال لتقليل متوسط الانتظار.' },
    tips: [
      { en: 'Mutation rate matters: too low and the population stops exploring, too high and it becomes random search.', ar: 'معدل الطفرة مهم: منخفض جداً يوقف الاستكشاف، وعالٍ جداً يجعل البحث عشوائياً.' },
      { en: 'Elitism guarantees the best fitness never gets worse from one generation to the next.', ar: 'النخبة تضمن ألا تسوء أفضل لياقة من جيل لآخر.' },
      { en: 'OX1 keeps every process exactly once — that is why we do not use ordinary binary crossover here.', ar: 'OX1 يُبقي كل عملية مرة واحدة — ولهذا لا نستخدم التقاطع الثنائي العادي هنا.' },
    ],
  },
  pso: {
    title: { en: 'Particle Swarm Optimization', ar: 'سرب الجسيمات' },
    explain: { en: 'PSO keeps particles as random-key vectors in [0,1]^n; each moves by inertia plus pulls toward its Personal Best and the swarm Global Best, then argsort decodes it into a valid process order.', ar: 'PSO تمثّل الجسيمات كمتجهات مفاتيح عشوائية في [0,1]^n؛ يتحرك كل جسيم بالقصور الذاتي مع جذب نحو أفضل موضع شخصي وأفضل موضع عام، ثم argsort يفك الترميز لترتيب صحيح.' },
    tips: [
      { en: 'Global Best guides the whole swarm: a large social coefficient c2 converges fast but can lose diversity.', ar: 'الأفضل العام يقود السرب كله: معامل اجتماعي c2 كبير يقارب بسرعة لكنه قد يفقد التنوع.' },
      { en: 'Random-Key encoding lets a continuous algorithm solve a permutation problem: sorting the keys always gives a valid order.', ar: 'ترميز المفاتيح العشوائية يتيح لخوارزمية مستمرة حل مسألة ترتيب: ترتيب المفاتيح يعطي دائماً ترتيباً صحيحاً.' },
    ],
  },
  fuzzy: {
    title: { en: 'Mamdani Fuzzy Scheduling', ar: 'الجدولة الضبابية (مامداني)' },
    explain: { en: 'Waiting time and importance are fuzzified, 9 IF–THEN rules fire (min), outputs are aggregated (max) and defuzzified by centroid into a priority score recomputed at every scheduling decision (dynamic aging).', ar: 'تُحوَّل مدخلات الانتظار والأهمية إلى قيم ضبابية، وتُفعَّل 9 قواعد (min)، وتُجمَّع المخرجات (max) وتُحوَّل بالمركز إلى درجة أولوية تُعاد عند كل قرار (تقادم ديناميكي).' },
    tips: [
      { en: 'Because waiting time is recomputed at every decision, a low-importance job slowly gains priority — that is how fuzzy scheduling avoids starvation.', ar: 'لأن زمن الانتظار يُعاد حسابه عند كل قرار، تكتسب العملية قليلة الأهمية أولوية تدريجياً — وهكذا تتجنب الجدولة الضبابية التجويع.' },
    ],
  },
  ann: {
    title: { en: 'ANN CPU-utilisation predictor', ar: 'الشبكة العصبية للتنبؤ باستخدام المعالج' },
    explain: { en: 'MLPRegressor (21→64→32→1, ReLU, Adam) trained on Delve cpu_act predicts CPU user-mode utilisation; StandardScaler is fitted on training data only. It is separate from the scheduling optimisers.', ar: 'MLPRegressor (21→64→32→1, ReLU, Adam) مدرَّبة على Delve cpu_act تتنبأ باستخدام المعالج؛ و StandardScaler يُضبط على التدريب فقط. وهي منفصلة عن خوارزميات الجدولة.' },
    tips: [
      { en: 'Train R² close to test R² means little overfitting — compare the two columns in the evaluation table.', ar: 'تقارب R² التدريب مع R² الاختبار يعني قلة الإفراط في التكيّف — قارن العمودين في جدول التقييم.' },
      { en: 'Permutation importance shows which OS counter the network relies on most.', ar: 'أهمية التبديل تُظهر أي عدّاد نظام تعتمد عليه الشبكة أكثر.' },
    ],
  },
  results: {
    title: { en: 'Results & Gantt', ar: 'النتائج ومخطط جانت' },
    explain: { en: 'The Gantt chart shows when each process ran. Hover a block for start, completion, waiting and turnaround; striped gaps are CPU idle time.', ar: 'مخطط جانت يعرض وقت تشغيل كل عملية. مرّر على الكتلة لرؤية البدء والإنهاء والانتظار والدوران؛ الفجوات المخططة هي خمول المعالج.' },
    tips: [{ en: 'Try comparing the Gantt of FCFS and the optimised order: the makespan is equal but the average waiting time differs.', ar: 'قارن جانت FCFS مع الترتيب المحسّن: الـ makespan متساوٍ لكن متوسط الانتظار مختلف.' }],
  },
}

export const NOT_LEARNABLE = new Set(['home', 'processes', 'history', 'run'])
export function topicFor(page: string): string {
  if (page === 'compare' || page === 'opt-compare' || page === 'run') return 'results'
  if (page === 'learn') return 'fuzzy'
  return page
}
