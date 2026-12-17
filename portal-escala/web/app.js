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
  const hours = ["08h às 17h","13h às 22h","22h às 07h do dia seguinte"];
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
    $("gate").innerHTML = `<h1>Portal de Escalas</h1><p>${esc(message)}</p>` +
      (allowLogin ? '<button class="primary" id="login">Entrar com a Microsoft</button>' : '<button id="reload" class="outline">Tentar novamente</button>');
    if (allowLogin) $("login").onclick = () => start(true);
    else $("reload").onclick = () => location.reload();
  }
  function renderIdentity() {
    if (source.demo) {
      $("identity").innerHTML = `<span class="demo">Demonstração</span>
        <select id="profile" aria-label="Perfil fictício">${source.profiles.map(p=>option(p.id,roles[p.role]+" · "+p.name)).join("")}</select>`;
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
    notice();
    for (const button of all("#tabs button")) button.setAttribute("aria-pressed",String(next===button.dataset.view));
    $("week").hidden=next!=="week";
    $("overview").hidden=next==="plan";
    $("plan").hidden=next!=="plan";
    $("subject-box").hidden=next==="plan" || data.people.length===1;
    $("subject").value=person.id;
    $("title").textContent=next==="plan"?"Gerar escala":next==="team"?"Equipe":person.id===me.id?"Minha semana":"Semana de "+person.name;
    if (next==="plan") { renderPlanner(); return; }
    for(const label of all(".team-only")) label.hidden=next!=="team";
    if (next==="week") renderWeek();
    $("filters").hidden=next!=="team";
    $("toggle-filters").setAttribute("aria-expanded",String(!$("filters").hidden));
    renderCalendar();
  }
  function renderWeek() {
    const start=add(selected,-((weekday(selected)+6)%7));
    const last=add(start,6);
    $("week-range").textContent=short(start)+" – "+short(last)+" · "+last.slice(0,4);
    $("prev-week").disabled=start<=first;
    $("next-week").disabled=last>=end;
    $("strip").innerHTML=span(start,last).map((d,i)=>{
      const code=data.schedule[person.id]?.[d];
      const title=full(d)+", "+(labels[code]||"Sem escala");
      return `<button class="day ${code==="T"?"work":!code?"empty":""}" data-date="${d}" aria-label="${esc(title)}" title="${esc(title)}"
        aria-pressed="${d===selected}" ${d>end?"disabled":""}>
        ${days[weekday(d)]}<i style="--i:${i}"></i><b>${d.slice(-2)}</b></button>`;
    }).join("");
    detail();
  }
  function detail() {
    const code=data.schedule[person.id]?.[selected];
    const key=person.id+"/"+selected;
    const shift=shifts.get(key)??0;
    const holiday=data.holidays[selected];
    $("detail").innerHTML=`<div class="line"><span class="eyebrow">Dia selecionado</span>
      <span class="tag">${labels[code]||"Sem escala"}</span></div>
      <h2>${caps(fmt(selected,{weekday:"long"}))}</h2>
      <p>${fmt(selected,{dateStyle:"long"})}${holiday?" · "+esc(holiday):""}</p>
      <div class="day-info">${code==="T" && source.demo ?
        '<label>Simular turno<select id="shift">'+["Manhã","Tarde","Noite"].map((s,i)=>option(i,s+" · "+hours[i])).join("")+'</select></label>' :
        esc(code==="T"?"Dia de trabalho previsto":code?"Sem turno programado":"Aguardando publicação")}</div>
      <small>${esc(person.name)} · ${esc(person.area)}</small>`;
    if ($("shift")) {
      $("shift").value=String(shift);
      $("shift").onchange=()=>shifts.set(key,Number($("shift").value));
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
    const card=(label,value,notes)=>`<article><h3>${label}</h3><strong>${value}</strong><small>${notes}</small></article>`;
    $("metrics").innerHTML=
      card("Último dia de trabalho",m.lastWorked?short(m.lastWorked):"—","Previsto até hoje")+
      card("Fins de semana",weekends.size,"Com trabalho previsto no período")+
      card("Ciclo de 5 dias",pendingDays==null?"—":pendingDays===0?"Completo":pendingDays===1?"Falta 1 dia":"Faltam "+pendingDays+" dias","Previsão pela escala, sem ponto")+
      card("Day off de aniversário",data.metrics[person.id].birthdaySoon?"Em breve":"Sem aviso","Nos próximos 30 dias")+
      `<article class="holidays"><h3>Próximos feriados · Brasil e SP</h3>${next.length?next.map(([d,name])=>`<div><b>${short(d)}</b> ${esc(name)}</div>`).join(""):"<small>Sem feriados no horizonte</small>"}</article>`;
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
    $("timeline-heading").textContent=mode==="team"?"Escala da equipe":"Linha do tempo";
    $("timeline-summary").textContent=date(from)+" a "+date(to)+" · "+visible.length+" "+(visible.length===1?"pessoa":"pessoas")+" · "+matches.length+" "+(matches.length===1?"data":"datas");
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
        title="${esc(title)}" aria-label="${esc(title)}">${days[day]}<b>${d.slice(-2)}</b>${months[Number(d.slice(5,7))-1]}</th>`;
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
    const jumps=Array.from(monthStarts,([month,index])=>`<button data-jump="${index}">${caps(months[Number(month.slice(5))-1])}/${month.slice(2,4)}</button>`).join("");
    const meta=group?["Matrícula","Área","Supervisor","Linha na fila"].map(v=>`<th scope="col" class="meta">${v}</th>`).join(""):"";
    container.innerHTML=`<div class="jumps">${group?'<button class="details">Dados</button>':""}${jumps}</div>
      <div class="scroller" tabindex="0" role="region" aria-label="${preview?"Prévia":"Escala publicada"}">
      <table><thead><tr><th scope="col" class="name">Nome</th>${meta}${columns}</tr></thead><tbody>${rows}</tbody></table></div>
      <div class="legend">${Object.entries(labels).map(([k,v])=>`<span><b class="${k}">${k}</b>${v}</span>`).join("")}<span>— Sem escala</span></div>`;
    const scroller=container.querySelector(".scroller");
    const jump=index=>{
      const target=scroller.querySelectorAll("th.date")[index];
      const metadata=scroller.querySelector("thead .meta:nth-child(5)");
      const pin=metadata && getComputedStyle(metadata).position==="sticky"?metadata:scroller.querySelector("th.name");
      const edge=pin.getBoundingClientRect().right;
      scroller.scrollLeft+=target.getBoundingClientRect().left-edge;
    };
    container.onclick=event=>{
      const button=event.target.closest("button");
      if(!button) return;
      if(button.hasAttribute("data-jump")) jump(Number(button.dataset.jump));
      else if(button.matches(".details")) scroller.scrollLeft=0;
      else if(button.dataset.person) {
        person=user(button.dataset.person);
        selected=dates[Number(button.dataset.index)];
        show("week");
        $("title").focus();
        window.scrollTo(0,0);
      }
    };
    if(group && window.innerWidth<870) jump(0);
  }
  function renderPlanner() {
    const params={offset:0,minStaff:0,holidayOff:true,rotate:false,...data.params};
    const dates=(id,label,value)=>`<label>${label}<input type="date" id="${id}" value="${value}" min="${today}" max="${end}" required></label>`;
    $("planner").innerHTML=`<h2>Período e regras</h2>
      <div class="settings">${dates("p-from","Início",today)}${dates("p-to","Fim",end)}
        <label>Deslocamento das folgas<select id="offset">${days.map((_,i)=>option(i,i===0?"Padrão":"+"+i+(i===1?" dia":" dias"))).join("")}</select></label>
        <label>Mínimo em trabalho por dia<input type="number" min="0" max="1000" required id="minimum" value="${Number(params.minStaff)}"></label>
      </div>
      <div class="checks">
        <label><input id="holiday-off" type="checkbox" ${params.holidayOff?"checked":""}> Folga em feriados</label>
        <label><input id="rotate" type="checkbox" ${params.rotate?"checked":""}> Alternar folgas por semana</label>
      </div>
      <h2>Pessoas na escala</h2>
      <div class="checks"><button type="button" class="text-button" id="everyone">Selecionar todos</button><button type="button" class="text-button" id="none">Limpar seleção</button></div>
      <div class="choices">${data.people.map(p=>`<label><input name="who" type="checkbox" value="${esc(p.id)}" checked><span>${esc(p.name)}<small>${roles[p.role]} · ${esc(p.area)}</small></span></label>`).join("")}</div>
      <button type="submit" class="primary">Gerar prévia</button>`;
    $("offset").value=String(params.offset);
    $("everyone").onclick=()=>checkPeople(true);
    $("none").onclick=()=>checkPeople(false);
    invalidate();
  }
  function checkPeople(value) {
    all("[name=who]").forEach(el=>el.checked=value);
    invalidate();
  }
  function invalidate() {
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
    $("review").hidden=false;
    $("review").innerHTML=`<h2 tabindex="-1" id="review-heading">Conferência da escala</h2>
      <p>${people.length} ${people.length===1?"pessoa":"pessoas"} · ${date(request.start)} a ${date(request.end)}</p>
      ${conflicts.length?`<div class="conflict" role="alert"><b>Conflitos encontrados (${conflicts.length})</b><ul>${conflicts.map(c=>"<li>"+esc(c)+"</li>").join("")}</ul></div>`:
      '<p class="ok">Sem conflitos nas regras verificadas.</p>'}
      <div id="preview-grid" class="panel"></div>
      ${conflicts.length?"":'<p>A publicação substitui os dias selecionados e salva os parâmetros'+(source.demo?" neste navegador":"")+'.</p><button id="publish" class="primary">Publicar escala</button>'}`;
    grid($("preview-grid"),people,span(request.start,request.end),result.schedule,"",true);
    reviewed=conflicts.length?null:request;
    if($("publish")) $("publish").onclick=publish;
    $("review-heading").focus();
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
  $("filters").onsubmit=event=>event.preventDefault();
  $("filters").oninput=renderCalendar;
  $("clear").onclick=()=>{resetFilters();renderCalendar();};
  $("planner").onsubmit=preview;
  $("planner").oninput=invalidate;
  start();
})();
