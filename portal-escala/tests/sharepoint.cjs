// Simula o SharePoint: mesma origem, bloqueio de script embutido, planilha fictícia e gravação de arquivos.
// Requer Playwright e Chrome. Rode após node build.cjs sharepoint.
const http=require("node:http"), fs=require("node:fs"), path=require("node:path"), assert=require("node:assert/strict");
const {chromium}=require("playwright");
const {workbook,roster}=require("./planilha.cjs");
const dist=path.join(__dirname,"../dist/sharepoint"), home="/sites/teste/SiteAssets/portal5x2/", docs="/sites/teste/Shared Documents/A & B";

const CONFIG=`window.PortalConfig={site:"/sites/teste",planilha:"${docs}/CADASTRO.xlsx",aba:"DADOS_PESSOAIS",pastaEscala:"${docs}/ESCALA",pastaHoras:"${docs}/BANCO DE HORAS",
  foraDoRodizio:{areas:["CABISTAS"],supervisores:["JOSE CABOS"]},quantidades:{AT0:{domingo:7,sabado:11}}};`;

const world={files:new Map(),folders:new Set([docs]),book:workbook(roster()),user:"Coordenação 1",deny:"",writes:[]};
const server=http.createServer(async (request,response)=>{
  const url=decodeURIComponent(request.url), chunks=[];
  for await(const c of request) chunks.push(c);
  const reply=(status,body="",type="application/json")=>{ response.writeHead(status,{"Content-Type":type}); response.end(body); };
  if(url.startsWith(home)) {
    const name=url.slice(home.length).split("?")[0];
    return name==="configuracao.js"?reply(200,CONFIG,"application/javascript"):reply(200,fs.readFileSync(path.join(dist,name)),"application/javascript");
  }
  if(url.startsWith("/sites/teste/_api/")) {
    const api=url.slice("/sites/teste/_api/".length);
    if(world.deny && api.includes(world.deny)) return reply(403);
    if(api==="contextinfo") return reply(200,JSON.stringify({FormDigestValue:"prova"}));
    if(api.startsWith("web/currentuser")) return reply(200,JSON.stringify({Title:world.user}));
    if(request.method==="POST" && request.headers["x-requestdigest"]!=="prova") return reply(403);
    let m=api.match(/^web\/GetFileByServerRelativePath\(decodedurl='(.+)'\)\/\$value$/);
    if(m) { const body=m[1].endsWith("CADASTRO.xlsx")?world.book:world.files.get(m[1])?.body; return body?reply(200,body,"application/octet-stream"):reply(404); }
    m=api.match(/^web\/GetFolderByServerRelativePath\(decodedurl='(.+?)'\)\/Files\?/);
    if(m) return world.folders.has(m[1])?reply(200,JSON.stringify({value:[...world.files].filter(([k])=>path.posix.dirname(k)===m[1]).map(([k,v])=>({Name:path.posix.basename(k),TimeLastModified:v.at}))})):reply(404);
    m=api.match(/^web\/GetFolderByServerRelativePath\(decodedurl='(.+?)'\)\/Files\/add\(url='(.+)',overwrite=false\)$/);
    if(m && request.method==="POST") {
      if(!world.folders.has(m[1])) return reply(404);
      const file=m[1]+"/"+m[2];
      if(world.files.has(file)) return reply(400);
      world.files.set(file,{body:Buffer.concat(chunks),at:new Date().toISOString()});
      world.writes.push(file);
      return reply(200,"{}");
    }
    m=api.match(/^web\/Folders\/AddUsingPath\(decodedurl='(.+)'\)$/);
    if(m && request.method==="POST") { world.folders.add(m[1]); return reply(200,"{}"); }
    return reply(500);
  }
  if(url!=="/pagina") return reply(404);
  response.setHeader("Content-Security-Policy","script-src 'self' 'nonce-abc'");
  // Como o web part: insere o HTML e recria cada script.
  const snippet=`<div id="portal5x2" data-pasta="${home}"></div><script src="${home}iniciar.js"></script>`;
  reply(200,`<!doctype html><style>button{background:lime!important}</style><div id="wp"></div><script nonce="abc">const w=document.getElementById("wp");w.innerHTML=${JSON.stringify(snippet).replace(/<\//g,"<\\/")};
    for(const o of w.querySelectorAll("script")){const n=document.createElement("script");n.src=o.src;o.remove();document.head.append(n)}</script>`,"text/html; charset=utf-8");
});

