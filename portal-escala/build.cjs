// A lista de ativos é explícita para evitar incluir qualquer arquivo de configuração.
const fs = require("node:fs");
const path = require("node:path");
const mode = process.argv[2];
if (!["demo","corporate","sharepoint"].includes(mode)) throw Error("Use demo, corporate ou sharepoint.");
const source = path.join(__dirname, "web");
const output = path.join(__dirname, "dist", mode);
fs.mkdirSync(output,{recursive:true});
const read = file => fs.readFileSync(path.join(source,file),"utf8");
const save = (file,text) => fs.writeFileSync(path.join(output,file),text);
const esbuild = require("esbuild");
// Um arquivo só, carregado quando o gestor abre um PDF. Roda sem worker e sem rede.
esbuild.buildSync({
  stdin:{resolveDir:__dirname,contents:`
    import * as worker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs";
    import {getDocument} from "pdfjs-dist/legacy/build/pdf.min.mjs";
    globalThis.pdfjsWorker = worker;
    window.PdfText = {getDocument};`},
  bundle:true,platform:"browser",format:"iife",minify:true,target:["es2022"],
  banner:{js:"/* PDF.js, Mozilla Foundation, licença Apache-2.0: https://github.com/mozilla/pdf.js */"},
  outfile:path.join(output,"leitor-pdf.js")
});
let html = read("index.html");
if (mode === "demo") {
  // connect-src none: o navegador impede a página de enviar qualquer dado para fora.
  html = html.replace('<meta name="viewport"',()=>`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<meta name="viewport"`);
  html = html.replace('<link rel="stylesheet" href="fonts.css">',()=>"<style>\n"+read("fonts.css")+"\n</style>");
  html = html.replace('<link rel="stylesheet" href="style.css">',()=>"<style>\n"+read("style.css")+"\n</style>");
  for (const file of ["engine.js","hours.js","demo.js","real.js","pasta.js","app.js"]) {
    html = html.replace('<script src="'+file+'"></script>',()=>"<script>\n"+read(file)+"\n</script>");
  }
} else if (mode === "sharepoint") {
  // O SharePoint bloqueia script embutido. Tudo sai em arquivos .js da própria biblioteca.
  save("portal.js",["engine.js","hours.js","real.js","sharepoint.js","app.js"].map(read).join("\n"));
  save("configuracao.exemplo.js",read("configuracao.exemplo.js"));
  const version = require("node:crypto").createHash("sha256").update(read("app.js")+read("real.js")+read("sharepoint.js")+read("hours.js")+read("engine.js")).digest("hex").slice(0,8);
  html = html.replace(/<script src="[^"]+"><\/script>\s*/g,"").replace(/<a class="skip".*?<\/a>\s*/,"").replace('<a class="brand" href="./"','<a class="brand"')
    .replace('<meta charset="utf-8">','<meta charset="utf-8">\n<base href="%PASTA%">')
    .replace('<link rel="stylesheet" href="fonts.css">',()=>"<style>"+read("fonts.css")+"</style>")
    .replace('<link rel="stylesheet" href="style.css">',()=>"<style>"+read("style.css")+"</style>")
    .replace("</body>",`<script src="configuracao.js"></script><script src="portal.js?v=${version}"></script>\n</body>`);
  save("iniciar.js",read("iniciar.js").replace('/*PAGINA*/""',()=>JSON.stringify(html)));
  console.log("Pronto:", mode);
  return;
} else {
  const bundle = (file,opts) => esbuild.buildSync({
    bundle:true,platform:"browser",format:"iife",minify:true,
    target:["es2022"],outfile:path.join(output,file),...opts
  });
  bundle("corporate.js",{ entryPoints:[path.join(source,"corporate.js")] });
  bundle("redirect.js",{stdin:{
    resolveDir:__dirname,
    contents:'import {broadcastResponseToMainFrame} from "@azure/msal-browser/redirect-bridge"; broadcastResponseToMainFrame().catch(()=>{document.body.textContent="Resposta de autenticação inválida."});'
  }});
  save("redirect.html", '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Autenticação</title><body><script src="redirect.js"></script></body></html>');
  save("style.css",read("style.css"));
  save("fonts.css",read("fonts.css"));
  save("app.js",read("app.js"));
  save("hours.js",read("hours.js"));
  html = html.replace('<script src="engine.js"></script>',"").replace('src="demo.js"','src="corporate.js"').replace(/<script src="(real|pasta)\.js"><\/script>\s*/g,"");
  if (/src="(demo|engine).js"/.test(html)) throw Error("Build corporativo inválido.");
}
save("index.html",html);
console.log("Pronto:", mode);
