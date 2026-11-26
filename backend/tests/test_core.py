import itertools, pytest
from app.services.fuzzy_engine import FuzzyEngine, membership, WAITING_SETS, IMPORTANCE_SETS, PRIORITY_SETS, RULES
from app.services.scheduler import Proc, simulate

E = FuzzyEngine()

def sample():
    return [Proc("P1",0,8,3), Proc("P2",1,4,9), Proc("P3",2,9,5), Proc("P4",3,5,1),
            Proc("P5",4,2,7), Proc("P6",30,6,10), Proc("P7",31,3,2), Proc("P8",90,4,6)]

# ---- fuzzy engine
def test_rule_count(): assert len(RULES) == 9

@pytest.mark.parametrize("sets,lo,hi", [(WAITING_SETS,0,100),(IMPORTANCE_SETS,0,10),(PRIORITY_SETS,0,100)])
def test_membership_covers_range(sets, lo, hi):
    import numpy as np
    for x in np.linspace(lo, hi, 501):
        assert max(float(membership(x,p)) for p in sets.values()) > 0

def test_boundaries_valid():
    for w, i in itertools.product([0,100],[0,10]):
        assert 0 <= E.score(w,i) <= 100

def test_out_of_range_saturates():
    assert E.score(500,20) == E.score(100,10) and E.score(-5,-1) == E.score(0,0)

def test_all_outputs_in_range():
    for w in range(0,101,5):
        for i in range(0,11):
            assert 0 <= E.score(w,i) <= 100

def test_repeatable(): assert E.score(37.3,6.1) == E.score(37.3,6.1)

def test_monotone_in_waiting():
    for i in (0,2,5,8,10):
        s = [E.score(w,i) for w in range(0,101,2)]
        assert all(b >= a - 1e-9 for a,b in zip(s,s[1:])), i

def test_monotone_in_importance():
    for w in (0,20,50,80,100):
        s = [E.score(w,i/2) for i in range(0,21)]
        assert all(b >= a - 1e-9 for a,b in zip(s,s[1:])), w

def test_extremes_ordering(): assert E.score(0,0) < 20 and E.score(100,10) > 80

def test_rule_strengths_use_min():
    r = E.infer(50,5)
    assert max(x["strength"] for x in r.rule_strengths) == pytest.approx(1.0)

# ---- scheduler
ALG = ["fuzzy","priority","fcfs"]

def test_empty():
    r = simulate([], "fuzzy"); assert r["results"] == [] and r["metrics"]["avg_waiting"] == 0

def test_single():
    r = simulate([Proc("A",5,4,5)], "fuzzy")["results"][0]
    assert (r.start, r.completion, r.waiting, r.response, r.turnaround) == (5,9,0,0,4)

@pytest.mark.parametrize("alg", ALG)
def test_invariants(alg):
    ps = sample(); out = simulate(ps, alg)
    res = out["results"]
    assert sorted(r.pid for r in res) == sorted(p.pid for p in ps)
    for r in res:
        assert r.start >= r.arrival and r.completion - r.start == r.burst
        assert r.waiting >= 0 and r.turnaround >= 0 and r.response >= 0
        assert r.turnaround == r.completion - r.arrival and r.waiting == r.turnaround - r.burst
    seg = sorted(out["timeline"], key=lambda s: s["start"])
    assert all(b["start"] >= a["end"] for a,b in zip(seg,seg[1:]))
    assert any(s["type"]=="idle" for s in seg)

@pytest.mark.parametrize("alg", ALG)
def test_deterministic(alg):
    a = [r.pid for r in simulate(sample(),alg)["results"]]
    assert a == [r.pid for r in simulate(list(reversed(sample())),alg)["results"]]

def test_fcfs_order():
    assert [r.pid for r in simulate(sample(),"fcfs")["results"]] == ["P1","P2","P3","P4","P5","P6","P7","P8"]

def test_priority_order_simultaneous():
    ps = [Proc("A",0,3,2), Proc("B",0,3,9), Proc("C",0,3,5)]
    assert [r.pid for r in simulate(ps,"priority")["results"]] == ["B","C","A"]

def test_equal_scores_tiebreak_by_pid():
    ps = [Proc("B",0,2,5), Proc("A",0,2,5)]
    assert [r.pid for r in simulate(ps,"fuzzy")["results"]] == ["A","B"]

def test_late_arrival_not_preempting():
    ps = [Proc("A",0,10,1), Proc("B",1,1,10)]
    assert [r.pid for r in simulate(ps,"fuzzy")["results"]] == ["A","B"]

def test_fuzzy_recomputes_waiting():
    ps = [Proc("L",0,50,1), Proc("X",1,50,0), Proc("H",2,5,6)]
    d = simulate(ps,"fuzzy")["decisions"]
    assert d[1]["time"] == 50 and d[1]["scores"]["X"] != d[0]["scores"].get("X")

def test_idle_and_metrics():
    m = simulate([Proc("A",0,2,5), Proc("B",10,2,5)],"fcfs")["metrics"]
    assert m["cpu_utilization"] == pytest.approx(100*4/12, abs=1e-3)
    assert m["throughput"] == pytest.approx(2/12, abs=1e-5)

def test_validation():
    with pytest.raises(ValueError): simulate([Proc("A",0,0,5)],"fcfs")
    with pytest.raises(ValueError): simulate([Proc("A",0,1,5),Proc("A",1,1,5)],"fcfs")
