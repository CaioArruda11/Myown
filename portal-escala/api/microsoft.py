"""Adaptador privado. Credenciais, diretório de identidades e cadastro ficam no servidor."""
from datetime import date, datetime
from io import BytesIO
import json
import os
from pathlib import Path
import re
import unicodedata
from urllib.parse import quote, urlsplit
from uuid import UUID
from zipfile import ZipFile

import httpx
import jwt
from openpyxl import load_workbook

from .service import Conflict, Denied, authorized

GRAPH = "https://graph.microsoft.com/v1.0"
DEFAULTS = {
    "id":"Matrícula", "name":"Nome", "area":"Área", "supervisor":"Supervisor",
    "coordinator":"Coordenador", "birthday":"Data de nascimento", "line":"Linha na fila",
}
SNAPSHOT = re.compile(r"escala-(\d{10})\.json")
MAX_FILE = 25 * 1024 * 1024


def guid(value):
    return str(UUID(value))


def required(env, key):
    value = env[key].strip()
    if not value:
        raise ValueError("Configuração incompleta")
    return value


def normalized(value):
    if not isinstance(value,str) or not value.strip():
        raise Denied()
    return unicodedata.normalize("NFC"," ".join(value.split())).casefold()


def birth(value):
    if value is None or value == "":
        return None
    if isinstance(value,str):
        value = datetime.strptime(value,"%d/%m/%Y")
    if not isinstance(value,date):
        raise Denied()
    return value.strftime("%m-%d")


def parse_roster(raw, directory, sheet, columns):
    """O Excel confirma vínculos. Somente o mapa administrativo fornece IDs e papéis."""
    if set(columns)!=set(DEFAULTS) or len(set(columns.values()))!=len(DEFAULTS):
        raise Denied()
    by_id = {}
    for entry in directory:
        ident = entry["id"]
        if not isinstance(ident,str) or not ident.strip() or ident!=ident.strip() or len(ident)>100 or ident in by_id:
            raise Denied()
        by_id[ident] = dict(entry,oid=guid(entry["oid"]))
    if not by_id:
        raise Denied()
    # Valida toda a cadeia, inclusive eventuais duplicações de identidade.
    authorized(list(by_id.values()),next(iter(by_id.values()))["oid"])
    managers = [p for p in by_id.values() if p["role"] != "tecnico"]
    names = set()
    result = []
    for p in managers:
        key = p["role"],normalized(p["name"])
        if key in names or type(p["line"]) is not int or p["line"]<1:
            raise Denied()
        names.add(key)
        normalized(p["area"])
        result.append({**p,"birthday":birth(p.get("birthday"))})
    with ZipFile(BytesIO(raw)) as archive:
        if sum(f.file_size for f in archive.infolist()) > 100*1024*1024:
            raise Denied()
    workbook = load_workbook(BytesIO(raw),read_only=True,data_only=False,keep_links=False)
    seen = set()
    try:
        rows = workbook[sheet].iter_rows()
        headings = [cell.value for cell in next(rows)]
        if any(headings.count(v)!=1 for v in columns.values()):
            raise Denied()
        indexes = {k:headings.index(v) for k,v in columns.items()}
        for row in rows:
            if all(cell.value is None for cell in row):
                continue
            if any(row[i].data_type in {"f","e"} for i in indexes.values()):
                raise Denied()
            values = {k:row[i].value for k,i in indexes.items()}
            ident = values["id"]
            if type(ident) is int:
                ident = str(ident)
            if not isinstance(ident,str) or ident in seen or ident not in by_id:
                raise Denied()
            p = by_id[ident]
            if p["role"]!="tecnico":
                raise Denied()
            supervisor = by_id[p["parent"]]
            coordinator = by_id[supervisor["parent"]]
            for field, manager in (("supervisor",supervisor),("coordinator",coordinator)):
                if normalized(values[field])!=normalized(manager["name"]):
                    raise Denied()
            if type(values["line"]) is not int or values["line"]<1:
                raise Denied()
            for field in ("name","area"):
                normalized(values[field])
            seen.add(ident)
            result.append({**p,"name":values["name"],"area":values["area"],
                           "line":values["line"],"birthday":birth(values["birthday"])})
    finally:
        workbook.close()
    if seen != {ident for ident,p in by_id.items() if p["role"]=="tecnico"}:
        raise Denied()
    return result