server.listen(0,async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:1000},timezoneId:"America/Sao_Paulo"}), faults=[];
    page.setDefaultTimeout(15000);
    page.on("pageerror",e=>faults.push(e.message));
    page.on("console",m=>{ if(m.type()==="error" && !/status of 404|favicon/.test(m.text())) faults.push(m.text()); });
    const frame=page.frameLocator("#portal5x2 iframe"), $=(s,o)=>frame.locator(s,o), base="http://localhost:"+server.address().port;
    const open=async()=>{ await page.goto(base+"/pagina"); await $("#calendar table").waitFor(); };
    await open();
    // O usuário é coordenador na planilha, então a equipe dele já vem escolhida.
    assert.equal(await $("#coordinator").inputValue(),"C:COORDENACAO 1");
    const mine=await $("#calendar tbody tr").count();
    await $("#coordinator").selectOption("");
    assert.match(await $("#summary").innerText(),/162 técnicos/); // 160 - 1 desligado + repetida + cabista + sem AT
    assert.equal(await $("#calendar tbody tr").count(),120);
    await $("#show-all").click();
    assert.equal(await $("#calendar tbody tr").count(),162);
    assert.ok(mine<90 && mine>70);
    assert.equal(await $("#calendar tbody .name",{hasText:/^Supervisor/}).count(),0);
    const notes=await $("#roster-notes").textContent();
    for(const text of ["1 técnico está sem matrícula","1 matrícula está repetida","1 linha repetida","1 ativo está sem AT",'STATUS "curso"']) assert.ok(notes.includes(text),text+" em: "+notes);
    assert.equal(await $("#unplanned").isVisible(),true);
    assert.match(await $("#bank-note").innerText(),/Anexe o PDF/);
    assert.deepEqual(world.writes,[]);
    assert.match(await $("#kpis article").first().innerText(),/\b157\b/); // só ativos em AT
    assert.match(await $("#kpis article").nth(1).innerText(),/Sem escala hoje/);

    // Gera, confere e publica
    await $('[data-view="plan"]').click();
    assert.equal(await $('[data-area="AT0"] [data-kind=sunday]').inputValue(),"7");
    assert.equal(await $('[data-area="AT0"] [data-kind=saturday]').inputValue(),"11");
    await $("#planner [type=submit]").click();
    await $("#publish").waitFor();
    assert.match(await $("#review .warning").textContent(),/não conhece a escala anterior/);
    await $("#publish").click();
    await $("#notice").waitFor();
    assert.match(await $("#notice").innerText(),/publicada/);
    assert.deepEqual(world.writes,[docs+"/ESCALA/escala-0000000001.json"]);
    await open();
    assert.equal(await $("#unplanned").isVisible(),false);
    assert.match(await $("#kpis article").last().innerText(),/\b0\b/);

    // Duas pessoas publicando ao mesmo tempo: a segunda é recusada
    await $('[data-view="plan"]').click();
    await $("#planner [type=submit]").click();
    await $("#publish").waitFor();
    world.files.set(docs+"/ESCALA/escala-0000000002.json",world.files.get(docs+"/ESCALA/escala-0000000001.json"));
    await $("#publish").click();
    await $("#notice").waitFor();
    assert.match(await $("#notice").innerText(),/Outra pessoa publicou antes/);
    assert.equal(world.writes.length,1);

    // PDF: lê, salva quando pedem e abre sozinho na próxima visita
    const demo=await browser.newPage();
    await demo.goto("file:///"+path.resolve(__dirname,"../dist/demo/index.html").replace(/\\/g,"/"));
    await demo.locator("#portal").waitFor();
    let pdf=Buffer.from(await demo.evaluate(()=>Array.from(PortalSource.samplePdf())));
    // Troca as matrículas fictícias da demonstração pelas deste cadastro, com o mesmo número de dígitos.
    pdf=Buffer.from(pdf.toString("latin1").replace(/000900(\d\d)/g,"008000$1"),"latin1");
    await open();
    await $("#bank-open").click();
    await $("#file").setInputFiles({name:"folha.pdf",mimeType:"application/pdf",buffer:pdf});
    await $("#hours-result").waitFor();
    assert.equal(world.writes.length,1,"o PDF não pode ser salvo sem pedido");
    await $("#store").click();
    await $("#hours-status",{hasText:"PDF salvo"}).waitFor();
    assert.equal(world.writes.length,2);
    assert.ok(world.files.get(world.writes[1]).body.equals(pdf));
    await open();
    await $("#bank-cards").waitFor();
    await $("#coordinator").selectOption("");
    assert.ok(await $("#calendar .due-now").count()>0);
    if(process.env.PORTAL_SCREENSHOTS) await page.screenshot({path:path.join(process.env.PORTAL_SCREENSHOTS,"sharepoint.png")});
    assert.deepEqual(faults,[]);

    // Falhas com explicação
    const gate=async expected=>{ await page.goto(base+"/pagina"); await $("#gate button").waitFor(); assert.match(await $("#gate").innerText(),expected); };
    world.deny="CADASTRO"; await gate(/403.*permissão/); world.deny="";
    world.book=workbook(roster(5),"PLAN1"); await gate(/aba DADOS_PESSOAIS não existe.*OUTRA, PLAN1/);
    world.book=workbook([["NOME","SUPERVISOR"],["Alguém","Outro"]]); await gate(/Faltam colunas.*MATRICULA/);
    world.book=Buffer.from([208,207,17,224,0,0]); await gate(/protegida/);
    console.log("SharePoint simulado · bloqueio de script, cadastro, filtros, publicação, conflito, PDF e erros OK");
  } catch(error) { console.error(error); process.exitCode=1; }
  finally { await browser.close(); server.close(); }
});
