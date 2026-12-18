// Monta o portal numa moldura própria, para o estilo do SharePoint e o do portal não se misturarem.
(() => {
  let tries=0;
  const start=()=>{
    const box=document.getElementById("portal5x2");
    if(!box) { if(tries++<60) setTimeout(start,250); return; }
    if(box.dataset.pronto) return;
    box.dataset.pronto="1";
    const folder=new URL(box.dataset.pasta.replace(/\/?$/,"/"),location.origin).href;
    const frame=document.createElement("iframe"), bar=document.createElement("div"), open=document.createElement("button");
    frame.title="Portal de Escalas 5×2";
    frame.allow="fullscreen";
    frame.style.cssText="display:block;width:100%;height:max(680px,calc(100vh - 150px));border:0;border-radius:16px;background:#f3f6ff";
    frame.srcdoc=/*PAGINA*/"".replaceAll("%PASTA%",folder);
    open.type="button";
    open.textContent="Tela cheia";
    open.style.cssText="font:600 13px Segoe UI,sans-serif;color:#1746d8;background:none;border:0;padding:6px 10px;cursor:pointer";
    open.onclick=()=>frame.requestFullscreen();
    bar.style.textAlign="right";
    bar.append(open);
    box.replaceChildren(bar,frame);
    setTimeout(()=>{
      if(frame.contentWindow?.PortalSource) return;
      const alert=document.createElement("p");
      alert.style.cssText="font:600 15px Segoe UI,sans-serif;color:#a3231f";
      alert.textContent="O portal não carregou. Confira se portal.js e configuracao.js estão em "+decodeURIComponent(new URL(folder).pathname);
      box.prepend(alert);
    },12000);
  };
  start();
})();
