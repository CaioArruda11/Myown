// Dados reais lidos de uma pasta do computador, como a que o OneDrive sincroniza do SharePoint.
// O navegador só enxerga a pasta que a pessoa escolher. Nada sai do computador por aqui.
window.FolderSource = (() => {
  const BOOK="PO_GERAL.xlsx", FOLDERS={escala:"ESCALA PORTAL",horas:"BANCO DE HORAS"};
  const standard={aba:"DADOS_PESSOAIS",qualquerAba:true,foraDoRodizio:{areas:["CABISTAS","CABISTA","QUALIDADE","NOVOS"],supervisores:[]},quantidades:{}};
  let root=null, single=null;
  // O navegador guarda qual foi a pasta, não o conteúdo dela.
  const database=(mode,work)=>new Promise((done,fail)=>{
    const open=indexedDB.open("portal-5x2",1);
    open.onupgradeneeded=()=>open.result.createObjectStore("pasta");
    open.onerror=()=>fail(open.error);
    open.onsuccess=()=>{
      const request=work(open.result.transaction("pasta",mode).objectStore("pasta"));
      request.onsuccess=()=>{ done(request.result); open.result.close(); };
      request.onerror=()=>{ fail(request.error); open.result.close(); };
    };
  });
  async function bytes(handle) {
    try { return await (await handle.getFile()).arrayBuffer(); }
    catch { throw Error(`Não consegui ler ${handle.name}. Feche o arquivo no Excel, confira se o OneDrive terminou de sincronizar e tente de novo.`); }
  }
  // Procura na pasta escolhida e em até três níveis abaixo dela.
  async function find(name) {
    let level=[root];
    for(let depth=0;depth<4 && level.length;depth++) {
      const next=[];
      for(const folder of level) for await(const entry of folder.values()) {
        if(entry.kind==="file" && entry.name.toLowerCase()===name.toLowerCase()) return entry;
        if(entry.kind==="directory") next.push(entry);
      }
      level=next;
    }
    return null;
  }
  async function folder(kind, create=false) {
    if(!root) return null;
    try { return await root.getDirectoryHandle(FOLDERS[kind],{create}); }
    catch(error) { if(error.name==="NotFoundError") return null; throw error; }
  }
  const store={
    async settings() {
      const file=root && await find("configuracao-portal.json");
      if(!file) return standard;
      try { return {...standard,...JSON.parse(new TextDecoder().decode(await bytes(file)))}; }
      catch(error) { throw error instanceof SyntaxError?Error("O arquivo configuracao-portal.json tem um erro de digitação."):error; }
    },
    async book() {
      if(single) return bytes({name:single.name,getFile:async()=>single});
      const file=await find(BOOK);
      if(!file) throw Error(`Não achei ${BOOK} na pasta "${root.name}". Escolha a pasta do portal sincronizada pelo OneDrive.`);
      return bytes(file);
    },
    user:async()=>"Gestor",
    async list(kind) {
      const where=await folder(kind), files=[];
      if(where) for await(const entry of where.values()) if(entry.kind==="file") {
        files.push({Name:entry.name,TimeLastModified:kind==="horas"?new Date((await entry.getFile()).lastModified).toISOString():""});
      }
      return files;
    },
    read:async(kind,name)=>bytes(await (await folder(kind)).getFileHandle(name)),
    async prepare() {
      if(!root) throw Error("Você abriu só a planilha. Para gravar, conecte a pasta.");
      if(await root.requestPermission({mode:"readwrite"})!=="granted") throw Error("O navegador não recebeu permissão para gravar na pasta.");
    },
    async write(kind,name,body) {
      const where=await folder(kind,true);
      if((await store.list(kind)).some(f=>f.Name===name)) throw Error("O arquivo "+name+" já existe.");
      const out=await (await where.getFileHandle(name,{create:true})).createWritable();
      await out.write(body);
      await out.close();
    }
  };
  return {...RealSource(store), place:"na pasta",
    canPick:"showDirectoryPicker" in window,
    get name() { return single?.name || root?.name; },
    connect:async()=>Boolean(root||single),
    async remembered() { try { return await database("readonly",s=>s.get("atual")) || null; } catch { return null; } },
    // Devolve false quando o navegador ainda precisa de um clique para liberar a pasta.
    async reopen(handle, ask) {
      const state=ask?await handle.requestPermission({mode:"read"}):await handle.queryPermission({mode:"read"});
      if(state!=="granted") return false;
      root=handle; single=null;
      return true;
    },
    async pick() {
      const handle=await window.showDirectoryPicker({id:"portal5x2",mode:"read"});
      root=handle; single=null;
      await database("readwrite",s=>s.put(handle,"atual")).catch(()=>{});
    },
    useFile(file) { single=file; root=null; },
    async forget() { root=single=null; await database("readwrite",s=>s.delete("atual")).catch(()=>{}); }
  };
})();
