# Portal de Escalas 5×2

[Abrir a demonstração](https://caioarruda11.github.io/Myown/portal-escala/) · [Configuração Microsoft e SharePoint](MICROSOFT.md)

A demonstração usa pessoas e matrículas fictícias. As publicações ficam no armazenamento local do navegador, compartilhadas pelos perfis simulados nesse navegador. A simulação de turno vale até recarregar a página. O ambiente corporativo usa a API Python, sem seletor de perfil ou acesso ao armazenamento da demonstração.

## Experimentar

1. Em **Minha semana**, escolha um dia na faixa. Uma marca cheia indica trabalho, uma marca vazada indica dia sem turno e a faixa azul identifica a seleção. O navegador pode reduzir o movimento pela preferência do sistema.
2. Em **Gestão**, use o seletor de pessoa para consultar seus indicadores e os filtros para reduzir a grade. Passe o ponteiro ou navegue com as setas para realçar a pessoa e a data. No celular, toque no cabeçalho de uma data para acompanhar a coluna. Clique ou toque numa célula para abrir a semana dessa pessoa. No celular, toque em **Dados** para retornar às colunas de identificação. Os botões de mês percorrem o período.
3. Em **Gerar escala**, selecione pessoas, período, deslocamento e cobertura mínima. Gere uma prévia. Para experimentar um conflito, escolha uma pessoa e exija duas em trabalho por dia. Corrija o mínimo, confira a grade e publique. Alterar uma regra descarta a prévia anterior.
4. Troque para o técnico da mesma equipe. Ele verá a própria escala. Recarregue para testar a persistência. O botão de publicar da demonstração grava apenas no navegador atual.

## Acesso corporativo

| Perfil confirmado pela API | Consulta | Geração, conferência e publicação |
| --- | --- | --- |
| Técnico | Própria escala | Indisponíveis |
| Supervisor | Própria escala e técnicos diretamente vinculados | Somente nesse conjunto |
| Coordenador | Própria escala, supervisores diretos e técnicos desses supervisores | Somente nesse conjunto |

A API revalida a identidade e o cadastro a cada chamada. O servidor calcula o conjunto permitido antes de retornar dados e rejeita integralmente uma seleção que contenha alguém de outra equipe. O conteúdo publicado é sempre recalculado pelo servidor. A versão de leitura considera a hierarquia e a revisão armazenada.

## Regras desta etapa

- O calendário começa hoje no fuso de São Paulo e termina no mesmo dia três meses depois, limitado ao último dia do mês. A faixa inclui os dias anteriores da semana em curso. Os registros usam datas civis ISO. A consulta da API admite até 100 datas dentro desse intervalo estendido.
- A semana-base vai de segunda a domingo. A primeira folga usa o resto da divisão de (linha na fila − 1 + deslocamento) por sete. Por padrão a segunda é o dia seguinte na semana circular. Em rotação, uma folga permanece fixa e a outra alterna entre duas e três posições de distância, dentro da mesma semana. A referência de paridade é 01/01/2024. A posição de cada pessoa independe da ordem dos filtros.
- **T** representa trabalho, **F** folga, **FR** feriado de folga, **FC** compensação e **FE** férias. O gerador preserva FC e FE já lançados. Com folga em feriados ativa, FR tem prioridade sobre T e F. As exceções podem reduzir os cinco dias de trabalho da semana-base. A demonstração inclui exemplos de FC e FE. O lançamento de ajustes individuais fica para a próxima etapa.
- O mínimo de cobertura considera apenas as pessoas selecionadas e vale para cada dia, incluindo feriados. O valor zero desativa esse bloqueio. Um conflito impede a gravação. A cobertura é uma verificação da proposta, sem redistribuição automática. Limites entre duas publicações parciais, regras de descanso específicas, acordos de jornada e trocas precisam de validação operacional posterior.
- Os indicadores descrevem a escala **prevista**. O último trabalho é o último T até hoje. O ciclo conta os T desde o início do histórico disponível, atravessa segundas-feiras e mostra quantos faltam para completar o próximo grupo de cinco. Três T deixam dois dias pendentes. Ao completar cinco, mostra “Completo” até o próximo T. A demonstração começa com 70 dias de histórico. Sem histórico, o contador começa em cinco. A aferição de presença depende de uma fonte futura de ponto.
- O total de fins de semana usa o intervalo do filtro de datas. Sábado e domingo com T no mesmo par somam um. Os filtros de visibilidade da grade não alteram o ciclo nem o último dia. Os indicadores pertencem à pessoa do seletor superior.
- O aviso de aniversário considera hoje e os próximos 30 dias. Para 29/02 vale a data efetiva em ano bissexto. A API devolve um booleano. O aviso não cria uma folga.
- O calendário adota as datas nacionais recorrentes, incluindo a Paixão de Cristo calculada pela Páscoa, e 9 de julho em SP. Os cartões mostram os dois próximos feriados nacionais e o próximo estadual. A grade destaca fins de semana em laranja e feriados em vermelho. Pontos facultativos, feriados locais e mudanças excepcionais de calendário ficam fora desta versão. Referências do [Ministério da Gestão](https://www.gov.br/gestao/pt-br/assuntos/noticias/2025/dezembro/confira-o-calendario-oficial-de-feriados-nacionais-e-pontos-facultativos-em-2026/) e da [Assembleia Legislativa de SP](https://www.al.sp.gov.br/repositorio/legislacao/lei/1997/lei-9497-05.03.1997.html).

## Executar e testar

Rode a partir da pasta do projeto, com Python 3.11 ou superior e Node 22 ou superior. Para a demonstração autônoma, basta executar `node build.cjs demo` e abrir `dist/demo/index.html`. O arquivo inclui CSS, JavaScript e as fontes DM Sans e Barlow Condensed, com as licenças de distribuição em web/fonts.css. Na branch de publicação, o único artefato servido é `portal-escala/index.html`.

```sh
python -m venv .venv
# Ative o ambiente virtual antes de prosseguir.
python -m pip install -r requirements.txt pytest
python -m pytest -q tests
npm ci
npm run demo
npm run corporativo
npm install --no-save --package-lock=false playwright
node tests/browser.cjs
```

Os testes de navegador usam Chrome instalado. Os testes Python usam armazenamento em memória, tokens de teste assinados, um arquivo XLSX gerado em memória e transporte Graph simulado. Cobrem hierarquia, entradas adulteradas, concorrência, calendário e paridade entre Python e JavaScript. O mecanismo de autenticação de teste é injetado em uma instância ASGI isolada.

## API

Após configurar o servidor, use `python -m uvicorn api.app:app --host 127.0.0.1 --port 8000` atrás de um serviço HTTPS. Os três endpoints exigem um access token delegado no cabeçalho Authorization Bearer.

| Método | Recurso | Resultado |
| --- | --- | --- |
| GET | `/api/state?start=AAAA-MM-DD&end=AAAA-MM-DD` | Perfil, escopo, escala, indicadores, versão e parâmetros do gestor |
| POST | `/api/preview` | Proposta e lista de conflitos |
| POST | `/api/publish` | Revalida, recalcula e persiste se a lista de conflitos estiver vazia |

As duas operações POST recebem `start`, `end`, `ids` (lista), `version` da leitura e `params` com `offset` de 0 a 6, `minStaff` de 0 a 1000, `rotate` e `holidayOff` booleanos. Conflitos de cobertura voltam na resposta com a proposta. HTTP 401 exige autenticação, 403 indica falta de vínculo ou escopo, 409 exige nova leitura, 422 indica entrada inválida e 503 indica uma dependência indisponível. A API trabalha com tipos de dia. Os horários do seletor são exclusivos da demonstração.

## Publicação

O código fica em `portal-escala/` na branch padrão. A branch `portal-escala-pages` contém unicamente o HTML de demonstração. A publicação é manual e independente da branch de desenvolvimento. O pacote corporativo requer sua própria origem HTTPS e a API hospedada pela organização.
