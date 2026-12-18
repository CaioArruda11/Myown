// Confere a leitura do banco de horas. Rode com: node tests/hours.cjs
const fs=require("node:fs"), path=require("node:path"), assert=require("node:assert/strict");
const window={};
new Function("window",fs.readFileSync(path.join(__dirname,"../web/hours.js"),"utf8"))(window);
const {parse,minutes,clock,key,deadline}=window.Hours;

assert.equal(key("00090001"),"90001");
assert.equal(key("0000"),"0");
assert.equal(minutes("79:51-"),-4791);
assert.equal(minutes("119:34"),7174);
assert.equal(minutes("10:75"),null);
assert.equal(clock(-425),"−07:05");
// Tabela de prazos do próprio relatório
assert.deepEqual(["2026-06","2026-07","2026-08","2026-09","2026-10","2026-11"].map(deadline),
  ["2026-12-31","2027-01-31","2027-02-28","2027-03-31","2027-04-30","2027-05-31"]);

const HEAD=["Mês","Transferido","Acumuladas","Saldo","Outubro","Novembro","Dezembro","Janeiro","Fevereiro","Março","HE 50%","HE 100%","Atrasos","Faltas"];
const ROWS=[ // valores do modelo da folha, matrículas fictícias
  ["00090001","","50:01","57:12","01:49","08:23","21:20","07:44","00:56","09:49","","","","07:12"],
  ["00090002","","","01:37","","","","","","","","07:34","",""],
  ["00090003","","79:51-","95:46-","","","17:28-","15:33-","21:36-","25:14-","02:05","18:53","",""],
  ["","","16:38","16:38","","","","","03:37","13:01","","","",""]
];
const centered=(text,i,y)=>({text,x:200+i*45-text.length*2,y,w:text.length*4});
function page(where) {
  const words=HEAD.flatMap((h,i)=>h.startsWith("HE")?[{text:"HE",x:186+i*45,y:40,w:8},{text:h.slice(3),x:198+i*45,y:40,w:16}]:[centered(h,i,40)]);
  ROWS.forEach(([id,...cells],n)=>{
    const y=80+n*40;
    if(id) words.push({text:id,x:20,y:where==="above"?y-14:y,w:32});
    ["04.2026",...cells].forEach((text,i)=>{ if(text) words.push(centered(text,i,y)); });
  });
  return words;
}
for(const where of ["side","above"]) {
  const result=parse([page(where)]);
  assert.deepEqual(result.rows.map(r=>r.id),["90001","90002","90003"],where);
  assert.match(result.notes[0],/sem matrícula/); // linha sem matrícula nunca herda a do vizinho
  const [a,b,c]=result.rows;
  assert.deepEqual([a.accrued,a.balance,a.current,a.absent],[3001,3432,431,432]);
  assert.deepEqual(a.months,[109,503,1280,464,56,589]);
  assert.deepEqual([b.accrued,b.balance,b.he50,b.he100],[0,97,null,454]);
  assert.deepEqual([c.balance,c.he50,c.he100],[-5746,125,1133]);
  assert.equal(result.columns[0].until,"2026-04-30");
}
assert.throws(()=>parse([[{text:"Outro",x:1,y:1,w:9}]]),/Não achei a tabela/);
console.log("Banco de horas · matrícula, sinais, prazos e colunas OK");
