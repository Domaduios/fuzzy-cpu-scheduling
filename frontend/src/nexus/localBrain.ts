// Local assistant: deterministic, data-grounded answers when no real LLM is used. This is NOT an LLM and the UI labels it "Local assistant".
import { GLOSSARY, NOT_LEARNABLE, PAGE_TOPICS, topicFor } from './knowledge.ts'
import type { Lang, LanguagePref, ProactiveReply, RunResult, Signal, Snapshot } from './types.ts'

export interface LangInfo { lang: Lang; egyptian: boolean }

export function resolveLang(pref: LanguagePref, text = '', navLang = ''): LangInfo {
  const hasAr = /[\u0600-\u06FF]/.test(text)
  if (pref === 'en') return { lang: 'en', egyptian: false }
  if (pref === 'ar') return { lang: 'ar', egyptian: false }
  if (pref === 'ar-eg') return { lang: 'ar', egyptian: true }
  if (hasAr) return { lang: 'ar', egyptian: /(ازاي|ليه|ده|دي|عايز|مش |إيه|ايه|كده|دلوقتي)/.test(text) }
  if (!text && navLang.toLowerCase().startsWith('ar')) return { lang: 'ar', egyptian: navLang.toLowerCase().includes('eg') }
  return { lang: 'en', egyptian: false }
}

const num = (n: number | undefined, d = 2) => (n === undefined || !Number.isFinite(n) ? '—' : Number(n.toFixed(d)).toString())
const pick = <T,>(li: LangInfo, en: T, ar: T): T => (li.lang === 'ar' ? ar : en)
const ALGO_NAME: Record<string, string> = { ga: 'GA', pso: 'PSO', aco: 'ACO' }

function diffConfig(a: RunResult, b: RunResult): string[] {
  const out: string[] = []
  for (const k of Object.keys(a.config)) {
    if (b.config[k] !== undefined && b.config[k] !== a.config[k] && k !== 'name') out.push(`${k}: ${b.config[k]} → ${a.config[k]}`)
  }
  return out
}

