// Requer Playwright e Chrome. Rode após node build.cjs demo e corporate.
const {chromium} = require("playwright");
const {pathToFileURL} = require("node:url");
const path = require("node:path");
const assert = require("node:assert/strict");
const file = folder => pathToFileURL(path.resolve(__dirname,"../dist",folder,"index.html")).href;
const screenshots = process.env.PORTAL_SCREENSHOTS;
const dow = iso => (new Date(iso).getUTCDay()+6)%7;

// Lê a grade como o usuário vê e confere as regras pessoa por pessoa.
async function checkGrid(page, root) {
  const rows = await page.evaluate(selector => {
    const table = document.querySelector(selector+" table");
    return Array.from(table.tBodies[0].rows, row => ({name:row.cells[0].firstChild.textContent,
      codes:Array.from(row.querySelectorAll(".cell"),c=>c.textContent.trim())}));
  }, root);
  const start = await page.evaluate(selector => document.querySelector(selector+" [data-iso]")?.dataset.iso, root);
  return {rows,start};
}
function assertRules(rows, first) {
  for (const {name,codes} of rows) {
    if (!codes.length || codes.includes("TD") || codes.includes("AF")) continue;
    let run=0, sunday=false;
    codes.forEach((code,i) => {
      const day=(first+i)%7, work=["T","TR"].includes(code);
      run=work?run+1:0;
      assert.ok(run<=5,name+": mais de 5 dias seguidos");
      if (day===6) { assert.ok(!(work && sunday),name+": 2 domingos seguidos"); sunday=work; }
    });
  }
}

