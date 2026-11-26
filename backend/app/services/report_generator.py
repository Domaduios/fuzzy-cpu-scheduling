"""Academic report (PDF via ReportLab, DOCX via python-docx) built from a saved simulation."""
from __future__ import annotations
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import FancyBboxPatch
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import (BaseDocTemplate, Frame, Image, PageBreak, PageTemplate, Paragraph, Spacer,
                                Table, TableStyle, KeepTogether)
from reportlab.platypus.tableofcontents import TableOfContents
from app.core.config import settings
from app.services import fuzzy_engine as fe
from app.services.evaluation import LABELS

TITLE = "Design and Implementation of a Fuzzy-Based CPU Scheduling System"
ALGS = ["fuzzy", "priority", "fcfs"]
COL = {"fuzzy": "#0f766e", "priority": "#b45309", "fcfs": "#475569"}
PALETTE = plt.get_cmap("tab20")


# ------------------------------------------------------------------ figures
def make_figures(run: dict, fig_dir: Path) -> dict[str, Path]:
    fig_dir.mkdir(parents=True, exist_ok=True)
    out: dict[str, Path] = {}
    # membership functions
    fig, axs = plt.subplots(1, 3, figsize=(13, 3.6))
    for ax, (ttl, sets, rng, unit) in zip(axs, [
        ("Waiting Time", fe.WAITING_SETS, fe.WAITING_RANGE, "time units"),
        ("Process Importance", fe.IMPORTANCE_SETS, fe.IMPORTANCE_RANGE, "score 0-10"),
        ("Scheduling Priority", fe.PRIORITY_SETS, fe.PRIORITY_RANGE, "score 0-100")]):
        xs = np.linspace(rng[0], rng[1], 501)
        for k, p in sets.items():
            ax.plot(xs, fe.membership(xs, p), lw=2, label=k)
        ax.set(title=ttl, xlabel=unit, ylabel="membership degree", ylim=(-0.02, 1.05)); ax.legend(fontsize=8); ax.grid(alpha=.3)
    fig.tight_layout(); out["membership"] = fig_dir / "membership_functions.png"; fig.savefig(out["membership"], dpi=160); plt.close(fig)
    # architecture
    fig, ax = plt.subplots(figsize=(12, 3.2)); ax.axis("off"); ax.set_xlim(0, 12); ax.set_ylim(0, 3)
    boxes = ["React + TypeScript\nDashboard (Recharts)", "FastAPI REST\nAPI + Pydantic", "Scheduler\n(Fuzzy / Priority / FCFS)",
             "Mamdani Fuzzy\nEngine (NumPy)", "SQLite\n(SQLAlchemy)"]
    for i, t in enumerate(boxes):
        x = 0.2 + i * 2.35
        ax.add_patch(FancyBboxPatch((x, 0.8), 1.95, 1.4, boxstyle="round,pad=0.05", fc="#e6f4f1", ec="#0f766e", lw=1.5))
        ax.text(x + .975, 1.5, t, ha="center", va="center", fontsize=9)
        if i < 4: ax.annotate("", xy=(x + 2.3, 1.5), xytext=(x + 1.98, 1.5), arrowprops=dict(arrowstyle="<->", color="#334155"))
    ax.text(6, 0.35, "Reports (ReportLab / python-docx) and CSV/JSON exports are produced by the backend from stored results", ha="center", fontsize=9)
    out["architecture"] = fig_dir / "architecture.png"; fig.savefig(out["architecture"], dpi=160, bbox_inches="tight"); plt.close(fig)
    # gantt per algorithm
    pids = [p["pid"] for p in run["dataset"]]
    for a in ALGS:
        fig, ax = plt.subplots(figsize=(12, 1.9))
        for s in run["timelines"][a]:
            if s["type"] == "idle":
                ax.barh(0, s["end"] - s["start"], left=s["start"], color="#e2e8f0", hatch="//", edgecolor="#94a3b8")
            else:
                ax.barh(0, s["end"] - s["start"], left=s["start"], color=PALETTE(pids.index(s["pid"]) % 20), edgecolor="white")
                if s["end"] - s["start"] >= 3: ax.text((s["start"] + s["end"]) / 2, 0, s["pid"], ha="center", va="center", fontsize=8)
        ax.set(yticks=[], xlabel="time units", title=f"Gantt chart - {LABELS[a]} (hatched = idle)"); fig.tight_layout()
        out[f"gantt_{a}"] = fig_dir / f"gantt_{a}.png"; fig.savefig(out[f"gantt_{a}"], dpi=160); plt.close(fig)
    # comparison
    fig, axs = plt.subplots(1, 3, figsize=(12, 3.4))
    for ax, (k, t) in zip(axs, [("avg_waiting", "Avg waiting time"), ("avg_turnaround", "Avg turnaround time"), ("avg_response", "Avg response time")]):
        vals = [run["metrics"][a][k] for a in ALGS]
        b = ax.bar([LABELS[a].split()[0] for a in ALGS], vals, color=[COL[a] for a in ALGS]); ax.bar_label(b, fmt="%.2f", fontsize=8)
        ax.set(title=t, ylabel="time units"); ax.grid(axis="y", alpha=.3)
    fig.tight_layout(); out["cmp_times"] = fig_dir / "comparison_times.png"; fig.savefig(out["cmp_times"], dpi=160); plt.close(fig)
    fig, axs = plt.subplots(1, 2, figsize=(9, 3.2))
    for ax, (k, t, u) in zip(axs, [("cpu_utilization", "CPU utilization", "%"), ("throughput", "Throughput", "processes / time unit")]):
        vals = [run["metrics"][a][k] for a in ALGS]
        b = ax.bar([LABELS[a].split()[0] for a in ALGS], vals, color=[COL[a] for a in ALGS]); ax.bar_label(b, fmt="%.3f", fontsize=8)
        ax.set(title=t, ylabel=u); ax.grid(axis="y", alpha=.3)
    fig.tight_layout(); out["cmp_util"] = fig_dir / "comparison_util.png"; fig.savefig(out["cmp_util"], dpi=160); plt.close(fig)
    return out


