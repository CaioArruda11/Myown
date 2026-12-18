// Datas civis ISO. Nenhum cálculo depende do fuso do dispositivo.
// Mesmas regras de api/engine.py. Os testes comparam os dois resultados.
window.Engine = (() => {
  const add=(s,n)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10);
  const dow=s=>(new Date(s).getUTCDay()+6)%7; // 0 = segunda
  const mod=(a,n)=>((a%n)+n)%n;
  const WORK=["T","TD","TR"], REST=["F","FR","FC","FO"], KEEP=["FE","AT","TR","AF","FO","FT"];
  const MAX_RUN=5;
  function holidays(start,end) {
    const fixed={"01-01":"Confraternização Universal","04-21":"Tiradentes","05-01":"Dia do Trabalho",
      "07-09":"Revolução Constitucionalista (SP)","09-07":"Independência do Brasil","10-12":"Nossa Senhora Aparecida",
      "11-02":"Finados","11-15":"Proclamação da República","11-20":"Consciência Negra","12-25":"Natal"};
    const result={};
    for(let year=Number(start.slice(0,4));year<=Number(end.slice(0,4));year++){
      for(const [key,name] of Object.entries(fixed)) result[year+"-"+key]=name;
      const floor=Math.floor;
      const a=year%19,b=floor(year/100),c=year%100;
      const h=(19*a+b-floor(b/4)-floor((b-floor((b+8)/25)+1)/3)+15)%30;
      const l=(32+2*(b%4)+2*floor(c/4)-h-c%4)%7;
      const n=h+l-7*floor((a+11*h+22*l)/451)+114;
      const easter=new Date(Date.UTC(year,floor(n/31)-1,n%31+1)).toISOString().slice(0,10);
      result[add(easter,-2)]="Paixão de Cristo";
    }
    return Object.fromEntries(Object.entries(result).filter(([d])=>start<=d&&d<=end).sort());
  }
  // O domingo cabe até metade da área: quem trabalha num domingo folga no seguinte.
  function limits(n,sunday,saturday) {
    const half=Math.floor(n/2);
    if(sunday>half) return "domingo aceita até "+half+" (metade de "+n+")";
    if(saturday>n) return "sábado aceita até "+n;
    if(saturday<sunday) return "sábado precisa ser igual ou maior que o domingo";
    return "";
  }
  const spread=(count,total,i)=>Math.floor((i+1)*count/total)>Math.floor(i*count/total);
  // Uma semana-padrão por pessoa. Cada linha guarda os dois dias de folga (0 = segunda).
  function queue(n,sunday,saturday) {
    const both=Math.min(Math.max(Math.floor((n+2)/4),n-sunday-saturday),n-2*sunday,n-saturday);
    const onlySat=n-saturday-both, sunOff=n-sunday-both, units=both+sunOff;
    const kinds=[];
    let u=0,pair=0;
    for(let i=0;i<units;i++) {
      if(spread(both,units,i)) { kinds.push("SD"); continue; }
      if(spread(sunday,sunOff,u++)) kinds.push(spread(onlySat,sunday,pair++)?"US":"UU");
      kinds.push("UD");
    }
    const days=kinds.map(()=>[]), load=[0,0,0,0,0];
    const tail=i=>kinds[i]==="US"?1:kinds[i]==="UU"?6-(days[i][1]??4):0;
    const choices=i=>{
      if(kinds[i]==="US") return [[1],[2],[3]];
      if(kinds[i]==="UU") {
        const next=days[(i+1)%n];
        return [[1,3],[2,4],[1,4]].filter(([,k])=>!next.length || 6-k+next[0]<=MAX_RUN);
      }
      const before=mod(i-1,n);
      if(!["US","UU"].includes(kinds[before])) return [[1],[2],[3],[4]];
      return [[0],[1],[2],[3],[4]].filter(([k])=>tail(before)+k<=MAX_RUN);
    };
    for(let pass=0;pass<3;pass++) for(let i=0;i<n;i++) {
      if(kinds[i]==="SD") continue;
      for(const k of days[i]) load[k]--;
      const near=[...days[mod(i-1,n)],...days[(i+1)%n]];
      let best=null,score=Infinity;
      for(const option of choices(i)) {
        const value=option.reduce((sum,k)=>sum+2*load[k]+(near.includes(k)?3:0),0);
        if(value<score) { best=option; score=value; }
      }
      days[i]=best;
      for(const k of best) load[k]++;
    }
    return kinds.map((kind,i)=>kind==="SD"?[5,6]:kind==="US"?[...days[i],5]:kind==="UD"?[...days[i],6]:days[i]);
  }
  // Encaixa cada pessoa numa linha sem quebrar as regras na virada. O fim de semana
  // da linha não muda, só o dia útil de folga da primeira semana pode ser outro.
  function seats(team,lines,monday,existing) {
    const n=team.length;
    const past=team.map((p,rank)=>{
      const codes=existing[p.id]||{}, sunday=codes[add(monday,-1)];
      let tail=0,single=99;
      while(tail<14 && WORK.includes(codes[add(monday,-1-tail)])) tail++;
      for(let w=1;w<=12;w++) if(REST.includes(codes[add(monday,-7*w+5)]) && REST.includes(codes[add(monday,-7*w+6)])) { single=w; break; }
      return {rank,tail,single,known:Boolean(sunday),rested:REST.includes(sunday)};
    });
    if(!past.some(p=>p.known)) return team.map((_,i)=>({line:i,first:lines[i]}));
    const safe=(p,week,next)=>{
      if(p.tail && !week.includes(6)) return false;
      let work=p.tail,before=p.rested;
      for(let i=0;i<14;i++) {
        const off=i<7?week.includes(i):next.includes(i-7);
        work=off?0:work+1;
        if(work>MAX_RUN || (off && before && i%7!==6)) return false;
        before=off;
      }
      return true;
    };
    const combos=[[[]],[[0],[1],[2],[3],[4]],[],[]];
    for(let i=0;i<5;i++) for(let j=i+1;j<5;j++) combos[2].push([i,j]);
    for(let i=0;i<5;i++) for(let j=i+1;j<5;j++) for(let k=j+1;k<5;k++) combos[3].push([i,j,k]);
    const memo=new Map();
    const options=(p,i,extra)=>{
      const key=[p.rank,i,extra].join();
      if(!memo.has(key)) {
        const weekend=lines[i].filter(k=>k>4), next=lines[(i+1)%n];
        const weeks=combos[2-weekend.length+extra].map(c=>[...c,...weekend]);
        memo.set(key,p.known?weeks.filter(week=>safe(p,week,next)):extra?[]:[lines[i]]);
      }
      return memo.get(key);
    };
    const wait=lines.map((_,i)=>{
      for(let j=0;j<n;j++) if(lines[(i+j)%n][0]===5) return j;
      return n;
    });
    const order=lines.map((_,i)=>i).sort((a,b)=>wait[a]-wait[b]||a-b);
    const owner=lines.map(()=>-1);
    const place=(p,extra,seen)=>{
      for(const i of order) {
        if(seen.has(i) || !(options(p,i,0).length || extra && options(p,i,1).length)) continue;
        seen.add(i);
        if(owner[i]<0 || place(past[owner[i]],extra,seen)) { owner[i]=p.rank; return true; }
      }
      return false;
    };
    let waiting=[...past].sort((a,b)=>b.tail-a.tail||b.single-a.single||a.rank-b.rank);
    for(const extra of [0,1]) waiting=waiting.filter(p=>!place(p,extra,new Set()));
    for(const p of waiting) owner[owner.indexOf(-1)]=p.rank;
    const load=[0,0,0,0,0,0,0], result=[];
    owner.forEach((rank,i)=>{
      let first=lines[i],score=Infinity;
      const weeks=options(past[rank],i,0).length?options(past[rank],i,0):options(past[rank],i,1);
      for(const week of weeks) {
        const value=week.reduce((sum,k)=>sum+(k<5?load[k]:0),0);
        if(value<score) { first=week; score=value; }
      }
      for(const k of first) load[k]++;
      result[rank]={line:i,first};
    });
    return result;
  }
  const isTech=p=>(p.role||"tecnico")==="tecnico";
  const isActive=p=>isTech(p) && (p.status||"ativo")==="ativo";
  function target(params,area,n) {
    return params.targets?.[area]||{sunday:Math.floor(n/3),saturday:Math.floor(n/2)};
  }
  function generate(people,start,end,params,existing) {
    const monday=add(start,-dow(start)), last=add(end,6-dow(end));
    const schedule={},conflicts=[],warnings=[],plan={};
    const off=params.holiday!=="normal"?holidays(monday,last):{};
    const dates=[];
    for(let d=monday;d<=last;d=add(d,1)) dates.push(d);
    const kept=(p,d)=>KEEP.includes(existing[p.id]?.[d])?existing[p.id][d]:null;
    const areas={};
    for(const p of people) {
      schedule[p.id]={};
      if(isActive(p)) { (areas[p.area]??=[]).push(p); continue; }
      const work=isTech(p)?"TD":"T", away=p.status==="afastado";
      plan[p.id]=Object.fromEntries(dates.map(d=>[d,kept(p,d)||(away?"AF":off[d]?"FR":dow(d)>4?"F":work)]));
    }
    for(const area of Object.keys(areas).sort()) {
      const team=areas[area].sort((a,b)=>a.line-b.line), n=team.length;
      const {sunday,saturday}=target(params,area,n);
      const problem=limits(n,sunday,saturday);
      if(problem) { conflicts.push(area+" · "+problem+"."); continue; }
      const lines=queue(n,sunday,saturday), seat=seats(team,lines,monday,existing);
      team.forEach((p,rank)=>{
        plan[p.id]=Object.fromEntries(dates.map((d,i)=>[d,kept(p,d)||
          ((i<7?seat[rank].first:lines[(seat[rank].line+Math.floor(i/7))%n]).includes(dow(d))?"F":"T")]));
        if(seat[rank].first.length>2) warnings.push(monday+" · "+(p.name||p.id)+" · 3 folgas na semana da virada.");
      });
      const resting=d=>team.filter(p=>REST.includes(plan[p.id][d])).length;
      for(const d of Object.keys(off)) {
        const turn=Object.keys(holidays("2026-01-01",d)).length;
        const need=params.holiday==="off"?0:sunday;
        const ranked=team.map((p,rank)=>[mod(rank-turn*Math.max(need,1),n),p]).sort((a,b)=>a[0]-b[0]).map(([,p])=>p);
        const chosen=ranked.filter(p=>plan[p.id][d]==="T").slice(0,need);
        for(const p of team) if(!chosen.includes(p) && ["T","F"].includes(plan[p.id][d])) plan[p.id][d]="FR";
        if(!params.compensate) continue;
        for(const p of chosen) {
          const codes=plan[p.id];
          let best=null,score=Infinity;
          for(let k=0;k<5;k++) {
            const day=add(d,k-dow(d));
            if(codes[day]!=="T" || off[day] || day<start) continue;
            let run=1;
            for(const step of [-1,1]) for(let x=add(day,step);REST.includes(codes[x]??existing[p.id]?.[x]);x=add(x,step)) run++;
            const value=(run>2?1000:run*100)+resting(day);
            if(value<score) { best=day; score=value; }
          }
          if(best) codes[best]="FC";
          else warnings.push(d+" · "+(p.name||p.id)+" · sem dia livre para a folga compensatória.");
        }
      }
      for(const d of dates) {
        if(d<start || d>end) continue;
        const need=off[d]?(params.holiday==="off"?0:sunday):dow(d)===5?saturday:dow(d)===6?sunday:0;
        const field=team.filter(p=>plan[p.id][d]==="T").length;
        if(field<need) warnings.push(d+" · "+area+" · "+field+" em campo, pedido "+need+".");
      }
    }
    const joined={};
    for(const p of people) {
      for(const d of dates) if(plan[p.id] && start<=d && d<=end) schedule[p.id][d]=plan[p.id][d];
      joined[p.id]={...existing[p.id],...schedule[p.id]};
    }
    for(const a of audit(people,joined,start,end)) conflicts.push(a.date+" · "+a.name+" · "+a.rule+".");
    return {schedule,conflicts,warnings};
  }
  // Confere a grade pronta. Serve para a prévia e para a coluna de alertas.
  function audit(people,schedule,start,end) {
    const found=[];
    for(const p of people) {
      if(!isActive(p)) continue;
      const codes=schedule[p.id]||{};
      const flag=(date,rule)=>{
        if(!found.some(a=>a.id===p.id && a.rule===rule)) found.push({id:p.id,name:p.name||p.id,date,rule});
      };
      let work=0,free=0,rest=0;
      for(let d=add(start,-7);d<=end;d=add(d,1)) {
        const code=codes[d];
        if(dow(d)===0) rest=0;
        work=WORK.includes(code)?work+1:0;
        free=code==="F"?free+1:0;
        if(!WORK.includes(code)) rest++;
        if(d<start) continue;
        if(work>MAX_RUN) flag(d,"mais de 5 dias seguidos");
        if(free>2) flag(d,"3 folgas seguidas");
        if(dow(d)!==6) continue;
        if(WORK.includes(code) && WORK.includes(codes[add(d,-7)])) flag(d,"2 domingos seguidos");
        if(rest<2) flag(d,"menos de 2 folgas na semana");
      }
    }
    return found;
  }
  function metrics(person,schedule,today,start,end) {
    const codes=schedule[person.id]||{};
    const entries=Object.keys(codes).filter(d=>WORK.includes(codes[d])).sort();
    const weekends=new Set(entries.filter(d=>start<=d&&d<=end&&dow(d)>4).map(d=>dow(d)===6?add(d,-1):d));
    let birthdaySoon=false,streak=0;
    for(let i=0;i<=30;i++) if(add(today,i).slice(5)===person.birthday) birthdaySoon=true;
    while(streak<MAX_RUN && WORK.includes(codes[add(today,-streak)])) streak++;
    return {lastWorked:entries.filter(d=>d<=today).at(-1)||null,weekends:weekends.size,
      remaining:MAX_RUN-streak,birthdaySoon};
  }
  return {generate,audit,metrics,holidays,queue,limits};
})();
