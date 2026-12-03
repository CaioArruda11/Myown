# Projeto · Painel "Instalação em até 3 dias" (Power BI)

Painel HTML para o Power BI que acompanha o indicador **Instalação em até 3 dias**: a curva mensal, semanal e diária do indicador, aberta por **cor** (Ouro, Prata 1, Prata 2, Bronze) e por **AT**, e uma visão **fixa no dia de hoje (D-0)** com as ordens que ainda dá para salvar, as que vencem e as que já estão fora do indicador.

> Estado: versão 1.2. Testada com **dados fictícios** na prévia; as medidas já usam os nomes do modelo real, mas ainda precisam de validação no Power BI com os dados reais (ver [Pendências](#pendências-e-pontos-a-confirmar)).

## 1. O que o painel entrega

**Metade esquerda — segue o filtro de Mês**

- Faixa escura com o resultado do mês contra a meta (81%), distância da meta em p.p., quantas instalações faltam no prazo, volumes e variação contra o mês anterior.
- As 4 cores lado a lado no mês, com a distância da meta.
- **Curva** do indicador com botões clicáveis **Mês | Semana | Dia** (12 meses, 12 semanas ou os dias do mês).
- **Tabela de calor** por cor e por AT, com as mesmas colunas do gráfico, mais o volume instalado.

**Metade direita — fixa em D-0 (ignora o filtro de Mês)**

- Cartões: **Volume**, **Até 3 dias** (dá para salvar), **+ de 3 dias** (já fora), **Prazo 3 dias** (projeção do indicador se toda a carga for concluída hoje) e **Vence hoje** (com o "amanhã" embaixo).
- **Quadro por cor e AT** no formato Volume | Até 3 dias | + de 3 dias | Prazo 3 dias, com subtotal por cor, mais as colunas Hoje e Amanhã.
- **Lista de ordens** com abas **Fora | Vencem hoje | Amanhã**: número da ordem, **PON** (um clique seleciona o valor inteiro para copiar com Ctrl+C), AT, data de venda e idade.

As duas metades respeitam os filtros de **Cor** e **AT**.

## 2. Arquivos

| Arquivo | O que é |
|---|---|
| `painel_instalacao_3d_html_v1.txt` | **Medida principal** (visual HTML do corpo da página). |
| `medidas_de_apoio_v1.txt` | `INSTALACAO_3D NO PRAZO`, `INSTALACAO_3D TOTAL` e, opcional, `% INSTALACAO_3D` com `DIVIDE`. |
| `barra_filtros_instalacao_html_v1.txt` | Barra de filtros HTML (título + caixas rotuladas, por baixo das segmentações nativas). |
| `menu_lateral_instalacao_html_v1.txt` | Menu lateral: INSTALAÇÃO 3D, CHEGADA NO SLOT, ROTEIRIZAÇÃO, TMR. |
| `index.html` | **Página única**: prévia interativa (6 cenários), passo a passo, todo o código com botão Copiar, mapa do modelo e regras. |
| `README.md` | Resumo curto da pasta. |
| `1-…png` a `10-…png` | Prints da prévia (dados fictícios). |

Na raiz do repositório, `menu_lateral_html_v7.txt` e `menu_lateral_hierarquia_html_v7.txt` são os menus do BSC e da Hierarquia com o 7º item **Detalhamento BSC** (link para outro relatório).

Ferramentas de prévia (em `tools/dax-preview/`): `build-instalacao.js` (gera prints e o `index.html`), `mocks-instalacao.js` (dados fictícios), `dax.js` (mini-avaliador de DAX), `compat.js` (regras do visual HTML), `render.js`.

## 3. Como montar no Power BI

1. Crie as medidas de apoio:
   - `INSTALACAO_3D NO PRAZO = SUM('fINSTALACAO + ME_3D'[num_Total])`
   - `INSTALACAO_3D TOTAL = SUM('fINSTALACAO + ME_3D_TOTAL'[num_Total])`
2. Crie a **medida principal** e coloque-a em um visual HTML (sem título, fundo transparente). Tamanho de referência: **1264 × 638 px** (funciona também com cerca de 1032 px de largura, ao lado de um menu).
3. **Filtros da página:** Mês (`dCalendario`), Cor (`dAT[COR_AREA ]`) e AT (`dAT[AREA ]`). O lado direito ignora o Mês sozinho; não é preciso editar interações.
4. **Barra de filtros:** visual HTML com 62 px de altura e a largura do painel, acima dele. As segmentações nativas (lista suspensa, 160 × 26 px) ficam por cima das caixas, a 536, 358 e 180 px da borda direita da barra, a 24 px do topo, com cabeçalho, fundo, borda e sombra desligados e texto branco. Para elas não ficarem atrás do HTML: ligue **Manter ordem das camadas**, confira a ordem em Exibir → Seleção e use Bloquear objetos.
5. **Menu lateral:** visual HTML de 200 px de largura; em cada página troque só a VAR `_paginaAtual`. Botões nativos transparentes por cima (1º item a 109 px do topo, 36 px de altura, 7 px de intervalo).
6. **Confira** o número grande do mês com a sua `% INSTALACAO_3D` no mesmo filtro.

## 4. Configuração (bloco 1 da medida principal)

| VAR | Padrão | Para quê |
|---|---|---|
| `_meta` | `0.81` | Meta do indicador. |
| `_prazoDias` | `3` | Prazo em dias de peso. |
| `_pesoUtil` / `_pesoSab` / `_pesoDom` / `_pesoFeriado` | `1` / `0.75` / `0.25` / `0.5` | Quanto cada dia consome do prazo. |
| `_valorFora` | `"FORA DO INDICADOR"` | Valor da coluna do Power Query que marca a ordem como fora. |
| `_fuso` | `-3` | Fuso de Brasília (UTC−3). |
| `_qtdMeses` / `_qtdSemanas` | `12` / `12` | Tamanho das curvas mensal e semanal. |
| `_visaoInicial` | `"Mês"` | Curva que abre primeiro (`"Mês"`, `"Semana"` ou `"Dia"`). |
| `_maxLinhas` | `60` | Ordens listadas em cada aba (as mais urgentes). |
| `_tema` | `"GRAFITE"` | Paleta (`"GRAFITE"`, `"OCEANO"`, `"AURORA"`). |

## 5. Mapa do modelo

Tudo que a medida lê do modelo está nas VARs marcadas com `<<< MODELO`; o resto é calculado em memória.

| Preciso de | Nome usado | Situação |
|---|---|---|
| Calendário | `dCalendario[Data]` | Funcionou no teste do usuário. |
| Instalações no prazo / total | `'fINSTALACAO + ME_3D'[num_Total]` / `'fINSTALACAO + ME_3D_TOTAL'[num_Total]` | Funcionou no teste. Precisam estar relacionadas com `dCalendario` e `dAT`. |
| AT e cor | `dAT[AREA ]`, `dAT[COR_AREA ]` (com o espaço no final) | Funcionou no teste (17 ATs, 4 cores). |
| Carga do dia | `'ETA DIRECT D-0'` — colunas `[Número da Ordem de Serviço]`, `[PON]`, `[AT]`, `[Data de Venda]`, `[Indicador Instalação 3D]` | Ligadas; `[AT]` precisa ter os mesmos nomes da `dAT[AREA ]`. |
| Feriados | `dFeriados[Data]` | Ligado. |
| Data da carga (opcional) | `BLANK()` | Se informada, avisa quando a carga de hoje ainda não entrou. |

## 6. Regras de cálculo

**Indicador:** `[INSTALACAO_3D NO PRAZO] ÷ [INSTALACAO_3D TOTAL]`. Cor de pontos e células pela distância da meta: na meta · até 10% abaixo · até 20% abaixo · mais de 20% abaixo.

**Mês de referência:** o mês do filtro; sem filtro ou com mês futuro, o mês atual. A curva começa onde a base começa. Semana = segunda a domingo, rotulada `S<n>` como a "Semana do Ano" da `dCalendario`.

**Prazo da carga D-0** (mesma regra da coluna `[Indicador Instalação 3D]` do Power Query, recalculada na hora com a data de hoje):

- O dia da venda não conta. Cada dia seguinte até hoje consome: dia útil **1**, sábado **0,75**, domingo **0,25**, feriado **0,5** (o feriado vale mesmo se cair no fim de semana).
- Consumo **acima de 3** = **fora do indicador**; 3 ou menos = dentro.
- **Vence hoje:** hoje é o último dia dentro. **Vence amanhã:** amanhã é o último dia dentro.
- A coluna do Power Query manda no "fora" quando a ordem tem a data; sem `Data de Venda`, a ordem entra em "No prazo" e o cartão avisa quantas estão "sem data".
- **Projeção "Prazo 3 dias"** = (volume − fora) ÷ volume, considerando só a carga de hoje (não soma o que já foi instalado no mês).

## 7. Compatibilidade com o visual HTML

- Só HTML e CSS (sem JavaScript). Botões com `<details>` + `:has()`.
- O bloco `<style>` fica **dentro** da div principal e o CSS **não pode ter o sinal de menor** (nem em comentário): visuais que filtram o HTML (DOMPurify) descartam o CSS inteiro e o painel aparece como texto cru — foi o problema da primeira colagem.
- `style` só carrega variáveis CSS, dentro de um `<div class='v'>`. Sem aspas duplas no CSS/HTML (quebram a string DAX).
- Reproduzido e corrigido com DOMPurify 3 e sanitize-html; o modo estrito do `compat.js` checa essas regras.

## 8. Pendências e pontos a confirmar

- **Validar no Power BI com dados reais:** compare as "já fora" com a contagem de `FORA DO INDICADOR` da coluna logo após atualizar a base.
- **Base "no prazo" atrasada?** No print do usuário, novembro mostrava 43,4% com dados só até 08/11 e dias a 0%; vale conferir se a tabela "no prazo" está atualizada até a mesma data da total.
- **Status da carga:** a `'ETA DIRECT D-0'` pode trazer atividades concluídas ou canceladas; se for o caso, filtrar na `_pendModelo` (modelo comentado no código) e informar os valores de `[Status]` que contam.
- **Valores da coluna do indicador:** só se viu `DENTRO DO INDICADOR`; `FORA DO INDICADOR` e `CARGA FUTURA` vêm do código do M.
- **Cópia para o sistema (PON):** o clique seleciona o texto, mas não foi testado no visual do Power BI. Alternativa garantida: tabela nativa com `[PON]` (Ctrl+C ou Exportar dados). Se o sistema exigir um formato (vírgulas, uma linha por ordem), criar uma medida que junte os números.
- **Projeção do mês:** hoje a projeção usa só a carga do dia; uma versão "instaladas no mês + carga de hoje" pode ser acrescentada.
- **Ícones do menu** de CHEGADA NO SLOT, ROTEIRIZAÇÃO e TMR são novos: conferir no print.

## 9. Regerar a prévia

```
node tools/dax-preview/build-instalacao.js
```

Lê os `.txt` da pasta, confere a sintaxe, avalia a medida com os dados fictícios de `tools/dax-preview/mocks-instalacao.js`, aplica o modo estrito do visual HTML, testa os botões e o tamanho de referência no Chromium e regrava os prints e o `index.html`. A prévia confere sintaxe e HTML gerado; **não substitui** o teste no Power BI.

## 10. Histórico resumido

- **v1:** painel completo com dados de exemplo e nomes genéricos.
- **v1.1:** ligado às tabelas do arquivo novo (`fINSTALACAO + ME_3D*`, `dCalendario`, `ETA DIRECT D-0`).
- **v1.2:** CSS à prova de filtro de HTML; prazo com pesos (dia útil, sábado, domingo, feriado) igual ao Power Query; `Data de Venda` como início do prazo.
- Depois: colunas `[Indicador Instalação 3D]`, número da ordem e PON; cartões e quadro "Prazo 3 dias" por cor e AT; barra de filtros; menu lateral; item "Detalhamento BSC" nos menus do BSC e da Hierarquia.
