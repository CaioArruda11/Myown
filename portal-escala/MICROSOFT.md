# Ativação corporativa

O pacote corporativo usa Microsoft Entra ID e uma API FastAPI. A API lê o cadastro do Excel e grava escalas no SharePoint pelo Microsoft Graph. A conexão com o tenant e a biblioteca reais depende das definições abaixo. A validação disponível usa testes locais.

## 1. Identidade

Configure três registros de aplicativo de locatário único.

1. **API**. Exponha um escopo delegado `Escalas.Access` com URI `api://<ID-DA-API>` e configure tokens de acesso v2. O público esperado é o GUID do aplicativo da API.
2. **Aplicativo de página única**. Autorize o escopo da API, configure a URI de retorno HTTPS exata para `redirect.html` e a raiz da aplicação para a saída. A compilação usa MSAL Browser v5 com popup e cache de sessão. Sirva a ponte de retorno sem cabeçalho Cross-Origin-Opener-Policy. [Ponte de retorno do MSAL](https://learn.microsoft.com/en-us/entra/msal/javascript/browser/redirect-bridge)
3. **Aplicativo de serviço do Graph**. Conceda acesso de aplicativo selecionado apenas aos recursos necessários, com aprovação administrativa e concessão explícita aos recursos. O serviço precisa ler o arquivo de cadastro e listar, ler e criar arquivos na pasta de saída. Prefira permissões selecionadas por arquivo e pasta quando suportadas pela biblioteca. Se usar Sites.Selected, restrinja a concessão ao site autorizado. Disponibilize a credencial de serviço ao processo da API pelo mecanismo de segredos do ambiente. [Permissões selecionadas](https://learn.microsoft.com/en-us/graph/permissions-selected-overview)

A API exige assinatura RS256 por chave do tenant, emissor, audiência, validade, versão, tenant, cliente SPA, escopo delegado e identificador de objeto do usuário. O vínculo usa o par tenant e OID. A verificação ignora cargos e nomes declarados no navegador. [Validação de tokens](https://learn.microsoft.com/en-us/entra/identity-platform/access-tokens)

## 2. Parâmetros externos

| Variável do servidor | Valor esperado |
| --- | --- |
| ENTRA_TENANT_ID | GUID do locatário |
| ENTRA_API_CLIENT_ID | GUID da API |
| ENTRA_SPA_CLIENT_ID | GUID da aplicação web |
| ENTRA_SCOPE | Nome curto do escopo, padrão Escalas.Access |
| GRAPH_CLIENT_ID, GRAPH_CLIENT_SECRET | Credenciais do aplicativo de serviço |
| PORTAL_ORIGIN | Origem HTTPS exata da interface, sem caminho nem barra final |
| SP_DRIVE_ID | ID da biblioteca de documentos no site autorizado |
| SP_ROSTER_ITEM_ID, SP_ROSTER_SHEET | ID do XLSX e nome da aba de cadastro |
| SP_OUTPUT_FOLDER_ID | ID da pasta exclusiva de saída na mesma biblioteca |
| SP_ROSTER_COLUMNS | JSON opcional com os títulos diferentes do padrão |
| ESCALA_IDENTITY_FILE | Caminho de um JSON administrativo protegido, acessível apenas ao servidor |

Execute `npm ci` e `npm run corporativo`. Hospede apenas os arquivos de `dist/corporate/` numa origem dedicada. Provisione um `config.json` nessa origem com `tenantId`, `clientId` da SPA, `apiClientId`, `apiOrigin` (origem HTTPS da API, sem caminho ou barra final) e `scope` (nome curto). Esses valores identificam os aplicativos. A credencial do Graph e o cadastro pertencem exclusivamente ao servidor. A falta de configuração mantém o acesso fechado.

## 3. Cadastro e vínculo

O modelo inicial lê a primeira linha como cabeçalho. Os títulos previstos são Matrícula, Nome, Área, Supervisor, Coordenador, Data de nascimento e Linha na fila. A equipe deve confirmar os títulos reais, a aba e a posição na fila. Para substituir nomes use um objeto JSON em SP_ROSTER_COLUMNS, por exemplo `{"id":"Código","area":"Setor"}`. As chaves disponíveis são `id`, `name`, `area`, `supervisor`, `coordinator`, `birthday` e `line`.

Cada linha representa um técnico. Preserve matrículas com zeros iniciais como texto. A linha na fila é um inteiro positivo. Datas podem ser células de data, texto DD/MM/AAAA ou vazias. Fórmulas e erros nessas colunas são rejeitados. O aniversário é convertido em mês e dia no servidor e chega à interface somente como aviso.

O arquivo de identidade vem de uma fonte administrativa validada e protegida. O exemplo a seguir é fictício. Para ativar, associe os OIDs reais de cada pessoa no tenant às respectivas matrículas ou IDs estáveis dos gestores. A equipe responsável precisa manter o mapa sincronizado com as mudanças de chefia.

```json
[
  {"id":"C01","oid":"00000000-0000-0000-0000-000000000001","role":"coordenador","name":"Gestor Um","parent":null,"area":"Operações","line":1},
  {"id":"S01","oid":"00000000-0000-0000-0000-000000000002","role":"supervisor","name":"Gestor Dois","parent":"C01","area":"Campo","line":2},
  {"id":"0007","oid":"00000000-0000-0000-0000-000000000003","role":"tecnico","parent":"S01"}
]
```

O serviço confere os nomes completos do supervisor e do coordenador da linha contra a cadeia aprovada de IDs. Um nome isolado nunca concede acesso. Homônimos ambíguos de gestores, OIDs ou matrículas duplicados, vínculos ausentes e hierarquias incompatíveis bloqueiam o cadastro até correção. O esquema pressupõe correspondência exata dos técnicos nos dois cadastros. Um gestor pode ter `birthday` opcional em DD/MM/AAAA no diretório protegido.

## 4. Armazenamento e homologação

Crie uma pasta de saída vazia na mesma biblioteca e restrinja escritas ao aplicativo. O cadastro é somente leitura. Cada publicação gera um instantâneo JSON numerado com escalas por ID e data e parâmetros por gestor, preservando as demais pessoas e dias. A API seleciona a maior revisão, inclusive com paginação. O arquivo é criado com conflito por nome configurado para falhar. Uma colisão exige recarregar a escala. Os instantâneos contêm matrículas e devem ter acesso restrito e política de retenção próprios. A leitura atual admite até 25 MiB por arquivo e 100 MiB de conteúdo XLSX descompactado. O conector pressupõe o serviço Microsoft público e links de download HTTPS em subdomínios sharepoint.com. [Arquivos do Graph](https://learn.microsoft.com/en-us/graph/api/resources/driveitem?view=graph-rest-1.0)

Antes de usar dados reais, valide em ambiente de homologação o consentimento, o retorno do login, o esquema do cadastro, a pasta aprovada e duas publicações concorrentes sobre a mesma revisão. Confira o acesso de um técnico, de dois supervisores de equipes distintas e de dois coordenadores. A aplicação corporativa depende de hospedagem da API com HTTPS e saída para Entra, Graph e SharePoint.