async function journey(browser, width) {
  const faults=[];
  const context=await browser.newContext({viewport:{width,height:880},timezoneId:"America/Sao_Paulo",
    isMobile:width<=390,hasTouch:width<=390,reducedMotion:width===1440?"no-preference":"reduce"});
  const page=await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror",e=>faults.push(e.message));
  page.on("console",msg=>{if(msg.type()==="error") faults.push(msg.text());});
  await context.route(/^https?:/,route=>{faults.push(route.request().url());return route.abort();});
  const $=selector=>page.locator(selector);
  const fit=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,await $("#title").textContent()+" "+width);
  const shot=async name=>{
    if(!screenshots) return;
    await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
    await page.screenshot({path:path.join(screenshots,name+"-"+width+".png"),fullPage:true});
  };
  await page.goto(file("demo"));
  await $("#portal").waitFor();

  // Minha semana
  await $("#subject").selectOption("90001");
  assert.equal(await $(".pane").count(),7);
  assert.equal(await $(".pane.open").count(),1);
  assert.equal(await $("#metrics article").count(),7);
  assert.equal(await $("#months section").count()>=3,true);
  await fit();
  await shot("semana");
  await $("#next-week").click();
  await $("#prev-week").click();
  await $("#next-week").click();
  await $(".pane.work:not(.open) .day").first().focus();
  await page.keyboard.press("Enter");
  await $("#shift").selectOption("1");
  assert.match(await $(".pane.open .detail").innerText(),/13:00/);
  assert.equal(await $(".orb-track").evaluate(el=>el.getAnimations().length>0),width===1440);
  await $("#shift").selectOption("2");
  assert.match(await $(".pane.open .detail").innerText(),/22:00[\s\S]*dia seguinte/);
  await shot("noite");
  await $(".pane.rest .day").first().click();
  assert.equal(await $("#shift").count(),0);
  assert.match(await $(".pane.open .detail").innerText(),/Folga/);
  await fit();
  await shot("folga");
  await $("#month-legend [data-code=F]").click();
  assert.equal(await $('#months [data-code="F"].dim').count(),0);
  assert.ok(await $('#months [data-code="T"].dim').count()>30);
  await $("#months [data-iso]").last().click();
  assert.equal(await $("#months [aria-current]").count(),1);
  assert.equal(await $("#next-week").isDisabled(),true);
  await $("#today").click();

  // Gestão
  await $('[data-view="team"]').click();
  assert.equal(await $("#calendar tbody tr").count(),39);
  assert.deepEqual(await $("#calendar tbody .name small").evaluateAll(els=>[...new Set(els.map(e=>e.textContent))].sort()),["Afastado","Duplado","Técnico"]);
  assert.equal(await $("#coordinator").inputValue(),"C01");
  // Banco de horas na própria gestão
  await $("#bank-cards").waitFor();
  const minutes=t=>{const [h,m]=t.replace("−","").split(":").map(Number);return (t.includes("−")?-1:1)*(h*60+m);};
  const pills=await $("#calendar .due-now").allInnerTexts();
  assert.ok(pills.length>0);
  assert.equal(minutes(await $('[data-owed="now"] strong').innerText()),pills.reduce((t,x)=>t+minutes(x.replace("Tirar ","")),0));
  assert.equal(minutes(await $('[data-owed="next"] strong').innerText()),(await $("#calendar .m-next b").allInnerTexts()).reduce((t,x)=>t+minutes(x),0));
  assert.equal(await $("#calendar .due-now").first().evaluate(el=>el.getAnimations().length>0),width===1440);
  await $('[data-owed="now"]').click();
  assert.equal(await $("#calendar tbody tr").count(),pills.length);
  const owed=(await $("#calendar .due-now").allInnerTexts()).map(x=>minutes(x.replace("Tirar ","")));
  assert.deepEqual(owed,[...owed].sort((a,b)=>b-a));
  await $('[data-owed="now"]').click();
  assert.equal(await $("#calendar tbody tr").count(),39);
  assert.equal(await $("#kpis article").count(),6);
  assert.match(await $("#kpis article").last().innerText(),/\b0\b/);
  assert.equal(await $("#alerts").isVisible(),false);
  assert.ok(await $(".col").count()>=89);
  const today=await checkGrid(page,"#calendar");
  assertRules(today.rows,dow(today.start));
  await fit();
  await shot("gestao");
  await $(".col.weekend").nth(2).click();
  assert.match(await $("#day-areas").innerText(),/sábado[\s\S]*em campo[\s\S]*Pedido/i);
  await page.keyboard.press("ArrowRight");
  assert.match(await $("#day-areas").innerText(),/domingo/i);
  if(width>390) {
    await $("#calendar tbody tr").nth(5).locator("button").nth(3).hover();
    assert.equal(await $("#calendar tbody tr.is-row").count(),1);
    assert.equal(await $("#calendar tbody .is-col").count(),39);
  }
  await $("#calendar tbody tr").first().locator("button").first().focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  assert.equal(await $("#calendar .is-row .is-col :focus").getAttribute("data-person"),"90002");
  if(await $("#more").isVisible()) await $("#more").click();
  await $("#area").selectOption("Norte");
  assert.equal(await $("#calendar tbody tr").count(),13);
  assert.match(await $("#kpis article").first().innerText(),/12/);
  await $("#search").fill("nuno");
  assert.equal(await $("#calendar tbody tr").count(),0,"supervisor não aparece na grade");
  await $("#search").fill("90017");
  assert.equal(await $("#calendar tbody tr").count(),1);
  await $("#search").fill("");
  await $("#weekday").selectOption("6");
  assert.ok(await $("#calendar .date").count()>=12);
  await $("#kind").selectOption("T");
  assert.equal(await $("#calendar .cell.F").count(),0);
  await $("#from").fill("2020-01-01");
  assert.match(await $("#calendar").innerText(),/Escolha um período/);
  await $("#clear").click();
  await $("#calendar tbody tr").nth(2).locator("button").nth(2).click();
  assert.equal(await $("#subject").inputValue(),"90003");

  // Banco de horas: lê o PDF de exemplo e cruza pela matrícula sem zeros
  await $('[data-view="team"]').click();
  await $('[data-section="hours"]').click();
  await $("#hours-result").waitFor();
  await $("#forget").click();
  assert.equal(await $("#hours-result").isVisible(),false);
  await fit();
  await shot("horas-vazio");
  await $('[data-section="roster"]').click();
  assert.equal(await $("#bank-cards").isVisible(),false);
  await $("#bank-open").click();
  await $("#file").setInputFiles({name:"nota.pdf",mimeType:"application/pdf",buffer:Buffer.from("texto")});
  await $("#hours-status.bad").waitFor();
  assert.match(await $("#hours-status").innerText(),/não é um PDF/);
  await $("#sample").click();
  await $("#hours-result").waitFor();
  assert.equal(await $("#hours-kpis article").count(),6);
  assert.equal(await $(".due-col").count(),7);
  const total=await $("#hours-table tbody tr").count();
  assert.ok(total>=30);
  assert.equal(await $("#hours-table tbody th button").count(),total-1);
  assert.match(await $("#hours-notes").textContent(),/99999/);
  assert.doesNotMatch(await $("#hours-notes").textContent(),/não bate|sem matrícula|no cadastro é/);
  const balances=()=>$("#hours-table .total").evaluateAll(els=>els.map(e=>{const t=e.textContent.replace("–","0:0"),[h,m]=t.replace("−","").split(":").map(Number);return (t.includes("−")?-1:1)*(h*60+m);}));
  let shown=await balances();
  assert.deepEqual(shown,[...shown].sort((a,b)=>b-a));
  await $('[data-sort="balance"]').click();
  shown=await balances();
  assert.deepEqual(shown,[...shown].sort((a,b)=>a-b));
  await fit();
  await shot("horas");
  await $("#h-only").selectOption("debit");
  assert.ok((await balances()).every(n=>n<0));
  await $("#h-only").selectOption("");
  await $("#h-search").fill("00090002");
  assert.equal(await $("#hours-table tbody tr").count(),1);
  await $("#h-search").fill("");
  await $("#h-area").selectOption("Norte");
  assert.ok(await $("#hours-table tbody tr").count()<total);
  await $('#hours-table [data-open="90002"], #hours-table [data-open]').first().click();
  assert.equal(await $("#week").isVisible(),true);

  // Perfis
  await $("#profile").selectOption("90001");
  await $("#portal").waitFor();
  assert.equal(await $("#tabs").isVisible(),false);
  assert.equal(await $("#subject option").count(),1);
  await $("#profile").selectOption("C02");
  await $('[data-view="team"]').click();
  await $('[data-section="hours"]').click();
  await $("#hours-result").waitFor();
  assert.equal(await $("#hours-table tbody tr").count(),12,"o relatório passou de um perfil para outro");
  await $('[data-section="roster"]').click();
  await $('[data-view="week"]').click();
  assert.equal(await $("#subject option").count(),14);
  // Gestor vê todos e escolhe o coordenador
  await $("#profile").selectOption("G01");
  await $("#calendar table").waitFor();
  assert.equal(await $("#calendar tbody tr").count(),51);
  await $("#coordinator").selectOption("C02");
  assert.equal(await $("#calendar tbody tr").count(),12);
  assert.equal(await $("#supervisor option").count(),2);
  await $("#coordinator").selectOption("C01");
  assert.equal(await $("#calendar tbody tr").count(),39);
  await $("#bank-cards").waitFor();
  await fit();
  await shot("gestor");
  await $("#profile").selectOption("S01");
  assert.equal(await $("#subject option").count(),16);

  // Gerar: limite da metade, prévia, publicação e persistência
  await $('[data-view="plan"]').click();
  const slide=(kind,value)=>$(`[data-area="Centro"] [data-kind=${kind}]`).fill(String(value));
  await slide("sunday",8);
  assert.match(await $(".advice").innerText(),/metade/);
  assert.equal(await $("#planner [type=submit]").isDisabled(),true);
  await slide("sunday",6);
  await slide("saturday",4);
  assert.equal(await $("#planner [type=submit]").isDisabled(),true);
  await slide("saturday",9);
  await fit();
  await shot("gerar");
  const starts=await $("#p-from option").evaluateAll(els=>els.map(e=>e.value));
  assert.ok(starts.every(d=>dow(d)===0));
  await $("#p-from").selectOption(starts[2]);
  await $("#planner [type=submit]").click();
  await $("#publish").waitFor();
  await fit();
  await shot("conferir");
  const proposed=await checkGrid(page,"#preview-grid");
  assertRules(proposed.rows,0);
  assert.equal(proposed.rows.filter(r=>r.codes[6]==="T").length,6);
  assert.equal(proposed.rows.filter(r=>r.codes[5]==="T").length,9);
  await $("#publish").click();
  await $("#notice").waitFor();
  assert.match(await $("#notice").textContent(),/publicada/);
  await page.reload();
  await $("#profile").selectOption("S01");
  await $('[data-view="team"]').click();
  const saved=await checkGrid(page,"#calendar");
  const before=(Date.parse(starts[2])-Date.parse(saved.start))/864e5;
  for(const row of proposed.rows) {
    const now=saved.rows.find(r=>r.name===row.name).codes, old=today.rows.find(r=>r.name===row.name).codes;
    assert.deepEqual(now.slice(before),row.codes);
    assert.deepEqual(now.slice(0,before),old.slice(0,before),"o passado mudou");
  }
  assertRules(saved.rows,dow(saved.start));
  assert.match(await $("#kpis article").last().innerText(),/\b0\b/);
  await $('[data-view="plan"]').click();
  assert.equal(await $('[data-area="Centro"] [data-kind=sunday]').inputValue(),"6");
  await $("#planner [type=submit]").click();
  await $("#publish").waitFor();
  await page.evaluate(()=>{
    const db=JSON.parse(localStorage.getItem("escala-demo-v3"));
    db.version="24";
    localStorage.setItem("escala-demo-v3",JSON.stringify(db));
  });
  await $("#publish").click();
  await $("#notice").waitFor();
  assert.match(await $("#notice").textContent(),/Outra publicação/);
  await $("#reset").click();
  await $("#portal").waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem("escala-demo-v3")),null);
  assert.deepEqual(faults,[]);
  await context.close();
  console.log(width,"px · semana, gestão, regras na grade, perfis, limites, publicação, passado intacto e versão OK");
}

(async()=>{
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try {
    await Promise.all([1440,768,390,320].map(width=>journey(browser,width)));
    const prod=await browser.newPage();
    await prod.route("**/*",route=>route.request().url().startsWith("file:")?route.continue():route.abort());
    await prod.goto(file("corporate"));
    await prod.locator("#gate button").waitFor({timeout:8000});
    assert.equal(await prod.locator("#portal").isVisible(),false);
    assert.equal(await prod.evaluate(()=>window.PortalSource?.demo),false);
    console.log("Produção sem configuração · acesso fechado");
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
