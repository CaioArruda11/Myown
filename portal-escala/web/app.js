(() => {
  "use strict";
  const source = window.PortalSource;
  const $ = id => document.getElementById(id);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const option = (id,text) => `<option value="${esc(id)}">${esc(text)}</option>`;
  const labels = {T:"Trabalho",F:"Folga",FR:"Feriado de folga",FC:"Folga compensatória",FE:"Férias"};
  const roles = {tecnico:"Técnico",supervisor:"Supervisor",coordenador:"Coordenador"};
  const days = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];
  const months = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
  const fmt = (iso,opts) => new Date(iso).toLocaleDateString("pt-BR",{timeZone:"UTC",...opts});
  const full = iso => fmt(iso,{dateStyle:"full"});
  const date = iso => fmt(iso,{day:"2-digit",month:"2-digit",year:"numeric"});
  const short = iso => fmt(iso,{day:"2-digit",month:"short"}).replace(" de "," ").replace(".","");
  const caps = text => text.charAt(0).toUpperCase()+text.slice(1);
  const add = (iso,n) => new Date(Date.parse(iso)+86400000*n).toISOString().slice(0,10);
  const weekday = iso => new Date(iso).getUTCDay();
  const span = (a,b) => {
    const result = [];
    for (let d=a; d<=b; d=add(d,1)) result.push(d);
    return result;
  };
  const nowParts = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",year:"numeric"}).formatToParts();
  const today = ["year","month","day"].map(type=>nowParts.find(p=>p.type===type).value).join("-");
  const endDate = new Date(today);
  const currentDay = endDate.getUTCDate();
  endDate.setUTCDate(1);
  endDate.setUTCMonth(endDate.getUTCMonth()+3);
  const lastOfMonth = new Date(Date.UTC(endDate.getUTCFullYear(),endDate.getUTCMonth()+1,0)).getUTCDate();
  endDate.setUTCDate(Math.min(currentDay,lastOfMonth));
  const end = endDate.toISOString().slice(0,10);
  const first = add(today,-((weekday(today)+6)%7));
  const shifts = new Map();

  const strokes = {
    week:"M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18M7 14h2m3 0h2m-7 3h2",
    team:"M16 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M9 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm7 0a4 4 0 0 1 0 8m2 3a5 5 0 0 1 4 5v2",
    generate:"M3 6h7m5 0h6M3 18h2m5 0h11M3 12h12m5 0h1M10 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M5 18a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M15 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
    down:"m6 9 6 6 6-6",left:"m15 5-7 7 7 7",right:"m9 5 7 7-7 7",
    search:"M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2 6 5 5",
    filter:"M3 5h18l-7 8v6l-4 2v-8Z",
    clock:"M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2",
    cycle:"M20 4v5h-5M4 20v-5h5M4 10a8.3 8.3 0 0 1 15.5-2M20 14a8.3 8.3 0 0 1-15.5 2",
    cake:"M3 20h18M4 20v-9h16v9M4 14q2 4 5 0 3 4 6 0 3 4 5 0M12 11V8M12 3l1 2a1.1 1.1 0 0 1-2 0Z",
    flag:"M5 21V4q4-2 8 0t7 0v10q-3 2-7 0t-8 0",
    arrow:"M3 12h18m-7-7 7 7-7 7",
    sun:"M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
    moon:"M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z",
    check:"m4 12 5 5L20 6"
  };
  const icon=name=>`<svg aria-hidden="true" class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${strokes[name]}"/></svg>`;
  for(const el of all("[data-icon]")) el.innerHTML=icon(el.dataset.icon);
  const initials=name=>name.trim().split(/\s+/).filter((_,i,a)=>!i||i===a.length-1).map(s=>s[0]).join("").toUpperCase();
  const periods=[[8,17],[13,22],[22,7]];
  const formatHour=n=>String(n).padStart(2,"0")+":00";

  // A régua muda para 12h–12h quando o turno atravessa a meia-noite.
  function dayArc(shift,off) {
    const night=shift===2;
    const origin=night?12:0;
    const x=t=>28+23*t;
    const y=t=>160-108*Math.sin(Math.PI*t/24);
    const coords=t=>`${x(t)} ${y(t).toFixed(2)}`;
    const curve=(start,end)=>"M"+Array.from({length:(end-start)*4+1},(_,i)=>coords(start+i/4)).join(" L");
    const segment=shift==null?null:periods[shift];
    const start=segment?(segment[0]-origin+24)%24:0;
    const stop=segment?start+(segment[1]-segment[0]+24)%24:24;
    const mid=(start+stop)/2;
    const path=curve(start,stop);
    const ticks=Array.from({length:97},(_,i)=>{
      const t=i/4,major=i%16===0;
      const time=String(!night&&t===24?24:(t+origin)%24).padStart(2,"0");
      return `<path d="M${x(t)} 163v${major?9:i%4===0?6:3}" stroke="currentColor" opacity="${major?.95:.52}"/>`+
        (major?`<text x="${x(t)}" y="192">${time}h</text>`:"");
    }).join("");
    const active=segment?`
      <path class="halo" d="${path} V160 H${x(start)}Z" fill="url(#lines)"/>
      <path class="run" d="${path}" pathLength="1" stroke="white" stroke-width="3.6" fill="none"/>
      <path d="M${x(start)} 160H${x(stop)}" stroke="white" stroke-width="3.5"/>
      ${[start,stop].map((t,i)=>`<g class="anchor">
        <path d="M${coords(t)} V160" stroke="white" stroke-width="1.5" stroke-dasharray="3 3"/>
        <circle cx="${x(t)}" cy="${y(t)}" r="5" stroke="white" stroke-width="2.5" fill="#123dbe"/>
        <text class="time" x="${x(t)+(i?9:-9)}" y="${y(t)-15}">${formatHour(segment[i])}</text></g>`).join("")}`:"";
    const rays=Array.from({length:12},(_,i)=>`<path d="M0 -22V-28" transform="rotate(${i*30})"/>`).join("");
    const orb=night||off?
      `<path fill="#f9ebbe" d="M6 -20a21 21 0 1 0 14 28A19 19 0 0 1 6 -20Z"/><path d="M16 -14v10m-5-5h10M29 -20v6m-3-3h6" stroke="white" stroke-width="2"/>`:
      `<g stroke="#ffd15b" stroke-linecap="round" stroke-width="2.8">${rays}</g><circle r="15.5" fill="#ffcf45"/>`;
    const sky=Array.from({length:6},(_,i)=>`<path d="${curve(0,24)}" transform="translate(0 ${10*(i+1)})" opacity="${.23-i*.03}" stroke="currentColor" stroke-width=".9" fill="none"/>`).join("");
    const stars=[[52,83],[110,41],[177,80],[247,21],[449,29],[518,60],[563,99],[422,89]].map(([sx,sy],i)=>
      `<path d="M${sx-3} ${sy}h6m-3-3v6" opacity="${i%2?.7:.45}" stroke="currentColor"/>`).join("");
    return `<svg class="arc" viewBox="0 0 608 204" aria-hidden="true">
      <defs><pattern id="lines" patternUnits="userSpaceOnUse" width="6" height="6">
        <path d="M1 0v6" stroke="white" stroke-width="1.4" opacity=".3"/></pattern>
        <clipPath id="sky"><rect x="25" y="0" width="560" height="160"/></clipPath>
      </defs>
      <g clip-path="url(#sky)">${stars}<g class="contours">${sky}</g></g>
      <path d="${curve(0,24)}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-dasharray="4 5" opacity=".8"/>
      <path d="M28 160H580" stroke="currentColor" opacity=".65"/>
      ${active}${ticks}
      <g transform="translate(${coords(mid)})"><g class="orb-track" data-finish="${mid}" data-start="${start}"><g class="orb">${orb}</g></g></g>
    </svg>`;
  }

  let data, me, person, mode, selected=today, reviewed=null, busy=false, pending=false;
  const user = id => data.people.find(p=>p.id === id);
  const squash = s => s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
  function notice(text="") {
    $("notice").textContent = text;
    $("notice").hidden = !text;
  }
  function ready(message, allowLogin=false) {
    $("portal").hidden=true;
    $("gate").hidden=false;
    $("tabs").hidden=true;
    $("gate").innerHTML = `<h1>Portal de Escalas</h1><p>${esc(message)}</p>` +
      (allowLogin ? '<button class="primary" id="login">Entrar com a Microsoft</button>' : '<button id="reload" class="outline">Tentar novamente</button>');
    if (allowLogin) $("login").onclick = () => start(true);
    else $("reload").onclick = () => location.reload();
  }
  function renderIdentity() {
    if (source.demo) {

      $("identity").innerHTML = `<span class="demo">Demonstração</span>
        <label class="profile-wrap"><span class="avatar">${esc(initials(me.name))}</span><span class="account-name">${esc(me.name)}<small>${roles[me.role]}</small></span>${icon("down")}
        <select id="profile" aria-label="Perfil fictício">${source.profiles.map(p=>option(p.id,roles[p.role]+" · "+p.name)).join("")}</select></label>`;
      $("profile").value=me.id;
      $("profile").onchange = event => {
        source.switchProfile(event.target.value);
        start();
      };
    } else {
      $("identity").innerHTML = `<span>${esc(me.name)} · ${roles[me.role]}</span><button id="logout">Sair</button>`;
      $("logout").onclick=()=>source.logout();
    }
    $("footer").textContent = source.demo ?
      "Demonstração com dados fictícios. As publicações ficam neste navegador. O login corporativo está desativado." :
      "Escala publicada · Os indicadores usam dias previstos na escala.";
  }
  async function start(login=false) {
    if (pending || busy) return;
    pending=true;
    try {
      $("portal").hidden=true;
      $("gate").hidden=false;
      $("gate").textContent="Carregando a escala…";
      if (!source) throw Error("A configuração do portal está incompleta.");
      if (!source.demo && !await source.connect(login)) {
        ready("Use a conta corporativa para consultar sua escala.",true);
        return;
      }
      data=await source.state(first,end,today);
      me=user(data.me);
      if (!me || !Object.hasOwn(roles,me.role)) throw Error("Cadastro indisponível.");
      person=me;
      selected=today;
      reviewed=null;
      renderIdentity();
      $("subject").innerHTML=data.people.map(p=>option(p.id,p.id===me.id?p.name+" (eu)":p.name)).join("");
      for (const button of all("#tabs button")) {
        button.hidden=me.role==="tecnico" && button.dataset.view!=="week";
      }
      $("tabs").hidden=me.role==="tecnico";
      setupFilters();
      $("gate").hidden=true;
      $("portal").hidden=false;
      show("week");
    } catch(error) {
      ready(source?.demo ? "Verifique se o navegador permite armazenamento local e tente novamente." : "Não foi possível acessar a escala. Confira a conta e a configuração do portal.",!source?.demo);
      if (source?.demo) console.error(error);
    } finally { pending=false; }
  }
  function show(next) {
    if (busy || (next!=="week" && me.role==="tecnico")) return;
    mode=next;
    document.body.dataset.view=mode;
    $("range-controls").hidden=mode!=="week";
    $("quick").hidden=mode!=="team";
    $("subject-title").textContent=mode==="team"?"Indicadores de":"Escala de";
    $("planner").hidden=false;

    notice();
    for (const button of all("#tabs button")) button.setAttribute("aria-pressed",String(next===button.dataset.view));
    $("week").hidden=next!=="week";
    $("overview").hidden=next==="plan";
    $("plan").hidden=next!=="plan";
    $("subject-box").hidden=next==="plan" || data.people.length===1;
    $("subject").value=person.id;
    $("title").textContent=next==="plan"?"Gerar escala":next==="team"?"Gestão da equipe":person.id===me.id?"Minha semana":"Semana de "+person.name;
    if (next==="plan") { renderPlanner(); return; }
    for(const label of all(".team-only")) label.hidden=next!=="team";
    if (next==="week") renderWeek();
    $("filters").hidden=true;
    $("toggle-filters").setAttribute("aria-expanded",String(!$("filters").hidden));
    renderCalendar();
  }

  function renderWeek() {
    const start=add(selected,-((weekday(selected)+6)%7));
    const last=add(start,6);
    $("week-range").textContent=short(start)+" — "+short(last)+" "+last.slice(0,4);
    $("prev-week").disabled=start<=first;
    $("next-week").disabled=last>=end;
    $("strip").innerHTML=span(start,last).map((d,i)=>{
      const code=data.schedule[person.id]?.[d];
      const title=full(d)+", "+(labels[code]||"Sem escala");
      return `<button class="day ${code==="T"?"work":!code?"empty":"rest"}" data-date="${d}" aria-label="${esc(title)}" title="${esc(title)}"
        aria-pressed="${d===selected}" ${d>end?"disabled":""}>
        <span class="day-id">${days[weekday(d)]}<b>${d.slice(-2)}</b></span>
        <span class="day-state"><i style="--i:${i}"></i><span>${labels[code]||"Sem escala"}</span><em>${code||"—"}</em></span></button>`;
    }).join("");
    detail();
  }
  function detail() {
    $("strip").style.setProperty("--index",(weekday(selected)+6)%7);
    const code=data.schedule[person.id]?.[selected];
    const key=person.id+"/"+selected;
    const running=code==="T";
    const shift=running && source.demo ? shifts.get(key)??0 : null;
    const holiday=data.holidays[selected];
    const heading=labels[code]||"Sem escala";
    const stamp=shift==null?`<strong class="off-name">${heading}</strong>`:
      `<strong class="shift-time"><time>${formatHour(periods[shift][0])}</time>${icon("arrow")}<time>${formatHour(periods[shift][1])}</time></strong>`;
    const select=shift!=null?`<label class="shift-link">${icon(shift===2?"moon":"sun")}<span class="select-link">
      <select id="shift" aria-label="Simular turno">${["Turno da manhã","Turno da tarde","Turno da noite"].map((s,i)=>option(i,s)).join("")}</select>${icon("down")}</span></label>`:"";
    $("detail").dataset.phase=shift!=null?["morning","afternoon","night"][shift]:running?"unset":"rest";
    $("detail").innerHTML=`<div class="time-copy">
      <div class="selected-day">${icon("week")}${caps(fmt(selected,{weekday:"long",day:"numeric",month:"long"}))}</div>
      ${stamp}
      <div class="shift-baseline">
        ${shift!=null?`<span class="work-state">Trabalho</span>${select}`:
          `<span>${running?"Horário a definir":code?"Sem turno programado":"Aguardando publicação"}</span>`}
        ${shift===2?"<span class='tomorrow'>Saída no dia seguinte</span>":""}
      </div>
      ${holiday?`<div class="holiday-name">${esc(holiday)}</div>`:""}
    </div><div class="sky">${dayArc(shift,!running)}</div>`;
    const traveler=$("detail").querySelector(".orb-track");
    if(traveler?.animate && matchMedia("(prefers-reduced-motion: no-preference)").matches){
      const finish=Number(traveler.dataset.finish);
      const initial=Number(traveler.dataset.start);
      const y=t=>-108*Math.sin(Math.PI*t/24);
      const frames=Array.from({length:25},(_,i)=>{
        const t=initial+(finish-initial)*i/24;
        return {transform:"translate("+((t-finish)*23)+"px,"+(y(t)-y(finish))+"px)"};
      });
      traveler.animate(frames,{duration:830,easing:"cubic-bezier(.23,.75,.24,1)"});
    }
    if ($("shift")) {
      $("shift").value=String(shift);
      $("shift").onchange=event=>{
        shifts.set(key,Number(event.target.value));
        detail();
        $("shift").focus({preventScroll:true});
      };
    }
  }
  function setupFilters() {
    $("weekday").innerHTML=option("","Todos")+days.map((day,i)=>option(i,day)).join("");
    $("kind").innerHTML=option("","Todos")+Object.entries(labels).map(([k,v])=>option(k,v)).join("");
    $("area").innerHTML=option("","Todas")+Array.from(new Set(data.people.map(p=>p.area))).map(a=>option(a,a)).join("");
    $("supervisor").innerHTML=option("","Todos")+data.people.filter(p=>p.role==="supervisor").map(p=>option(p.id,p.name)).join("");
    for (const id of ["from","to"]) { $(id).min=today; $(id).max=end; }
    resetFilters();
  }
  function resetFilters() {
    $("filters").reset();
    $("search").value="";
    $("from").value=today;
    $("to").value=end;
  }
  function renderStats(from,to) {
    const m=data.metrics[person.id];
    const weekends=new Set();
    for(const d of span(from,to)) {
      if(data.schedule[person.id]?.[d]!=="T") continue;
      if(weekday(d)===6) weekends.add(d);
      if(weekday(d)===0) weekends.add(add(d,-1));
    }
    const pendingDays=m.remaining;
    const upcoming=Object.entries(data.holidays).filter(([d])=>d>=today).sort();
    const next=[...upcoming.filter(([d])=>!d.endsWith("-07-09")).slice(0,2),
      ...upcoming.filter(([d])=>d.endsWith("-07-09")).slice(0,1)].sort();

    const card=(symbol,label,value,notes)=>`<article><h3>${icon(symbol)}${label}</h3><strong>${value}</strong><small>${notes}</small></article>`;
    const marks=Array.from({length:5},(_,i)=>`<i class="${i<5-pendingDays?"filled":""}"></i>`).join("");
    const cycle=pendingDays==null?"—":pendingDays===0?"Completo":pendingDays===1?"Falta 1 dia":"Faltam "+pendingDays+" dias";
    $("metrics").innerHTML=
      card("clock","Último trabalho",m.lastWorked?short(m.lastWorked):"—","Previsto até hoje")+
      card("week","Fins de semana",weekends.size,"Com trabalho no período")+
      card("cycle","Ciclo de 5 dias",`${cycle}<span class="ticks" aria-hidden="true">${marks}</span>`,"Previsão sem ponto")+
      card("cake","Day off de aniversário",m.birthdaySoon?"Em breve":"Sem aviso","Nos próximos 30 dias")+
      `<article class="holidays"><h3>${icon("flag")}Próximos feriados</h3>${next.length?next.map(([d,name])=>`<div><b>${short(d)}</b><span>${esc(name)}</span></div>`).join(""):"<small>Sem feriados no horizonte</small>"}</article>`;
  }
  function filteredPeople() {
    if(mode!=="team")return [person];
    const query=squash($("search").value);
    const area=$("area").value, supervisor=$("supervisor").value;
    return data.people.filter(p=>squash(p.name+" "+p.id).includes(query) && (!area||area===p.area) &&
      (!supervisor||supervisor===p.parent||supervisor===p.id));
  }
  function renderCalendar() {
    const from=$("from").value, to=$("to").value;
    const filters=[from!==today,to!==end,$("weekday").value,$("kind").value,mode==="team"&&$("area").value,mode==="team"&&$("supervisor").value].filter(Boolean).length;
    $("filter-text").textContent=filters?"Filtros ("+filters+")":"Filtros";
    if(!from||!to||from>to||from<today||to>end) {
      $("calendar").textContent="Selecione um período válido entre "+date(today)+" e "+date(end)+".";
      $("metrics").innerHTML="";
      $("timeline-summary").textContent="";
      return;
    }
    const people=filteredPeople(), dow=$("weekday").value, kind=$("kind").value;
    const matches=span(from,to).filter(d=>(!dow||weekday(d)===Number(dow)) &&
      (!kind || people.some(p=>data.schedule[p.id]?.[d]===kind)));
    const visible=kind?people.filter(p=>matches.some(d=>data.schedule[p.id]?.[d]===kind)):people;
    $("timeline-heading").textContent=mode==="team"?"Escala publicada":"Linha do tempo";
    $("timeline-summary").textContent=date(from)+" a "+date(to)+(mode==="team"?" · "+visible.length+" "+(visible.length===1?"pessoa":"pessoas"):"");
    renderStats(from,to);
    grid($("calendar"),visible,matches,data.schedule,kind,false);
  }
  function grid(container,people,dates,schedule,filter,preview) {
    if(!people.length || !dates.length) {
      container.innerHTML='<p class="no-results">Nenhum resultado para estes filtros.</p>';
      return;
    }
    const group=preview || mode==="team";
    const monthStarts=new Map();
    const columns=dates.map((d,i)=>{
      const day=weekday(d);
      const marked=data.holidays[d];
      const month=d.slice(0,7);
      if(!monthStarts.has(month)) monthStarts.set(month,i);
      const title=full(d)+(marked?" · "+marked:"");
      return `<th scope="col" class="date ${marked?"holiday":day===0||day===6?"weekend":""}"
        title="${esc(title)}" aria-label="${esc(title)}">${days[day]}<b>${d.slice(-2)}</b><small>${months[Number(d.slice(5,7))-1]}</small></th>`;
    }).join("");
    const rows=people.map(p=>{
      const info=[p.id,p.area,p.role==="tecnico"?user(p.parent)?.name||"—":"—",p.line].map(v=>`<td class="meta">${esc(v)}</td>`).join("");
      const cells=dates.map((d,i)=>{
        const code=schedule[p.id]?.[d];
        if(filter && code!==filter) return '<td class="excluded"></td>';
        const label=p.name+" · "+full(d)+" · "+(labels[code]||"Sem escala")+(data.holidays[d]?" · "+data.holidays[d]:"");
        return `<td class="cell ${labels[code]?code:""}" title="${esc(label)}">${preview?esc(code||"—"):
          `<button data-person="${esc(p.id)}" data-index="${i}" data-iso="${d}" aria-label="${esc(label)}"
          ${p.id===person.id && d===selected?'aria-current="date"':""}>${esc(code||"—")}</button>`}</td>`;
      }).join("");
      return `<tr class="${p.id===person.id?"current":""}"><th scope="row" class="name">${esc(p.name)}<small>${roles[p.role]}</small></th>${group?info:""}${cells}</tr>`;
    }).join("");

    const jumps=Array.from(monthStarts,([month,index])=>`<button data-jump="${index}" aria-pressed="${index===0}">${caps(months[Number(month.slice(5))-1])} ${month.slice(2,4)}</button>`).join("");
    const meta=group?["Matrícula","Área","Supervisor","Fila"].map(v=>`<th scope="col" class="meta">${v}</th>`).join(""):"";
    container.innerHTML=`<div class="grid-nav">
      <div class="jumps">${group?'<button class="details">Dados</button>':""}${jumps}</div>
      <div class="stepper"><button aria-label="Voltar na grade" data-step="-1">${icon("left")}</button><button aria-label="Avançar na grade" data-step="1">${icon("right")}</button></div>
      </div>
      <div class="scroller" tabindex="0" role="region" aria-label="${preview?"Prévia":"Escala publicada"}">
      <table><thead><tr><th scope="col" class="name">Nome</th>${meta}${columns}</tr></thead><tbody>${rows}</tbody></table></div>
      <div class="legend">${Object.entries(labels).map(([k,v])=>`<span><b class="${k}">${k}</b>${v}</span>`).join("")}<span>— Sem escala</span></div>`;
    const scroller=container.querySelector(".scroller");
    const dateHeads=Array.from(scroller.querySelectorAll("th.date"));
    const pinnedEdge=()=>{
      const metadata=scroller.querySelector("thead .meta:nth-child(5)");
      const pin=metadata && getComputedStyle(metadata).position==="sticky"?metadata:scroller.querySelector("th.name");
      return pin.getBoundingClientRect().right;
    };
    const jump=index=>{ scroller.scrollLeft+=dateHeads[index].getBoundingClientRect().left-pinnedEdge(); };
    const highlight=()=>{
      const last=scroller.scrollWidth-scroller.clientWidth;
      const edge=pinnedEdge();
      const keys=Array.from(monthStarts.values());
      const latest=keys.filter(i=>dateHeads[i].getBoundingClientRect().left<edge+3).pop() ?? 0;
      const active=(last>1 && scroller.scrollLeft>=last-2)?keys.at(-1):latest;
      for(const el of container.querySelectorAll("[data-jump]"))el.setAttribute("aria-pressed",String(Number(el.dataset.jump)===active));
      container.querySelector('[data-step="-1"]').disabled=scroller.scrollLeft<=1;
      container.querySelector('[data-step="1"]').disabled=scroller.scrollLeft>=last-1;
    };
    scroller.onscroll=highlight;

    const table=scroller.querySelector("table");
    let markedRow=null,markedCell=null;
    const clearGuide=()=>{
      if(!markedCell)return;
      markedRow.classList.remove("is-row");
      for (const row of table.rows) row.cells[markedCell.cellIndex]?.classList.remove("is-col");
      markedCell=markedRow=null;
    };
    const guide=event=>{
      const cell=event.target.closest("td.cell,th.date");
      if(cell===markedCell)return;
      clearGuide();
      if(!cell)return;
      markedCell=cell;
      markedRow=cell.parentElement;
      markedRow.classList.add("is-row");
      for(const row of table.rows) row.cells[cell.cellIndex]?.classList.add("is-col");
    };
    table.addEventListener("pointerover",guide);
    table.addEventListener("pointerdown",guide);
    table.addEventListener("focusin",guide);
    table.addEventListener("pointerleave",event=>{
      if(event.pointerType!=="touch" && !table.contains(document.activeElement))clearGuide();
    });
    table.addEventListener("focusout",clearGuide);
    table.onkeydown=event=>{
      if(!event.target.matches("button[data-iso]"))return;
      const cell=event.target.parentElement;
      const row=cell.parentElement;
      const movement={ArrowRight:[0,1],ArrowLeft:[0,-1],ArrowUp:[-1,0],ArrowDown:[1,0]}[event.key];
      if(!movement)return;
      event.preventDefault();
      let r=row.rowIndex, c=cell.cellIndex;
      while(true){
        r+=movement[0];c+=movement[1];
        const dest=table.rows[r]?.cells[c];
        if(!dest || !dest.matches("td.cell,.excluded"))return;
        const target=dest.querySelector("button");
        if(!target)continue;
        target.focus({preventScroll:true});
        const rect=target.getBoundingClientRect(), box=scroller.getBoundingClientRect();
        const top=table.tHead.getBoundingClientRect().bottom;
        if(rect.left<pinnedEdge())scroller.scrollLeft+=rect.left-pinnedEdge();
        if(rect.right>box.right)scroller.scrollLeft+=rect.right-box.right;
        if(rect.top<top)scroller.scrollTop+=rect.top-top;
        if(rect.bottom>box.bottom)scroller.scrollTop+=rect.bottom-box.bottom;
        return;
      }
    };

    container.onclick=event=>{
      const button=event.target.closest("button");
      if(!button) return;
      if(button.dataset.step) scroller.scrollLeft+=Number(button.dataset.step)*dateHeads[0].getBoundingClientRect().width*7;
      else if(button.hasAttribute("data-jump")) jump(Number(button.dataset.jump));
      else if(button.matches(".details")) scroller.scrollLeft=0;
      else if(button.dataset.person) {
        person=user(button.dataset.person);
        selected=dates[Number(button.dataset.index)];
        show("week");
        $("title").focus();
        window.scrollTo(0,0);
      }
    };
    if(group && window.innerWidth<1100) jump(0);
    highlight();
  }

  function renderPlanner() {
    const params={offset:0,minStaff:0,holidayOff:true,rotate:false,...data.params};
    const dates=(id,label,value)=>`<label>${label}<input type="date" id="${id}" value="${value}" min="${today}" max="${end}" required></label>`;
    $("planner").innerHTML=`<section class="rules">
      <h2>${icon("generate")}Período e regras</h2>
      <div class="settings">${dates("p-from","Início",today)}${dates("p-to","Fim",end)}
        <label>Deslocamento das folgas<select id="offset">${days.map((_,i)=>option(i,i===0?"Padrão":"+"+i+(i===1?" dia":" dias"))).join("")}</select></label>
        <label>Mínimo em trabalho por dia<input type="number" min="0" max="1000" required id="minimum" value="${Number(params.minStaff)}"></label>
      </div>
      <div class="checks">
        <label>Folga em feriados<input id="holiday-off" type="checkbox" ${params.holidayOff?"checked":""}></label>
        <label>Alternar folgas por semana<input id="rotate" type="checkbox" ${params.rotate?"checked":""}></label>
      </div>
      <div class="plan-window"><span id="plan-range"></span><div id="plan-sample" aria-hidden="true"></div></div>
    </section>
    <section class="roster">
      <div class="roster-head"><h2>${icon("team")}Pessoas na escala</h2>
        <div><button type="button" class="text-button" id="everyone">Todos</button><button type="button" class="text-button" id="none">Limpar</button></div>
      </div>
      <div class="choices">${data.people.map(p=>`<label><input name="who" type="checkbox" value="${esc(p.id)}" checked><b>${esc(p.name)}</b><span>${roles[p.role]}</span><span>${esc(p.area)}</span></label>`).join("")}</div>
    </section>
    <div class="plan-action"><span id="plan-total" role="status"></span><button type="submit" class="primary">Gerar prévia ${icon("arrow")}</button></div>`;
    $("offset").value=String(params.offset);
    $("everyone").onclick=()=>checkPeople(true);
    $("none").onclick=()=>checkPeople(false);
    invalidate();
  }
  function summarizePlan() {
    const count=all("[name=who]:checked").length;
    const a=$("p-from").value,b=$("p-to").value;
    const valid=a>=today && b<=end && a<=b;
    const dates=valid?span(a,b):[];
    $("plan-total").textContent=count+(count===1?" pessoa":" pessoas")+" · "+dates.length+(dates.length===1?" dia":" dias");
    $("plan-range").textContent=valid?short(a)+" — "+short(b)+" · "+dates.filter(d=>data.holidays[d]).length+(dates.filter(d=>data.holidays[d]).length===1?" feriado":" feriados"):"Revise o período";
    $("plan-sample").innerHTML=dates.map(d=>`<i class="${data.holidays[d]?"holiday":[0,6].includes(weekday(d))?"weekend":""}"></i>`).join("");
  }
  function checkPeople(value) {
    all("[name=who]").forEach(el=>el.checked=value);
    invalidate();
  }
  function invalidate() {
    $("planner").hidden=false;
    $("title").textContent="Gerar escala";
    summarizePlan();
    reviewed=null;
    $("review").hidden=true;
    $("review").innerHTML="";
    notice();
  }
  function lock(flag) {
    busy=flag;
    for (const el of all("#planner :is(input,select,button),#tabs button,#profile,#publish")) el.disabled=flag;
  }
  function showReview(result,request) {
    const conflicts=result.conflicts;
    const people=data.people.filter(p=>request.ids.includes(p.id));
    $("planner").hidden=true;
    $("title").textContent="Conferir escala";
    $("review").hidden=false;
    $("review").innerHTML=`<div class="review-top"><button type="button" class="outline" id="edit-plan">${icon("left")}Ajustar regras</button>
      <p>${people.length} ${people.length===1?"pessoa":"pessoas"} · ${date(request.start)} a ${date(request.end)}</p></div>
      ${conflicts.length?`<div class="conflict" role="alert"><b>Conflitos encontrados (${conflicts.length})</b><ul>${conflicts.map(c=>"<li>"+esc(c)+"</li>").join("")}</ul></div>`:
      '<p class="ok">Sem conflitos nas regras verificadas.</p>'}
      <div id="preview-grid" class="panel"></div>
      ${conflicts.length?"":'<p>A publicação substitui os dias selecionados e salva os parâmetros'+(source.demo?" neste navegador":"")+'.</p><button id="publish" class="primary">Publicar escala</button>'}`;
    grid($("preview-grid"),people,span(request.start,request.end),result.schedule,"",true);
    reviewed=conflicts.length?null:request;
    if($("publish")) $("publish").onclick=publish;
    $("edit-plan").onclick=()=>{if (!busy) {invalidate();$("title").focus();}};
    $("title").focus();
    window.scrollTo(0,0);
  }
  async function preview(event) {
    event.preventDefault();
    if (busy) return;
    invalidate();
    const request={start:$("p-from").value,end:$("p-to").value,version:data.version,
      ids:all("[name=who]:checked").map(input=>input.value),
      params:{offset:Number($("offset").value),minStaff:Number($("minimum").value),
              holidayOff:$("holiday-off").checked,rotate:$("rotate").checked}};
    if (!request.ids.length || request.start>request.end) {
      notice("Selecione pelo menos uma pessoa e confira as datas.");
      $("notice").scrollIntoView({block:"center"});
      return;
    }
    lock(true);
    try { showReview(await source.preview(request),request); }
    catch(error) { notice(error.message); $("notice").scrollIntoView({block:"center"}); }
    finally { lock(false); }
  }
  async function publish() {
    if(!reviewed || busy) return;
    const request=reviewed;
    lock(true);
    let saved=false;
    try {
      const result=await source.publish(request);
      if (result.conflicts.length) { showReview(result,request); return; }
      saved=true;
      reviewed=null;
      data=await source.state(first,end,today);
      me=user(data.me);
      person=user(request.ids[0]) || me;
      selected=request.start;
      setupFilters();
      $("from").value=request.start;
      $("to").value=request.end;
      lock(false);
      show("team");
      notice("Escala publicada"+(source.demo?" neste navegador":"")+" · "+date(request.start)+" a "+date(request.end)+".");
      $("title").focus();
      window.scrollTo(0,0);
    } catch(error) {
      if(saved) ready("Publicação concluída. Recarregue para ver a escala atualizada.");
      else { notice(error.message); $("notice").scrollIntoView({block:"center"}); }
    } finally { lock(false); }
  }
  $("strip").onclick=event=>{
    const day=event.target.closest("[data-date]");
    if (!day) return;
    selected=day.dataset.date;
    for(const button of all("#strip button")) button.setAttribute("aria-pressed",String(button===day));
    detail();
    highlightDate();
  };
  function highlightDate() {
    for (const el of all("#calendar [aria-current]")) el.removeAttribute("aria-current");
    const match=$("calendar").querySelector('[data-iso="'+selected+'"]');
    if(match) match.setAttribute("aria-current","date");
  }
  for(const el of all("#tabs button")) el.onclick=()=>show(el.dataset.view);
  function moveWeek(target) {
    selected=target>end?end:target;
    renderWeek();
    highlightDate();
  }
  $("prev-week").onclick=()=>moveWeek(add(selected,-7));
  $("next-week").onclick=()=>moveWeek(add(selected,7));
  $("today").onclick=()=>moveWeek(today);
  $("subject").onchange=()=>{
    person=user($("subject").value);
    show(mode);
  };
  $("toggle-filters").onclick=()=>{
    $("filters").hidden=!$("filters").hidden;
    $("toggle-filters").setAttribute("aria-expanded",String(!$("filters").hidden));
  };
  window.addEventListener("resize",()=>{
    const visible=mode==="plan"?$("preview-grid"):$("calendar");
    visible?.querySelector(".scroller")?.onscroll?.();
  });
  $("filters").onsubmit=event=>event.preventDefault();
  $("filters").oninput=renderCalendar;
  $("search").oninput=renderCalendar;
  $("clear").onclick=()=>{resetFilters();renderCalendar();};
  $("planner").onsubmit=preview;
  $("planner").oninput=invalidate;
  start();
})();
