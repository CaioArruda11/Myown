"""Calendário civil, fila 5x2 e indicadores previstos. Datas ISO sem horário.

Mesmas regras de web/engine.js. Os testes comparam os dois resultados.
"""
from datetime import date, timedelta
from itertools import combinations


FIXED = {
    "01-01": "Confraternização Universal", "04-21": "Tiradentes",
    "05-01": "Dia do Trabalho", "07-09": "Revolução Constitucionalista (SP)",
    "09-07": "Independência do Brasil", "10-12": "Nossa Senhora Aparecida",
    "11-02": "Finados", "11-15": "Proclamação da República",
    "11-20": "Consciência Negra", "12-25": "Natal",
}
WORK, REST = ("T", "TD", "TR"), ("F", "FR", "FC", "FO")
KEEP = ("FE", "AT", "TR", "AF", "FO", "FT")
MAX_RUN = 5


def _easter(year):
    """Cômputo gregoriano de Meeus/Jones/Butcher."""
    a = year % 19
    b, c = divmod(year, 100)
    h = (19*a + b - b//4 - (b - (b+8)//25 + 1)//3 + 15) % 30
    l = (32 + 2*(b % 4) + 2*(c//4) - h - c % 4) % 7
    month, day = divmod(h + l - 7*((a+11*h+22*l)//451) + 114, 31)
    return date(year, month, day + 1)


def holidays(start, end):
    dates = {}
    for year in range(int(start[:4]), int(end[:4]) + 1):
        dates.update({f"{year}-{key}": label for key, label in FIXED.items()})
        dates[(_easter(year) - timedelta(days=2)).isoformat()] = "Paixão de Cristo"
    return {key: dates[key] for key in sorted(dates) if start <= key <= end}


def _add(key, days):
    return (date.fromisoformat(key) + timedelta(days=days)).isoformat()


def _dow(key):
    return date.fromisoformat(key).weekday()


def limits(n, sunday, saturday):
    """O domingo cabe até metade da área: quem trabalha num domingo folga no seguinte."""
    half = n // 2
    if sunday > half:
        return f"domingo aceita até {half} (metade de {n})"
    if saturday > n:
        return f"sábado aceita até {n}"
    if saturday < sunday:
        return "sábado precisa ser igual ou maior que o domingo"
    return ""


def _spread(count, total, i):
    return (i + 1) * count // total > i * count // total


def queue(n, sunday, saturday):
    """Uma semana-padrão por pessoa. Cada linha guarda os dois dias de folga (0 = segunda)."""
    both = min(max((n + 2) // 4, n - sunday - saturday), n - 2*sunday, n - saturday)
    only_sat, sun_off = n - saturday - both, n - sunday - both
    units = both + sun_off
    kinds, u, pair = [], 0, 0
    for i in range(units):
        if _spread(both, units, i):
            kinds.append("SD")
            continue
        if _spread(sunday, sun_off, u):
            kinds.append("US" if _spread(only_sat, sunday, pair) else "UU")
            pair += 1
        u += 1
        kinds.append("UD")
    days, load = [[] for _ in kinds], [0]*5

    def choices(i):
        if kinds[i] == "US":
            return [[1], [2], [3]]
        if kinds[i] == "UU":
            following = days[(i+1) % n]
            return [c for c in ([1, 3], [2, 4], [1, 4])
                    if not following or 6 - c[1] + following[0] <= MAX_RUN]
        before = (i-1) % n
        if kinds[before] not in ("US", "UU"):
            return [[1], [2], [3], [4]]
        tail = 1 if kinds[before] == "US" else 6 - (days[before][1] if days[before] else 4)
        return [[k] for k in range(5) if tail + k <= MAX_RUN]

    for _ in range(3):
        for i in range(n):
            if kinds[i] == "SD":
                continue
            for k in days[i]:
                load[k] -= 1
            near = days[(i-1) % n] + days[(i+1) % n]
            days[i] = min(choices(i), key=lambda c: sum(2*load[k] + (3 if k in near else 0) for k in c))
            for k in days[i]:
                load[k] += 1
    weekend = {"SD": [5, 6], "US": [5], "UD": [6], "UU": []}
    return [days[i] + weekend[kind] for i, kind in enumerate(kinds)]


def _seats(team, lines, monday, existing):
    """Encaixa cada pessoa numa linha sem quebrar as regras na virada.

    O fim de semana da linha não muda, só o dia útil de folga da primeira semana pode ser outro.
    """
    n, past = len(team), []
    for rank, p in enumerate(team):
        codes = existing.get(p["id"], {})
        sunday = codes.get(_add(monday, -1))
        tail = 0
        while tail < 14 and codes.get(_add(monday, -1-tail)) in WORK:
            tail += 1
        single = next((w for w in range(1, 13) if codes.get(_add(monday, -7*w+5)) in REST
                       and codes.get(_add(monday, -7*w+6)) in REST), 99)
        past.append({"rank": rank, "tail": tail, "single": single,
                     "known": bool(sunday), "rested": sunday in REST})
    if not any(p["known"] for p in past):
        return [(i, lines[i]) for i in range(n)]

    def safe(p, week, following):
        if p["tail"] and 6 not in week:
            return False
        work, before = p["tail"], p["rested"]
        for i in range(14):
            off = i in week if i < 7 else i-7 in following
            work = 0 if off else work + 1
            if work > MAX_RUN or (off and before and i % 7 != 6):
                return False
            before = off
        return True

    memo = {}

    def options(p, i, extra):
        key = (p["rank"], i, extra)
        if key not in memo:
            weekend = [k for k in lines[i] if k > 4]
            weeks = [list(c)+weekend for c in combinations(range(5), 2-len(weekend)+extra)]
            if p["known"]:
                memo[key] = [w for w in weeks if safe(p, w, lines[(i+1) % n])]
            else:
                memo[key] = [] if extra else [lines[i]]
        return memo[key]

    wait = [next((j for j in range(n) if lines[(i+j) % n][0] == 5), n) for i in range(n)]
    order = sorted(range(n), key=lambda i: (wait[i], i))
    owner = [-1]*n

    def place(p, extra, seen):
        for i in order:
            if i in seen or not (options(p, i, 0) or (extra and options(p, i, 1))):
                continue
            seen.add(i)
            if owner[i] < 0 or place(past[owner[i]], extra, seen):
                owner[i] = p["rank"]
                return True
        return False

    waiting = sorted(past, key=lambda p: (-p["tail"], -p["single"], p["rank"]))
    for extra in (0, 1):
        waiting = [p for p in waiting if not place(p, extra, set())]
    for p in waiting:
        owner[owner.index(-1)] = p["rank"]
    load, result = [0]*7, [None]*n
    for i, rank in enumerate(owner):
        weeks = options(past[rank], i, 0) or options(past[rank], i, 1) or [lines[i]]
        first = min(weeks, key=lambda week: sum(load[k] for k in week if k < 5))
        for k in first:
            load[k] += 1
        result[rank] = (i, first)
    return result


def _is_tech(p):
    return (p.get("role") or "tecnico") == "tecnico"


def _is_active(p):
    return _is_tech(p) and (p.get("status") or "ativo") == "ativo"


def generate(people, start, end, params, existing):
    monday, last = _add(start, -_dow(start)), _add(end, 6-_dow(end))
    schedule, conflicts, warnings, plan, areas = {}, [], [], {}, {}
    mode = params["holiday"]
    off = holidays(monday, last) if mode != "normal" else {}
    size = (date.fromisoformat(last) - date.fromisoformat(monday)).days + 1
    dates = [_add(monday, i) for i in range(size)]

    def kept(p, d):
        code = existing.get(p["id"], {}).get(d)
        return code if code in KEEP else None

    for p in people:
        schedule[p["id"]] = {}
        if _is_active(p):
            areas.setdefault(p["area"], []).append(p)
            continue
        work, away = ("TD" if _is_tech(p) else "T"), p.get("status") == "afastado"
        plan[p["id"]] = {d: kept(p, d) or ("AF" if away else "FR" if d in off else "F" if _dow(d) > 4 else work)
                         for d in dates}
    for area in sorted(areas):
        team = sorted(areas[area], key=lambda p: p["line"])
        n = len(team)
        goal = params.get("targets", {}).get(area) or {"sunday": n//3, "saturday": n//2}
        sunday, saturday = goal["sunday"], goal["saturday"]
        problem = limits(n, sunday, saturday)
        if problem:
            conflicts.append(f"{area} · {problem}.")
            continue
        lines = queue(n, sunday, saturday)
        for p, (line, first) in zip(team, _seats(team, lines, monday, existing)):
            plan[p["id"]] = {
                d: kept(p, d) or ("F" if _dow(d) in (first if i < 7 else lines[(line + i//7) % n]) else "T")
                for i, d in enumerate(dates)}
            if len(first) > 2:
                warnings.append(f"{monday} · {p.get('name') or p['id']} · 3 folgas na semana da virada.")
        need = 0 if mode == "off" else sunday
        for d in off:
            turn = len(holidays("2026-01-01", d))
            ranked = [team[i] for i in sorted(range(n), key=lambda i: (i - turn*max(need, 1)) % n)]
            chosen = [p for p in ranked if plan[p["id"]][d] == "T"][:need]
            for p in team:
                if p not in chosen and plan[p["id"]][d] in ("T", "F"):
                    plan[p["id"]][d] = "FR"
            if not params["compensate"]:
                continue
            for p in chosen:
                codes, options = plan[p["id"]], []
                before = existing.get(p["id"], {})
                for k in range(5):
                    day = _add(d, k-_dow(d))
                    if codes[day] != "T" or day in off or day < start:
                        continue
                    run = 1
                    for step in (-1, 1):
                        x = _add(day, step)
                        while codes.get(x, before.get(x)) in REST:
                            run, x = run+1, _add(x, step)
                    resting = sum(plan[q["id"]][day] in REST for q in team)
                    options.append(((1000 if run > 2 else run*100) + resting, day))
                if options:
                    codes[min(options)[1]] = "FC"
                else:
                    warnings.append(f"{d} · {p.get('name') or p['id']} · sem dia livre para a folga compensatória.")
        for d in dates:
            if not start <= d <= end:
                continue
            goal_day = need if d in off else saturday if _dow(d) == 5 else sunday if _dow(d) == 6 else 0
            field = sum(plan[p["id"]][d] == "T" for p in team)
            if field < goal_day:
                warnings.append(f"{d} · {area} · {field} em campo, pedido {goal_day}.")
    joined = {}
    for p in people:
        ident = p["id"]
        schedule[ident] = {d: code for d, code in plan.get(ident, {}).items() if start <= d <= end}
        joined[ident] = {**existing.get(ident, {}), **schedule[ident]}
    conflicts += [f"{a['date']} · {a['name']} · {a['rule']}." for a in audit(people, joined, start, end)]
    return {"schedule": schedule, "conflicts": conflicts, "warnings": warnings}


def audit(people, schedule, start, end):
    """Confere a grade pronta. Serve para a prévia e para os alertas da gestão."""
    found = []
    size = (date.fromisoformat(end) - date.fromisoformat(start)).days + 8
    for p in people:
        if not _is_active(p):
            continue
        codes, seen = schedule.get(p["id"], {}), set()

        def flag(day, rule):
            if rule not in seen:
                seen.add(rule)
                found.append({"id": p["id"], "name": p.get("name") or p["id"], "date": day, "rule": rule})

        work = free = rest = 0
        for i in range(size):
            d = _add(start, i-7)
            code, dow = codes.get(d), _dow(d)
            if dow == 0:
                rest = 0
            work = work+1 if code in WORK else 0
            free = free+1 if code == "F" else 0
            rest += code not in WORK
            if d < start:
                continue
            if work > MAX_RUN:
                flag(d, "mais de 5 dias seguidos")
            if free > 2:
                flag(d, "3 folgas seguidas")
            if dow != 6:
                continue
            if code in WORK and codes.get(_add(d, -7)) in WORK:
                flag(d, "2 domingos seguidos")
            if rest < 2:
                flag(d, "menos de 2 folgas na semana")
    return found


def metrics(person, schedule, today, start, end):
    codes = schedule.get(person["id"], {})
    work = sorted(d for d, code in codes.items() if code in WORK)
    worked = [d for d in work if d <= today]
    weekends = {_add(d, 5-_dow(d)) for d in work if start <= d <= end and _dow(d) > 4}
    streak = 0
    while streak < MAX_RUN and codes.get(_add(today, -streak)) in WORK:
        streak += 1
    return {
        "lastWorked": worked[-1] if worked else None,
        "weekends": len(weekends),
        "remaining": MAX_RUN - streak,
        "birthdaySoon": any(_add(today, n)[5:] == person.get("birthday") for n in range(31)),
    }