/** Factual analysis of the latest result. Only states improvements that the numbers confirm. */
export function analyzeResult(snap: Snapshot, li: LangInfo, brief = false): string {
  const last = snap.results[snap.results.length - 1]
  if (!last) return pick(li, 'I do not see a result from this session yet — run an algorithm first and I will analyse the real numbers.', 'لا أرى نتيجة في هذه الجلسة بعد — شغّل خوارزمية أولاً وسأحلل الأرقام الحقيقية.')
  const name = ALGO_NAME[last.algo] ?? last.algo.toUpperCase()
  const parts: string[] = [pick(li, `${name} run: average waiting time ${num(last.avgWait)}${last.fitness ? `, fitness ${num(last.fitness, 5)}` : ''}.`, `تشغيل ${name}: متوسط زمن الانتظار ${num(last.avgWait)}${last.fitness ? `، اللياقة ${num(last.fitness, 5)}` : ''}.`)]
  const earlier = snap.results.slice(0, -1)
  const prev = [...earlier].reverse().find((r) => r.algo === last.algo)
  if (prev) {
    const d = last.avgWait - prev.avgWait
    const pct = prev.avgWait ? Math.abs(d / prev.avgWait) * 100 : 0
    if (d < -1e-9) parts.push(pick(li, `That is better than your previous ${name} run (${num(prev.avgWait)} → ${num(last.avgWait)}, −${num(pct, 1)}%).`, `وهذا أفضل من تشغيلك السابق لـ ${name} (${num(prev.avgWait)} → ${num(last.avgWait)}، بتحسن ${num(pct, 1)}%).`))
    else if (d > 1e-9) parts.push(pick(li, `It is worse than your previous ${name} run (${num(prev.avgWait)} → ${num(last.avgWait)}, +${num(pct, 1)}%).`, `وهو أسوأ من تشغيلك السابق لـ ${name} (${num(prev.avgWait)} → ${num(last.avgWait)}، بزيادة ${num(pct, 1)}%).`))
    else parts.push(pick(li, `Same waiting time as your previous ${name} run (${num(prev.avgWait)}).`, `نفس زمن الانتظار في تشغيلك السابق لـ ${name} (${num(prev.avgWait)}).`))
    const ch = diffConfig(last, prev)
    if (!brief && ch.length) parts.push(pick(li, `Parameters that changed: ${ch.join(', ')}.`, `المعاملات التي تغيّرت: ${ch.join('، ')}.`))
  } else if (earlier.length) {
    const o = earlier[earlier.length - 1]
    const better = last.avgWait < o.avgWait - 1e-9
    parts.push(pick(li, `Versus your last ${ALGO_NAME[o.algo] ?? o.algo} run (${num(o.avgWait)}): ${better ? 'lower' : last.avgWait > o.avgWait + 1e-9 ? 'higher' : 'equal'}.`, `مقارنة بتشغيلك الأخير لـ ${ALGO_NAME[o.algo] ?? o.algo} (${num(o.avgWait)}): ${better ? 'أقل' : last.avgWait > o.avgWait + 1e-9 ? 'أعلى' : 'متساوٍ'}.`))
  }
  const b = last.baselines
  if (b) {
    const list = ([['FCFS', b.fcfs], ['Priority', b.priority], ['Fuzzy', b.fuzzy]] as [string, number | undefined][]).filter((x): x is [string, number] => x[1] !== undefined)
    if (list.length) {
      const best = list.reduce((m, x) => (x[1] < m[1] ? x : m))
      const d = best[1] - last.avgWait
      if (d > 1e-9) parts.push(pick(li, `It beats the best baseline (${best[0]} ${num(best[1])}) by ${num(d)} time units (${num((d / best[1]) * 100, 1)}%).`, `وهو يتفوق على أفضل خط أساس (${best[0]} ${num(best[1])}) بمقدار ${num(d)} وحدة زمن (${num((d / best[1]) * 100, 1)}%).`))
      else parts.push(pick(li, `It does NOT beat the best baseline (${best[0]} ${num(best[1])}).`, `لا يتفوق على أفضل خط أساس (${best[0]} ${num(best[1])}).`))
    }
  }
  return parts.join(' ')
}

function adviceFor(last: RunResult | undefined, li: LangInfo): string[] {
  if (!last) return []
  const c = last.config as Record<string, number | string | boolean>
  const n = (k: string) => (typeof c[k] === 'number' ? (c[k] as number) : undefined)
  const out: string[] = []
  const add = (en: string, ar: string) => out.push(pick(li, en, ar))
  if (last.algo === 'aco') {
    if ((n('iterations') ?? 99) < 20) add(`Only ${n('iterations')} iterations — ACO needs more iterations for pheromone to accumulate.`, `${n('iterations')} تكراراً فقط — يحتاج ACO تكرارات أكثر ليتراكم الفيرومون.`)
    if ((n('beta') ?? 2) < 1) add(`β=${n('beta')} is low, so ants barely use the burst/arrival heuristic; try β between 2 and 3.`, `β=${n('beta')} منخفضة فلا تستفيد النمل من الاسترشاد؛ جرّب β بين 2 و 3.`)
    if ((n('numAnts') ?? 30) < 10) add(`Only ${n('numAnts')} ants — a larger colony explores more tours.`, `${n('numAnts')} نملة فقط — مستعمرة أكبر تستكشف جولات أكثر.`)
  } else if (last.algo === 'ga') {
    if ((n('mutationProb') ?? 0.15) < 0.05) add(`Mutation ${n('mutationProb')} is very low; the population may stop exploring.`, `الطفرة ${n('mutationProb')} منخفضة جداً وقد يتوقف الاستكشاف.`)
    if ((n('populationSize') ?? 40) < 20) add(`Population ${n('populationSize')} is small; try 40 or more.`, `حجم العشيرة ${n('populationSize')} صغير؛ جرّب 40 أو أكثر.`)
    if ((n('generations') ?? 60) < 20) add(`Only ${n('generations')} generations; give evolution more time.`, `${n('generations')} جيلاً فقط؛ أعطِ التطور وقتاً أطول.`)
  } else if (last.algo === 'pso') {
    if ((n('swarmSize') ?? 40) < 15) add(`Swarm of ${n('swarmSize')} is small; try 30–40 particles.`, `سرب من ${n('swarmSize')} صغير؛ جرّب 30–40 جسيماً.`)
    if ((n('iterations') ?? 60) < 20) add(`Only ${n('iterations')} iterations; the swarm may not have converged.`, `${n('iterations')} تكراراً فقط؛ ربما لم يتقارب السرب.`)
  }
  return out
}

