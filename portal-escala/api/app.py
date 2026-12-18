"""Ponto de entrada ASGI. O backend de teste só é injetado pelos testes."""
from functools import lru_cache
import os
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from .service import Conflict, Denied, Invalid, Session


class Target(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    sunday: int = Field(ge=0, le=1000)
    saturday: int = Field(ge=0, le=1000)


class Rules(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    targets: dict[Annotated[str, StringConstraints(min_length=1, max_length=100)], Target] = Field(max_length=200)
    holiday: Literal["sunday", "off", "normal"]
    compensate: bool


class Plan(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    ids: list[Annotated[str, StringConstraints(min_length=1, max_length=100)]] = Field(min_length=1, max_length=5000)
    start: str = Field(max_length=10)
    end: str = Field(max_length=10)
    version: str = Field(pattern="^[0-9a-f]{64}$")
    params: Rules


@lru_cache(maxsize=1)
def configured_backend():
    from .microsoft import MicrosoftBackend
    return MicrosoftBackend()


def create_app(backend=None):
    application = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    origin = os.getenv("PORTAL_ORIGIN","")
    if origin.startswith("https://") and "*" not in origin:
        application.add_middleware(CORSMiddleware, allow_origins=[origin],
                                  allow_methods=["GET","POST"], allow_headers=["Authorization","Content-Type"])

    @application.middleware("http")
    async def boundaries(request, call_next):
        try:
            response = await call_next(request)
        except Denied:
            response = JSONResponse({"detail":"Acesso negado."},status_code=403)
        except Conflict:
            response = JSONResponse({"detail":"Dados alterados. Gere uma nova prévia."},status_code=409)
        except Invalid:
            response = JSONResponse({"detail":"Revise os parâmetros."},status_code=422)
        except Exception:
            # Não devolver nomes de arquivos, descrições do Graph ou tokens à interface.
            response = JSONResponse({"detail":"Serviço temporariamente indisponível."},status_code=503)
        response.headers["Cache-Control"] = "no-store"
        return response

    @application.exception_handler(RequestValidationError)
    async def rejected_input(request, exc):
        return JSONResponse({"detail":"Parâmetros inválidos."},status_code=422)

    def session(authorization: Annotated[str | None, Header()] = None):
        scheme, _, token = (authorization or "").partition(" ")
        if scheme.lower() != "bearer" or not token or len(token)>16384:
            raise HTTPException(401,"Autenticação necessária.",headers={"WWW-Authenticate":"Bearer"})
        store = backend if backend is not None else configured_backend()
        try:
            oid = store.verify(token)
        except ValueError as exc:
            raise HTTPException(401,"Token inválido.",headers={"WWW-Authenticate":"Bearer"}) from exc
        return Session(store,oid)

    @application.get("/api/state")
    def state(start:str=Query(max_length=10),end:str=Query(max_length=10),s:Session=Depends(session)):
        return s.state(start,end)

    @application.post("/api/preview")
    def preview(request:Plan,s:Session=Depends(session)):
        return s.generate(request,False)

    @application.post("/api/publish")
    def publish(request:Plan,s:Session=Depends(session)):
        return s.generate(request,True)

    return application


app = create_app()
