import { PublicClientApplication, InteractionRequiredAuthError } from "@azure/msal-browser";

// Este módulo é incluído apenas na versão corporativa compilada.
window.PortalSource = (() => {
  let client, account, api, scopes;
  async function initialize() {
    const response = await fetch("./config.json", { cache:"no-store", redirect:"error" });
    if (!response.ok) throw Error("Configuração indisponível.");
    const config = await response.json();
    const guid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
    if (![config.tenantId,config.clientId,config.apiClientId].every(id => guid.test(id))) {
      throw Error("Identificadores inválidos.");
    }
    const endpoint = new URL(config.apiOrigin);
    if (endpoint.protocol !== "https:" || endpoint.origin !== config.apiOrigin || location.protocol !== "https:") {
      throw Error("Revise as origens HTTPS.");
    }
    api = endpoint.origin + "/api/";
    const name = config.scope || "Escalas.Access";
    if (!/^[A-Za-z0-9_.-]+$/.test(name)) throw Error("Escopo inválido.");
    scopes = ["api://" + config.apiClientId + "/" + name];
    const app = new PublicClientApplication({
      auth: {
        clientId:config.clientId,
        authority:"https://login.microsoftonline.com/"+config.tenantId,
        redirectUri:new URL("redirect.html",location.href).href,
        postLogoutRedirectUri:new URL(".",location.href).href
      },
      cache:{cacheLocation:"sessionStorage"}
    });
    await app.initialize();
    client = app;
  }
  async function connect(interactive) {
    if (!client) await initialize();
    if (interactive) {
      const response = await client.loginPopup({scopes,prompt:"select_account"});
      client.setActiveAccount(response.account);
    }
    account = client.getActiveAccount();
    return Boolean(account);
  }
  async function request(route, body) {
    if (!account) throw Error("Entre com sua conta corporativa.");
    let result;
    try {
      result = await client.acquireTokenSilent({scopes,account});
    } catch (error) {
      if (error instanceof InteractionRequiredAuthError) {
        client.setActiveAccount(null);
        location.reload();
      }
      throw Error("Sessão indisponível. Entre novamente.");
    }
    const headers = {Authorization:"Bearer "+result.accessToken};
    if (body) headers["Content-Type"]="application/json";
    const response = await fetch(api+route,{
      method:body?"POST":"GET", body:body ? JSON.stringify(body) : undefined, headers,
      redirect:"error", cache:"no-store",credentials:"omit"
    });
    if (response.status===401 || response.status===403) {
      throw Error("A conta não tem acesso a esta operação. Confira o cadastro e entre novamente.");
    }
    if (response.status===409) throw Error("A escala ou a equipe mudou. Recarregue e gere outra prévia.");
    if (!response.ok) throw Error("Não foi possível concluir a operação. Verifique os parâmetros e recarregue a escala.");
    return response.json();
  }
  return {
    demo:false, connect,
    state:(start,end)=>request("state?"+new URLSearchParams({start,end})),
    preview:body=>request("preview",body),
    publish:body=>request("publish",body),
    logout:()=>client.logoutRedirect({account})
  };
})();