function glossaryMatch(q: string): string | null {
  let best: string | null = null
  let score = 0
  for (const [id, e] of Object.entries(GLOSSARY)) {
    const s = e.keys.reduce((a, k) => a + (q.includes(k.toLowerCase()) ? k.length : 0), 0)
    if (s > score) { score = s; best = id }
  }
  return best
}

export function localAnswer(question: string, snap: Snapshot, li: LangInfo, detail: 'short' | 'detailed'): string {
  const q = question.toLowerCase()
  const last = snap.results[snap.results.length - 1]
  const has = (re: RegExp) => re.test(q)
  const topic = PAGE_TOPICS[topicFor(snap.page)]

  if (has(/why.*(wait|high|slow|bad)|(wait).*(high|bad)|ليه.*(انتظار|عالي)|لماذا.*(انتظار|مرتفع)|الانتظار.*(عالي|مرتفع)/)) {
    if (!last) return analyzeResult(snap, li)
    const adv = adviceFor(last, li)
    return [analyzeResult(snap, li, true), pick(li, 'Waiting time depends only on the ORDER of processes (makespan is constant on one non-preemptive CPU).', 'زمن الانتظار يعتمد على ترتيب العمليات فقط (الـ makespan ثابت على معالج واحد غير استباقي).'), ...adv].join(' ')
  }
  if (has(/compare|previous|last run|before|قارن|مقارنة|السابق|اللي قبل/) && !has(/difference|الفرق/)) return analyzeResult(snap, li)
  if (has(/what should i|next|improve|suggest|change next|اقترح|أغير|اغير|الخطوة|اعمل ايه|أحسن/)) {
    const adv = adviceFor(last, li)
    if (!last) return pick(li, 'Run one algorithm first, then I can suggest changes based on the real result.', 'شغّل خوارزمية أولاً ثم أقترح تعديلات بناءً على النتيجة الحقيقية.')
    return adv.length ? adv.join(' ') : pick(li, 'Your parameters look reasonable. Try another seed or compare with a different algorithm on the GA vs PSO vs ACO page.', 'معاملاتك تبدو معقولة. جرّب بذرة أخرى أو قارن بخوارزمية مختلفة في صفحة GA vs PSO vs ACO.')
  }
  if (has(/analy|result|my run|how did|نتيج|حلل|اتحسن/)) return analyzeResult(snap, li)
  if (has(/difference|versus|\bvs\b|الفرق|مقارنة بين/)) {
    return pick(li,
      'GA evolves a population of permutations with selection, OX1 crossover and swap mutation. PSO moves particles (random-key vectors) using velocity toward personal and global best. ACO builds tours with pheromone and a burst/arrival heuristic. All three minimise the same Average Waiting Time on the same non-preemptive single CPU.',
      'GA تطوّر عشيرة من الترتيبات بالاختيار وتقاطع OX1 وطفرة التبديل. PSO تحرّك جسيمات (متجهات مفاتيح عشوائية) بالسرعة نحو أفضل شخصي وعام. ACO تبني جولات بالفيرومون واستراشاد الوصول/التنفيذ. الثلاث تقلل نفس متوسط زمن الانتظار على نفس المعالج الواحد غير الاستباقي.')
  }
  if (has(/defen|prepare|viva|exam|مناقشة|اتحضر|أحضر|تحضير/)) {
    return pick(li,
      'Defense checklist: (1) the problem — non-preemptive single CPU, minimise Average Waiting Time; (2) FCFS/Priority weaknesses vs fuzzy aging; (3) how GA/PSO/ACO encode a permutation and why that stays valid; (4) why the ANN is a separate regression task; (5) metrics MAE/MSE/RMSE/R² and the train-only StandardScaler. The Defense Guide PDF in FINAL_DELIVERY has 40 Q&As.',
      'قائمة التحضير للمناقشة: (1) المسألة — معالج واحد غير استباقي وتقليل متوسط الانتظار؛ (2) نقاط ضعف FCFS/الأولوية مقابل التقادم الضبابي؛ (3) كيف ترمّز GA/PSO/ACO الترتيب ولماذا يبقى صحيحاً؛ (4) لماذا الشبكة العصبية مسألة انحدار منفصلة؛ (5) المقاييس MAE/MSE/RMSE/R² و StandardScaler على التدريب فقط. دليل المناقشة في FINAL_DELIVERY فيه 40 سؤالاً.')
  }
  const g = glossaryMatch(q)
  if (g) {
    let t = pick(li, GLOSSARY[g].en, GLOSSARY[g].ar)
    const p = snap.params as Record<string, unknown>
    if (snap.page === 'ann' && (g === 'r2' || g === 'mae' || g === 'rmse' || g === 'mse') && p.testR2 !== undefined) {
      t += pick(li, ` On this page: test R² ${num(Number(p.testR2), 4)}, RMSE ${num(Number(p.testRMSE), 2)}%, MAE ${num(Number(p.testMAE), 2)}%.`, ` في هذه الصفحة: R² للاختبار ${num(Number(p.testR2), 4)}، RMSE ${num(Number(p.testRMSE), 2)}%، MAE ${num(Number(p.testMAE), 2)}%.`)
    }
    return t
  }
  if (has(/gantt|جانت/)) return pick(li, GLOSSARY.gantt.en, GLOSSARY.gantt.ar)
  if (has(/explain|what is this|this page|this algorithm|how does|اشرح|فسر|ايه ده|إيه ده|ما هذا/) && topic) {
    return pick(li, topic.explain.en, topic.explain.ar) + (detail === 'detailed' && topic.tips[0] ? ' ' + pick(li, topic.tips[0].en, topic.tips[0].ar) : '')
  }
  if (topic) return pick(li, `${topic.explain.en} (Local assistant: ask about alpha, mutation, velocity, R², Gantt, or "analyse my result".)`, `${topic.explain.ar} (المساعد المحلي: اسأل عن ألفا أو الطفرة أو السرعة أو R² أو جانت أو "حلل نتيجتي".)`)
  return pick(li, 'I am the local assistant (not a language model), so I can explain the algorithms in this project and analyse your real results. For open-ended questions enable Real AI in my settings (needs a server-side provider key).', 'أنا المساعد المحلي (لست نموذجاً لغوياً)، فأستطيع شرح خوارزميات المشروع وتحليل نتائجك الحقيقية. للأسئلة المفتوحة فعّل الذكاء الاصطناعي الحقيقي من الإعدادات (يحتاج مفتاح مزوّد على الخادم).')
}

