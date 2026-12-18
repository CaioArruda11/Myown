(() => {
  "use strict";
  let source = window.PortalSource;
  const $ = id => document.getElementById(id);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const option = (id,text) => `<option value="${esc(id)}">${esc(text)}</option>`;
  const roles = {tecnico:"Técnico",supervisor:"Supervisor",coordenador:"Coordenador",gerente:"Gestor"};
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

  const labels = {T:"Trabalho",F:"Folga",FR:"Folga de feriado",FC:"Folga compensatória",FO:"Folga extra",FE:"Férias",
    AT:"Atestado",TR:"Treinamento",TD:"Trabalho (duplado)",FT:"Falta",AF:"Afastado"};
  const working = code => ["T","TD","TR"].includes(code);
  const resting = code => ["F","FR","FC","FO"].includes(code);
  const tone = code => !code ? "empty" : working(code) ? "work" : resting(code) ? "rest" : "away";
  const weekend = d => [0,6].includes(weekday(d));
  const monday = d => add(d,-((weekday(d)+6)%7));
  const plural = (n,one,many) => n+" "+(n===1?one:many);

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

  // Colinas com início e fim na mesma altura: duas folgas vizinhas formam uma só paisagem.
  const hills = `<svg class="hills" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 62Q25 48 50 62T100 62V100H0Z" fill="#8fe3b4"/><path d="M0 76Q25 88 50 76T100 76V100H0Z" fill="#3fbf82"/>
    <path d="M0 90Q25 82 50 90T100 90V100H0Z" fill="#12945c"/></svg>`;

  let data, me, person, mode, selected=today, focusDay=today, reviewed=null, busy=false, pending=false, dimmed="";
  const user = id => data.people.find(p=>p.id === id);
  const codeOf = (p,d) => data.schedule[p.id]?.[d];
  const active = p => p.role==="tecnico" && (p.status||"ativo")==="ativo";
  const squash = s => s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
  function groupBy(items, name) {
    const groups=new Map();
    for(const item of items) groups.set(name(item),[...(groups.get(name(item))||[]),item]);
    return groups;
  }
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
      $("identity").innerHTML = `<span class="demo">Demonstração</span>${window.FolderSource?'<button id="use-real" class="outline">Usar dados reais</button>':""}
        <label class="profile-wrap"><span class="avatar">${esc(initials(me.name))}</span><span class="account-name">${esc(me.name)}<small>${roles[me.role]}</small></span>${icon("down")}
        <select id="profile" aria-label="Perfil fictício">${source.profiles.map(p=>option(p.id,roles[p.role]+" · "+p.name)).join("")}</select></label>`;
      $("profile").value=me.id;
      $("profile").onchange = event => {
        source.switchProfile(event.target.value);
        start();
      };
      $("footer").innerHTML='<span>Demonstração com dados fictícios. As publicações ficam só neste navegador.</span><span><button id="use-real-small" class="text-button">Usar dados reais</button><button id="reset" class="text-button">Restaurar demonstração</button></span>';
      $("reset").onclick=()=>{ source.reset(); start(); };
      for(const id of ["use-real","use-real-small"]) if($(id)) $(id).onclick=()=>askFolder();
    } else {
      $("identity").innerHTML = `<span>${esc(me.name)} · ${roles[me.role]}</span>${source.logout?'<button id="logout">Sair</button>':""}`;
      if(source.logout) $("logout").onclick=()=>source.logout();
      $("footer").textContent = "Os indicadores usam os dias previstos na escala publicada.";
      if(source===window.FolderSource) {
        $("footer").innerHTML=`<span>Dados reais lidos de "${esc(source.name)}", neste computador. Nada é enviado pela internet.</span><span><button id="refresh" class="text-button">Ler de novo</button><button id="leave" class="text-button">Desconectar</button></span>`;
        $("refresh").onclick=()=>start();
        $("leave").onclick=async()=>{ await source.forget(); source=window.PortalSource; start(); };
      }
    }
  }
  // Escolha da pasta com os dados reais. O navegador exige um clique da pessoa.
  async function askFolder(problem="") {
    if(pending || busy) return;
    const folder=window.FolderSource, known=await folder.remembered();
    $("portal").hidden=true;
    $("tabs").hidden=true;
    $("identity").innerHTML="";
    $("footer").textContent="";
    $("gate").hidden=false;
    $("gate").innerHTML=`<h1>Usar os dados reais</h1>
      ${problem?`<p class="gate-problem" role="alert">${esc(problem)}</p>`:""}
      <p>Escolha neste computador a pasta do portal que o OneDrive sincroniza do SharePoint. O portal procura a PO_GERAL.xlsx dentro dela. Os dados ficam no computador: nada é enviado pela internet.</p>
      ${folder.canPick?"":"<p>Este navegador não abre pastas. Use o Chrome ou o Edge, ou abra só a planilha.</p>"}
      <div class="gate-actions">${known?`<button id="again" class="primary">Continuar com "${esc(known.name)}"</button>`:""}
      ${folder.canPick?`<button id="pick-folder" class="${known?"outline":"primary"}">${known?"Escolher outra pasta":"Escolher a pasta"}</button>`:""}
      <button id="pick-book" class="outline">Abrir só a planilha</button><button id="back-demo" class="text-button">Ver demonstração</button></div>
      <input type="file" id="book" accept=".xlsx" hidden>`;
    const use=async work=>{
      try { if(await work()===false) return; }
      catch(error) { if(error.name!=="AbortError") askFolder("O navegador não abriu a pasta. Se a empresa bloqueia esse recurso, use Abrir só a planilha."); return; }
      source=folder;
      start();
    };
    if(known) $("again").onclick=()=>use(()=>folder.reopen(known,true));
    if(folder.canPick) $("pick-folder").onclick=()=>use(()=>folder.pick());
    $("pick-book").onclick=()=>$("book").click();
    $("book").onchange=event=>{ const file=event.target.files[0]; if(file) use(async()=>folder.useFile(file)); };
    $("back-demo").onclick=()=>{ source=window.PortalSource; start(); };
  }
  async function begin() {
    const folder=window.FolderSource, known=folder && await folder.remembered();
    if(!known) return start();
    if(await folder.reopen(known,false).catch(()=>false)) { source=folder; return start(); }
    askFolder();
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
      session++;
      const viewer=me.role==="gerente", staff=data.people.filter(p=>p!==me);
      person=viewer?staff.find(p=>p.role==="tecnico"):me;
      selected=focusDay=today;
      reviewed=null;
      dimmed="";
      report=null;
      hoursState="";
      document.body.dataset.section="roster";
      renderIdentity();
      $("subject").innerHTML=(viewer?staff.filter(p=>p.role==="tecnico").sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")):data.people).map(p=>option(p.id,p.id===me.id?p.name+" (eu)":p.name)).join("");
      document.querySelector('#tabs [data-view="week"]').lastChild.textContent=viewer?"Semana do técnico":"Minha semana";
      $("tabs").hidden=me.role==="tecnico";
      setupFilters();
      $("gate").hidden=true;
      $("portal").hidden=false;
      show(viewer?"team":"week");
    } catch(error) {
      if(source && source===window.FolderSource) { pending=false; askFolder(error.message); }
      else if(source?.real) ready(error.message);
      else ready(source?.demo ? "Verifique se o navegador permite armazenamento local e tente novamente." : "Não foi possível acessar a escala. Confira a conta e a configuração do portal.",!source?.demo);
      if (source?.demo) console.error(error);
    } finally { pending=false; }
  }
  function show(next) {
    if (busy || (next!=="week" && me.role==="tecnico")) return;
    mode=next;
    document.body.dataset.view=mode;
    notice();
    for (const button of all("#tabs button")) button.setAttribute("aria-pressed",String(next===button.dataset.view));
    for (const id of ["week","team","plan"]) $(id).hidden=next!==id;
    $("range-controls").hidden=next!=="week";
    $("subject-box").hidden=next!=="week" || data.people.length===1;
    $("subject").value=person.id;
    $("title").textContent=next==="plan"?"Gerar escala":next==="team"?"Gestão da equipe":person.id===me.id?"Minha semana":"Semana de "+person.name;
    if (next==="plan") renderPlanner();
    else if (next==="team") section(document.body.dataset.section||"roster");
    else { $("panes").innerHTML=""; renderWeek(); renderMetrics(); renderMonths(); }
  }

  // ---- Minha semana: blocos de trabalho e janelas de folga ----
  function renderWeek() {
    const from=monday(selected), last=add(from,6), box=$("panes");
    $("week-range").textContent=short(from)+" — "+short(last)+" "+last.slice(0,4);
    $("prev-week").disabled=from<=first;
    $("next-week").disabled=add(last,1)>end;
    if(box.dataset.week!==person.id+from || !box.children.length) {
      box.dataset.week=person.id+from;
      box.innerHTML=span(from,last).map((d,i)=>{
        const code=codeOf(person,d), holiday=data.holidays[d];
        const title=full(d)+", "+(labels[code]||"Sem escala")+(holiday?", feriado: "+holiday:"");
        return `<div class="pane ${tone(code)}${weekend(d)?" weekend":""}${holiday?" holiday":""}" style="--i:${i}">
          ${resting(code)?`<div class="view"><i class="sun"></i>${hills}</div>`:""}
          <button class="day" data-date="${d}" aria-label="${esc(title)}" ${d>end?"disabled":""}>
            <span class="dow">${days[weekday(d)]}</span><b>${d.slice(-2)}</b><span class="state">${d===today?"Hoje · ":""}${labels[code]||"Sem escala"}</span></button>
          <div class="detail" aria-live="polite"><div></div></div></div>`;
      }).join("");
    }
    detail();
  }
  function detail() {
    for(const pane of all(".pane")) {
      const button=pane.querySelector(".day"), open=button.dataset.date===selected;
      button.setAttribute("aria-pressed",String(open));
      pane.classList.toggle("open",open);
      if(!open) pane.querySelector(".detail>div").innerHTML="";
    }
    const body=document.querySelector(".pane.open .detail>div");
    if(!body) return;
    const code=codeOf(person,selected), key=person.id+"/"+selected, holiday=data.holidays[selected];
    const later=test=>{ for(let d=add(selected,1);d<=end;d=add(d,1)) if(test(codeOf(person,d))) return d; };
    const named=d=>fmt(d,{weekday:"long",day:"numeric",month:"long"});
    const flag=holiday?`<p class="flag">${icon("flag")}${esc(holiday)}</p>`:"";
    if(working(code)) {
      const shift=source.demo?shifts.get(key)??0:null, free=later(resting);
      body.closest(".pane").dataset.phase=shift==null?"":["morning","afternoon","night"][shift];
      body.innerHTML=`<p class="date">${caps(named(selected))}</p>
        ${shift==null?`<strong class="big">${labels[code]}</strong>`:`<strong class="shift-time"><time>${formatHour(periods[shift][0])}</time>${icon("arrow")}<time>${formatHour(periods[shift][1])}</time></strong>`}
        <div class="line">${shift==null?"":`<label class="shift-link">${icon(shift===2?"moon":"sun")}<span class="select-link">
          <select id="shift" aria-label="Simular turno">${["Turno da manhã","Turno da tarde","Turno da noite"].map((s,i)=>option(i,s)).join("")}</select>${icon("down")}</span></label>`}
          ${shift===2?"<span>Saída no dia seguinte</span>":""}${free?`<span>Próxima folga: <b>${named(free)}</b></span>`:""}</div>${flag}
        ${shift==null?"":`<div class="sky">${dayArc(shift,false)}</div>`}`;
    } else {
      const back=later(working), saturday=weekday(selected)===0?add(selected,-1):selected;
      const pair=weekend(selected) && resting(codeOf(person,saturday)) && resting(codeOf(person,add(saturday,1)));
      body.innerHTML=`<p class="date">${caps(named(selected))}</p>
        <strong class="big${!pair && (labels[code]||"").length>12?" long":""}">${pair?"Folga dupla":labels[code]||"Sem escala"}</strong>
        <div class="line">${pair?"<span>Sábado e domingo livres</span>":""}${back&&code?`<span>Volta ao trabalho: <b>${named(back)}</b></span>`:""}</div>${flag}`;
    }
    const traveler=body.querySelector(".orb-track");
    if(traveler?.animate && matchMedia("(prefers-reduced-motion: no-preference)").matches){
      const finish=Number(traveler.dataset.finish), initial=Number(traveler.dataset.start);
      const y=t=>-108*Math.sin(Math.PI*t/24);
      traveler.animate(Array.from({length:25},(_,i)=>{
        const t=initial+(finish-initial)*i/24;
        return {transform:"translate("+((t-finish)*23)+"px,"+(y(t)-y(finish))+"px)"};
      }),{duration:900,easing:"cubic-bezier(.23,.75,.24,1)"});
    }
    if ($("shift")) {
      $("shift").value=String(shifts.get(key)??0);
      $("shift").onchange=event=>{
        shifts.set(key,Number(event.target.value));
        detail();
        $("shift").focus({preventScroll:true});
      };
    }
    for (const el of all("#months [data-iso]")) el.toggleAttribute("aria-current",el.dataset.iso===selected);
  }
  function renderMetrics() {
    const m=data.metrics[person.id], run=5-m.remaining;
    const ahead=span(today,end);
    const free=ahead.find(d=>d>today && resting(codeOf(person,d)));
    const pair=ahead.find(d=>weekday(d)===6 && resting(codeOf(person,d)) && resting(codeOf(person,add(d,1))));
    const upcoming=Object.entries(data.holidays).filter(([d])=>d>=today).sort().slice(0,3);
    const card=(symbol,label,value,note)=>`<article><h3>${icon(symbol)}${label}</h3><strong>${value}</strong><small>${note}</small></article>`;
    const marks=Array.from({length:5},(_,i)=>`<i class="${i<run?"filled":""}"></i>`).join("");
    const inDays=d=>{ const n=(Date.parse(d)-Date.parse(today))/86400000; return n===0?"É hoje":n===1?"É amanhã":"Daqui a "+n+" dias"; };
    $("metrics").innerHTML=`<div class="five">`+
      card("cycle","Dias seguidos",`${run} de 5<span class="ticks" aria-hidden="true">${marks}<u></u><u></u></span>`,run===5?"Limite atingido":run?plural(m.remaining,"dia","dias")+" até o limite":"Hoje não é dia de trabalho")+
      card("sun","Próxima folga",free?short(free):"—",free?inDays(free):"Sem folga no período")+
      card("week","Folga dupla",pair?short(pair):"—",pair?"Sábado e domingo":"Nenhuma no período")+
      card("team","Fins de semana",m.weekends,"Com trabalho até "+short(end))+
      card("clock","Último trabalho",m.lastWorked?short(m.lastWorked):"—","Previsto na escala")+
      `</div><div class="two">`+
      card("cake","Day off de aniversário",m.birthdaySoon?"Em breve":"Sem aviso","Nos próximos 30 dias")+
      `<article class="holidays"><h3>${icon("flag")}Próximos feriados</h3>${upcoming.map(([d,name])=>`<div><b>${short(d)}</b><span>${esc(name)}</span></div>`).join("")}</article></div>`;
  }
  // Cinco colunas, um respiro e duas colunas: o calendário já é 5×2.
  function renderMonths() {
    const used=new Set();
    $("months").innerHTML=Array.from(groupBy(span(first,end),d=>d.slice(0,7)),([month,dates])=>{
      let work=0,free=0;
      const cells=dates.map(d=>{
        const code=codeOf(person,d), col=(weekday(d)+6)%7, holiday=data.holidays[d];
        if(code) used.add(code);
        work+=working(code); free+=resting(code);
        const title=full(d)+" · "+(labels[code]||"Sem escala")+(holiday?" · "+holiday:"");
        return `<button class="${tone(code)}${holiday?" marked":""}${d<today?" past":""}" data-iso="${d}" data-code="${esc(code||"")}" style="grid-column:${col<5?col+1:col+2}"
          title="${esc(title)}" aria-label="${esc(title)}">${Number(d.slice(-2))}${["T","F",undefined].includes(code)?"":`<small>${esc(code)}</small>`}</button>`;
      }).join("");
      return `<section><h3>${caps(fmt(month+"-01",{month:"long"}))}<small>${work} de trabalho · ${plural(free,"folga","folgas")}</small></h3>
        <div class="month"><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span class="we">S</span><span>D</span>${cells}</div></section>`;
    }).join("");
    $("month-legend").innerHTML=Object.keys(labels).filter(k=>used.has(k)).map(k=>`<button data-code="${k}" aria-pressed="${dimmed===k}"><b class="${k}">${k}</b>${labels[k]}</button>`).join("");
    for(const el of all("#months [data-iso]")) {
      el.classList.toggle("dim",Boolean(dimmed) && el.dataset.code!==dimmed);
      el.toggleAttribute("aria-current",el.dataset.iso===selected);
    }
  }

  // ---- Gestão ----
  function setupFilters() {
    const areas=[...new Set(data.people.filter(p=>p.role==="tecnico").map(p=>p.area))];
    const used=new Set(data.people.flatMap(p=>Object.values(data.schedule[p.id]||{})));
    $("weekday").innerHTML=option("","Todos")+[1,2,3,4,5,6,0].map(i=>option(i,days[i])).join("");
    $("kind").innerHTML=option("","Todos")+Object.entries(labels).filter(([k])=>used.has(k)).map(([k,v])=>option(k,v)).join("");
    $("area").innerHTML=option("","Todas")+areas.map(a=>option(a,a)).join("");
    const bosses=byName(data.people.filter(p=>p.role==="coordenador"));
    $("coordinator").innerHTML=option("","Todos")+bosses.map(p=>option(p.id,p.name)).join("");
    $("coordinator").parentElement.hidden=!bosses.length;
    for (const id of ["from","to"]) { $(id).min=today; $(id).max=end; }
    resetFilters();
  }
  function resetFilters() {
    $("filters").reset();
    $("from").value=today;
    $("to").value=end;
    showAll=false;
    $("coordinator").value=me.role==="coordenador"?me.id:data.focus?.coordinator||"";
    setupSupervisors();
    $("supervisor").value=data.focus?.supervisor||"";
  }
  const byName = list => [...list].sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
  const bossOf = p => p.coordinator ?? user(p.parent)?.parent;
  // Só os supervisores que têm técnicos com o coordenador escolhido.
  function setupSupervisors() {
    const boss=$("coordinator").value, keep=$("supervisor").value;
    const ids=new Set(data.people.filter(p=>p.role==="tecnico" && (!boss||bossOf(p)===boss)).map(p=>p.parent));
    $("supervisor").innerHTML=option("","Todos")+byName(data.people.filter(p=>ids.has(p.id))).map(p=>option(p.id,p.name)).join("");
    $("supervisor").value=ids.has(keep)?keep:"";
  }
  function filteredPeople() {
    const query=squash($("search").value), area=$("area").value, supervisor=$("supervisor").value, boss=$("coordinator").value;
    // A gestão mostra apenas técnicos. Quem chefia aparece só nos filtros.
    return data.people.filter(p=>p.role==="tecnico" && squash(p.name+" "+p.id).includes(query) && (!area||area===p.area) &&
      (!supervisor||supervisor===p.parent) && (!boss||boss===bossOf(p)));
  }
  // Quantos o gestor pediu em campo. Vale a última publicação que já começou.
  function needed(area,d) {
    const rule=data.targets.filter(t=>t.area===area && t.from<=d).at(-1);
    if(!rule) return null;
    if(data.holidays[d] && rule.holiday!=="normal") return rule.holiday==="off"?0:rule.sunday;
    return weekday(d)===6?rule.saturday:weekday(d)===0?rule.sunday:null;
  }
  function coverage(people,d) {
    const result={field:0,total:0,need:0,rest:0,blank:0,areas:[]};
    for(const [area,team] of groupBy(people.filter(active),p=>p.area)) {
      const complete=team.length===data.people.filter(p=>active(p) && p.area===area).length;
      const field=team.filter(p=>codeOf(p,d)==="T").length, need=complete?needed(area,d):null;
      result.areas.push({area,field,total:team.length,need});
      result.field+=field;
      result.total+=team.length;
      result.rest+=team.filter(p=>resting(codeOf(p,d))).length;
      result.blank+=team.filter(p=>!codeOf(p,d)).length;
      result.need=need==null||result.need==null?null:result.need+need;
    }
    result.away=result.total-result.field-result.rest-result.blank;
    result.short=result.areas.some(a=>a.need!=null && a.field<a.need);
    return result;
  }
  const dayType = d => data.holidays[d]?"holiday":weekend(d)?"weekend":"weekday";
  function renderTeam() {
    const from=$("from").value, to=$("to").value;
    const valid=from && to && from<=to && from>=today && to<=end;
    for(const id of ["kpis","cover","bank"]) $(id).hidden=!valid;
    loadHours();
    if(!valid) {
      $("calendar").innerHTML=`<p class="no-results">Escolha um período entre ${date(today)} e ${date(end)}.</p>`;
      $("summary").textContent="";
      $("alerts").hidden=true;
      return;
    }
    const people=filteredPeople(), dow=$("weekday").value, kind=$("kind").value;
    const range=span(from,to).filter(d=>!dow||weekday(d)===Number(dow));
    const matches=range.filter(d=>!kind||people.some(p=>codeOf(p,d)===kind));
    const owed=$("bank-filter").value;
    let visible=kind?people.filter(p=>matches.some(d=>codeOf(p,d)===kind)):people;
    if(owed && report) {
      const value=p=>{ const b=bankOf(p); return !b?0:owed==="debit"?-b.balance:owed==="credit"?b.balance:b[owed]; };
      visible=visible.filter(p=>value(p)>0).sort((a,b)=>value(b)-value(a));
    }
    if(!range.includes(focusDay)) focusDay=range[0]||from;
    renderKpis(people);
    renderBank(people);
    renderNotes();
    renderChart(people,range);
    renderDay(people);
    $("summary").textContent=date(from)+" a "+date(to)+" · "+plural(visible.length,"técnico","técnicos");
    // Muitas linhas pesam no navegador. O resto aparece quando alguém pede.
    const shown=showAll?visible:visible.slice(0,120);
    $("show-all").hidden=shown.length===visible.length;
    $("show-all").textContent="Mostrar todos os "+visible.length+" técnicos";
    grid($("calendar"),shown,matches,data.schedule,kind,false);
  }
  function renderKpis(people) {
    const now=coverage(people,today);
    const saturday=span(today,end).find(d=>weekday(d)===6), sunday=span(today,end).find(d=>weekday(d)===0);
    const alerts=data.alerts.filter(a=>people.some(p=>p.id===a.id));
    const extra=people.filter(p=>p.role==="tecnico" && !active(p)).length, none=now.total>0 && now.blank===now.total;
    const card=(label,value,note,cls="")=>`<article class="${cls}"><h3>${label}</h3><strong>${value}</strong><small>${note}</small></article>`;
    const day=(label,d)=>{
      const c=coverage(people,d);
      if(c.total && c.blank===c.total) return card(label+", "+short(d),"—","Sem escala");
      return card(label+", "+short(d),c.field+(c.need!=null?`<i> de ${c.need}</i>`:""),c.need==null?"Em campo":c.short?"▼ Abaixo do pedido":"✓ Igual ao pedido",c.short?"bad":"");
    };
    $("kpis").innerHTML=card("Ativos no rodízio",now.total,extra?"+ "+plural(extra,"fora da conta","fora da conta"):"Todos contam")+
      card("Em campo hoje",none?"—":now.field,none?"Sem escala hoje":`${now.total?Math.round(now.field/now.total*100):0}% dos ativos`)+
      card("De folga hoje",none?"—":now.rest,none?"Sem escala hoje":now.away?plural(now.away,"ausente","ausentes")+" por outro motivo":"Ninguém ausente")+
      day("Sábado",saturday)+day("Domingo",sunday)+
      card("Alertas de regra",alerts.length,alerts.length?"▼ Veja quem e quando":"✓ Nenhuma regra quebrada",alerts.length?"bad":"good");
    $("alerts").hidden=!alerts.length;
    $("alerts").innerHTML=alerts.length?`<b>Regras quebradas</b><ul>${alerts.map(a=>`<li>${date(a.date)} · ${esc(a.name)} · ${esc(a.rule)}</li>`).join("")}</ul>`:"";
  }
  function renderChart(people,dates) {
    const stats=dates.map(d=>coverage(people,d)), top=Math.max(1,...stats.map(s=>s.total));
    const step=[1,2,5,10,20,25,50,100,200,500].find(n=>top/n<=4)||1000, ceiling=Math.ceil(top/step)*step;
    const lines=Array.from({length:ceiling/step+1},(_,i)=>i*step);
    const text=(d,s)=>`${s.field} em campo de ${s.total}`+(s.need!=null && dayType(d)!=="weekday"?`, pedido ${s.need}`:"");
    $("chart").innerHTML=`<header><h2>Técnicos em campo por dia</h2><div class="legend"><span><i class="weekday"></i>Dia útil</span><span><i class="weekend"></i>Fim de semana</span>
        <span><i class="holiday"></i>Feriado</span><span><u></u>Pedido</span></div></header>
      <div class="plot"><div class="axis" aria-hidden="true">${lines.map(n=>`<span style="--at:${n/ceiling}">${n}</span>`).join("")}</div>
      <div class="bars-scroll"><div class="bars" role="group" aria-label="Escolha um dia no gráfico" style="--n:${dates.length}">
        ${lines.map(n=>`<hr style="--at:${n/ceiling}">`).join("")}
        ${dates.map((d,i)=>{
          const s=stats[i], kind=dayType(d);
          return `<button class="col ${kind}" data-day="${d}" tabindex="${d===focusDay?0:-1}" aria-pressed="${d===focusDay}" aria-label="${esc(full(d))}: ${text(d,s)}">
            <span><i style="height:${s.field/ceiling*100}%;--i:${i}"></i>${s.need!=null && kind!=="weekday"?`<u style="bottom:${s.need/ceiling*100}%"></u>`:""}</span>
            ${i===0||d.slice(-2)==="01"?`<small>${months[Number(d.slice(5,7))-1]}</small>`:""}</button>`;
        }).join("")}</div></div><div class="tip" hidden><b></b><span></span></div></div>`;
    const chart=$("chart"), tip=chart.querySelector(".tip"), plot=chart.querySelector(".plot");
    const point=event=>{
      const bar=event.target.closest?.(".col");
      tip.hidden=!bar;
      if(!bar) return;
      const d=bar.dataset.day, s=stats[dates.indexOf(d)], box=plot.getBoundingClientRect(), at=bar.getBoundingClientRect();
      tip.firstElementChild.textContent=text(d,s);
      tip.lastElementChild.textContent=caps(fmt(d,{weekday:"long",day:"numeric",month:"short"}))+(data.holidays[d]?" · "+data.holidays[d]:"");
      tip.style.left=Math.max(0,Math.min(at.left-box.left-tip.offsetWidth/2,box.width-tip.offsetWidth))+"px";
    };
    const choose=bar=>{
      focusDay=bar.dataset.day;
      for(const el of chart.querySelectorAll(".col")) { el.setAttribute("aria-pressed",String(el===bar)); el.tabIndex=el===bar?0:-1; }
      renderDay(people);
      $("calendar").reach?.(focusDay);
    };
    chart.onpointerover=point;
    chart.onfocusin=point;
    chart.onpointerleave=()=>{ tip.hidden=true; };
    chart.onclick=event=>{ const bar=event.target.closest(".col"); if(bar) choose(bar); };
    chart.onkeydown=event=>{
      const move={ArrowRight:1,ArrowLeft:-1}[event.key], bar=event.target.closest(".col");
      const next=move && bar && chart.querySelector(`[data-day="${dates[dates.indexOf(bar.dataset.day)+move]}"]`);
      if(!next) return;
      event.preventDefault();
      next.focus();
      choose(next);
    };
  }
  function renderDay(people) {
    const c=coverage(people,focusDay), holiday=data.holidays[focusDay];
    $("day-areas").innerHTML=`<h2>${caps(fmt(focusDay,{weekday:"long",day:"numeric",month:"long"}))}</h2>${holiday?`<p class="flag">${icon("flag")}${esc(holiday)}</p>`:""}
      <p class="lead"><b>${c.field}</b> em campo de ${c.total}</p>
      <ul>${c.areas.map(a=>{
        const low=a.need!=null && a.field<a.need;
        return `<li class="${low?"low":""}"><span>${esc(a.area)}</span><b>${a.field}<small>/${a.total}</small></b>
          <div class="meter ${dayType(focusDay)}"><i style="width:${a.field/a.total*100}%"></i>${a.need!=null?`<u style="left:${a.need/a.total*100}%"></u>`:""}</div>
          <small>${a.need==null?(a.total-a.field)+" fora de campo":(low?"▼ Pedido ":"Pedido ")+a.need}</small></li>`;
      }).join("")}</ul>`;
  }
  function grid(container,people,dates,schedule,filter,preview) {
    if(!people.length || !dates.length) {
      container.innerHTML='<p class="no-results">Nenhum resultado para estes filtros.</p>';
      return;
    }
    const alerts=new Map(preview?[]:data.alerts.map(a=>[a.id,a.rule]));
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
    const heads=[["id","Matrícula"],["area","Área"],["sup","Supervisor"],["line","Fila"]];
    const bank=!preview;
    const rows=people.map(p=>{
      const values=[p.badge??p.id,p.area,user(p.parent)?.name||"—",p.line];
      const info=(bank?bankCells(p):"")+values.map((v,i)=>`<td class="meta m-${heads[i][0]}">${esc(v)}</td>`).join("");
      const cells=dates.map((d,i)=>{
        const code=schedule[p.id]?.[d];
        if(filter && code!==filter) return '<td class="excluded"></td>';
        const label=p.name+" · "+full(d)+" · "+(labels[code]||"Sem escala")+(data.holidays[d]?" · "+data.holidays[d]:"");
        return `<td class="cell ${labels[code]?code:""}" title="${esc(label)}">${preview?esc(code||"—"):
          `<button data-person="${esc(p.id)}" data-index="${i}" data-iso="${d}" aria-label="${esc(label)}"
          ${p.id===person.id && d===selected?'aria-current="date"':""}>${esc(code||"—")}</button>`}</td>`;
      }).join("");
      return `<tr class="${p.id===person.id?"current":""}"><th scope="row" class="name">${esc(p.name)}<small>${alerts.has(p.id)?"⚠ "+esc(alerts.get(p.id)):p.role==="tecnico"&&!active(p)?esc(caps(p.status)):roles[p.role]}</small>${bank && bankOf(p)?.now?`<span class="due-tag">Tirar ${clock(bankOf(p).now)}</span>`:""}</th>${info}${cells}</tr>`;
    }).join("");

    const jumps=Array.from(monthStarts,([month,index])=>`<button data-jump="${index}" aria-pressed="${index===0}">${caps(months[Number(month.slice(5))-1])} ${month.slice(2,4)}</button>`).join("");
    const meta=(bank?`<th scope="col" class="meta m-bank">Banco de horas</th><th scope="col" class="meta m-next">Próximo mês<small>até ${lastDay(nextMonth).slice(0,5)}</small></th>`:"")+
      heads.map(([k,v])=>`<th scope="col" class="meta m-${k}">${v}</th>`).join("");
    const crew=(preview?people:filteredPeople()).filter(active);
    const totals=dates.map(d=>`<th>${crew.filter(p=>schedule[p.id]?.[d]==="T").length}</th>`).join("");
    container.innerHTML=`<div class="grid-nav">
      <div class="jumps"><button class="details">Dados</button>${jumps}</div>
      <div class="stepper"><button aria-label="Voltar na grade" data-step="-1">${icon("left")}</button><button aria-label="Avançar na grade" data-step="1">${icon("right")}</button></div>
      </div>
      <div class="scroller" tabindex="0" role="region" aria-label="${preview?"Prévia":"Escala publicada"}">
      <table class="${bank?"with-bank":""}"><thead><tr><th scope="col" class="name">Nome</th>${meta}${columns}</tr>
      <tr class="sum"><th scope="row" class="name">Em campo</th>${(bank?'<th class="meta m-bank"></th><th class="meta m-next"></th>':"")+heads.map(([k])=>`<th class="meta m-${k}"></th>`).join("")}${totals}</tr></thead><tbody>${rows}</tbody></table></div>
      <div class="legend">${Object.entries(labels).filter(([k])=>people.some(p=>dates.some(d=>schedule[p.id]?.[d]===k))).map(([k,v])=>`<span><b class="${k}">${k}</b>${v}</span>`).join("")}</div>`;
    const scroller=container.querySelector(".scroller");
    const dateHeads=Array.from(scroller.querySelectorAll("th.date"));
    const pinnedEdge=()=>{
      const pin=Array.from(scroller.querySelectorAll("thead tr:first-child .meta")).filter(el=>getComputedStyle(el).position==="sticky").at(-1)||scroller.querySelector("th.name");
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
    container.reach=d=>{ if(dates.includes(d)) jump(dates.indexOf(d)); };
    if(window.innerWidth<1100) jump(0);
    highlight();
  }

  // ---- Banco de horas ----
  // O relatório fica só na memória desta aba e some ao recarregar ou trocar de perfil.
  let report=null, hoursState="", session=0, showAll=false, drawn="", sorting={by:"balance",down:true};
  const {clock}=Hours;
  const day = d => d.slice(8)+"/"+d.slice(5,7)+"/"+d.slice(0,4);
  const monthName = m => caps(Hours.MONTHS[Number(m.slice(5))-1]);
  const signed = n => `<span class="${n<0?"debit":""}">${n?clock(n):"–"}</span>`;
  function section(next) {
    document.body.dataset.section=next;
    for(const button of all("#sections button")) button.setAttribute("aria-pressed",String(button.dataset.section===next));
    $("roster").hidden=next!=="roster";
    $("hours").hidden=next!=="hours";
    $("title").textContent=next==="hours"?"Banco de horas":"Gestão da equipe";
    if(next==="hours") renderHours(); else renderTeam();
  }
  // ---- Banco de horas dentro da gestão ----
  const thisMonth=today.slice(0,7), nextMonth=add(thisMonth+"-28",7).slice(0,7);
  const lastDay = m => day(Hours.lastDay(m));
  // Só entram as horas com prazo no mês. O que já venceu no relatório não vira alerta.
  function bankOf(p) {
    const row=report?.byId.get(Hours.key(p.id));
    if(!row) return null;
    const parts=[...row.months,row.current], within=m=>report.columns.reduce((t,c,i)=>t+(c.until.slice(0,7)===m?Math.max(0,parts[i]):0),0);
    return {balance:row.balance,now:within(thisMonth),next:within(nextMonth)};
  }
  function bankCells(p) {
    const b=bankOf(p);
    if(!b) return `<td class="meta m-bank none">${hoursState==="loading"?"…":"–"}</td><td class="meta m-next none">${hoursState==="loading"?"…":"–"}</td>`;
    return `<td class="meta m-bank">${signed(b.balance)}${b.now?`<span class="due-now" title="${clock(b.now)} a tirar até ${lastDay(thisMonth)}">Tirar ${clock(b.now)}</span>`:""}</td>
      <td class="meta m-next">${b.next?`<b>${clock(b.next)}</b>`:"–"}</td>`;
  }
  function renderBank(people) {
    const rows=report?people.map(p=>bankOf(p)).filter(Boolean):[], filter=$("bank-filter").value;
    $("bank-filter").parentElement.hidden=!report;
    const old=report && (Number(thisMonth.slice(0,4))-Number(report.ref.slice(0,4)))*12+Number(thisMonth.slice(5))-Number(report.ref.slice(5));
    $("bank-note").textContent=report?`Relatório de ${monthName(report.ref).toLowerCase()} de ${report.ref.slice(0,4)}${old>1?", "+old+" meses atrás. Anexe um mais novo.":""}`:
      hoursState==="loading"?"Lendo o último PDF…":hoursState||"Anexe o PDF da folha para ver quem precisa tirar horas.";
    $("bank-open").textContent=report?"Ver detalhes":"Anexar PDF";
    $("bank-cards").hidden=!report;
    if(!report) return;
    const total=(k,list=rows)=>list.reduce((t,b)=>t+b[k],0), many=list=>plural(list.length,"técnico","técnicos");
    const now=rows.filter(b=>b.now), next=rows.filter(b=>b.next), credit=rows.filter(b=>b.balance>0), debit=rows.filter(b=>b.balance<0);
    const card=(id,label,value,note,cls="")=>`<button type="button" data-owed="${id}" class="${cls}" aria-pressed="${filter===id}"><h3>${label}</h3><strong>${value}</strong><small>${note}</small></button>`;
    $("bank-cards").innerHTML=card("now","Tirar até "+lastDay(thisMonth).slice(0,5),clock(total("now",now)),now.length?many(now):"Ninguém com prazo neste mês",now.length?"urgent":"")+
      card("next","Próximo mês, até "+lastDay(nextMonth).slice(0,5),clock(total("next",next)),next.length?many(next):"Ninguém com prazo no próximo mês")+
      card("credit","Horas a folgar",clock(total("balance",credit)),many(credit)+" com saldo positivo")+
      card("debit","Horas devidas",clock(total("balance",debit)),many(debit)+" com saldo negativo");
  }
  function renderNotes() {
    const notes=data.notes||[];
    $("roster-notes").hidden=!notes.length;
    $("roster-notes").innerHTML=notes.length?`<summary>${plural(notes.length,"ponto","pontos")} para conferir no cadastro</summary><ul>${notes.map(n=>"<li>"+esc(n)+"</li>").join("")}</ul>`:"";
    $("unplanned").hidden=!data.empty;
  }
  // Abre sozinho o último PDF guardado, na primeira vez que a gestão aparece.
  async function loadHours() {
    if(hoursState || report || !source.latestHours) return;
    const mine=session;
    hoursState="loading";
    try {
      const file=await source.latestHours();
      if(mine!==session) return;
      hoursState="";
      if(file) await openPdf(async()=>file.bytes,file.name,true);
      hoursState="Anexe o PDF da folha para ver quem precisa tirar horas.";
    } catch(error) { if(mine===session) hoursState=error.message; }
    if(mine===session && !report && mode==="team" && document.body.dataset.section==="roster") renderTeam();
  }
  async function openPdf(load, name, stored=false) {
    if($("drop").dataset.busy===String(session)) return;
    const mine=session;
    $("drop").dataset.busy=String(mine);
    hoursMessage("Lendo "+name+"…");
    try {
      const bytes=await load();
      // O leitor consome os bytes, então guarda uma cópia para salvar depois.
      const result=await Hours.read(bytes.slice(),data.people.map(p=>p.id));
      if(mine!==session) return;
      const team=new Map(data.people.map(p=>[Hours.key(p.id),p]));
      for(const row of result.rows) {
        row.person=team.get(row.id)||null;
        if(row.person && row.name && squash(row.name).split(" ")[0]!==squash(row.person.name).split(" ")[0]) {
          result.notes.push("Matrícula "+row.id+": no PDF é "+row.name+" e no cadastro é "+row.person.name+".");
        }
      }
      const read=new Set(result.rows.map(r=>r.id));
      result.missing=data.people.filter(p=>p.role==="tecnico" && !read.has(Hours.key(p.id)));
      report={...result,name,stored,bytes,byId:new Map(result.rows.map(r=>[r.id,r]))};
      sorting={by:"balance",down:true};
      hoursMessage("");
      $("hours-filters").reset();
      if(mode==="team") section(document.body.dataset.section);
    } catch(error) {
      if(mine!==session) return;
      if(stored) throw error;
      hoursMessage(error.message,true);
    } finally { if($("drop").dataset.busy===String(mine)) delete $("drop").dataset.busy; }
  }
  function hoursMessage(text, bad=false) {
    $("hours-status").textContent=text;
    $("hours-status").classList.toggle("bad",bad);
  }
  function chooseFile(file) {
    if(!file) return;
    if(file.size>40*1024*1024) { hoursMessage("O PDF passa de 40 MB. Exporte um período ou uma área por vez.",true); return; }
    openPdf(async()=>new Uint8Array(await file.arrayBuffer()),file.name);
  }
  function renderHours() {
    $("drop").classList.toggle("small",Boolean(report));
    $("hours-result").hidden=!report;
    $("sample").hidden=!source.samplePdf || Boolean(report);
    $("pick").textContent=report?"Trocar PDF":"Escolher PDF";
    $("forget").hidden=!report;
    $("store").textContent="Salvar "+source.place;
    $("store").hidden=!report || report.stored || !source.saveHours;
    $("drop-title").textContent=report?report.name:"Arraste o PDF do banco de horas para cá";
    $("drop-note").textContent=report?`Relatório de ${monthName(report.ref).toLowerCase()} de ${report.ref.slice(0,4)} · ${plural(report.rows.length,"técnico lido","técnicos lidos")}`:
      source.saveHours?`O arquivo é lido neste navegador. Ele só é guardado ${source.place} quando você escolher salvar.`:"O arquivo é lido neste navegador. Nada é enviado nem salvo: ao recarregar a página, ele some.";
    if(!report) return;
    const areas=[...new Set(report.rows.filter(r=>r.person).map(r=>r.person.area))].sort();
    const keep=$("h-area").value;
    $("h-area").innerHTML=option("","Todas")+areas.map(a=>option(a,a)).join("");
    $("h-area").value=areas.includes(keep)?keep:"";
    const age=(Number(today.slice(0,4))-Number(report.ref.slice(0,4)))*12+Number(today.slice(5,7))-Number(report.ref.slice(5));
    const out=report.rows.filter(r=>!r.person), notes=[...report.notes];
    if(age>1) notes.unshift(`O relatório é de ${monthName(report.ref).toLowerCase()} de ${report.ref.slice(0,4)}, ${age} meses atrás. Confira se há um mais novo.`);
    if(out.length) notes.push(plural(out.length,"matrícula do PDF não está","matrículas do PDF não estão")+" no seu cadastro: "+out.slice(0,12).map(r=>r.id).join(", ")+(out.length>12?"…":"")+".");
    if(report.missing.length) notes.push(plural(report.missing.length,"técnico seu não aparece","técnicos seus não aparecem")+" no PDF: "+report.missing.slice(0,12).map(p=>p.name).join(", ")+(report.missing.length>12?"…":"")+".");
    $("hours-notes").hidden=!notes.length;
    $("hours-notes").innerHTML=`<summary>${plural(notes.length,"ponto","pontos")} para conferir</summary><ul>${notes.map(n=>"<li>"+esc(n)+"</li>").join("")}</ul>`;
    renderHoursData();
  }
  function renderHoursData() {
    const query=squash($("h-search").value), area=$("h-area").value, only=$("h-only").value, columns=report.columns;
    const parts=r=>[...r.months,r.current];
    const rows=report.rows.filter(r=>(!query||squash(r.name+" "+(r.person?.name||"")+" "+r.id).includes(query)||r.id===Hours.key(query)) && (!area||r.person?.area===area) &&
      (!only||only==="credit"&&r.balance>0||only==="debit"&&r.balance<0||only==="due"&&parts(r)[0]>0||only==="out"&&!r.person));
    const sum=(list,pick)=>list.reduce((total,r)=>total+(pick(r)||0),0);
    const credit=rows.filter(r=>r.balance>0), debit=rows.filter(r=>r.balance<0), due=rows.filter(r=>parts(r)[0]>0);
    const card=(label,value,note,cls="")=>`<article class="${cls}"><h3>${label}</h3><strong>${value}</strong><small>${note}</small></article>`;
    $("hours-kpis").innerHTML=card("Saldo da equipe",clock(sum(rows,r=>r.balance)),plural(rows.length,"técnico","técnicos"))+
      card("Compensar até "+day(columns[0].until).slice(0,5),clock(sum(due,r=>parts(r)[0])),due.length?plural(due.length,"técnico","técnicos")+", horas de "+monthName(columns[0].month).toLowerCase():"Nada vence primeiro",due.length?"bad":"")+
      card("Em crédito",clock(sum(credit,r=>r.balance)),plural(credit.length,"técnico tem","técnicos têm")+" horas a folgar")+
      card("Em débito",clock(sum(debit,r=>r.balance)),plural(debit.length,"técnico deve","técnicos devem")+" horas")+
      card("Horas extras",clock(sum(rows,r=>r.he50)+sum(rows,r=>r.he100)),"50%: "+clock(sum(rows,r=>r.he50))+" · 100%: "+clock(sum(rows,r=>r.he100)))+
      card("Faltas",clock(sum(rows,r=>r.absent)),plural(rows.filter(r=>r.absent).length,"técnico","técnicos")+" · atrasos "+clock(sum(rows,r=>r.late)));
    renderDeadlines(rows,parts);
    const first=columns.findIndex((c,i)=>rows.some(r=>parts(r)[i]>0));
    const queue=first<0?[]:rows.filter(r=>parts(r)[first]>0).sort((a,b)=>parts(b)[first]-parts(a)[first]).slice(0,6);
    $("hours-first").innerHTML=`<h2>Quem folga primeiro</h2>${queue.length?`<p>Mais horas a compensar até <b>${day(columns[first].until)}</b></p>
      <ol>${queue.map(r=>`<li><button data-open="${esc(r.person?.id||"")}" ${r.person?"":"disabled"}><span>${esc(r.person?.name||r.name||r.id)}<small>${esc(r.person?.area||"Fora do cadastro")}</small></span><b>${clock(parts(r)[first])}</b></button></li>`).join("")}</ol>`:"<p>Ninguém tem horas a compensar com estes filtros.</p>"}`;
    const heads=[["name","Técnico"],["id","Matrícula"],["area","Área"],["balance","Saldo"],["accrued","Acumuladas"],
      ...columns.map((c,i)=>["p"+i,monthName(c.month)+(c.current?" (vigente)":""),"até "+day(c.until).slice(0,5)+"/"+c.until.slice(2,4)]),
      ["transfer","Transf. folha"],["he50","HE 50%"],["he100","HE 100%"],["late","Atrasos"],["absent","Faltas"]];
    const value=(r,by)=>by==="name"?squash(r.person?.name||r.name):by==="area"?r.person?.area||"~":by==="id"?r.id.padStart(20,"0"):by[0]==="p"?parts(r)[Number(by.slice(1))]:r[by]||0;
    const sorted=[...rows].sort((a,b)=>{
      const x=value(a,sorting.by), y=value(b,sorting.by);
      return (x<y?-1:x>y?1:0)*(sorting.down?-1:1);
    });
    $("hours-summary").textContent=plural(rows.length,"técnico","técnicos")+" de "+report.rows.length;
    $("hours-table").innerHTML=rows.length?`<div class="scroller" tabindex="0" role="region" aria-label="Banco de horas por técnico"><table><thead><tr>${heads.map(([by,label,note])=>
      `<th scope="col" class="${by==="name"?"name":""}" aria-sort="${sorting.by===by?sorting.down?"descending":"ascending":"none"}"><button data-sort="${by}">${label}${note?`<small>${note}</small>`:""}</button></th>`).join("")}</tr></thead>
      <tbody>${sorted.map(r=>`<tr><th scope="row" class="name">${r.person?`<button data-open="${esc(r.person.id)}">${esc(r.person.name)}</button>`:esc(r.name||"Sem nome no PDF")}${r.person?"":"<small>Fora do cadastro</small>"}</th>
        <td>${esc(r.id)}</td><td>${esc(r.person?.area||"–")}</td><td class="total">${signed(r.balance)}</td><td>${signed(r.accrued)}</td>
        ${parts(r).map((n,i)=>`<td class="${i===0&&n>0?"due":""}">${signed(n)}</td>`).join("")}
        ${[r.transfer,r.he50,r.he100,r.late,r.absent].map(n=>`<td>${signed(n)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`:
      '<p class="no-results">Nenhum técnico com estes filtros.</p>';
  }
  // Para cima, horas a folgar. Para baixo, horas devidas. Cada par vence junto.
  function renderDeadlines(rows,parts) {
    const bars=report.columns.map((c,i)=>({...c,
      credit:rows.reduce((t,r)=>t+Math.max(0,parts(r)[i]),0),debit:rows.reduce((t,r)=>t+Math.min(0,parts(r)[i]),0)}));
    const up=Math.max(...bars.map(b=>b.credit)), down=Math.max(...bars.map(b=>-b.debit)), all=Math.max(1,up+down);
    const html=`<header><h2>Quando as horas vencem</h2><div class="legend"><span><i class="weekday"></i>A folgar</span><span><i class="weekend"></i>Devidas</span></div></header>
      <div class="dues" style="--up:${up/all};--down:${down/all}">${bars.map((b,i)=>`<div class="due-col" role="group" aria-label="${monthName(b.month)}, até ${day(b.until)}: ${clock(b.credit)} a folgar e ${clock(-b.debit)} devidas">
        <div class="up"><b>${b.credit?clock(b.credit):""}</b><i style="height:${up?b.credit/up*100:0}%;--i:${i}"></i></div>
        <div class="down"><i style="height:${down?-b.debit/down*100:0}%;--i:${i}"></i><b>${b.debit?clock(b.debit):""}</b></div>
        <p>${monthName(b.month)}${b.current?" (vigente)":""}<small>até ${day(b.until)}</small></p></div>`).join("")}</div>`;
    // Ordenar a tabela não muda o gráfico, então ele não é refeito.
    if(html!==drawn || !$("hours-chart").innerHTML) $("hours-chart").innerHTML=drawn=html;
  }
  function openPerson(id) {
    person=user(id);
    selected=today;
    show("week");
    $("title").focus();
    window.scrollTo(0,0);
  }
  $("sections").onclick=event=>{ const to=event.target.closest("button")?.dataset.section; if(to) section(to); };
  $("pick").onclick=()=>$("file").click();
  $("file").onchange=event=>{ chooseFile(event.target.files[0]); event.target.value=""; };
  $("sample").onclick=()=>openPdf(async()=>source.samplePdf(),"exemplo-banco-de-horas.pdf");
  $("forget").onclick=()=>{ report=null; hoursMessage(""); renderHours(); $("pick").focus(); };
  $("store").onclick=async()=>{
    const mine=report;
    $("store").disabled=true;
    hoursMessage("Salvando "+source.place+"…");
    try { await source.saveHours(mine.ref,mine.bytes); mine.stored=true; hoursMessage("PDF salvo. Os gestores verão este relatório ao abrir o portal."); }
    catch(error) { hoursMessage(error.message,true); }
    $("store").disabled=false;
    if(report===mine) renderHours();
  };
  $("bank-open").onclick=()=>{ section("hours"); $("title").focus(); window.scrollTo(0,0); };
  $("bank-cards").onclick=event=>{
    const id=event.target.closest("button")?.dataset.owed;
    if(!id) return;
    $("bank-filter").value=$("bank-filter").value===id?"":id;
    showAll=false;
    renderTeam();
    $("bank-cards").querySelector(`[data-owed="${id}"]`).focus({preventScroll:true});
  };
  $("show-all").onclick=()=>{ showAll=true; renderTeam(); $("calendar").querySelector(".scroller").focus({preventScroll:true}); };
  $("drop").ondragover=event=>{ event.preventDefault(); $("drop").classList.add("over"); };
  $("drop").ondragleave=event=>{ if(!$("drop").contains(event.relatedTarget)) $("drop").classList.remove("over"); };
  $("drop").ondrop=event=>{ event.preventDefault(); $("drop").classList.remove("over"); chooseFile(event.dataTransfer.files[0]); };
  $("hours-filters").onsubmit=event=>event.preventDefault();
  $("hours-filters").oninput=renderHoursData;
  $("hours-result").onclick=event=>{
    const button=event.target.closest("button");
    if(button?.dataset.open) openPerson(button.dataset.open);
    if(!button?.dataset.sort) return;
    const by=button.dataset.sort;
    sorting={by,down:sorting.by===by?!sorting.down:!["name","area","id"].includes(by)};
    const left=$("hours-table").querySelector(".scroller").scrollLeft;
    renderHoursData();
    $("hours-table").querySelector(".scroller").scrollLeft=left;
    $("hours-table").querySelector(`[data-sort="${by}"]`).focus({preventScroll:true});
  };

  // ---- Gerar escala ----
  // Mesmo limite do motor: o domingo cabe até metade da área.
  function advice(n,sunday,saturday) {
    const half=Math.floor(n/2);
    if(sunday>half) return {bad:true,text:"Domingo aceita até "+half+", metade da área. Acima disso alguém trabalharia 2 domingos seguidos."};
    if(saturday<sunday) return {bad:true,text:"O sábado precisa ser igual ou maior que o domingo."};
    const both=Math.min(Math.max(Math.floor((n+2)/4),n-sunday-saturday),n-2*sunday,n-saturday);
    const every=Math.round(n/both);
    return {text:both?"Folga dupla (sáb + dom) "+(every===1?"toda semana.":"a cada "+every+" semanas, em média."):"Sem folga dupla com estes números."};
  }
  const areaTeams = () => groupBy(data.people.filter(active),p=>p.area);
  function renderPlanner() {
    const params={holiday:"sunday",compensate:true,...data.params};
    const mondays=span(today,add(end,-13)).filter(d=>weekday(d)===1);
    $("planner").innerHTML=`<section class="rules">
      <h2>${icon("week")}Quando e como</h2>
      <label>Vale a partir de<select id="p-from">${mondays.map(d=>option(d,"Segunda, "+date(d))).join("")}</select><small>Os dias anteriores não mudam.</small></label>
      <label>Em campo nos feriados<select id="holiday">${option("sunday","Mesma quantidade do domingo")+option("off","Ninguém trabalha")+option("normal","Dia normal")}</select></label>
      <label class="switch"><input id="compensate" type="checkbox" ${params.compensate?"checked":""}><span>Dar folga compensatória (FC) na mesma semana a quem trabalhar no feriado</span></label>
      <div class="fixed"><h3>Regras sempre aplicadas</h3><ul>${["2 folgas por semana","No máximo 5 dias seguidos","Nunca 2 domingos seguidos","Nunca 3 folgas seguidas","O dia de folga varia entre as semanas"].map(t=>`<li>${icon("check")}${t}</li>`).join("")}</ul></div>
    </section>
    <section class="areas">
      <h2>${icon("team")}Quantos em campo no fim de semana</h2>
      ${Array.from(areaTeams(),([area,team])=>{
        const n=team.length, last=data.targets.filter(t=>t.area===area).at(-1)||data.defaults?.[area]||{};
        const sunday=Math.min(last.sunday??Math.floor(n/3),Math.floor(n/2)), saturday=Math.min(n,Math.max(sunday,last.saturday??Math.floor(n/2)));
        const slider=(kind,label,value)=>`<label class="slider ${kind}">${label}<input type="range" min="0" max="${n}" value="${value}" data-kind="${kind}"><output>${value}</output></label>`;
        return `<fieldset class="area" data-area="${esc(area)}"><legend><label><input type="checkbox" name="area" checked>${esc(area)}</label><small>${n} ativos</small></legend>
          <div class="sliders">${slider("saturday","Sábado",saturday)}${slider("sunday","Domingo",sunday)}</div>
          <div class="mini" aria-hidden="true">${"<i></i>".repeat(7)}</div><p class="advice" role="status"></p></fieldset>`;
      }).join("")}
    </section>
    <div class="plan-action"><span id="plan-total" role="status"></span><button type="submit" class="primary">Gerar prévia ${icon("arrow")}</button></div>`;
    $("holiday").value=params.holiday;
    invalidate();
  }
  function invalidate() {
    $("planner").hidden=false;
    $("title").textContent="Gerar escala";
    reviewed=null;
    $("review").hidden=true;
    $("review").innerHTML="";
    notice();
    const teams=areaTeams();
    let people=0,bad=false;
    for(const box of all(".area")) {
      const n=teams.get(box.dataset.area).length, on=box.querySelector("[name=area]").checked;
      const [sat,sun]=["saturday","sunday"].map(k=>{
        const input=box.querySelector(`[data-kind=${k}]`);
        input.nextElementSibling.textContent=input.value;
        input.style.setProperty("--p",input.value/n*100+"%");
        input.disabled=!on;
        return Number(input.value);
      });
      const tip=advice(n,sun,sat), weekdays=n-(sat+sun)/5;
      box.querySelectorAll(".mini i").forEach((bar,i)=>{ bar.style.height=Math.max(4,(i<5?weekdays:i===5?sat:sun)/n*100)+"%"; });
      box.querySelector(".advice").textContent=on?tip.text:"Esta área não muda.";
      box.classList.toggle("bad",on && Boolean(tip.bad));
      box.classList.toggle("off",!on);
      if(on) { people+=n; bad||=Boolean(tip.bad); }
    }
    $("plan-total").textContent=bad?"Ajuste as áreas marcadas em laranja.":people?plural(people,"técnico","técnicos")+" · até "+date(end):"Marque pelo menos uma área.";
    $("planner").querySelector("[type=submit]").disabled=bad || !people;
  }
  function lock(flag) {
    busy=flag;
    for (const el of all("#planner :is(input,select,button),#tabs button,#profile,#publish")) el.disabled=flag;
  }
  function showReview(result,request) {
    const {conflicts,warnings}=result;
    const people=data.people.filter(p=>request.ids.includes(p.id));
    const list=items=>`<ul>${items.map(c=>"<li>"+esc(c.replace(/\b(\d{4})-(\d\d)-(\d\d)\b/g,"$3/$2/$1"))+"</li>").join("")}</ul>`;
    $("planner").hidden=true;
    $("title").textContent="Conferir escala";
    $("review").hidden=false;
    $("review").innerHTML=`<div class="review-top"><button type="button" class="outline" id="edit-plan">${icon("left")}Ajustar</button>
      <p>${plural(people.length,"técnico","técnicos")} · ${date(request.start)} a ${date(request.end)}</p></div>
      ${conflicts.length?`<div class="conflict" role="alert"><b>${plural(conflicts.length,"conflito impede","conflitos impedem")} a publicação</b>${list(conflicts)}</div>`:
      '<p class="ok">✓ Todas as regras foram conferidas, pessoa por pessoa.</p>'}
      ${warnings.length?`<details class="warning"><summary>${plural(warnings.length,"aviso","avisos")} para conferir, sem impedir a publicação</summary>${list(warnings)}</details>`:""}
      <div id="preview-grid" class="panel"></div>
      ${conflicts.length?"":'<div class="plan-action"><span>A publicação substitui a escala destas áreas a partir de '+date(request.start)+(source.demo?", só neste navegador":", para todos os gestores")+'.</span><button id="publish" class="primary">Publicar escala</button></div>'}`;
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
    const targets={}, ids=[], teams=areaTeams();
    for(const box of all(".area")) {
      if(!box.querySelector("[name=area]").checked) continue;
      const read=kind=>Number(box.querySelector(`[data-kind=${kind}]`).value);
      targets[box.dataset.area]={sunday:read("sunday"),saturday:read("saturday")};
      ids.push(...teams.get(box.dataset.area).map(p=>p.id));
    }
    const request={start:$("p-from").value,end,version:data.version,ids,
      params:{targets,holiday:$("holiday").value,compensate:$("compensate").checked}};
    let problem="";
    lock(true);
    try { showReview(await source.preview(request),request); }
    catch(error) { problem=error.message; }
    lock(false);
    if(problem) { invalidate(); notice(problem); $("notice").scrollIntoView({block:"center"}); }
    else for(const box of all(".area.off")) for(const input of box.querySelectorAll("[type=range]")) input.disabled=true;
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
      person=user(person.id) || me;
      const kept=["coordinator","supervisor"].map(id=>$(id).value);
      setupFilters();
      $("coordinator").value=kept[0];
      setupSupervisors();
      $("supervisor").value=kept[1];
      focusDay=request.start;
      lock(false);
      document.body.dataset.section="roster";
      show("team");
      $("calendar").reach?.(request.start);
      notice("Escala publicada"+(source.demo?" neste navegador":"")+" a partir de "+date(request.start)+".");
      $("title").focus();
      window.scrollTo(0,0);
    } catch(error) {
      if(saved) ready("Publicação concluída. Recarregue para ver a escala atualizada.");
      else { notice(error.message); $("notice").scrollIntoView({block:"center"}); }
    } finally { lock(false); }
  }
  const pick = d => { selected=d; renderWeek(); };
  $("panes").onclick=event=>{
    const day=event.target.closest("[data-date]");
    if (day) pick(day.dataset.date);
  };
  $("months").onclick=event=>{
    const day=event.target.closest("[data-iso]");
    if (!day) return;
    pick(day.dataset.iso);
    $("panes").scrollIntoView({block:"nearest",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
  };
  $("month-legend").onclick=event=>{
    const code=event.target.closest("[data-code]")?.dataset.code;
    if (!code) return;
    dimmed=dimmed===code?"":code;
    renderMonths();
    $("month-legend").querySelector(`[data-code="${code}"]`).focus();
  };
  for(const el of all("#tabs button")) el.onclick=()=>show(el.dataset.view);
  $("prev-week").onclick=()=>pick(add(selected,-7)<first?first:add(selected,-7));
  $("next-week").onclick=()=>pick(add(selected,7)>end?end:add(selected,7));
  $("today").onclick=()=>pick(today);
  $("subject").onchange=()=>{ person=user($("subject").value); show("week"); };
  window.addEventListener("resize",()=>{
    const visible=mode==="plan"?$("preview-grid"):$("calendar");
    visible?.querySelector(".scroller")?.onscroll?.();
  });
  $("filters").onsubmit=event=>event.preventDefault();
  $("filters").oninput=event=>{
    showAll=false;
    if(event.target===$("coordinator")) setupSupervisors();
    renderTeam();
  };
  $("more").onclick=()=>$("more").setAttribute("aria-expanded",String($("filters").classList.toggle("all")));
  $("clear").onclick=()=>{resetFilters();renderTeam();};
  $("planner").onsubmit=preview;
  $("planner").oninput=invalidate;
  begin();
})();
