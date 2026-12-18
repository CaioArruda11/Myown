// Planilha XLSX fictícia para os testes.
const zlib=require("node:zlib");
function zip(files) {
  const parts=[], index=[];
  let at=0;
  for(const [name,text] of Object.entries(files)) {
    const raw=Buffer.from(text), body=zlib.deflateRawSync(raw), id=Buffer.from(name), head=Buffer.alloc(30), entry=Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50,0); head.writeUInt16LE(8,8); head.writeUInt32LE(body.length,18); head.writeUInt32LE(raw.length,22); head.writeUInt16LE(id.length,26);
    entry.writeUInt32LE(0x02014b50,0); entry.writeUInt16LE(8,10); entry.writeUInt32LE(body.length,20); entry.writeUInt32LE(raw.length,24); entry.writeUInt16LE(id.length,28); entry.writeUInt32LE(at,42);
    parts.push(head,id,body); index.push(entry,id); at+=30+id.length+body.length;
  }
  const list=Buffer.concat(index), end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50,0); end.writeUInt16LE(Object.keys(files).length,10); end.writeUInt32LE(list.length,12); end.writeUInt32LE(at,16);
  return Buffer.concat([...parts,list,end]);
}
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;");
function workbook(rows, sheet="DADOS_PESSOAIS") {
  const shared=[], cell=(v,c,r)=>{
    const ref=String.fromCharCode(65+c)+(r+1);
    if(v==null || v==="") return "";
    if(typeof v==="number") return `<c r="${ref}"><v>${v}</v></c>`;
    shared.push(v);
    return `<c r="${ref}" t="s"><v>${shared.length-1}</v></c>`;
  };
  const body=rows.map((r,i)=>`<row r="${i+1}">${r.map((v,c)=>cell(v,c,i)).join("")}</row>`).join("");
  const ns='xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  return zip({"xl/workbook.xml":`<workbook ${ns} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="OUTRA" r:id="rId1"/><sheet name="${sheet}" r:id="rId2"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels":'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml":`<worksheet ${ns}/>`,"xl/worksheets/sheet2.xml":`<worksheet ${ns}><sheetData>${body}</sheetData></worksheet>`,
    "xl/sharedStrings.xml":`<sst ${ns}>${shared.map(s=>`<si><t>${esc(s)}</t></si>`).join("")}</sst>`});
}
const HEAD=["MATRICULA","NOME","SUPERVISOR","COORDENADOR","STATUS","Coluna2","DATA NASC","DATA ADMISSÃO","AT","COR"];
const roster=(total=160)=>{
  const rows=[HEAD];
  for(let i=0;i<total;i++) {
    const boss=i%2, lead=boss*2+(i>>1)%2;
    rows.push([i===3?"":i===5?"000"+(800000+i):800000+i,"Técnico "+String(i+1).padStart(3,"0"),"Supervisor "+lead,"Coordenação "+boss,i===7?"DUPLADO":i===9?"AFASTADO":i===11?"CURSO":i===13?"DESLIGADO":i%3?"":"Ativo","",30000+i,44000,"AT"+lead,"OURO"]);
  }
  rows.push([800000,"Outra Pessoa","Supervisor 0","Coordenação 0","","",null,null,"AT0","OURO"]); // matrícula repetida
  rows.push([800002,"Técnico 003","Supervisor 1","Coordenação 0","","",null,null,"AT1","OURO"]);   // linha repetida
  rows.push([900001,"Supervisor 0","Supervisor 0","Coordenação 0","","",null,null,"AT0","OURO"]);  // chefia não entra
  rows.push([900002,"Cabista Um","José da Silva Cabos","Coordenação 1","","",null,null,"AT3","OURO"]);
  rows.push([900003,"Sem Área","Supervisor 3","Coordenação 1","","",null,null,"","OURO"]);
  return rows;
};
module.exports={workbook,roster};
