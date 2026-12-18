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
      join("T"+String(count+1).padStart(2,"0"),given[count%17]+" "+family[(count*5+Math.floor(count/17))%13],"tecnico",id,area,status);
    }
  }
  const key = "escala-demo-v3", origin = "2026-10-05";
  const defaults = {holiday:"sunday",compensate:true,targets:{Centro:{sunday:5,saturday:8},Norte:{sunday:4,saturday:6},
    Leste:{sunday:3,saturday:5},Sul:{sunday:4,saturday:7}}};
  const add = (iso,n) => new Date(Date.parse(iso)+86400000*n).toISOString().slice(0,10);
  let active = "C01", full, period;
  function scope() {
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
    const absences = {T04:{},T19:{},T33:{}};
    for (let i=7;i<21;i++) absences.T04[add(monday,i)] = "FE";
    for (const i of [2,3,4]) absences.T19[add(monday,i)] = "AT";
    for (const i of [8,9]) absences.T33[add(monday,i)] = "TR";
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
    const areas = new Set(people.map(p => p.area));
    for (const p of people) {
      const birthday = ["T01","C01","S01"].includes(p.id) ? add(today,14).slice(5) : null;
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
  return {
    demo:true, state, publish,
    preview: async request => calculate(request).result,
    profiles: ["C01","S01","T01","S02","C02","T40"].map(id=>roster.find(p=>p.id===id)),
    switchProfile(id) { active = id; },
    reset() { localStorage.removeItem(key); }
  };
})();
