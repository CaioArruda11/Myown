// A lista de ativos é explícita para evitar incluir qualquer arquivo de configuração.
const fs = require("node:fs");
const path = require("node:path");
const mode = process.argv[2];
if (!["demo","corporate"].includes(mode)) throw Error("Use demo ou corporate.");
const source = path.join(__dirname, "web");
const output = path.join(__dirname, "dist", mode);
fs.mkdirSync(output,{recursive:true});
const read = file => fs.readFileSync(path.join(source,file),"utf8");
const save = (file,text) => fs.writeFileSync(path.join(output,file),text);
let html = read("index.html");
if (mode === "demo") {
  html = html.replace('<link rel="stylesheet" href="fonts.css">',()=>"<style>\n"+read("fonts.css")+"\n</style>");
  html = html.replace('<link rel="stylesheet" href="style.css">',()=>"<style>\n"+read("style.css")+"\n</style>");
  for (const file of ["engine.js","demo.js","app.js"]) {
    html = html.replace('<script src="'+file+'"></script>',()=>"<script>\n"+read(file)+"\n</script>");
  }
} else {
  const esbuild = require("esbuild");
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
  html = html.replace('<script src="engine.js"></script>',"").replace('src="demo.js"','src="corporate.js"');
  if (/src="(demo|engine).js"/.test(html)) throw Error("Build corporativo inválido.");
}
save("index.html",html);
console.log("Pronto:", mode);
