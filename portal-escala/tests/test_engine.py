import json
from pathlib import Path
import shutil
import subprocess

import pytest

from api.engine import audit, generate, holidays, limits, metrics, queue


PERSON = {"id": "T1", "line": 1, "area": "Norte", "birthday": "01-02"}


def team(n, area="Norte"):
    return [{"id": f"{area}{i}", "name": f"{area} {i}", "line": i, "area": area} for i in range(1, n+1)]


def rules(sunday, saturday, area="Norte", holiday="normal", compensate=False):
    return {"targets": {area: {"sunday": sunday, "saturday": saturday}}, "holiday": holiday, "compensate": compensate}


def field(schedule, day):
    return sum(codes[day] == "T" for codes in schedule.values())


def test_calendar():
    calendar = holidays("2026-01-01", "2027-04-01")
    assert "SP" in calendar["2026-07-09"]
    assert calendar["2026-04-03"] == calendar["2027-03-26"] == "Paixão de Cristo"
    assert "2026-11-20" in calendar and "2027-01-01" in calendar
    assert "2026-12-24" not in calendar


def test_streak_crosses_monday_and_weekend_pair():
    schedule = {"T1": {"2026-12-18": "F", "2026-12-19": "T", "2026-12-20": "T", "2026-12-21": "T",
                       "2026-12-22": "F", "2026-12-26": "T"}}
    result = metrics(PERSON, schedule, "2026-12-21", "2026-12-19", "2026-12-26")
    assert result == {"lastWorked":"2026-12-21","remaining":2,"weekends":2,"birthdaySoon":True}
    assert metrics(PERSON, schedule, "2026-12-22", "2026-12-20", "2026-12-20")["remaining"] == 5
    assert not metrics(PERSON, schedule, "2026-09-01", "2026-12-20", "2026-12-20")["birthdaySoon"]


