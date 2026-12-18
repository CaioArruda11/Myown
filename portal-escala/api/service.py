"""Autorização, validação da hierarquia e publicação de um recorte da escala."""
from copy import deepcopy
from datetime import date, datetime, timedelta
from hashlib import sha256
import json
import re
from zoneinfo import ZoneInfo

from . import engine


class Denied(Exception):
    pass


class Conflict(Exception):
    pass


class Invalid(Exception):
    pass


def today_sp():
    return datetime.now(ZoneInfo("America/Sao_Paulo")).date()


def check_range(start, end, write=False):
    if not all(re.fullmatch(r"\d{4}-\d{2}-\d{2}", s) for s in (start, end)):
        raise Invalid()
    try:
        first, last = date.fromisoformat(start), date.fromisoformat(end)
    except ValueError as exc:
        raise Invalid() from exc
    today = today_sp()
    if not 0 <= (last-first).days < 100 or first < today-timedelta(days=0 if write else 6):
        raise Invalid()
    if last > today + timedelta(days=92):
        raise Invalid()
    # A fila nova sempre começa numa segunda-feira, sem mexer na semana em curso.
    if write and first.weekday() != 0:
        raise Invalid()


def authorized(roster, oid):
    # Falhar em dados ambíguos evita escolher o primeiro homônimo ou vínculo duplicado.
    by_id = {p["id"]: p for p in roster}
    by_oid = {p["oid"]: p for p in roster}
    if not oid or oid not in by_oid or len(by_id) != len(roster) or len(by_oid) != len(roster):
        raise Denied()
    parent_roles = {"supervisor":"coordenador", "tecnico":"supervisor"}
    for p in roster:
        if not p["oid"] or not p["id"] or p["id"] in ("__proto__","constructor","prototype"):
            raise Denied()
        if p["role"] == "coordenador":
            if p["parent"] is not None:
                raise Denied()
        elif p["role"] not in parent_roles or by_id.get(p["parent"], {}).get("role") != parent_roles[p["role"]]:
            raise Denied()
    actor = by_oid[oid]
    result = [actor]
    if actor["role"] in ("supervisor", "coordenador"):
        direct = [p for p in roster if p["parent"] == actor["id"]]
        result.extend(direct)
        if actor["role"] == "coordenador":
            direct_ids = {p["id"] for p in direct}
            result.extend(p for p in roster if p["parent"] in direct_ids)
    return result


class Session:
    def __init__(self, backend, oid):
        self.backend = backend
        self.scope = authorized(backend.roster(), oid)
        self.actor = self.scope[0]
        self.by_id = {p["id"]:p for p in self.scope}
        self.db, self.revision = backend.load()
        version_input = json.dumps([self.revision, self.scope], sort_keys=True)
        self.version = sha256(version_input.encode()).hexdigest()
        self.schedule = self.db.get("schedule", {})

    def state(self, start, end):
        check_range(start, end)
        people, metrics, schedule = [], {}, {}
        today = today_sp().isoformat()
        for p in self.scope:
            ident = p["id"]
            item = {k:p[k] for k in ("id","name","role","area","line")}
            item["status"] = p.get("status") or "ativo"
            item["parent"] = p["parent"] if p["parent"] in self.by_id else None
            people.append(item)
            metrics[ident] = engine.metrics(p, self.schedule, today, start, end)
            schedule[ident] = {d:code for d,code in self.schedule.get(ident,{}).items() if start<=d<=end}
        areas = {p["area"] for p in self.scope}
        return {
            "alerts": engine.audit(self.scope, self.schedule, start, end),
            "targets": [t for t in self.db.get("targets",[]) if t["area"] in areas],
            "me": self.actor["id"], "people": people, "version": self.version,
            "params": self.db.get("params",{}).get(self.actor["id"],{}),
            "schedule": schedule, "metrics": metrics,
            "holidays": engine.holidays(start,(today_sp()+timedelta(days=370)).isoformat()),
        }

    def generate(self, req, publish):
        if self.actor["role"] not in ("supervisor","coordenador"):
            raise Denied()
        if any(ident not in self.by_id for ident in req.ids):
            raise Denied()
        if len(set(req.ids)) != len(req.ids):
            raise Invalid()
        check_range(req.start,req.end,write=True)
        if req.version != self.version:
            raise Conflict()
        params = req.params.model_dump()
        result = engine.generate([self.by_id[i] for i in req.ids],req.start,req.end,params,self.schedule)
        if publish and not result["conflicts"]:
            updated = deepcopy(self.db)
            for ident, days in result["schedule"].items():
                updated.setdefault("schedule",{}).setdefault(ident,{}).update(days)
            chosen = {self.by_id[i]["area"] for i in req.ids if engine._is_active(self.by_id[i])}
            for area in sorted(chosen & params["targets"].keys()):
                updated.setdefault("targets",[]).append(
                    {"area":area,"from":req.start,"holiday":params["holiday"],**params["targets"][area]})
            updated.setdefault("params",{})[self.actor["id"]] = params
            self.backend.save(updated,self.revision)
        return result