/** Local composition of a proactive message from REAL signals/facts. May decide to stay silent. */
export function localProactive(signals: Signal[], snap: Snapshot, li: LangInfo, playfulness: number, usedTopics: Set<string>): ProactiveReply & { topicKey?: string } {
  const silent = (): ProactiveReply => ({ speak: false, text: '', mood: 'idle', source: 'local' })
  const playful = playfulness >= 40
  const sig = (t: Signal['type']) => signals.find((s) => s.type === t)
  const quip = (en: string, ar: string, eg?: string) => (playful ? pick(li, en, li.egyptian && eg ? eg : ar) + ' ' : '')

  const r = sig('result')
  if (r) return { speak: true, text: quip('Ooh!', 'أوه!', 'إيه ده!') + analyzeResult(snap, li, true), mood: snap.results.length > 1 && snap.results[snap.results.length - 1].avgWait < snap.results[snap.results.length - 2].avgWait ? 'celebrating' : 'curious', source: 'local' }
  const er = sig('errors')
  if (er) return { speak: true, text: pick(li, `That is ${er.facts.count} errors in a few minutes. Last one: "${er.facts.lastMessage}". Want me to explain what that parameter limit means?`, `حدث ${er.facts.count} أخطاء خلال دقائق. آخرها: "${er.facts.lastMessage}". هل أشرح لك حدود هذا المعامل؟`), mood: 'confused', source: 'local' }
  const un = sig('unusual_params')
  if (un) {
    const w = (un.facts.warnings as { key: string; value: unknown; en: string; ar: string }[])[0]
    return { speak: true, text: pick(li, `Heads up: ${w.key}=${String(w.value)} — ${w.en}`, `تنبيه: ${w.key}=${String(w.value)} — ${w.ar}`), mood: 'warning', source: 'local' }
  }
  const ch = sig('param_churn')
  if (ch) {
    const top = (ch.facts.topParams as string[] | undefined)?.[0]
    const gloss = top ? Object.values(GLOSSARY).find((e) => e.keys.some((k) => top.toLowerCase().includes(k.toLowerCase()))) : undefined
    const base = top
      ? pick(li, `You keep changing ${top} (${ch.facts.paramChanges} changes in the last minute).`, `تواصل تغيير ${top} (${ch.facts.paramChanges} تغييرات في آخر دقيقة).`)
      : pick(li, `You have started ${ch.facts.runStarts} runs in a few minutes.`, `بدأت ${ch.facts.runStarts} تشغيلات خلال دقائق.`)
    return { speak: true, text: `${base} ${gloss ? pick(li, gloss.en, gloss.ar) : pick(li, 'Want me to explain which parameter really affects convergence?', 'هل أشرح أي معامل يؤثر فعلاً على التقارب؟')}`, mood: 'curious', source: 'local' }
  }
  if (sig('long_session')) return { speak: true, text: pick(li, `You have been working for about ${snap.sessionMin} minutes. A short break helps — I will keep the schedule warm.`, `أنت تعمل منذ حوالي ${snap.sessionMin} دقيقة. استراحة قصيرة مفيدة — سأحرس الجدول.`), mood: 'happy', source: 'local' }

  const learn = sig('learning') || sig('idle')
  if (learn) {
    const topic = PAGE_TOPICS[topicFor(snap.page)]
    if (topic && !NOT_LEARNABLE.has(snap.page)) {
      const idx = topic.tips.findIndex((_, i) => !usedTopics.has(`${snap.page}:${i}`))
      if (idx >= 0) {
        const tip = topic.tips[idx]
        const lead = sig('idle') ? quip('Hey! Are you still there?', 'مرحباً! هل ما زلت هنا؟', 'يا باشا! لسه معايا؟') : ''
        return { speak: true, text: lead + pick(li, tip.en, tip.ar), mood: 'curious', source: 'local', topicKey: `${snap.page}:${idx}` }
      }
    }
    if (sig('idle') && snap.results.length === 0 && !NOT_LEARNABLE.has(snap.page)) {
      return { speak: true, text: quip('Excuse me!', 'عفواً!', 'لو سمحت!') + pick(li, 'You have not run anything yet — one click on Start will give me real numbers to analyse.', 'لم تشغّل أي شيء بعد — نقرة على Start ستعطيني أرقاماً حقيقية لأحللها.'), mood: 'waiting', source: 'local' }
    }
    if (sig('idle') && snap.page === 'home') return { speak: true, text: quip('Psst…', 'همس…', 'يلا!') + pick(li, 'Open the ACO, GA or PSO lab and run an experiment — I will analyse the result.', 'افتح معمل ACO أو GA أو PSO وشغّل تجربة — سأحلل النتيجة.'), mood: 'waiting', source: 'local' }
  }
  return silent()
}
