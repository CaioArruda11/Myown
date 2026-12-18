// Versão que roda dentro de uma página do SharePoint, com a sessão de quem abriu a página.
// Quem define o acesso são as permissões dos arquivos. Os caminhos ficam em configuracao.js, fora do repositório.
window.PortalSource = (() => {
  const config=window.PortalConfig;
  const WORK_STATUS=["duplado","afastado"];
  const add=(iso,n)=>new Date(Date.parse(iso)+86400000*n).toISOString().slice(0,10);
  const plain=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\s+/g," ").trim().toUpperCase();
  const tidy=s=>String(s??"").replace(/\s+/g," ").trim();
  let period, people, full, stored, version, notes, me, focus;

  // ---- API do SharePoint ----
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

  // ---- Planilha: XLSX é um ZIP e o próprio navegador descompacta ----
  const tags=(node,name)=>Array.from(node.getElementsByTagNameNS("*",name));
  const textOf=node=>tags(node,"t").filter(t=>t.parentNode.localName!=="rPh").map(t=>t.textContent).join("");
  function unzip(buffer) {
    const v=new DataView(buffer), items={};
    let at=buffer.byteLength-22;
    while(at>=0 && v.getUint32(at,true)!==0x06054b50) at--;
    if(at<0) throw Error("A planilha veio incompleta.");
    let p=v.getUint32(at+16,true);
    for(let i=v.getUint16(at+10,true);i>0;i--) {
      const size=v.getUint16(p+28,true);
      items[new TextDecoder().decode(new Uint8Array(buffer,p+46,size))]={method:v.getUint16(p+10,true),bytes:v.getUint32(p+20,true),at:v.getUint32(p+42,true)};
      p+=46+size+v.getUint16(p+30,true)+v.getUint16(p+32,true);
    }
    return {has:name=>name in items, async xml(name) {
      const e=items[name];
      if(!e) throw Error("Parte ausente na planilha: "+name+".");
      const start=e.at+30+v.getUint16(e.at+26,true)+v.getUint16(e.at+28,true);
      const part=new Blob([new Uint8Array(buffer,start,e.bytes)]);
      const stream=e.method===0?part.stream():part.stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return new DOMParser().parseFromString(await new Response(stream).text(),"application/xml");
    }};
  }
  async function sheet(buffer) {
    const bytes=new Uint8Array(buffer);
    if(bytes[0]!==80 || bytes[1]!==75) throw Error(bytes[0]===208?"A planilha está protegida (rótulo de confidencialidade ou senha) e não abre no navegador.":"A resposta não é uma planilha. Pode ter vindo a tela de login.");
    const zip=unzip(buffer), book=await zip.xml("xl/workbook.xml"), sheets=tags(book,"sheet");
    const chosen=sheets.find(s=>plain(s.getAttribute("name"))===plain(config.aba));
    if(!chosen) throw Error(`A aba ${config.aba} não existe. Abas encontradas: ${sheets.map(s=>s.getAttribute("name")).join(", ")}.`);
    const link=tags(await zip.xml("xl/_rels/workbook.xml.rels"),"Relationship").find(r=>r.getAttribute("Id")===chosen.getAttribute("r:id")).getAttribute("Target");
    const shared=zip.has("xl/sharedStrings.xml")?tags(await zip.xml("xl/sharedStrings.xml"),"si").map(textOf):[];
    return tags(await zip.xml(link[0]==="/"?link.slice(1):"xl/"+link),"row").map(row=>{
      const values={};
      for(const c of tags(row,"c")) {
        const v=tags(c,"v")[0]?.textContent, type=c.getAttribute("t");
        values[c.getAttribute("r").replace(/\d+/g,"")]=tidy(type==="s"?shared[Number(v)]:type==="inlineStr"?textOf(c):type==="e"?"":v);
      }
      return values;
    });
  }
  const COLUMNS={id:["MATRICULA"],name:["NOME"],supervisor:["SUPERVISOR"],coordinator:["COORDENADOR"],area:["AT","AREA"],
    status:["STATUS","SITUACAO"],birthday:["DATA NASC","DATA NASC.","DATA DE NASCIMENTO","NASCIMENTO"]};
  function birthday(text) {
    if(/^\d+(\.\d+)?$/.test(text)) return new Date(Date.UTC(1899,11,30)+Math.floor(Number(text))*86400000).toISOString().slice(5,10);
    const m=text.match(/^(\d\d?)\/(\d\d?)\/\d{2,4}$/);
    return m?m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0"):null;
  }
  function readRoster(rows) {
    const head=rows.find(r=>Object.values(r).some(Boolean))||{}, where={};
    for(const [field,names] of Object.entries(COLUMNS)) {
      for(const name of names) where[field]??=Object.keys(head).find(letter=>plain(head[letter])===name);
    }
    const missing=["id","name","supervisor","coordinator","area"].filter(f=>!where[f]);
    if(missing.length) throw Error(`Faltam colunas na aba ${config.aba}: ${missing.map(f=>COLUMNS[f].join(" ou ")).join(", ")}. Títulos encontrados: ${Object.values(head).filter(Boolean).join(", ")}.`);
    const list=rows.slice(rows.indexOf(head)+1).map(r=>Object.fromEntries(Object.keys(COLUMNS).map(f=>[f,where[f]?r[where[f]]||"":""]))).filter(r=>r.name);
    const managers=new Map(), techs=new Map(), count={noId:0,repeated:0,same:0,noArea:0}, unknown=new Map();
    const manager=(role,name,parent)=>{
      const id=(role==="coordenador"?"C:":"S:")+plain(name);
      if(!managers.has(id)) managers.set(id,{id,name,role,parent,area:"—",status:"ativo",line:0});
      return id;
    };
    for(const r of list) {
      r.parent=null; r.boss=null;
      if(r.coordinator) r.boss=manager("coordenador",r.coordinator,null);
      if(r.supervisor) r.parent=manager("supervisor",r.supervisor,r.boss);
    }
    const apart=config.foraDoRodizio||{}, words=(text,wanted)=>plain(wanted).split(" ").every(w=>text.split(" ").includes(w));
    for(const r of list) {
      const name=plain(r.name);
      // Só técnicos entram na grade. Quem chefia aparece apenas nos filtros.
      if(managers.has("S:"+name) || managers.has("C:"+name)) continue;
      const state=plain(r.status);
      if(/^(DESLIGAD|INATIV|DEMITID|VAGA|TRANSFERID)/.test(state)) continue;
      let status=!state || /^ATIV/.test(state)?"ativo":/^DUPLAD/.test(state)?"duplado":/^(AFASTAD|INSS|LICEN)/.test(state)?"afastado":"";
      if(!status) { status=r.status.toLowerCase(); unknown.set(status,(unknown.get(status)||0)+1); }
      const area=r.area || "Sem AT";
      if((apart.areas||[]).some(a=>plain(a)===plain(area)) || (apart.supervisores||[]).some(s=>words(plain(r.supervisor),s))) {
        if(status==="ativo") status="fora do rodízio";
      }
      if(status==="ativo" && !r.area) { status="sem AT"; count.noArea++; }
      let id=Hours.key(r.id);
      if(!id) { id="SEM:"+name; count.noId++; }
      if(techs.has(id)) {
        if(plain(techs.get(id).name)===name) { count.same++; continue; }
        count.repeated++;
        let n=2;
        while(techs.has(id+"-"+n)) n++;
        id+="-"+n;
      }
      techs.set(id,{id,badge:r.id?id:"Sem matrícula",name:r.name,role:"tecnico",parent:r.parent,coordinator:r.boss,area,status,line:techs.size+1,birthday:birthday(r.birthday)});
    }
    if(!techs.size) throw Error("A aba "+config.aba+" não tem técnicos para mostrar.");
    const say=(n,one,many)=>n?[n+" "+(n===1?one:many)]:[];
    notes=[...say(count.noId,"técnico está sem matrícula e não cruza com o banco de horas.","técnicos estão sem matrícula e não cruzam com o banco de horas."),
      ...say(count.repeated,"matrícula está repetida para pessoas diferentes.","matrículas estão repetidas para pessoas diferentes."),
      ...say(count.same,"linha repetida foi ignorada.","linhas repetidas foram ignoradas."),
      ...say(count.noArea,"ativo está sem AT e ficou fora da geração.","ativos estão sem AT e ficaram fora da geração."),
      ...Array.from(unknown,([s,n])=>`STATUS "${s}" não foi reconhecido (${n}). Essas pessoas não contam como ativas.`)];
    return [...managers.values(),...techs.values()];
  }

  // ---- Escala publicada: um arquivo por publicação, nunca sobrescrito ----
  async function snapshot() {
    const last=(await list(config.pastaEscala,"Abrir a pasta da escala")).map(f=>f.Name.match(/^escala-(\d{10})\.json$/)).filter(Boolean).sort((a,b)=>a[1]<b[1]?1:-1)[0];
    if(!last) return {version:0,db:{schedule:{},targets:[],params:null}};
    const db=await (await call("web/"+fileUrl(config.pastaEscala+"/"+last[0])+"/$value","Ler a escala publicada")).json();
    if(!db.schedule || !Array.isArray(db.targets)) throw Error("O arquivo "+last[0]+" não é uma escala do portal.");
    return {version:Number(last[1]),db};
  }
  async function connect() {
    if(!config?.site || !config.planilha || !config.pastaEscala || !config.pastaHoras) throw Error("O arquivo configuracao.js não foi encontrado ou está incompleto.");
    return true;
  }
  async function state(start,end,today) {
    period={start,end,today};
    const [book,published,user]=await Promise.all([
      call("web/"+fileUrl(config.planilha)+"/$value","Ler a planilha").then(r=>r.arrayBuffer()).then(sheet),
      snapshot(),
      call("web/currentuser?$select=Title","Identificar seu usuário").then(r=>r.json())
    ]);
    people=readRoster(book);
    ({version,db:stored}=published);
    me={id:"@eu",name:user.Title||"Gestor",role:"gerente",parent:null,area:"—",status:"ativo",line:0};
    const mine=plain(me.name), boss=people.find(p=>p.role!=="tecnico" && plain(p.name)===mine);
    focus=boss?{[boss.role==="coordenador"?"coordinator":"supervisor"]:boss.id}:{};
    const fixed=people.filter(p=>p.role==="tecnico" && WORK_STATUS.includes(p.status));
    const base=Engine.generate(fixed,add(start,-7),end,{holiday:"sunday",compensate:false},stored.schedule).schedule;
    full={};
    for(const p of people) full[p.id]={...base[p.id],...stored.schedule[p.id]};
    full[me.id]={};
    const all=[me,...people], metrics={}, schedule={};
    for(const p of all) {
      metrics[p.id]=Engine.metrics(p,full,today,start,end);
      schedule[p.id]=Object.fromEntries(Object.entries(full[p.id]).filter(([d])=>start<=d && d<=end));
    }
    const planned=people.filter(p=>Object.keys(stored.schedule[p.id]||{}).length);
    const quantities=Object.fromEntries(Object.entries(config.quantidades||{}).map(([area,q])=>[plain(area),{saturday:q.sabado,sunday:q.domingo}]));
    const defaults={};
    for(const p of people) if(quantities[plain(p.area)]) defaults[p.area]=quantities[plain(p.area)];
    return {me:me.id,people:all,schedule,metrics,version:String(version),alerts:Engine.audit(planned,full,start,end),targets:stored.targets,
      holidays:Engine.holidays(start,add(today,370)),params:stored.params||{},defaults,notes,focus,empty:!version};
  }
  function calculate({ids,start,end,params,version:seen}) {
    if(seen!==String(version)) throw Error("A escala mudou. Recarregue a página.");
    if(start<period.today || end>period.end || end<start || new Date(start).getUTCDay()!==1) throw Error("Revise a data de início.");
    const chosen=people.filter(p=>ids.includes(p.id) && p.role==="tecnico" && p.status==="ativo");
    if(!chosen.length || chosen.length!==ids.length) throw Error("Selecione áreas com técnicos ativos.");
    const result=Engine.generate(chosen,start,end,params,full);
    if(chosen.some(p=>!full[p.id][add(start,-1)])) result.warnings.unshift("O portal não conhece a escala anterior a "+start+" de parte destes técnicos. Confira quem trabalhou no domingo anterior, para ninguém fazer 2 seguidos na virada.");
    return {chosen,result};
  }
  async function publish(request) {
    const {chosen,result}=calculate(request);
    if(result.conflicts.length) return result;
    const latest=await snapshot();
    if(latest.version!==version) throw Error("Outra pessoa publicou antes. Recarregue a página e gere outra prévia.");
    const db=structuredClone(latest.db);
    for(const p of chosen) db.schedule[p.id]={...db.schedule[p.id],...result.schedule[p.id]};
    for(const area of new Set(chosen.map(p=>p.area))) db.targets.push({area,from:request.start,holiday:request.params.holiday,...request.params.targets[area]});
    db.params={holiday:request.params.holiday,compensate:request.params.compensate};
    db.published={by:me.name,at:new Date().toISOString()};
    const name="escala-"+String(version+1).padStart(10,"0")+".json";
    try { await save(config.pastaEscala,name,JSON.stringify(db),"Publicar a escala"); }
    catch(error) {
      // Duas publicações ao mesmo tempo disputam o mesmo nome, e só a primeira entra.
      const now=await snapshot().catch(()=>null);
      if(now && now.version>version) throw Error("Outra pessoa publicou antes. Recarregue a página e gere outra prévia.");
      throw error;
    }
    return result;
  }

  // ---- PDF do banco de horas ----
  async function latestHours() {
    const last=(await list(config.pastaHoras,"Abrir a pasta do banco de horas")).filter(f=>/\.pdf$/i.test(f.Name)).sort((a,b)=>a.TimeLastModified<b.TimeLastModified?1:-1)[0];
    if(!last) return null;
    const response=await call("web/"+fileUrl(config.pastaHoras+"/"+last.Name)+"/$value","Ler o PDF do banco de horas");
    return {name:last.Name,bytes:new Uint8Array(await response.arrayBuffer())};
  }
  async function saveHours(ref, bytes) {
    const name="banco-de-horas-"+ref+"-"+new Date().toISOString().slice(0,19).replace(/\D/g,"")+".pdf";
    await save(config.pastaHoras,name,bytes,"Salvar o PDF");
    return name;
  }
  return {demo:false, sharepoint:true, connect, state, publish, latestHours, saveHours, preview:async request=>calculate(request).result};
})();
