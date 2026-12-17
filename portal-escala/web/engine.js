// Datas civis ISO. Nenhum cálculo depende do fuso do dispositivo.
window.Engine = (() => {
  const add=(s,n)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10);
  const day=s=>new Date(s).getUTCDay();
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
  function generate(people,start,end,params,existing) {
    const dates=holidays(start,end),schedule={},conflicts=[];
    for(const p of people) schedule[p.id]={};
    for(let d=start; d<=end; d=add(d,1)) {
      let workers=0;
      const week=Math.floor((Date.parse(d)-Date.parse("2024-01-01"))/604800000);
      for(const p of people) {
        const phase=(p.line-1+params.offset)%7;
        const second=params.rotate?phase+(phase<=3?1:-1)*(2+week%2):(phase+1)%7;
        const prev=existing[p.id]?.[d];
        const dow=(day(d)+6)%7;
        const off=dow===phase || dow===second;
        const code=["FC","FE"].includes(prev)?prev:dates[d]&&params.holidayOff?"FR":off?"F":"T";
        schedule[p.id][d]=code;
        if(code==="T") workers++;
      }
      if(workers<params.minStaff) conflicts.push(d+" · "+workers+" em trabalho, mínimo de "+params.minStaff+".");
    }
    return {schedule,conflicts};
  }
  function metrics(person,schedule,today,start,end) {
    const entries=Object.entries(schedule[person.id]||{}).filter(([,code])=>code==="T").map(([d])=>d).sort();
    const worked=entries.filter(d=>d<=today);
    const weekends=new Set(entries.filter(d=>start<=d&&d<=end&&[0,6].includes(day(d))).map(d=>day(d)===0?add(d,-1):d));
    let birthdaySoon=false;
    for(let i=0;i<=30;i++) if(add(today,i).slice(5)===person.birthday) birthdaySoon=true;
    return {lastWorked:worked.at(-1)||null,weekends:weekends.size,
      remaining:worked.length?(5-worked.length%5)%5:5,birthdaySoon};
  }
  return {generate,metrics,holidays};
})();
