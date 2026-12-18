from copy import deepcopy
from datetime import timedelta

from fastapi.testclient import TestClient
import pytest

from api.app import create_app
from api.service import Conflict, today_sp


START = today_sp().isoformat()
MONDAY = (today_sp()+timedelta(days=-today_sp().weekday() % 7)).isoformat()
END = (today_sp()+timedelta(days=28)).isoformat()
URL = f"/api/state?start={START}&end={END}"
RULES = {"targets":{"Teste":{"sunday":0,"saturday":1}},"holiday":"sunday","compensate":True}


class Memory:
    """Somente para testes. Cada credencial fictícia representa uma identidade verificada."""
    def __init__(self):
        self.db = {"schedule":{"T9":{START:"FC"},"T1":{"2020-01-01":"T"}}}
        self.rev = 1
        self.people = []
        for ident,parent in [("C1",None),("C2",None),("S1","C1"),("S2","C1"),("S9","C2"),
                             ("T1","S1"),("T2","S1"),("T3","S2"),("T9","S9")]:
            role={"T":"tecnico","S":"supervisor","C":"coordenador"}[ident[0]]
            self.people.append(dict(id=ident,oid="object-"+ident,name="Mesmo Nome",parent=parent,
                                    role=role,area="Teste",birthday="03-19",line=len(self.people)+1))

    def roster(self):
        return self.people

    def verify(self,token):
        if token=="invalid":
            raise ValueError()
        return "object-"+token

    def load(self):
        return deepcopy(self.db),str(self.rev)

    def save(self,data,version):
        if str(self.rev)!=version:
            raise Conflict()
        self.db=deepcopy(data)
        self.rev+=1


def client(store, actor):
    return TestClient(create_app(store),headers={"Authorization":"Bearer "+actor})


def request(c, ids):
    return {"start":MONDAY,"end":END,"ids":ids,"params":RULES,
            "version":c.get(URL).json()["version"]}


@pytest.mark.parametrize(("actor","scope"),[
    ("T1",{"T1"}),("S1",{"S1","T1","T2"}),("C1",{"C1","S1","S2","T1","T2","T3"})])
def test_scope_and_minimization(actor,scope):
    store=Memory()
    c=client(store,actor)
    r=c.get(URL+"&role=coordenador&name=Mesmo%20Nome&id=T9")
    assert r.status_code==200 and r.headers["cache-control"]=="no-store"
    data=r.json()
    assert {p["id"] for p in data["people"]}==set(data["schedule"])==set(data["metrics"])==scope
    assert "03-19" not in str(data["people"]) and "object-" not in str(data)
    assert "T9" not in data["schedule"]


@pytest.mark.parametrize(("actor","target"),[("T1","T1"),("T1","T9"),("S1","T3"),("S1","C1"),("C1","S9")])
def test_cross_access(actor,target):
    store=Memory()
    c=client(store,actor)
    body=request(c,[target])
    for route in ("preview","publish"):
        assert c.post("/api/"+route,json=body).status_code==403
    assert store.rev==1


def test_end_to_end_and_concurrent_writes():
    store=Memory()
    c=client(store,"S1")
    body=request(c,["T1","S1"])
    preview=c.post("/api/preview",json=body)
    assert preview.status_code==200 and store.rev==1
    assert c.post("/api/publish",json=body).json()==preview.json()
    assert c.post("/api/publish",json=body).status_code==409
    assert store.db["schedule"]["T9"]=={START:"FC"}
    assert "2020-01-01" in store.db["schedule"]["T1"]
    own=client(store,"T1").get(URL).json()
    assert own["alerts"]==[] and own["targets"]==[{"area":"Teste","from":MONDAY,"holiday":"sunday","sunday":0,"saturday":1}]
    assert own["schedule"]["T1"]==preview.json()["schedule"]["T1"]
    assert own["params"]=={} and c.get(URL).json()["params"]==RULES
    other=client(store,"C1")
    body=request(other,["T3","S2"])
    assert other.post("/api/publish",json=body).status_code==200
    assert set(store.db["params"])=={"C1","S1"}


def test_conflicts_invalid_ranges_and_untrusted_fields():
    store=Memory()
    c=client(store,"C1")
    body=request(c,["T1"])
    bad={**RULES,"targets":{"Teste":{"sunday":1,"saturday":1}}}
    assert c.post("/api/publish",json={**body,"params":bad}).json()["conflicts"]
    for extra in ({"role":"coordenador"},{"schedule":{}},{"ids":[]},{"start":"2020-01-01"},
                  {"ids":["T1","T1"]},{"params":{**RULES,"compensate":"false"}},{"params":{**RULES,"holiday":"x"}},
                  {"params":{**RULES,"targets":{"Teste":{"sunday":-1,"saturday":1}}}},
                  {"start":(today_sp()+timedelta(days=-today_sp().weekday() % 7 + 1)).isoformat()}):
        assert c.post("/api/publish",json={**body,**extra}).status_code==422
    assert store.rev==1


def test_auth_fails_closed():
    store=Memory()
    assert TestClient(create_app(store)).get(URL).status_code==401
    assert client(store,"invalid").get(URL).status_code==401
    assert client(store,"unknown").get(URL).status_code==403
    store.people[-1]["oid"]=store.people[0]["oid"]
    assert client(store,"C1").get(URL).status_code==403
    store=Memory()
    store.people[-1]["parent"]="C1"
    assert client(store,"S1").get(URL).status_code==403


def test_race_and_graph_outage():
    store=Memory()
    c=client(store,"S1")
    body=request(c,["T1"])
    def fail(*args):
        raise Conflict()
    store.save=fail
    assert c.post("/api/publish",json=body).status_code==409
    store.roster=lambda: 1/0
    assert c.get(URL).status_code==503
