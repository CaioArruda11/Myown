import json
from pathlib import Path
import shutil
import subprocess

import pytest

from api.engine import generate, holidays, metrics


PERSON = {"id": "T1", "line": 1, "birthday": "01-02"}
PARAMS = {"holidayOff": False, "minStaff": 0, "rotate": False, "offset": 0}


def test_calendar():
    calendar = holidays("2026-01-01", "2027-04-01")
    assert "SP" in calendar["2026-07-09"]
    assert calendar["2026-04-03"] == calendar["2027-03-26"] == "Paixão de Cristo"
    assert "2026-11-20" in calendar and "2027-01-01" in calendar
    assert "2026-12-24" not in calendar


def test_pair_and_cycle_cross_monday():
    schedule = {"T1": {"2026-12-19": "T", "2026-12-20": "T", "2026-12-21": "T",
                       "2026-12-22": "F", "2026-12-26": "T"}}
    result = metrics(PERSON, schedule, "2026-12-22", "2026-12-19", "2026-12-26")
    assert result == {"lastWorked":"2026-12-21","remaining":2,"weekends":2,"birthdaySoon":True}
    assert not metrics(PERSON, schedule, "2026-09-01", "2026-12-20", "2026-12-20")["birthdaySoon"]
    assert metrics(PERSON, schedule, "2026-12-22", "2026-12-20", "2026-12-20")["weekends"] == 1


@pytest.mark.parametrize("rotate", [True, False])
def test_five_two_and_offsets(rotate):
    people = [{"id":str(i),"line":i} for i in range(1, 8)]
    result = generate(people, "2026-12-14", "2027-01-10", {**PARAMS,"rotate":rotate}, {})
    for plan in result["schedule"].values():
        pattern = "".join(plan.values())
        assert "TTTTTT" not in pattern
        for start in range(0, 28, 7):
            assert pattern[start:start+7].count("T") == 5
        assert (pattern[:7] != pattern[7:14]) == rotate
    assert result["schedule"]["1"] != result["schedule"]["2"]


def test_preserve_exceptions_and_block_coverage():
    current = {"T1":{"2026-12-23":"FE","2026-12-24":"FC"}}
    result = generate([PERSON],"2026-12-23","2026-12-25",{**PARAMS,"holidayOff":True,"minStaff":1},current)
    assert list(result["schedule"]["T1"].values()) == ["FE","FC","FR"]
    assert len(result["conflicts"]) == 3


@pytest.mark.skipif(not shutil.which("node"), reason="Requer Node para validar a paridade")
def test_js_matches_python():
    engine = Path(__file__).resolve().parents[1] / "web" / "engine.js"
    script = """
    global.window = {};
    require(process.argv[1]);
    const {generate,holidays,metrics}=window.Engine;
    const people=[{id:"T1",line:1,birthday:"01-02"},{id:"T2",line:6}];
    const result=[];
    for (const rotate of [true,false]) {
      const r=generate(people,"2026-12-01","2027-03-31",{offset:1,rotate,minStaff:1,holidayOff:true},{});
      result.push(r,metrics(people[0],r.schedule,"2026-12-23","2026-12-01","2027-03-31"));
    }
    result.push(holidays("2026-01-01","2029-12-31"));
    console.log(JSON.stringify(result));
    """
    observed = json.loads(subprocess.check_output(["node","-e",script,str(engine)]))
    expected = []
    for rotate in [True, False]:
        result = generate([PERSON,{"id":"T2","line":6}],"2026-12-01","2027-03-31",
                          {"offset":1,"rotate":rotate,"minStaff":1,"holidayOff":True},{})
        expected.extend([result,metrics(PERSON,result["schedule"],"2026-12-23","2026-12-01","2027-03-31")])
    expected.append(holidays("2026-01-01","2029-12-31"))
    assert observed == expected