# ------------------------------------------------------------------ content
def discussion(run: dict) -> str:
    m = run["metrics"]; parts = []
    for k, n in [("avg_waiting", "average waiting time"), ("avg_turnaround", "average turnaround time"), ("avg_response", "average response time")]:
        best = min(m[a][k] for a in ALGS); winners = [LABELS[a] for a in ALGS if m[a][k] == best]
        parts.append(f"the lowest {n} ({best:.2f}) was obtained by {' and '.join(winners)}")
    return ("On this dataset, " + "; ".join(parts) + ". These are measured values for one workload only. "
            "Because the CPU is non-preemptive and the same bursts are used in every run, the mean waiting time depends mainly on "
            "how long jobs run first; fuzzy scheduling trades some of that efficiency for fairness (aging) and importance awareness, "
            "so it cannot be claimed to outperform the baselines in general.")


def blocks(run: dict) -> list:
    m = run["metrics"]; sel = run["selected_algorithm"]
    T = lambda rows, w=None: ("table", rows, w)
    res = [r for r in run["results"] if r["algorithm"] == "fuzzy"]
    res_rows = [["Order", "PID", "Arr.", "Burst", "Imp.", "Wait@decision", "Score", "Start", "End", "Wait", "TAT", "Resp."]] + [
        [r["exec_order"], r["pid"], f'{r["arrival"]:g}', f'{r["burst"]:g}', f'{r["importance"]:g}', f'{r["decision_waiting"]:g}',
         f'{r["priority_score"]:.2f}', f'{r["start"]:g}', f'{r["completion"]:g}', f'{r["waiting"]:g}', f'{r["turnaround"]:g}', f'{r["response"]:g}'] for r in res]
    cmp_rows = [["Algorithm", "Avg wait", "Avg TAT", "Avg resp.", "CPU util. (%)", "Throughput"]] + [
        [LABELS[a], f'{m[a]["avg_waiting"]:.2f}', f'{m[a]["avg_turnaround"]:.2f}', f'{m[a]["avg_response"]:.2f}',
         f'{m[a]["cpu_utilization"]:.2f}', f'{m[a]["throughput"]:.4f}'] for a in ALGS]
    ds_rows = [["PID", "Arrival", "Burst", "Importance"]] + [[p["pid"], f'{p["arrival"]:g}', f'{p["burst"]:g}', f'{p["importance"]:g}'] for p in run["dataset"]]
    mf = lambda sets: [["Set", "Type", "Parameters"]] + [[k, "triangular" if len(v) == 3 else "trapezoidal", str(v)] for k, v in sets.items()]
    rules = [["#", "Waiting", "Importance", "Priority"]] + [[i + 1, w, im, o] for i, (w, im, o) in enumerate(fe.RULES)]
    return [
        ("h", "1. Abstract"),
        ("p", "This report presents the design and implementation of a fuzzy-based CPU scheduling system. A Mamdani fuzzy inference system converts each ready process's current waiting time and importance into a priority score, and a non-preemptive scheduler always runs the process with the highest score. The system is implemented with a FastAPI backend, SQLite storage and a React dashboard, and is compared with FCFS and conventional priority scheduling on the same workload. All figures and numbers in the results sections are computed by the implemented system for the selected simulation run."),
        ("h", "2. Introduction"),
        ("p", "CPU scheduling decides which ready process receives the processor. Classical policies use crisp rules, such as arrival order or a fixed integer priority. Real systems, however, must balance imprecise notions such as 'has waited a long time' or 'is quite important'. Fuzzy logic (Zadeh, 1965) models such linguistic concepts with graded membership, which makes it a natural tool for this balance."),
        ("h", "3. Problem Statement"),
        ("p", "Static priority scheduling can starve low-priority processes, while FCFS ignores importance entirely. The problem is to design a scheduler that combines a process's waiting time (aging) and importance into a single, explainable priority value, and to evaluate it against conventional baselines using standard metrics."),
        ("h", "4. Project Objectives"),
        ("p", "(1) Implement a real Mamdani fuzzy inference engine. (2) Implement a correct non-preemptive discrete-event scheduler with fuzzy, priority and FCFS policies. (3) Persist processes and simulations in SQLite. (4) Provide an interactive dashboard with Gantt charts and comparisons. (5) Export results and generate this report from real data."),
        ("h", "5. Background on Fuzzy Logic"),
        ("p", "A fuzzy set assigns each element a membership degree in [0, 1]. A fuzzy inference system fuzzifies crisp inputs, evaluates IF-THEN rules, aggregates rule outputs and defuzzifies the result into a crisp value. The Mamdani approach (Mamdani and Assilian, 1975) uses fuzzy sets in both antecedents and consequents, which keeps the rule base human-readable."),
        ("h", "6. Background on CPU Scheduling"),
        ("p", "For a process i with arrival time A_i, burst time B_i, first start time S_i and completion time C_i:"),
        ("eq", "Turnaround = C_i - A_i      Waiting = Turnaround - B_i      Response = S_i - A_i"),
        ("p", "CPU utilization = busy time / simulated interval x 100. Throughput = completed processes / simulated interval. In this project the interval runs from the first arrival to the last completion, so initial idle time before the first arrival is excluded, while idle gaps between jobs are included. Scheduling is non-preemptive on a single CPU."),
        ("h", "7. Proposed System Architecture"),
        ("img", "architecture", 16),
        ("p", "The React frontend calls a FastAPI REST API. Route handlers delegate to service modules (fuzzy engine, scheduler, evaluation, report generator). Processes, simulation runs and per-process results are stored in SQLite through SQLAlchemy."),
        ("h", "8. Fuzzy System Design Steps"),
        ("p", "(1) Select inputs and output. (2) Define linguistic sets and membership functions. (3) Write the rule base. (4) Choose operators: AND = min, implication = min, aggregation = max. (5) Defuzzify by centroid. (6) Embed the controller in the scheduler and evaluate it."),
        ("h", "9. Input and Output Variables"),
        ("table", [["Variable", "Role", "Range", "Linguistic sets"],
                   ["Waiting Time", "Input", "0-100 time units", "Short, Medium, Long"],
                   ["Process Importance", "Input", "0-10", "Low, Medium, High"],
                   ["Scheduling Priority Score", "Output", "0-100", "Very Low, Low, Medium, High, Very High"]], [4, 2, 3.2, 6.8]),
        ("p", "Waiting times above 100 and importance values outside 0-10 are clamped to the range limits before fuzzification."),
        ("h", "10. Membership Function Design"),
        ("p", "Triangular (a, b, c) and trapezoidal (a, b, c, d) functions are used. Shoulder sets at the range ends make every input value belong to at least one set."),
        ("img", "membership", 17),
        ("p", "Waiting-time parameters:"), ("table", mf(fe.WAITING_SETS), [3, 3, 6]),
        ("p", "Importance parameters:"), ("table", mf(fe.IMPORTANCE_SETS), [3, 3, 6]),
        ("p", "Priority parameters:"), ("table", mf(fe.PRIORITY_SETS), [3, 3, 6]),
        ("h", "11. Fuzzy Rule Base"),
        ("table", rules, [1.2, 3.5, 3.5, 3.5]),
        ("p", "Priority rises with both waiting time and importance, so a long-waiting, important process receives the highest scores while a newly arrived, unimportant one receives the lowest."),
        ("h", "12. Mamdani Inference"),
        ("p", "For each rule, the firing strength is the minimum of its antecedent memberships: w_r = min(mu_waiting(W), mu_importance(I)). The rule's output set is clipped at w_r (min implication)."),
        ("h", "13. Aggregation and Centroid Defuzzification"),
        ("p", "Clipped output sets are combined with the point-wise maximum, mu_agg(y) = max_r min(w_r, mu_out_r(y)). The crisp score is the centroid computed on a discretized universe (step 0.5):"),
        ("eq", "score = sum( y * mu_agg(y) ) / sum( mu_agg(y) )"),
        ("h", "14. CPU Scheduling Algorithm"),
        ("p", "At each decision time t: advance the clock to the next arrival if no process is ready; compute each ready process's current waiting time (t - arrival); obtain its fuzzy score; run the highest-scoring process to completion; break ties by earlier arrival, then process ID; repeat. Scores are recomputed at every decision. The waiting time used as fuzzy input at a decision is therefore a snapshot and can differ from the final reported waiting time. Conventional priority maps importance to an integer round(importance) in 0-10, where a higher value means a higher priority. FCFS orders by arrival time, then process ID."),
        ("h", "15. Implementation Details"),
        ("p", "Backend: Python, FastAPI, Pydantic, SQLAlchemy 2, NumPy, ReportLab. The fuzzy engine is a transparent NumPy implementation of Mamdani inference (scikit-fuzzy was not used because of compatibility concerns with current NumPy versions). Frontend: React, Vite, TypeScript, Recharts. Automated tests (pytest) verify membership coverage, monotonic behaviour, scheduler invariants (no overlap, no early start, exact burst durations, determinism) and the API."),
        ("h", "16. Experimental Setup and Dataset"),
        ("p", f"Simulation run #{run['id']} ('{run['name']}', dataset source: {run['dataset_source']}) contains {len(run['dataset'])} processes. All three algorithms use identical arrival and burst times."),
        ("table", ds_rows, [2.5, 3, 3, 3]),
        ("h", "17. Actual Simulation Results"),
        ("p", "Per-process results for the fuzzy scheduler (Wait@decision is the waiting time given to the fuzzy system at the moment of selection):"),
        ("table", res_rows, None),
        ("img", "gantt_fuzzy", 17),
        ("p", f"Measured fuzzy scheduler metrics: average waiting {m['fuzzy']['avg_waiting']:.2f}, average turnaround {m['fuzzy']['avg_turnaround']:.2f}, average response {m['fuzzy']['avg_response']:.2f}, CPU utilization {m['fuzzy']['cpu_utilization']:.2f}%, throughput {m['fuzzy']['throughput']:.4f} processes per time unit."),
        ("h", "18. Comparison with FCFS and Conventional Priority Scheduling"),
        ("table", cmp_rows, [4.2, 2.2, 2.2, 2.2, 2.6, 2.4]),
        ("img", "cmp_times", 17), ("img", "cmp_util", 12),
        ("img", "gantt_priority", 17), ("img", "gantt_fcfs", 17),
        ("p", discussion(run)),
        ("h", "19. Discussion and Limitations"),
        ("p", "The results come from a single workload and should not be generalised. The model is single-CPU and non-preemptive; it ignores context-switch cost, I/O, multi-core execution and real-time deadlines. The membership functions and rules were designed by hand and not tuned or learned from data. Waiting time above 100 units is clamped, which reduces discrimination among very long waits."),
        ("h", "20. Conclusion and Future Work"),
        ("p", "A complete fuzzy CPU scheduling system was implemented, tested and evaluated against two baselines. Future work includes preemptive variants, automatic tuning of membership functions (for example with genetic algorithms), additional inputs such as remaining burst time, multi-core scheduling, and evaluation on larger or real workload traces."),
        ("h", "21. References"),
        ("p", "[1] L. A. Zadeh, 'Fuzzy sets,' Information and Control, vol. 8, no. 3, pp. 338-353, 1965."),
        ("p", "[2] E. H. Mamdani and S. Assilian, 'An experiment in linguistic synthesis with a fuzzy logic controller,' International Journal of Man-Machine Studies, vol. 7, no. 1, pp. 1-13, 1975."),
        ("p", "[3] A. Silberschatz, P. B. Galvin and G. Gagne, Operating System Concepts, Wiley."),
        ("p", "[4] T. J. Ross, Fuzzy Logic with Engineering Applications, Wiley."),
    ]