class MicrosoftBackend:
    def __init__(self, env=None, http=None, jwks=None):
        env = os.environ if env is None else env
        self.tenant = guid(required(env,"ENTRA_TENANT_ID"))
        self.audience = guid(required(env,"ENTRA_API_CLIENT_ID"))
        self.spa = guid(required(env,"ENTRA_SPA_CLIENT_ID"))
        self.app = guid(required(env,"GRAPH_CLIENT_ID"))
        if len({self.audience,self.spa,self.app})!=3:
            raise ValueError("Use registros separados.")
        self.secret = required(env,"GRAPH_CLIENT_SECRET")
        self.scope = env.get("ENTRA_SCOPE","Escalas.Access")
        self.login = f"https://login.microsoftonline.com/{self.tenant}"
        self.jwks = jwks or jwt.PyJWKClient(
            self.login+"/discovery/v2.0/keys",timeout=10,lifespan=1800)
        self.item = required(env,"SP_ROSTER_ITEM_ID")
        self.folder = required(env,"SP_OUTPUT_FOLDER_ID")
        if self.item == self.folder:
            raise ValueError("Escolha uma pasta de saída separada.")
        self.root = GRAPH+"/drives/"+quote(required(env,"SP_DRIVE_ID"),safe="")+"/items/"
        self.sheet = required(env,"SP_ROSTER_SHEET")
        self.columns = {**DEFAULTS,**json.loads(env.get("SP_ROSTER_COLUMNS","{}"))}
        self.identity_file = Path(required(env,"ESCALA_IDENTITY_FILE"))
        self.http = http or httpx.Client(timeout=25,follow_redirects=False)

    def verify(self, token):
        try:
            header = jwt.get_unverified_header(token)
            if header.get("alg")!="RS256" or not header.get("kid"):
                raise ValueError()
            key = self.jwks.get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token, key.key, algorithms=["RS256"], audience=self.audience,
                issuer=self.login+"/v2.0",
                options={"require":["exp","nbf","iat","iss","aud","tid","oid","azp","scp","ver"],
                         "strict_aud": True},
            )
            if (claims["ver"]!="2.0" or claims["tid"]!=self.tenant or claims["azp"]!=self.spa
                    or claims.get("idtyp","user")!="user" or not isinstance(claims["scp"],str)
                    or self.scope not in claims["scp"].split()):
                raise ValueError()
            return guid(claims["oid"])
        except (jwt.PyJWTError,TypeError,AttributeError,ValueError) as exc:
            raise ValueError("Token inválido.") from exc

    def _headers(self):
        result = self.http.post(self.login+"/oauth2/v2.0/token",data={
            "client_id":self.app,"client_secret":self.secret,"grant_type":"client_credentials",
            "scope":"https://graph.microsoft.com/.default",
        })
        result.raise_for_status()
        return {"Authorization":"Bearer "+result.json()["access_token"]}

    def _download(self, item, headers):
        response = self.http.get(self.root+quote(item,safe="")+"/content",headers=headers)
        if response.status_code == 302:
            # A URL temporária já tem autorização própria. O token Graph fica no Graph.
            location = response.headers["location"]
            parsed = urlsplit(location)
            if parsed.scheme!="https" or not parsed.hostname or not parsed.hostname.endswith(".sharepoint.com"):
                raise Denied()
            response = self.http.get(location)
        response.raise_for_status()
        if len(response.content)>MAX_FILE:
            raise ValueError("Tamanho excessivo.")
        return response.content

    def roster(self):
        directory = json.loads(self.identity_file.read_text(encoding="utf-8"))
        return parse_roster(self._download(self.item,self._headers()),directory,self.sheet,self.columns)

    def load(self):
        headers = self._headers()
        url = self.root+quote(self.folder,safe="")+"/children?$select=id,name,file"
        latest = 0
        item = None
        while url:
            if not url.startswith(GRAPH+"/"):
                raise Denied()
            response = self.http.get(url,headers=headers)
            response.raise_for_status()
            page = response.json()
            for entry in page["value"]:
                match = SNAPSHOT.fullmatch(entry["name"])
                if match and "file" in entry and int(match[1])>latest:
                    latest = int(match[1])
                    item = entry["id"]
            url = page.get("@odata.nextLink")
        if latest==0:
            return {}, None
        data = json.loads(self._download(item,headers))
        if not isinstance(data.get("schedule"),dict) or not isinstance(data.get("params"),dict):
            raise Denied()
        return data,str(latest)

    def save(self, data, version):
        # Um instantâneo contém escala e regras. Uma corrida disputa o mesmo nome.
        number = int(version or 0)+1
        if number>9999999999:
            raise Conflict()
        name = f"escala-{number:010d}.json"
        route = self.root+quote(self.folder,safe="")+":/"+name+":/content"
        body = json.dumps(data,ensure_ascii=False,separators=(",",":")).encode("utf8")
        if len(body)>MAX_FILE:
            raise ValueError("Tamanho excessivo.")
        response = self.http.put(route,params={"@microsoft.graph.conflictBehavior":"fail"},
                                 headers={**self._headers(),"Content-Type":"application/json","If-None-Match":"*"},
                                 content=body)
        if response.status_code in (409,412):
            raise Conflict()
        response.raise_for_status()
        if response.status_code!=201 or response.json()["name"]!=name:
            raise Conflict()
