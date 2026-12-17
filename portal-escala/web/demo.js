// A demonstração é distribuída sem cliente Microsoft e sem endereço de API.
window.PortalSource = (() => {
  const roster = [
    ["C01","Helena Lago","coordenador",null,"Operações"],
    ["S01","Dora Melo","supervisor","C01","Campo"],
    ["S02","Nuno Reis","supervisor","C01","Suporte"],
    ["T01","Lia Moura","tecnico","S01","Campo"],
    ["T02","Raul Braga","tecnico","S01","Instalação"],
    ["T03","Bia Vale","tecnico","S01","Campo"],
    ["T04","Ian Serra","tecnico","S01","Instalação"],
    ["T05","Mila Lins","tecnico","S02","Suporte"],
    ["T06","Rui Paes","tecnico","S02","Suporte"],
    ["T07","Iara Céu","tecnico","S02","Suporte"],
    ["T08","Nina Diniz","tecnico","S02","Suporte"],
    ["C02","Lino Maia","coordenador",null,"Serviços"],
    ["S03","Eva Ramos","supervisor","C02","Rede"],
    ["T09","Olívia Leal","tecnico","S03","Rede"],
    ["T10","Bruno Luz","tecnico","S03","Rede"]
  ].map(([id,name,role,parent,area],i) => ({id,name,role,parent,area,line:i+1}));
  const key = "escala-demo-v2";
  const defaults = {offset:0,minStaff:0,holidayOff:true,rotate:false};
  const selected = (list, ids) => list.filter(p => ids.includes(p.id));
  const add = (iso,n) => new Date(Date.parse(iso)+86400000*n).toISOString().slice(0,10);
  let active = "C01";
  let base;
  let period;
  function scope() {
    const me = roster.find(p => p.id === active);
    const reports = roster.filter(p => p.parent === active);
    if (me.role === "tecnico") return [me];
    if (me.role === "supervisor") return [me,...reports];
    return [me,...reports,...roster.filter(p => reports.some(r => r.id === p.parent))];
  }
  function read() {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : {version:"0",schedule:{},params:{}};
  }
  function current() {
    const db = read();
    const people = scope();
    const schedule = {};
    for (const person of people) {
      schedule[person.id] = {...base[person.id], ...db.schedule[person.id]};
    }
    return {db, people, schedule};
  }
  async function state(start,end,today) {
    period = {start,end,today};
    const anchor = localStorage.getItem(key+"-start") || today;
    localStorage.setItem(key+"-start",anchor);
    base = Engine.generate(roster, add(anchor,-70),end,defaults,{}).schedule;
    base.T03[add(anchor,7)] = "FC";
    for (let i = 12; i < 19; i++) base.T06[add(anchor,i)] = "FE";
    const {people,schedule,db} = current();
    const metrics = {};
    for (const p of people) {
      const birthday = ["T01","C01","S01"].includes(p.id) ? add(anchor,14).slice(5) : null;
      metrics[p.id] = Engine.metrics({...p,birthday},schedule,today,start,end);
    }
    return {me:active,people,schedule,metrics,version:db.version,
      holidays:Engine.holidays(start,add(today,370)),params:db.params[active] || defaults};
  }
  function calculate(request) {
    const {people,schedule,db} = current();
    const {ids,start,end,params,version} = request;
    if (people[0].role === "tecnico" || !ids.length || ids.some(id => !people.some(p => p.id === id))) {
      throw Error("Selecione pessoas da sua equipe.");
    }
    if (version !== db.version) throw Error("Outra publicação mudou a escala. Recarregue a página.");
    if (start < period.start || end > period.end || end < start) throw Error("Revise o período.");
    return {db, result:Engine.generate(selected(people,ids),start,end,params,schedule)};
  }
  async function publish(request) {
    const actor = active;
    const save = () => {
      if (actor !== active) throw Error("O perfil mudou. Gere uma nova prévia.");
      const {db,result} = calculate(request);
      if (result.conflicts.length) return result;
      for (const id of request.ids) {
        db.schedule[id] = {...db.schedule[id],...result.schedule[id]};
      }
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
    profiles: ["C01","S01","T01","S02","C02","T09"].map(id=>roster.find(p=>p.id===id)),
    switchProfile(id) { active = id; }
  };
})();
