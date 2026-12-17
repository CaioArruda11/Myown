"""Calendário civil, proposta e indicadores previstos. Datas ISO sem horário."""
from datetime import date, timedelta


FIXED = {
    "01-01": "Confraternização Universal", "04-21": "Tiradentes",
    "05-01": "Dia do Trabalho", "07-09": "Revolução Constitucionalista (SP)",
    "09-07": "Independência do Brasil", "10-12": "Nossa Senhora Aparecida",
    "11-02": "Finados", "11-15": "Proclamação da República",
    "11-20": "Consciência Negra", "12-25": "Natal",
}
WEEK_ZERO = date(2024, 1, 1)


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


def _off(person, current, params):
    anchor = (person["line"] - 1 + params["offset"]) % 7
    if not params["rotate"]:
        return current.weekday() in (anchor, (anchor + 1) % 7)
    week = (current - WEEK_ZERO).days // 7
    gap = 2 + week % 2
    second = anchor + gap if anchor <= 3 else anchor - gap
    return current.weekday() in (anchor, second)


def generate(people, start, end, params, existing):
    dates = holidays(start, end)
    proposed = {p["id"]: {} for p in people}
    conflicts = []
    first = date.fromisoformat(start)
    for index in range((date.fromisoformat(end) - first).days + 1):
        current = first + timedelta(days=index)
        key = current.isoformat()
        workers = 0
        for person in people:
            ident = person["id"]
            previous = existing.get(ident, {}).get(key)
            if previous in ("FC", "FE"):
                code = previous
            elif key in dates and params["holidayOff"]:
                code = "FR"
            else:
                code = "F" if _off(person, current, params) else "T"
            proposed[ident][key] = code
            workers += code == "T"
        if workers < params["minStaff"]:
            conflicts.append(f"{key} · {workers} em trabalho, mínimo de {params['minStaff']}.")
    return {"schedule": proposed, "conflicts": conflicts}


def metrics(person, schedule, today, start, end):
    work = sorted(d for d, code in schedule.get(person["id"], {}).items() if code == "T")
    worked = [d for d in work if d <= today]
    weekends = set()
    for key in work:
        if start <= key <= end:
            day = date.fromisoformat(key)
            if day.weekday() >= 5:
                weekends.add(day - timedelta(days=day.weekday() - 5))
    now = date.fromisoformat(today)
    soon = any(
        (now + timedelta(days=n)).isoformat()[5:] == person.get("birthday")
        for n in range(31)
    )
    return {
        "lastWorked": worked[-1] if worked else None,
        "weekends": len(weekends),
        "remaining": (-len(worked)) % 5 if worked else 5,
        "birthdaySoon": soon,
    }
