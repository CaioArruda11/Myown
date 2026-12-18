// Versão que roda dentro de uma página do SharePoint, com a sessão de quem abriu a página.
// Quem define o acesso são as permissões dos arquivos. Os caminhos ficam em configuracao.js, fora do repositório.
window.PortalSource = (() => {
  const config=window.PortalConfig;
  const quoted=path=>encodeURIComponent(path.replace(/'/g,"''"));
  const fileUrl=path=>`GetFileByServerRelativePath(decodedurl='${quoted(path)}')`;
  const folderUrl=path=>`GetFolderByServerRelativePath(decodedurl='${quoted(path)}')`;
  async function call(route, what, options={}) {
    let response;
    try {
      response=await fetch(config.site+"/_api/"+route,{credentials:"same-origin",cache:"no-store",...options,
        headers:{Accept:"application/json;odata=nometadata",...options.headers}});
    } catch { throw Error(what+": sem resposta do SharePoint. Confira a conexão."); }
    if(response.ok) return response;
    const reason={401:"sua sessão expirou, entre no SharePoint de novo",403:"sua conta não tem permissão",404:"o caminho não existe, confira configuracao.js",
      423:"o arquivo está bloqueado por outra pessoa"}[response.status];
    throw Object.assign(Error(`${what}: o SharePoint respondeu HTTP ${response.status}${reason?" ("+reason+")":""}.`),{status:response.status});
  }
  async function list(folder, what) {
    try { return (await (await call("web/"+folderUrl(folder)+"/Files?$select=Name,TimeLastModified&$top=5000",what)).json()).value; }
    catch(error) { if(error.status===404) return []; throw error; }
  }
  async function save(folder, name, body, what) {
    const digest=(await (await call("contextinfo",what,{method:"POST"})).json()).FormDigestValue;
    const headers={"X-RequestDigest":digest};
    const send=()=>call(`web/${folderUrl(folder)}/Files/add(url='${quoted(name)}',overwrite=false)`,what,{method:"POST",headers,body});
    try { await send(); }
    catch(error) {
      if(error.status!==404) throw error;
      await call(`web/Folders/AddUsingPath(decodedurl='${quoted(folder)}')`,"Criar a pasta "+folder.split("/").pop(),{method:"POST",headers});
      await send();
    }
  }

  const folder=kind=>kind==="escala"?config.pastaEscala:config.pastaHoras;
  const label=kind=>kind==="escala"?"a escala publicada":"o PDF do banco de horas";
  const source=RealSource({
    settings:async()=>config,
    book:async()=>(await call("web/"+fileUrl(config.planilha)+"/$value","Ler a planilha")).arrayBuffer(),
    user:async()=>(await (await call("web/currentuser?$select=Title","Identificar seu usuário")).json()).Title,
    list:kind=>list(folder(kind),"Procurar "+label(kind)),
    read:async(kind,name)=>(await call("web/"+fileUrl(folder(kind)+"/"+name)+"/$value","Ler "+label(kind))).arrayBuffer(),
    write:(kind,name,body)=>save(folder(kind),name,body,"Salvar "+label(kind))
  });
  return {...source, place:"no SharePoint", async connect() {
    if(!config?.site || !config.planilha || !config.pastaEscala || !config.pastaHoras) throw Error("O arquivo configuracao.js não foi encontrado ou está incompleto.");
    return true;
  }};
})();
