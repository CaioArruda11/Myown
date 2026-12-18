// Dados reais numa pasta: usa uma pasta privada do navegador no lugar da sincronizada pelo OneDrive.
// Requer Playwright e Chrome. Rode após node build.cjs demo. CADASTRO=arquivo.xlsx testa outra planilha, só com contagens.
const http=require("node:http"), fs=require("node:fs"), path=require("node:path"), assert=require("node:assert/strict");
const {chromium}=require("playwright");
const {workbook,roster}=require("./planilha.cjs");
const dist=path.join(__dirname,"../dist/demo"), own=process.env.CADASTRO;
const server=http.createServer((q,r)=>{
  const name=q.url==="/"?"index.html":q.url.slice(1).split("?")[0], file=path.join(dist,name);
  if(!["index.html","leitor-pdf.js"].includes(name)) { r.writeHead(404); return r.end(); }
  r.writeHead(200,{"Content-Type":name.endsWith(".js")?"application/javascript":"text/html; charset=utf-8"}); r.end(fs.readFileSync(file));
});
server.listen(0,"127.0.0.1",async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try {
    const base="http://localhost:"+server.address().port+"/", page=await (await browser.newContext({viewport:{width:1440,height:1000},timezoneId:"America/Sao_Paulo"})).newPage(), faults=[], sent=[];
    page.setDefaultTimeout(20000);
    page.on("pageerror",e=>faults.push(e.message));
    page.on("console",m=>{ if(m.type()==="error" && !/404/.test(m.text())) faults.push(m.text()); });
    page.on("request",r=>{ if(/^https?:/.test(r.url()) && !/\/(leitor-pdf\.js|favicon\.ico)?$/.test(r.url())) sent.push(r.url()); });
    const $=(s,o)=>page.locator(s,o);
    await page.addInitScript(()=>{ window.showDirectoryPicker=async()=>(await navigator.storage.getDirectory()).getDirectoryHandle("PORTAL 5X2",{create:true}); });
    const put=(folders,name,bytes)=>page.evaluate(async([folders,name,bytes])=>{
      let at=await navigator.storage.getDirectory();
      for(const f of ["PORTAL 5X2",...folders]) at=await at.getDirectoryHandle(f,{create:true});
      const out=await (await at.getFileHandle(name,{create:true})).createWritable();
      await out.write(new Uint8Array(bytes)); await out.close();
    },[folders,name,[...bytes]]);
    const files=folder=>page.evaluate(async folder=>{
      try { const at=await (await (await navigator.storage.getDirectory()).getDirectoryHandle("PORTAL 5X2")).getDirectoryHandle(folder), names=[]; for await(const e of at.values()) names.push(e.name); return names; } catch { return []; }
    },folder);
    await page.goto(base);
    await $("#use-real").click();
    await $("#pick-folder").click();
    await $(".gate-problem",{hasText:"Não achei PO_GERAL.xlsx"}).waitFor();
    await put(["PO & MO"],"PO_GERAL.xlsx",own?fs.readFileSync(own):workbook(roster()));
    await $("#again").click();
    await $("#calendar table").waitFor();
    const total=Number((await $("#summary").innerText()).match(/(\d+) técnicos/)[1]);
    if(own) console.log("técnicos",total,"| rodízio",(await $("#kpis article").first().innerText()).replace(/\n/g," "));
    else assert.equal(total,162);
    assert.match(await $("#footer").innerText(),/PORTAL 5X2/);
    // Gera e publica na pasta
    await $('[data-view="plan"]').click();
    await $("#planner [type=submit]").click();
    await $("#publish").click();
    await $("#notice",{hasText:"Escala publicada"}).waitFor();
    assert.deepEqual(await files("ESCALA PORTAL"),["escala-0000000001.json"]);
    // PDF só é guardado quando pedem
    const pdf=await page.evaluate(()=>{ PortalSource.state("2026-12-14","2027-03-18","2026-12-18"); return Array.from(PortalSource.samplePdf()); });
    await $("#bank-open").click();
    await $("#file").setInputFiles({name:"folha.pdf",mimeType:"application/pdf",buffer:Buffer.from(pdf)});
    await $("#hours-result").waitFor();
    assert.deepEqual(await files("BANCO DE HORAS"),[]);
    assert.equal(await $("#store").innerText(),"Salvar na pasta");
    await $("#store").click();
    await $("#hours-status",{hasText:"PDF salvo"}).waitFor();
    assert.equal((await files("BANCO DE HORAS")).length,1);
    // Na volta, abre sozinho com a mesma pasta, a escala e o PDF
    await page.reload();
    await $("#bank-cards").waitFor();
    assert.equal(await $("#unplanned").isVisible(),false);
    // Outra publicação chegou pela sincronização
    await $('[data-view="plan"]').click();
    await $("#planner [type=submit]").click();
    await $("#publish").waitFor();
    await put(["ESCALA PORTAL"],"escala-0000000002.json",Buffer.from('{"schedule":{},"targets":[]}'));
    await $("#publish").click();
    await $("#notice",{hasText:"Outra pessoa publicou antes"}).waitFor();
    // Desconectar volta para a demonstração e esquece a pasta
    await $("#leave").click();
    await $("#use-real").click();
    assert.equal(await $("#again").count(),0);
    // Só a planilha: consulta, sem gravar
    await $("#book").setInputFiles({name:"PO_GERAL.xlsx",mimeType:"application/octet-stream",buffer:own?fs.readFileSync(own):workbook(roster(),"PLAN1")});
    await $("#calendar table").waitFor();
    await $('[data-view="plan"]').click();
    await $("#planner [type=submit]").click();
    await $("#publish").click();
    await $("#notice",{hasText:"conecte a pasta"}).waitFor();
    assert.deepEqual(sent,[]);
    assert.deepEqual(faults,[]);
    console.log("Pasta do computador · leitura, publicação, PDF, reconexão, conflito e nada enviado OK");
  } catch(error) { console.error(error); process.exitCode=1; }
  finally { await browser.close(); server.close(); }
});
