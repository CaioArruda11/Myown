// Banco de horas: lê o PDF da folha no próprio navegador. Nada é enviado nem gravado.
window.Hours = (() => {
  const MONTHS=["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
  const plain=s=>s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
  const NAMES=MONTHS.map(plain);
  const TIME=/^-?\d{1,5}:[0-5]\d-?$/, REF=/^(0[1-9]|1[0-2])[./](20\d\d)$/;
  // A matrícula vem com zeros na frente no PDF. Os dois lados do cruzamento passam por aqui.
  const key=id=>String(id??"").trim().toUpperCase().replace(/^0+(?=.)/,"");
  // Na folha o sinal de menos vem depois do número: 79:51-
  function minutes(text) {
    if(!TIME.test(text)) return null;
    const [h,m]=text.replace(/-/g,"").split(":").map(Number);
    return (text.includes("-")?-1:1)*(h*60+m);
  }
  function clock(n) {
    if(n==null) return "";
    const v=Math.abs(n);
    return (n<0?"−":"")+String(Math.floor(v/60)).padStart(2,"0")+":"+String(v%60).padStart(2,"0");
  }
  const shift=(ref,n)=>{ // ref no formato AAAA-MM
    const t=Number(ref.slice(0,4))*12+Number(ref.slice(5))-1+n;
    return Math.floor(t/12)+"-"+String(t%12+1).padStart(2,"0");
  };
  const lastDay=m=>m+"-"+String(new Date(Date.UTC(Number(m.slice(0,4)),Number(m.slice(5)),0)).getUTCDate()).padStart(2,"0");
  // Cada mês pode ser compensado até o último dia do sexto mês seguinte.
  const deadline=month=>{
    return lastDay(shift(month,6));
  };
  const middle=w=>w.x+w.w/2;

  // O cabeçalho ocupa duas linhas. Cada coluna é achada pelo nome e guardada pelo centro.
  function header(words) {
    for(const mes of words.filter(w=>plain(w.text)==="mes")) {
      const first=words.filter(w=>REF.test(w.text) && w.y>mes.y && Math.abs(middle(w)-middle(mes))<40).sort((a,b)=>a.y-b.y)[0];
      const limit=first?first.y-4:mes.y+30;
      const head=words.filter(w=>w.y>mes.y-16 && w.y<limit);
      const find=test=>head.find(w=>w.x>mes.x && test(plain(w.text)));
      const columns=[{id:"ref",at:middle(mes)}];
      const add=(id,w)=>{ if(w) columns.push({id,at:middle(w)}); };
      add("transfer",find(t=>t.startsWith("transferid")));
      add("accrued",find(t=>t.startsWith("acumulad")));
      add("balance",find(t=>t==="saldo"));
      if(!["accrued","balance"].every(id=>columns.some(c=>c.id===id))) continue;
      for(const [id,label] of [["he50","50%"],["he100","100%"]]) {
        const w=find(t=>t.endsWith(label) && (label==="100%" || !t.endsWith("150%")));
        if(!w) continue;
        const he=head.filter(h=>plain(h.text)==="he" && Math.abs(h.y-w.y)<4 && h.x<w.x).sort((a,b)=>b.x-a.x)[0];
        columns.push({id,at:he && w.x-he.x<40?(he.x+w.x+w.w)/2:middle(w)});
      }
      add("late",find(t=>t.startsWith("atraso")));
      add("absent",find(t=>t.startsWith("falta")));
      const months=head.filter(w=>w.x>mes.x && NAMES.includes(plain(w.text))).sort((a,b)=>a.x-b.x);
      months.forEach(w=>columns.push({id:"m:"+NAMES.indexOf(plain(w.text)),at:middle(w)}));
      const idHead=head.find(w=>w.x<mes.x && /^(matr|pessoal|registro|empregado|chapa|re$)/.test(plain(w.text)));
      return {left:mes.x-6,top:mes.y,bottom:limit,columns,idAt:idHead?middle(idHead):null};
    }
    return null;
  }

  // pages: lista de páginas, cada uma com palavras {text,x,y,w}. y cresce para baixo.
  function parse(pages, known=[]) {
    const ids=new Set(known.map(key)), rows=[], notes=[], found=new Map(), legend=new Map();
    let layout=null, total=0, place=null;
    pages.forEach((raw,index)=>{
      // Junta o sinal quando ele vem separado do número.
      const words=raw.filter(w=>w.text.trim()).map(w=>({...w,text:w.text.trim()})).sort((a,b)=>a.y-b.y||a.x-b.x);
      for(const sign of words.filter(w=>/^[-−–]$/.test(w.text))) {
        const value=words.find(w=>TIME.test(w.text) && !w.text.includes("-") && Math.abs(w.y-sign.y)<3 && sign.x>=w.x && sign.x-w.x-w.w<7);
        if(value) { value.text+="-"; sign.text=""; }
      }
      for(const w of words) w.text=w.text.replace(/[−–]/g,"-");
      const lines=[];
      for(const w of words) {
        const line=lines.at(-1);
        if(line && Math.abs(line.y-w.y)<3) line.words.push(w); else lines.push({y:w.y,words:[w]});
      }
      for(const line of lines) {
        const text=plain(line.words.sort((a,b)=>a.x-b.x).map(w=>w.text).join(" "));
        const hit=text.match(/mes\s+([a-z]+).*?(\d\d)\.(\d\d)\.(20\d\d)/);
        if(hit && NAMES.includes(hit[1])) legend.set(NAMES.indexOf(hit[1]),hit[4]+"-"+hit[3]+"-"+hit[2]);
      }
      const own=header(words);
      if(own) layout=own;
      if(!layout) return;
      const top=own?own.bottom:-Infinity, refAt=layout.columns[0].at;
      const anchors=words.filter(w=>REF.test(w.text) && w.y>top && Math.abs(middle(w)-refAt)<25);
      anchors.forEach((anchor,i)=>{
        total++;
        const previous=anchors[i-1]?.y??top, next=anchors[i+1]?.y??anchor.y+45;
        const row={page:index+1,months:{},values:{}};
        const [,mm,year]=anchor.text.match(REF);
        row.ref=year+"-"+mm;
        for(const w of words) {
          if(Math.abs(w.y-anchor.y)>6 || !TIME.test(w.text) || w.x<anchor.x) continue;
          const column=layout.columns.slice(1).reduce((best,c)=>Math.abs(c.at-middle(w))<Math.abs(best.at-middle(w))?c:best);
          if(column.id.startsWith("m:")) row.months[column.id.slice(2)]=minutes(w.text);
          else row.values[column.id]=minutes(w.text);
        }
        // A posição da matrícula é decidida uma vez por documento, para nunca pegar a do técnico vizinho.
        const digits=list=>list.filter(w=>/^\d{3,}(-\w)?$/.test(w.text));
        const reach=Math.min(8,(next-anchor.y)/2,i?(anchor.y-previous)/2:8);
        const left=words.filter(w=>w.text && w.x<layout.left && w.y>anchor.y-reach && w.y<next-reach);
        const above=words.filter(w=>w.text && w.y>(i?previous+4:own?own.top:-Infinity) && w.y<anchor.y-4);
        place??=digits(left).some(w=>Math.abs(w.y-anchor.y)<=reach)?"side":digits(above).length?"above":"below";
        let around=left, options=digits(left);
        if(place==="side") options=options.filter(w=>Math.abs(w.y-anchor.y)<=reach);
        if(place==="below") options=options.slice(0,1);
        if(place==="above") {
          options=digits(above).slice(-1);
          around=options.length?above.filter(w=>Math.abs(w.y-options[0].y)<3):[];
        }
        const chosen=options.find(w=>ids.has(key(w.text))) ||
          (layout.idAt!=null && options.length?options.reduce((a,b)=>Math.abs(middle(a)-layout.idAt)<=Math.abs(middle(b)-layout.idAt)?a:b):null) ||
          options.find(w=>w.text.startsWith("0")) || options[0];
        if(!chosen) { notes.push("Página "+row.page+": uma linha ficou sem matrícula e não entrou."); return; }
        row.id=key(chosen.text);
        row.name=around.filter(w=>/\p{L}/u.test(w.text) && !/^(matricula|nome|no|n[º°])[:.]?$/.test(plain(w.text))).sort((a,b)=>Math.abs(a.y-b.y)<3?a.x-b.x:a.y-b.y).map(w=>w.text).join(" ");
        const old=found.get(row.id);
        if(old && old.ref===row.ref) { notes.push("Matrícula "+row.id+" aparece mais de uma vez. Ficou a primeira linha."); return; }
        if(old && old.ref>row.ref) return;
        found.set(row.id,row);
      });
    });
    if(!layout) throw Error("Não achei a tabela do banco de horas. O PDF precisa ter as colunas Mês, Horas Acumuladas e Saldo.");
    rows.push(...found.values());
    if(!rows.length) throw Error(total?"Achei "+total+" linhas, mas nenhuma matrícula à esquerda da coluna Mês.":"A tabela está vazia neste PDF.");
    const ref=rows.map(r=>r.ref).sort().at(-1);
    const columns=layout.columns.filter(c=>c.id.startsWith("m:")).sort((a,b)=>a.at-b.at).map(c=>{
      const index=Number(c.id.slice(2));
      let month=shift(ref,-1);
      while(Number(month.slice(5))-1!==index) month=shift(month,-1);
      return {index,month,until:legend.get(index)||deadline(month)};
    });
    const people=rows.map(r=>{
      const {transfer=null,accrued=null,balance=0,he50=null,he100=null,late=null,absent=null}=r.values;
      const months=columns.map(c=>r.months[c.index]??0), sum=months.reduce((a,b)=>a+b,0);
      // A folha arredonda cada mês, por isso a soma pode diferir alguns minutos.
      if(Math.abs(sum-(accrued??0))>6) notes.push("Matrícula "+r.id+": a soma dos meses ("+clock(sum)+") não bate com as horas acumuladas ("+clock(accrued??0)+").");
      if(r.ref!==ref) notes.push("Matrícula "+r.id+": a linha é de "+r.ref.slice(5)+"."+r.ref.slice(0,4)+", mais antiga que o relatório.");
      return {id:r.id,name:r.name,ref:r.ref,transfer,accrued:accrued??0,balance,current:balance-(accrued??0),months,he50,he100,late,absent};
    });
    return {ref,columns:[...columns,{index:Number(ref.slice(5))-1,month:ref,until:deadline(ref),current:true}],rows:people,notes};
  }

  let library;
  function load() {
    return library??=new Promise((done,fail)=>{
      const script=document.createElement("script");
      script.src="leitor-pdf.js";
      script.onload=()=>done(window.PdfText);
      script.onerror=()=>{ library=null; script.remove(); fail(Error("O leitor de PDF não carregou. Recarregue a página e tente de novo.")); };
      document.head.append(script);
    });
  }
  async function read(bytes, known) {
    if(!new TextDecoder("latin1").decode(bytes.subarray(0,1024)).includes("%PDF-")) throw Error("Este arquivo não é um PDF.");
    const {getDocument}=await load(), pages=[];
    const task=getDocument({data:bytes,isEvalSupported:false,useSystemFonts:false,disableFontFace:true,verbosity:0});
    try {
      const pdf=await task.promise;
      for(let n=1;n<=pdf.numPages;n++) {
        const page=await pdf.getPage(n), view=page.getViewport({scale:1}), words=[];
        for(const item of (await page.getTextContent()).items) {
          if(!item.str?.trim()) continue;
          const [x,y]=view.convertToViewportPoint(item.transform[4],item.transform[5]), each=item.width/item.str.length;
          for(const m of item.str.matchAll(/\S+/g)) words.push({text:m[0],x:x+m.index*each,y,w:m[0].length*each});
        }
        pages.push(words);
        page.cleanup();
      }
    } catch(error) {
      if(error?.name==="PasswordException") throw Error("O PDF tem senha. Salve uma cópia sem senha e tente de novo.");
      throw Error("Não consegui abrir o PDF. O arquivo pode estar danificado.");
    } finally { task.destroy(); }
    if(!pages.some(p=>p.length)) throw Error("O PDF é uma imagem, sem texto para ler. Use o arquivo original gerado pela folha, não uma digitalização.");
    return parse(pages,known);
  }
  return {parse,read,minutes,clock,key,deadline,lastDay,MONTHS};
})();