def test_every_queue_up_to_24_people():
    for n in range(1, 25):
        for sunday in range(n//2 + 1):
            for saturday in range(sunday, n + 1):
                lines = queue(n, sunday, saturday)
                assert len(lines) == n and all(len(line) == 2 for line in lines)
                assert sum(6 not in line for line in lines) == sunday
                assert sum(5 not in line for line in lines) == saturday
                days = [day not in line for line in lines*2 for day in range(7)]
                text = "".join("T" if d else "F" for d in days)
                assert "TTTTTT" not in text and "FFF" not in text
                assert not any(days[i] and days[i-7] for i in range(13, len(days), 7))


def test_limits_block_the_area_only():
    people = team(10) + team(8, "Sul")
    params = {"targets": {"Norte": {"sunday": 6, "saturday": 8}, "Sul": {"sunday": 2, "saturday": 4}},
              "holiday": "normal", "compensate": False}
    result = generate(people, "2026-12-21", "2027-01-17", params, {})
    assert result["conflicts"] == ["Norte · domingo aceita até 5 (metade de 10)."]
    assert not result["schedule"]["Norte1"] and result["schedule"]["Sul1"]
    assert "igual ou maior" in limits(10, 4, 3)


@pytest.mark.parametrize("after", [(0, 0), (2, 9), (6, 6), (5, 12), (1, 1)])
def test_change_keeps_past_and_rules(after):
    people = team(12)
    base = generate(people, "2026-11-30", "2027-03-14", rules(4, 6), {})
    assert not base["conflicts"] and not base["warnings"]
    start = "2027-02-01"
    change = generate(people, start, "2027-03-14", rules(*after), base["schedule"])
    assert not change["conflicts"]
    assert all(min(codes) == start for codes in change["schedule"].values())
    for day, number in (("2027-02-07", after[0]), ("2027-02-06", after[1]), ("2027-03-14", after[0])):
        assert field(change["schedule"], day) == number


def test_holiday_team_and_compensation():
    people = team(12)
    result = generate(people, "2026-12-21", "2027-01-17", rules(4, 6, holiday="sunday", compensate=True), {})
    assert not result["conflicts"] and not result["warnings"]
    workers = [k for k, v in result["schedule"].items() if v["2026-12-25"] == "T"]
    assert len(workers) == 4
    for ident, codes in result["schedule"].items():
        week = [codes[f"2026-12-{d}"] for d in range(21, 28)]
        assert ("FC" in week) == (ident in workers)
        assert codes["2026-12-25"] in ("T", "FR")
    closed = generate(people, "2026-12-21", "2027-01-17", rules(4, 6, holiday="off"), {})
    assert field(closed["schedule"], "2026-12-25") == 0


def test_status_and_absences_stay_out_of_the_queue():
    people = team(8) + [{**PERSON, "id": "D", "status": "duplado"}, {**PERSON, "id": "A", "status": "afastado"},
                        {**PERSON, "id": "S", "role": "supervisor"}]
    existing = {"Norte1": {"2026-12-26": "FE", "2026-12-27": "FE"}}
    result = generate(people, "2026-12-21", "2026-12-27", rules(4, 8, holiday="sunday"), existing)
    assert "".join(result["schedule"]["D"].values()) == "TDTDTDTDFRFF"
    assert set(result["schedule"]["A"].values()) == {"AF"}
    assert "".join(result["schedule"]["S"].values()) == "TTTTFRFF"
    assert result["schedule"]["Norte1"]["2026-12-27"] == "FE"
    assert any("2026-12-26 · Norte · 7 em campo, pedido 8" in w for w in result["warnings"])


def test_audit_finds_each_break():
    days = [f"2026-12-{d:02}" for d in range(7, 28)]
    codes = dict(zip(days, "TTTTTTT" "FFFTTTT" "TTTTTFF"))
    found = {a["rule"] for a in audit([PERSON], {"T1": codes}, days[0], days[-1])}
    assert found == {"mais de 5 dias seguidos", "2 domingos seguidos", "3 folgas seguidas", "menos de 2 folgas na semana"}


@pytest.mark.skipif(not shutil.which("node"), reason="Requer Node para validar a paridade")
def test_js_matches_python():
    engine = Path(__file__).resolve().parents[1] / "web" / "engine.js"
    people = team(13) + team(9, "Sul") + [{**PERSON, "status": "duplado"}]
    existing = {"Norte3": {"2026-12-29": "AT"}, "Sul2": {f"2027-01-{d:02}": "FE" for d in range(4, 18)}}
    cases = [[a, b, mode, comp] for a, b in ((4, 6), (6, 9), (0, 3), (2, 13)) for mode, comp in
             (("sunday", True), ("off", False), ("normal", False))]
    script = """
    global.window = {};
    require(process.argv[1]);
    const E=window.Engine, {people,existing,cases}=JSON.parse(require("fs").readFileSync(0,"utf8"));
    const result=cases.map(([sunday,saturday,holiday,compensate])=>{
      const base=E.generate(people,"2026-11-30","2027-03-28",{targets:{},holiday:"sunday",compensate:true},existing);
      const r=E.generate(people,"2027-01-11","2027-03-28",{targets:{Norte:{sunday,saturday}},holiday,compensate},base.schedule);
      return [base,r,E.metrics(people[0],r.schedule,"2027-01-23","2027-01-11","2027-03-28"),
        E.audit(people,base.schedule,"2026-12-02","2027-03-01")];
    });
    result.push(E.holidays("2026-01-01","2029-12-31"));
    console.log(JSON.stringify(result));
    """
    observed = json.loads(subprocess.run(["node","-e",script,str(engine)],check=True,encoding="utf8",
        input=json.dumps({"people":people,"existing":existing,"cases":cases}),stdout=subprocess.PIPE).stdout)
    expected = []
    base = generate(people,"2026-11-30","2027-03-28",{"targets":{},"holiday":"sunday","compensate":True},existing)
    for sunday, saturday, mode, comp in cases:
        result = generate(people,"2027-01-11","2027-03-28",rules(sunday,saturday,"Norte",mode,comp),base["schedule"])
        expected.append([base,result,metrics(people[0],result["schedule"],"2027-01-23","2027-01-11","2027-03-28"),
                         audit(people,base["schedule"],"2026-12-02","2027-03-01")])
    expected.append(holidays("2026-01-01","2029-12-31"))
    assert observed == expected
