"""Exercita ASGI, assinatura, cadastro e chamadas HTTP em memória, sem credenciais externas."""
from datetime import datetime, timedelta, timezone
from io import BytesIO
import json
from types import SimpleNamespace
from uuid import UUID

from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
import httpx
import jwt
from openpyxl import Workbook
import pytest

from api.app import create_app
from api.microsoft import DEFAULTS, MicrosoftBackend, parse_roster
from api.service import Conflict, Denied, today_sp


def uid(number):
    return str(UUID(int=number))


DIRECTORY = [
    dict(id="C",oid=uid(11),role="coordenador",parent=None,name="Gestor Um",area="Teste",line=1),
    dict(id="S",oid=uid(12),role="supervisor",parent="C",name="Gestor Dois",area="Teste",line=2),
    dict(id="0007",oid=uid(13),role="tecnico",parent="S"),
]
ROW = ["0007","Técnico Teste","Campo","Gestor Dois","Gestor Um","14/02/1995",3]


def spreadsheet(rows):
    workbook = Workbook()
    workbook.active.title = "Equipe"
    workbook.active.append(list(DEFAULTS.values()))
    for row in rows:
        workbook.active.append(row)
    output = BytesIO()
    workbook.save(output)
    return output.getvalue()


@pytest.mark.parametrize("rows",[[ROW,ROW],[["07",*ROW[1:]]],[ROW[:3]+["Outro gestor"]+ROW[4:]],
                                [ROW[:4]+["Outro nome"]+ROW[5:]],[ROW[:5]+["=TODAY()",3]],[]])
def test_excel_rejects_broken_links(rows):
    with pytest.raises(Denied):
        parse_roster(spreadsheet(rows), DIRECTORY, "Equipe", DEFAULTS)


def test_duplicate_manager_name_denied():
    duplicate = {**DIRECTORY[1],"id":"S2","oid":uid(88)}
    with pytest.raises(Denied):
        parse_roster(spreadsheet([ROW]),DIRECTORY+[duplicate],"Equipe",DEFAULTS)


@pytest.fixture(scope="module")
def signing():
    return rsa.generate_private_key(public_exponent=65537,key_size=2048)


@pytest.fixture
def backend(tmp_path,signing):
    path = tmp_path/"test-directory.json"
    path.write_text(json.dumps(DIRECTORY),encoding="utf-8")
    env = {"ENTRA_TENANT_ID":uid(1),"ENTRA_API_CLIENT_ID":uid(2),"ENTRA_SPA_CLIENT_ID":uid(3),
           "GRAPH_CLIENT_ID":uid(4),"GRAPH_CLIENT_SECRET":"placeholder","SP_DRIVE_ID":"d",
           "SP_ROSTER_ITEM_ID":"staff","SP_OUTPUT_FOLDER_ID":"out","SP_ROSTER_SHEET":"Equipe",
           "ESCALA_IDENTITY_FILE":str(path)}
    files = {}
    def handler(r):
        if r.url.host=="login.microsoftonline.com":
            assert b"client_credentials" in r.content
            return httpx.Response(200,json={"access_token":"graph-test"})
        if r.url.host=="documents.sharepoint.com":
            assert "Authorization" not in r.headers
            return httpx.Response(200,content=spreadsheet([ROW]))
        assert r.url.host=="graph.microsoft.com"
        assert r.headers["Authorization"]=="Bearer graph-test"
        path=r.url.path
        if path.endswith("/staff/content"):
            return httpx.Response(302,headers={"location":"https://documents.sharepoint.com/test"})
        if path.endswith("/out/children"):
            return httpx.Response(200,json={"value":[{"name":k,"id":k,"file":{}} for k in files]})
        if r.method=="PUT":
            assert "/out:/escala-" in path
            assert r.url.params["@microsoft.graph.conflictBehavior"]=="fail"
            assert r.headers["If-None-Match"]=="*"
            name=path.split("/")[-2].rstrip(":")
            if name in files:
                return httpx.Response(409)
            files[name]=r.content
            return httpx.Response(201,json={"name":name})
        return httpx.Response(200,content=files[path.split("/")[-2]])
    http=httpx.Client(transport=httpx.MockTransport(handler))
    public=signing.public_key()
    keys=SimpleNamespace(get_signing_key_from_jwt=lambda _:SimpleNamespace(key=public))
    return MicrosoftBackend(env,http,keys),files


def signed(key,**changes):
    now=int(datetime.now(timezone.utc).timestamp())
    claims=dict(iss=f"https://login.microsoftonline.com/{uid(1)}/v2.0",aud=uid(2),azp=uid(3),
                tid=uid(1),ver="2.0",oid=uid(12),scp="Escalas.Access",iat=now,nbf=now,exp=now+300)
    return jwt.encode({**claims,**changes},key,algorithm="RS256",headers={"kid":"fixture"})


@pytest.mark.parametrize("changes",[dict(iss="https://example.invalid"),dict(aud=uid(9)),
    dict(tid=uid(9)),dict(azp=uid(9)),dict(oid="invalid"),dict(exp=1),dict(idtyp="app"),
    dict(ver="1.0"),dict(scp="Escalas.Access.Outro"),dict(nbf=4102444800)])
def test_reject_bad_claims(signing,backend,changes):
    with pytest.raises(ValueError):
        backend[0].verify(signed(signing,**changes))


def test_reject_wrong_key(backend):
    with pytest.raises(ValueError):
        backend[0].verify(signed(rsa.generate_private_key(public_exponent=65537,key_size=2048)))


def test_graph_and_microsoft_flow(signing,backend):
    store, files = backend
    api = TestClient(create_app(store))
    start = (today_sp()+timedelta(days=-today_sp().weekday() % 7)).isoformat()
    end = (today_sp()+timedelta(days=36)).isoformat()
    url = f"/api/state?start={start}&end={end}"
    headers = {"Authorization":"Bearer "+signed(signing,role="coordenador")}
    state = api.get(url,headers=headers)
    assert state.status_code == 200
    assert [p["id"] for p in state.json()["people"]]==["S","0007"]
    assert "1995" not in state.text and uid(12) not in state.text
    req = {"version":state.json()["version"],"start":start,"end":end,"ids":["0007"],
           "params":{"targets":{},"holiday":"sunday","compensate":True}}
    review=api.post("/api/preview",headers=headers,json=req)
    assert review.status_code==200 and not files
    published=api.post("/api/publish",headers=headers,json=req)
    assert published.json()==review.json() and len(files)==1
    assert store.load()[0]["params"]["S"]==req["params"]
    result=api.get(url,headers={"Authorization":"Bearer "+signed(signing,oid=uid(13))})
    assert result.json()["schedule"]==review.json()["schedule"]
    assert api.post("/api/publish",headers=headers,json=req).status_code==409
    with pytest.raises(Conflict):
        store.save({"schedule":{},"params":{}},None)
    assert len(files)==1
    assert all(b"1995" not in content and b"oid" not in content for content in files.values())
    another = {**req,"version":api.get(url,headers=headers).json()["version"]}
    assert api.post("/api/publish",headers=headers,json=another).status_code==200
    assert len(files)==2 and store.load()[1]=="2"
