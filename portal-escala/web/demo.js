// A demonstração é distribuída sem cliente Microsoft e sem endereço de API.
// Pessoas, áreas, matrículas e quantidades são fictícias.
window.PortalSource = (() => {
  const roster = [];
  const join = (id,name,role,parent,area,status="ativo") => roster.push({id,name,role,parent,area,status,line:roster.length+1});
  join("C01","Helena Lago","coordenador",null,"Operações");
  join("C02","Lino Maia","coordenador",null,"Operações");
  const teams = [["S01","Dora Melo","C01","Centro",15],["S02","Nuno Reis","C01","Norte",13],
    ["S03","Eva Ramos","C01","Leste",11],["S04","Otto Prado","C02","Sul",12]];
  const given = ["Lia","Raul","Bia","Ian","Mila","Rui","Iara","Nina","Olívia","Bruno","Caio","Duda","Enzo","Flora","Gil","Hugo","Ivo"];
  const family = ["Moura","Braga","Vale","Serra","Lins","Paes","Céu","Diniz","Leal","Luz","Campos","Rocha","Freire"];
  let count = 0;
  for (const [id,name,parent,area,size] of teams) {
    join(id,name,"supervisor",parent,area);
    for (let i=0;i<size;i++,count++) {
      const status = area==="Centro" && i===14 || area==="Norte" && i===12 ? "duplado" : area==="Leste" && i===10 ? "afastado" : "ativo";
      join("900"+String(count+1).padStart(2,"0"),given[count%17]+" "+family[(count*5+Math.floor(count/17))%13],"tecnico",id,area,status);
    }
  }
  const key = "escala-demo-v3", origin = "2026-10-05";
  const defaults = {holiday:"sunday",compensate:true,targets:{Centro:{sunday:5,saturday:8},Norte:{sunday:4,saturday:6},
    Leste:{sunday:3,saturday:5},Sul:{sunday:4,saturday:7}}};
  const add = (iso,n) => new Date(Date.parse(iso)+86400000*n).toISOString().slice(0,10);
  // Vê todas as equipes e não tem escala própria.
  const viewer = {id:"G01",name:"Vera Nunes",role:"gerente",parent:null,area:"—",status:"ativo",line:0};
  let active = "C01", full, period;
  function scope() {
    if (active === viewer.id) return [viewer,...roster];
    const me = roster.find(p => p.id === active);
    const reports = roster.filter(p => p.parent === active);
    return [me,...reports,...roster.filter(p => reports.some(r => r.id === p.parent))];
  }
  function read() {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : {version:"0",changes:[],params:{}};
  }
  // Refaz a escala desde a origem e aplica cada mudança só da sua segunda-feira em diante.
  function build(db) {
    const monday = add(period.today,-((new Date(period.today).getUTCDay()+6)%7));
    const absences = {90004:{},90019:{},90033:{}};
    for (let i=7;i<21;i++) absences["90004"][add(monday,i)] = "FE";
    for (const i of [2,3,4]) absences["90019"][add(monday,i)] = "AT";
    for (const i of [8,9]) absences["90033"][add(monday,i)] = "TR";
    full = Engine.generate(roster,origin,period.end,defaults,absences).schedule;
    for (const change of db.changes) {
      const people = roster.filter(p => change.ids.includes(p.id));
      const {schedule} = Engine.generate(people,change.start,period.end,change.params,full);
      for (const id of change.ids) Object.assign(full[id],schedule[id]);
    }
  }
  const targets = db => [{from:origin,params:defaults,areas:Object.keys(defaults.targets)},
    ...db.changes.map(c => ({from:c.start,params:c.params,areas:c.areas}))]
    .flatMap(({from,params,areas}) => areas.map(area => ({area,from,holiday:params.holiday,...params.targets[area]})));
  async function state(start,end,today) {
    period = {start,end,today};
    const db = read(), people = scope(), metrics = {}, schedule = {};
    build(db);
    full[viewer.id] = {};
    const areas = new Set(people.map(p => p.area));
    for (const p of people) {
      const birthday = ["90001","C01","S01"].includes(p.id) ? add(today,14).slice(5) : null;
      metrics[p.id] = Engine.metrics({...p,birthday},full,today,start,end);
      schedule[p.id] = Object.fromEntries(Object.entries(full[p.id]).filter(([d]) => start<=d && d<=end));
    }
    return {me:active,people,schedule,metrics,version:db.version,alerts:Engine.audit(people,full,start,end),
      targets:targets(db).filter(t => areas.has(t.area)),
      holidays:Engine.holidays(start,add(today,370)),params:db.params[active] || defaults};
  }
  function calculate({ids,start,end,params,version}) {
    const db = read(), people = scope();
    if (people[0].role === "tecnico" || !ids.length || ids.some(id => !people.some(p => p.id === id))) {
      throw Error("Selecione áreas da sua equipe.");
    }
    if (version !== db.version) throw Error("Outra publicação mudou a escala. Recarregue a página.");
    if (start < period.today || end > period.end || end < start || new Date(start).getUTCDay() !== 1) throw Error("Revise a data de início.");
    const chosen = people.filter(p => ids.includes(p.id));
    return {db, areas:[...new Set(chosen.map(p => p.area))], result:Engine.generate(chosen,start,end,params,full)};
  }
  async function publish(request) {
    const actor = active;
    const save = () => {
      if (actor !== active) throw Error("O perfil mudou. Gere uma nova prévia.");
      const {db,areas,result} = calculate(request);
      if (result.conflicts.length) return result;
      db.changes.push({ids:request.ids,areas,start:request.start,params:request.params});
      db.params[active] = request.params;
      db.version = String(Number(db.version)+1);
      localStorage.setItem(key,JSON.stringify(db));
      return result;
    };
    return navigator.locks ? navigator.locks.request(key,save) : save();
  }
  // PDF fictício com o mesmo desenho do relatório da folha, para experimentar a leitura.
  function samplePdf() {
    const ref=period.today.slice(0,7), [year,month]=ref.split("-").map(Number), names=Hours.MONTHS;
    const people=[...scope().filter(p=>p.role==="tecnico").slice(0,-1),{id:"99999",name:"Pessoa Fora do Cadastro"}];
    const columns=[["Matrícula",44],["Nome",112],["Mês",42],["Transferido|Folha",56],["Horas|Acumuladas",58],["Saldo",46],
      ...Array.from({length:6},(_,i)=>[names[(month+5+i)%12].replace(/^./,c=>c.toUpperCase()),48]),["HE 50%",44],["HE 100%",46],["Atrasos",42],["Faltas",40]];
    let seed=7;
    const roll=n=>Math.floor((seed=seed*48271%2147483647)/2147483647*n);
    const text=n=>n?Math.floor(Math.abs(n)/60).toString().padStart(2,"0")+":"+String(Math.abs(n)%60).padStart(2,"0")+(n<0?"-":""):"";
    const pages=[];
    let out="", y=0;
    const write=(s,x,at,size=7)=>{ out+=`BT /F1 ${size} Tf 1 0 0 1 ${x.toFixed(1)} ${at.toFixed(1)} Tm (${s.replace(/[()\\]/g,"\\$&")}) Tj ET\n`; };
    const line=(cells,at)=>{ let x=20; cells.forEach((s,i)=>{ s.split("|").forEach((t,k)=>write(t,i===1?x+3:x+(columns[i][1]-t.length*3.7)/2,at-k*9)); x+=columns[i][1]; }); };
    const header=()=>{ line(columns.map(c=>c[0]),560); y=530; };
    header();
    for(const p of people) {
      if(y<60) { pages.push(out); out=""; header(); }
      const sign=roll(6)===0?-1:1, empty=roll(5);
      const months=Array.from({length:6},(_,i)=>i<empty?0:sign*(40+roll(1500)));
      const accrued=months.reduce((a,b)=>a+b,0), now=sign*roll(900);
      line([p.id.padStart(8,"0"),p.name.toUpperCase(),String(month).padStart(2,"0")+"."+year,"",text(accrued),text(accrued+now),...months.map(text),
        text(roll(3)?0:roll(300)),text(roll(2)?0:roll(1200)),"",text(roll(4)?0:432)],y);
      y-=24;
    }
    pages.push(out);
    out="";
    write("Campo",40,540,9); write("Descritivo",260,540,9);
    for(let i=0;i<6;i++) {
      const m=new Date(Date.UTC(year,month-7+i,1)).toISOString().slice(0,7), until=Hours.deadline(m);
      write((i+1)+"º mês "+names[Number(m.slice(5))-1].replace(/^./,c=>c.toUpperCase()),40,520-i*15,9);
      write("Saldo a compensar até "+until.split("-").reverse().join("."),260,520-i*15,9);
    }
    pages.push(out);
    const objects=["<</Type/Catalog/Pages 2 0 R>>",`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_,i)=>4+2*i+" 0 R").join(" ")}]>>`,
      "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>"];
    pages.forEach((body,i)=>objects.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 842 595]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5+2*i} 0 R>>`,`<</Length ${body.length}>>stream\n${body}endstream`));
    let file="%PDF-1.4\n";
    const offsets=objects.map((o,i)=>{ const at=file.length; file+=`${i+1} 0 obj\n${o}\nendobj\n`; return at; });
    const xref=file.length;
    file+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.map(n=>String(n).padStart(10,"0")+" 00000 n \n").join("")}trailer<</Size ${objects.length+1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
    return Uint8Array.from(file,c=>c.charCodeAt(0));
  }
  return {
    demo:true, state, publish, samplePdf,
    latestHours: async () => ({name:"exemplo-banco-de-horas.pdf",bytes:samplePdf()}),
    preview: async request => calculate(request).result,
    profiles: [viewer,...["C01","S01","90001","S02","C02","90040"].map(id=>roster.find(p=>p.id===id))],
    switchProfile(id) { active = id; },
    reset() { localStorage.removeItem(key); }
  };
})();
