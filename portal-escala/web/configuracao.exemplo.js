// Copie como configuracao.js para a pasta do portal no SharePoint e troque os caminhos.
// O arquivo real tem caminhos internos: não o inclua neste repositório.
window.PortalConfig = {
  site: "/sites/NOME-DO-SITE",
  planilha: "/sites/NOME-DO-SITE/Shared Documents/PASTA/CADASTRO.xlsx",
  aba: "DADOS_PESSOAIS",
  pastaEscala: "/sites/NOME-DO-SITE/Shared Documents/PASTA/ESCALA",
  pastaHoras: "/sites/NOME-DO-SITE/Shared Documents/PASTA/BANCO DE HORAS",
  // Não contam como ativos e ficam fora da geração.
  foraDoRodizio: { areas: ["CABISTAS", "QUALIDADE"], supervisores: [] },
  // Quantidade inicial em campo por área.
  quantidades: { "AREA 1": { domingo: 5, sabado: 8 } }
};
