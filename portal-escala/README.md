# Portal de Escalas 5×2

[Abrir a demonstração](https://escala5x2.github.io/) · [Configuração Microsoft e SharePoint](MICROSOFT.md)

A demonstração usa pessoas e matrículas fictícias. As publicações ficam no armazenamento local do navegador, compartilhadas pelos perfis simulados nesse navegador. A simulação de turno vale até recarregar a página. O ambiente corporativo usa a API Python, sem seletor de perfil ou acesso ao armazenamento da demonstração.

## Experimentar

1. Em **Minha semana**, escolha um dia nos sete painéis. Azul é trabalho e a janela aberta para o verde é folga. Duas folgas vizinhas formam uma só paisagem. Os calendários separam cinco colunas de dias úteis e duas de fim de semana, e a legenda destaca um tipo de dia. O movimento respeita a preferência do sistema.
2. Em **Gestão**, os filtros valem para os indicadores, o gráfico e a grade. O gráfico mostra quantos técnicos estão em campo em cada dia e a marca escura mostra quantos foram pedidos. Escolha uma barra para ver o dia por área. Na grade, clique numa célula para abrir a semana da pessoa.
3. Em **Gerar escala**, escolha a segunda-feira em que a mudança começa e quantos ficam em campo no sábado e no domingo de cada área. Os dias anteriores e as áreas desmarcadas não mudam. Confira a prévia e publique.
4. Troque para o técnico da mesma equipe. Ele verá a própria escala. **Restaurar demonstração**, no rodapé, apaga o que foi publicado neste navegador.

## Acesso corporativo

| Perfil confirmado pela API | Consulta | Geração, conferência e publicação |
| --- | --- | --- |
| Técnico | Própria escala | Indisponíveis |
| Supervisor | Própria escala e técnicos diretamente vinculados | Somente nesse conjunto |
| Coordenador | Própria escala, supervisores diretos e técnicos desses supervisores | Somente nesse conjunto |

A API revalida a identidade e o cadastro a cada chamada. O servidor calcula o conjunto permitido antes de retornar dados e rejeita integralmente uma seleção que contenha alguém de outra equipe. O conteúdo publicado é sempre recalculado pelo servidor. A versão de leitura considera a hierarquia e a revisão armazenada.

## Regras desta etapa

- O calendário começa hoje no fuso de São Paulo e termina no mesmo dia três meses depois, limitado ao último dia do mês. A faixa inclui os dias anteriores da semana em curso. Os registros usam datas civis ISO. A consulta da API admite até 100 datas dentro desse intervalo estendido.
- Cada área tem uma fila com uma semana-padrão por técnico ativo, e toda segunda-feira cada um desce uma linha. Como cada linha é usada por uma pessoa em toda semana, a quantidade no sábado e no domingo sai exata.
- Regras sempre aplicadas: duas folgas por semana, no máximo cinco dias seguidos de trabalho, nunca dois domingos seguidos, nunca três folgas seguidas. O dia útil de folga varia entre as semanas e a folga dupla é sábado e domingo.
- Limites: o domingo aceita até metade da área e o sábado precisa ser igual ou maior que o domingo. Fora disso a área vira conflito e nada é publicado.
- Uma mudança começa numa segunda-feira a partir de hoje e vale só dali em diante. Cada pessoa é encaixada conforme a escala que já cumpriu. Quando não há outro encaixe, alguém recebe três folgas na semana da virada e isso aparece como aviso.
- Feriado: por padrão fica em campo a mesma quantidade do domingo, em rodízio. Os demais recebem **FR** e quem trabalha recebe **FC** num dia útil da mesma semana. Também é possível fechar no feriado ou tratá-lo como dia normal.
- Férias, atestado, treinamento, falta, folga extra e afastamento já lançados são preservados. Se deixarem o dia abaixo do pedido, a prévia avisa. O lançamento desses ajustes pelo portal fica para a próxima etapa.
- Duplados trabalham de segunda a sexta (**TD**) e, como os afastados (**AF**), não contam como ativos. Gestores seguem de segunda a sexta.
- A prévia e a Gestão conferem a grade pronta, pessoa por pessoa, e listam qualquer regra quebrada.
- Os indicadores descrevem a escala **prevista**. Dias seguidos conta os dias de trabalho até hoje sem folga no meio, mesmo ao cruzar semanas, com limite de cinco. A aferição de presença depende de uma fonte futura de ponto.
- O total de fins de semana vai até o fim do horizonte. Sábado e domingo com trabalho no mesmo par somam um.
- O aviso de aniversário considera hoje e os próximos 30 dias. Para 29/02 vale a data efetiva em ano bissexto. A API devolve um booleano. O aviso não cria uma folga.
- O calendário adota as datas nacionais recorrentes, incluindo a Paixão de Cristo calculada pela Páscoa, e 9 de julho em SP. O cartão mostra os três próximos. A grade destaca fins de semana em laranja e feriados em vermelho. Pontos facultativos, feriados locais e mudanças excepcionais de calendário ficam fora desta versão. Referências do [Ministério da Gestão](https://www.gov.br/gestao/pt-br/assuntos/noticias/2025/dezembro/confira-o-calendario-oficial-de-feriados-nacionais-e-pontos-facultativos-em-2026/) e da [Assembleia Legislativa de SP](https://www.al.sp.gov.br/repositorio/legislacao/lei/1997/lei-9497-05.03.1997.html).

## Executar e testar

Rode a partir da pasta do projeto, com Python 3.11 ou superior e Node 22 ou superior. Para a demonstração autônoma, basta executar `node build.cjs demo` e abrir `dist/demo/index.html`. O arquivo inclui CSS, JavaScript e as fontes DM Sans e Barlow Condensed, com as licenças de distribuição em web/fonts.css. O leitor de PDF fica ao lado, em `leitor-pdf.js`, e só é carregado quando alguém abre um PDF.

```sh
python -m venv .venv
# Ative o ambiente virtual antes de prosseguir.
python -m pip install -r requirements.txt pytest
python -m pytest -q tests
npm ci
npm run demo
npm run corporativo
npm run sharepoint
npm install --no-save --package-lock=false playwright
node tests/browser.cjs
node tests/sharepoint.cjs
```

Os testes de navegador usam Chrome instalado. Os testes Python usam armazenamento em memória, tokens de teste assinados, um arquivo XLSX gerado em memória e transporte Graph simulado. Cobrem hierarquia, entradas adulteradas, concorrência, calendário e paridade entre Python e JavaScript. O mecanismo de autenticação de teste é injetado em uma instância ASGI isolada.

## API

Após configurar o servidor, use `python -m uvicorn api.app:app --host 127.0.0.1 --port 8000` atrás de um serviço HTTPS. Os três endpoints exigem um access token delegado no cabeçalho Authorization Bearer.

| Método | Recurso | Resultado |
| --- | --- | --- |
| GET | `/api/state?start=AAAA-MM-DD&end=AAAA-MM-DD` | Perfil, escopo, escala, indicadores, versão e parâmetros do gestor |
| POST | `/api/preview` | Proposta e lista de conflitos |
| POST | `/api/publish` | Revalida, recalcula e persiste se a lista de conflitos estiver vazia |

As duas operações POST recebem `start`, `end`, `ids` (lista), `version` da leitura e `params` com `targets` (por área, `saturday` e `sunday`), `holiday` (`sunday`, `off` ou `normal`) e `compensate` booleano. `start` precisa ser uma segunda-feira. `conflicts` impede a publicação e `warnings` apenas avisa. HTTP 401 exige autenticação, 403 indica falta de vínculo ou escopo, 409 exige nova leitura, 422 indica entrada inválida e 503 indica uma dependência indisponível. A API trabalha com tipos de dia. Os horários do seletor são exclusivos da demonstração.

## Publicação

O código fica em `portal-escala/` na branch padrão. A demonstração é servida em https://escala5x2.github.io/, pelo repositório `Escala5x2/escala5x2.github.io`, que recebe só os dois arquivos de `dist/demo`. A branch `portal-escala-pages` encaminha o endereço antigo para o novo. A publicação é manual e independente da branch de desenvolvimento. O pacote corporativo requer sua própria origem HTTPS e a API hospedada pela organização.

## Dados reais numa pasta do computador

No site, **Usar dados reais** pede uma pasta do computador, como a que o OneDrive sincroniza do SharePoint. O portal procura a `PO_GERAL.xlsx` nela e em até três níveis abaixo, e grava as publicações em `ESCALA PORTAL` e os PDFs em `BANCO DE HORAS`. Nada passa pela internet: a política da página bloqueia qualquer envio. Requer Chrome ou Edge no computador. Se a pasta não puder ser aberta, dá para abrir só a planilha, para consulta.

Um `configuracao-portal.json` opcional na pasta define `foraDoRodizio` (`areas` e `supervisores`) e `quantidades` por área. Ele tem dados internos e não pode entrar neste repositório. `node tests/pasta.cjs` confere esse caminho.

## SharePoint

`node build.cjs sharepoint` gera em `dist/sharepoint` a versão que roda dentro de uma página do SharePoint, com a sessão de quem a abre, sem servidor e sem registro no Entra.

1. Copie `configuracao.exemplo.js` como `configuracao.js` e preencha os caminhos. O arquivo real não pode entrar neste repositório.
2. Envie `iniciar.js`, `portal.js`, `leitor-pdf.js` e `configuracao.js` para uma pasta de Ativos do Site.
3. No web part de script, use um `<div id="portal5x2" data-pasta="/sites/SITE/SiteAssets/PASTA/"></div>` e um `<script src>` apontando para `iniciar.js`.

O portal lê a planilha e mostra só técnicos, filtrados por coordenador e supervisor. Cada publicação cria um novo `escala-NNNNNNNNNN.json`, sem sobrescrever o anterior. O PDF do banco de horas só é salvo quando o gestor pede, e o mais recente abre sozinho. Quem controla o acesso são as permissões desses arquivos: esta versão é para gestores, porque quem a usa precisa ler a planilha inteira. STATUS vazio conta como ativo.

`node tests/sharepoint.cjs` simula o SharePoint, incluindo o bloqueio de script embutido.

## Banco de horas

A Gestão mostra o saldo, o alerta de horas a tirar no mês e as horas do próximo mês, com cartões que filtram a grade.

Em **Gestão > Banco de horas**, o gestor abre o PDF da folha. A leitura acontece no navegador, com o PDF.js: o arquivo não é enviado nem gravado.

- A matrícula perde os zeros da frente no PDF e no cadastro antes do cruzamento.
- O sinal de menos depois do número (`79:51-`) indica horas devidas.
- Cada mês vence no último dia do sexto mês seguinte. Se o PDF trouxer a tabela de prazos, valem as datas dela.
- Linhas sem matrícula, matrículas repetidas ou fora do cadastro e somas que não fecham aparecem em "pontos para conferir".
- PDFs digitalizados (imagem) ou com senha são recusados com explicação.

`node tests/hours.cjs` confere a leitura. Nunca inclua um PDF real neste repositório.