# ------------------------------------------------------------------ PDF
class _Doc(BaseDocTemplate):
    def afterFlowable(self, fl):
        if isinstance(fl, Paragraph) and fl.style.name == "H1":
            self.notify("TOCEntry", (0, fl.getPlainText(), self.page))


def _page(canvas, doc):
    canvas.setFont("Helvetica", 8); canvas.setFillColor(colors.grey)
    canvas.drawString(2 * cm, 1.2 * cm, "AI312 - Fuzzy Systems | Fuzzy-Based CPU Scheduling")
    canvas.drawRightString(A4[0] - 2 * cm, 1.2 * cm, f"Page {doc.page}")


def build_pdf(run: dict, path: Path, student_name: str, student_id: str) -> Path:
    figs = make_figures(run, Path(settings.figures_dir))
    ss = getSampleStyleSheet()
    body = ParagraphStyle("B", parent=ss["BodyText"], fontName="Helvetica", fontSize=10, leading=14.5, spaceAfter=6)
    h1 = ParagraphStyle("H1", parent=ss["Heading1"], fontSize=15, textColor=colors.HexColor("#0f766e"), spaceBefore=12, spaceAfter=6, keepWithNext=1)
    eq = ParagraphStyle("EQ", parent=body, fontName="Courier", fontSize=9.5, alignment=1, backColor=colors.HexColor("#f1f5f9"), borderPadding=5, spaceBefore=4, spaceAfter=8)
    cell = ParagraphStyle("C", parent=body, fontSize=8, leading=10, spaceAfter=0)
    doc = _Doc(str(path), pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm, topMargin=2 * cm, bottomMargin=2 * cm,
               title=TITLE, author=student_name)
    doc.addPageTemplates([PageTemplate(id="p", frames=[Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id="f")], onPage=_page)])
    S = []
    title = ParagraphStyle("T", parent=ss["Title"], fontSize=24, leading=30, textColor=colors.HexColor("#0f766e"))
    S += [Spacer(1, 3 * cm), Paragraph(TITLE, title), Spacer(1, 1 * cm)]
    cover = [["Student Name", student_name], ["Student ID", student_id], ["Course Code", "AI312"], ["Course Name", "Fuzzy Systems"],
             ["Assignment", "Assignment (3) \u2013 Mini Project Task (1)"], ["Project Title", TITLE], ["Submission Date", "22 October 2026"]]
    t = Table([[Paragraph(f"<b>{a}</b>", body), Paragraph(b, body)] for a, b in cover], colWidths=[4.5 * cm, 12 * cm])
    t.setStyle(TableStyle([("LINEBELOW", (0, 0), (-1, -1), .4, colors.lightgrey), ("VALIGN", (0, 0), (-1, -1), "TOP")]))
    S += [t, PageBreak(), Paragraph("Table of Contents", h1)]
    toc = TableOfContents(); toc.levelStyles = [ParagraphStyle("t", fontSize=10, leading=15, leftIndent=10)]
    S += [toc, PageBreak()]
    for b in blocks(run):
        if b[0] == "h": S.append(Paragraph(b[1], h1))
        elif b[0] == "p": S.append(Paragraph(b[1], body))
        elif b[0] == "eq": S.append(Paragraph(b[1], eq))
        elif b[0] == "img":
            from PIL import Image as PI
            w, h = PI.open(figs[b[1]]).size; wd = b[2] * cm
            S.append(KeepTogether([Image(str(figs[b[1]]), width=wd, height=wd * h / w), Spacer(1, 6)]))
        elif b[0] == "table":
            rows = b[1]; n = len(rows[0]); widths = [x * cm for x in b[2]] if b[2] else [doc.width / n] * n
            data = [[Paragraph(f"<b>{c}</b>" if i == 0 else str(c), cell) for c in r] for i, r in enumerate(rows)]
            tb = Table(data, colWidths=widths, repeatRows=1)
            tb.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#d1ebe7")), ("GRID", (0, 0), (-1, -1), .3, colors.grey),
                                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")])]))
            S += [tb, Spacer(1, 8)]
    doc.multiBuild(S)
    return path


# ------------------------------------------------------------------ DOCX
def build_docx(run: dict, path: Path, student_name: str, student_id: str) -> Path:
    from docx import Document
    from docx.shared import Cm
    figs = make_figures(run, Path(settings.figures_dir))
    d = Document(); d.add_heading(TITLE, 0)
    for a, b in [("Student Name", student_name), ("Student ID", student_id), ("Course Code", "AI312"), ("Course Name", "Fuzzy Systems"),
                 ("Assignment", "Assignment (3) \u2013 Mini Project Task (1)"), ("Submission Date", "22 October 2026")]:
        d.add_paragraph(f"{a}: {b}")
    d.add_page_break()
    for b in blocks(run):
        if b[0] == "h": d.add_heading(b[1], 1)
        elif b[0] in ("p", "eq"): d.add_paragraph(b[1])
        elif b[0] == "img": d.add_picture(str(figs[b[1]]), width=Cm(min(b[2], 16)))
        elif b[0] == "table":
            rows = b[1]; t = d.add_table(rows=len(rows), cols=len(rows[0])); t.style = "Light Grid Accent 1"
            for i, r in enumerate(rows):
                for j, c in enumerate(r): t.cell(i, j).text = str(c)
    d.save(path); return path
