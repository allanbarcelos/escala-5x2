# Escala 5x2 — montador de escala para o fim da jornada 6x1

**Português** | [English](README.en.md)

Aplicação React de página única (Vite + Tailwind CSS) que ajuda o empresário brasileiro a organizar a escala da equipe de acordo com a Emenda Constitucional 141/2026, que acabou com a jornada 6x1: até 42 horas e duas folgas semanais a partir de 16/12/2026, e 40 horas a partir de 16/12/2027. O empresário escolhe o ramo e a atividade, define o horário de funcionamento e quantas pessoas cada função precisa ao mesmo tempo, cadastra os funcionários (na tela ou em planilha Excel) e recebe uma escala dentro da lei com o mínimo possível de hora extra, além de quantas contratações eliminariam o restante.

**Site:** https://allanbarcelos.github.io/escala-5x2/

## Privacidade

Os dados dos funcionários nunca saem do navegador:

- o formulário fica guardado apenas no `localStorage` do navegador, na chave `escala-5x2:v1`;
- não há servidor, banco de dados, login, cookie nem analytics;
- as planilhas são criadas e lidas no próprio navegador (ExcelJS, carregado só quando usado); nada é enviado;
- "Apagar todos os dados" remove a chave.

O site informa isso no topo da página, no início da etapa de funcionários, no resumo ao vivo e no painel de planilhas.

## Como rodar

```
npm install
npm run dev          # http://localhost:5173
npm test             # testes do motor, das regras legais, das planilhas e de renderização
npm run test:coverage  # o mesmo, com cobertura (pasta coverage/)
npm run lint         # oxlint
npm run db:validate  # valida o banco de dados JSON
npm run build        # valida o banco, roda os testes e gera dist/
```

Node 22 (`.nvmrc`). Atrás de proxy corporativo, defina `NODE_OPTIONS=--use-system-ca` antes do `npm install`.

Para ver as regras em vigor em outra data, use `?data=AAAA-MM-DD`:

- `?data=2026-12-10`: antes da emenda (44 horas, uma folga semanal, 6x1 permitida);
- `?data=2027-03-01`: primeira etapa (42 horas, duas folgas, até 8h24 por dia);
- `?data=2027-12-16`: segunda etapa (40 horas, 8 horas por dia).

Sem o parâmetro, o site usa a data de hoje no Brasil (America/Sao_Paulo). Uma data que o banco não cobre volta para hoje.

## O que o usuário faz

1. **Ramo:** escolhe um de 10 setores e 33 atividades (comércio, alimentação, saúde, indústria, serviços, segurança e limpeza, hotelaria, transporte, agropecuária, empregador doméstico). A atividade traz o horário de funcionamento típico, as funções e o quadro mínimo, a regra de domingos e os tipos de escala permitidos (5x2, 12x36, turnos de revezamento de 6 horas).
2. **Funcionamento:** ajusta os dias e horários de funcionamento (inclusive após a meia-noite e operação 24 horas), quantas pessoas cada função precisa ao mesmo tempo e, se quiser, faixas de horário com outro número (ex.: 3 garçons das 11:30 às 14:30, 1 porteiro das 19:00 às 07:00). Também diz se abre nos feriados (os nacionais dos próximos 12 meses aparecem na tela; dá para incluir os locais), a data de início da escala e se há acordo ou convenção coletiva sobre a jornada. Horários vazios, faixas sem duração e funções sem nome ou repetidas bloqueiam o avanço com a mensagem no próprio campo.
3. **Funcionários:** cadastra as pessoas uma a uma ou em lote, ou baixa o modelo de planilha, preenche e importa. Por pessoa: nome, função, horas semanais, salário (opcional; em branco, vale o salário mínimo), turno preferido, folga fixa, dias em que não pode trabalhar, sexo (mulheres têm folga em domingo alternado), menor de 18 anos (sem trabalho noturno nem hora extra) e ausente (férias ou afastamento: fica fora da escala).
4. **Escala:** recebe a escala de um ciclo completo de semanas com datas, intervalos escalonados, pessoas presentes contra pessoas necessárias, hora extra mensal, horas noturnas, alertas de conformidade e o custo além dos salários (hora extra com reflexo no DSR, adicional noturno, feriados em dobro, intervalo indenizado da 12x36). Por função, a comparação **hora extra ou contratar?** mostra quantas contratações são inevitáveis para manter o horário, quantas zeram a hora extra evitável e qual opção custa menos por mês para a empresa, com encargos, benefícios, custo de admissão e custo indireto da hora extra ajustáveis (padrões: 70%, R$ 0, R$ 0 e 20%) e a fórmula à vista. Sem salário informado, o cálculo usa o salário mínimo e avisa (o de 2027 aparece como anunciado, ainda sem decreto).
5. **Ajustes e ferramentas:** dá para trocar trabalho por folga (ou o contrário) clicando na grade, com a conferência legal refeita na hora; ver o calendário do mês com os feriados; gerar a escala individual de cada pessoa (texto para WhatsApp, agenda `.ics`, impressão); salvar cenários, compará-los lado a lado e fazer backup completo em JSON. A escala pode ser impressa (todas as semanas, em paisagem) ou baixada como planilha Excel.

## Planilhas Excel

`SpreadsheetService` transforma o formulário e a escala em modelos simples de planilha e lê de volta para o formulário uma planilha preenchida. `lib/xlsx.js` é o único módulo que conhece o formato do arquivo: grava e lê `.xlsx` com ExcelJS, importado dinamicamente para que a biblioteca de 900 kB só seja baixada quando alguém importa ou exporta.

**Modelo / cadastro** (`escala-5x2-modelo.xlsx`, `escala-5x2-cadastro.xlsx`):

| Aba | Conteúdo |
|---|---|
| `Instruções` | como preencher |
| `Funcionários` | uma linha por pessoa: nome, função (lista de `Funções`), horas semanais, salário mensal, turno preferido (lista), folga fixa (lista), uma coluna Sim/Não para cada dia em que não pode trabalhar (lista), sexo, menor de 18 e ausente |
| `Funções` | função e quantas pessoas ao mesmo tempo |
| `Faixas` | opcional: função, das, às e quantas pessoas naquela parte do dia |
| `Funcionamento` | dia, aberto (Sim/Não), horário de abertura e de fechamento (HH:MM) |
| `Feriados` | opcional: feriados locais (data e nome) |
| `Empresa` | ramo, atividade, tipo de escala, acordo coletivo, abertura nos feriados e início da escala, para que um cadastro exportado os restaure |

O modelo já traz as funções e os horários do formulário atual. As colunas são lidas pelo cabeçalho, não pela posição (dá para reordenar ou incluir colunas, como matrícula; cabeçalhos desconhecidos geram aviso). A importação aceita o que as pessoas realmente digitam (`36,5`, `R$ 2.500,00`, `2.500` digitado como texto, `8h`, `08h30`, horários do Excel, `S`/`X`/`Sim`), cria funções que aparecem só em `Funcionários` (com ids novos, sem colidir em uma segunda importação), limita as horas ao teto legal em vigor e nunca rejeita o arquivo inteiro por causa de uma célula: corrige ou ignora a célula e lista cada alteração por aba e linha (também nomes repetidos, folga fixa em dia indisponível, valores ajustados e linhas além de 500). Um arquivo sem a aba `Funcionários`, maior que 5 MB ou que não seja `.xlsx` é recusado com uma mensagem. Importar sobre um cadastro existente pede confirmação e pode ser desfeito.

**Escala** (`escala-5x2.xlsx`): `Escala` (todas as semanas do ciclo, uma linha por pessoa, células coloridas), `Cobertura` (presentes/necessários por função e dia, com as faltas) e `Resumo` (dias e horas por semana, hora extra mensal, horas noturnas e custo por pessoa).

Nomes das abas, cabeçalhos das colunas, rótulos e instruções ficam em `form-text.json` → `spreadsheet`.

## Arquitetura

```
src/
  db/                 banco de dados JSON: regras trabalhistas, regimes, setores/atividades, fontes e textos
  repositories/       leem o banco e resolvem a versão em vigor na data de referência
  services/           motor da escala e regras de negócio (uma responsabilidade cada) + container.js
  context/            serviços (ServicesProvider) e feedback (diálogo de confirmação, toasts)
  hooks/              useServices, useFeedback, usePersistentState, useAnimatedNumber, useFormText
  lib/                datas, horários, demanda, feriados, números, templates, download, xlsx, ics, backup
  components/ui/      UI genérica: campos, avisos, explicações, tabelas, abas, diálogo, toasts, ícones
  components/layout/  cabeçalho, topo, regras, método, fontes, rodapé
  features/wizard/    stepper, navegação, resumo ao vivo, lista de etapas (steps.js)
  features/steps/     uma pasta por etapa
  features/scenarios/ cenários salvos, comparação, backup e as abas de ferramentas do resultado
scripts/validate-db.mjs   validação do banco executada antes de cada build (exporta validateDb, testada)
scripts/check-links.mjs   verificação semanal dos links das fontes (não bloqueia a publicação)
```

- **Responsabilidade única:** `LimitsService` (limites semanais/diários, intervalos, teto de hora extra para uma data, regime e atividade), `SectorService` (padrões da atividade, regimes permitidos, rodízio de domingos, observações), `RestDayPlanner` (em quais dias cada pessoa trabalha), `ShiftPlacementService` (turnos do dia, empréstimo entre turnos, hora extra), `AlternatingPlanner` (12x36), `ScheduleBuilder` (o ciclo inteiro), `OvertimeService` (horas mensais e custo), `ComplianceService` (verificação legal independente do resultado), `StaffingAdvisor` (contratações inevitáveis, contratações para zerar a hora extra e a opção mais barata entre elas), `SpreadsheetService` (modelos de planilha e importação), `FormDefaultsService` / `FormStateService` (formulário inicial, restauração dos dados guardados) e `ScheduleCalculator`, que apenas os orquestra.
- **Aberto/fechado:** novos setores, atividades, regimes, etapas de regra e textos são adicionados ao banco, não ao código.
- **Liskov:** todo repositório estende `VersionedRepository` e resolve versões da mesma forma.
- **Segregação de interfaces:** os componentes recebem só os dados que usam.
- **Inversão de dependência:** os serviços recebem os repositórios no construtor; a UI recebe os serviços pelo `ServicesProvider`. `repositories/database.js` é o único módulo que sabe que os dados vêm de arquivos JSON, e `lib/xlsx.js` o único que conhece o Excel.

### Interface

- **Tailwind CSS 4** (`@tailwindcss/vite`). As cores são tokens semânticos (`bg-surface`, `text-muted`, `border-line`, `bg-brand`…) definidos como variáveis CSS em `src/index.css`, com uma paleta escura que segue a configuração do sistema. Algumas classes de componente (`card`, `btn`, `input`, `panel`, `badge`) ficam em `@layer components`.
- **Font Awesome** (ícones sólidos gratuitos, importados um a um em `components/ui/icons.js`). Sem emoji. Os ícones são decorativos (`aria-hidden`), a menos que apareçam sozinhos; nesse caso `Icon` recebe um `label`.

### Acessibilidade

Meta: WCAG 2.1 AA.

- Contraste de texto de no mínimo 4.5:1 nos modos claro e escuro; links no texto são sublinhados; o status nunca depende só da cor (as células dizem "Folga", "Fechado", "+2h hora extra", "falta 3h36").
- Controles nativos em todo lugar: cartões de rádio, checkboxes, selects, `<dialog>` para confirmações (foco preso e devolvido, Esc fecha, o botão seguro recebe o foco em ações destrutivas).
- As abas de semana seguem o padrão de abas WAI-ARIA (setas, Home, End); os cartões de funcionário são botões de expansão com `aria-expanded`.
- Todo campo tem rótulo; dicas e erros são ligados com `aria-describedby` e `aria-invalid`; mensagens bloqueantes usam `role="alert"`; resultados, toasts e relatórios de importação são anunciados por regiões live.
- Link para pular ao conteúdo, anel de foco visível; o foco vai para o título da etapa quando a etapa muda e para a seção após um link interno.
- `prefers-reduced-motion` desliga as animações e a rolagem suave; alvos de toque têm no mínimo 40 px.
- Folha de estilo de impressão: paisagem, todas as semanas do ciclo, sem navegação.

A verificação de ponta a ponta usada no desenvolvimento roda o axe-core (WCAG 2 A/AA e boas práticas) em todas as etapas, nos modos claro e escuro, sem nenhuma violação.

## Como a escala é montada

1. **Turnos e demanda.** Para cada função e dia, o horário de funcionamento é dividido no menor número de turnos de uma jornada completa (trabalho + intervalo) que o cobrem. A demanda é o mínimo da função o dia todo, ou o número da faixa de horário onde houver uma (`lib/demand.js`). A i-ésima pessoa necessária em um momento é uma "camada" que recebe o menor número de turnos que cobre as horas em que a demanda passa de i: sem faixas, cada camada ocupa todos os turnos (`minStaff × turnos`); uma faixa de almoço acrescenta só o turno que cobre o almoço.
2. **Turnos de origem.** Cada pessoa recebe um turno de origem (abertura, intermediário ou fechamento), em proporção à necessidade semanal de cada turno e à sua preferência; menores de 18 anos (e quem não pode fazer hora extra) vão para os turnos sem horário noturno.
3. **Folgas.** `RestDayPlanner` planeja a função inteira semana a semana com regras que nunca quebra: dias fechados, dias indisponíveis e a folga fixa são folga; ninguém trabalha mais que `7 − folgas` dias na semana nem mais de 6 dias seguidos, inclusive entre semanas (OJ 410 do TST); a folga de domingo faz rodízio (a cada 3 semanas no comércio, 4 nos demais, 7 antes da portaria; para mulheres, domingo alternado, CLT art. 386, o que pode dobrar o ciclo); entre duas jornadas há 11 horas, mais 24 horas por dia de repouso no meio (repouso semanal de 35 h, Súmula 110 do TST), calculado com o horário de cada turno em cada dia. Trocar alguém de turno num dia só acontece quando cobre um buraco. Uma solução gulosa inicial é melhorada com trocas de uma e de duas pessoas, e depois cada virada de semana (inclusive a do fim do ciclo para o começo) é replanejada em conjunto quando uma das duas semanas tem falta. Sábados e domingos trabalhados são distribuídos entre as pessoas.
4. **Alocação.** Em cada dia, quem tem a jornada mais longa ocupa as camadas do turno (um contrato parcial não deixa buraco que um colega de tempo integral cobriria). Para cobrir um buraco, alguém pode ser emprestado a outro turno se mantiver o descanso antes e depois. O que falta é coberto com hora extra do turno vizinho: até 2 horas por dia contando a hora noturna reduzida, até 10 horas de trabalho no dia, dentro do saldo semanal da pessoa (nenhuma para menores e contratos parciais de 26 a 30 h; até 6 h para parciais de até 26 h, CLT art. 58-A) e com o intervalo recalculado para a jornada maior (art. 71). Os intervalos são escalonados entre quem está no mesmo turno, e o resultado informa quanto da cobertura mínima falta durante eles.
5. **Noturno.** O período noturno é 22h–5h (rural: 21h–5h na lavoura e 20h–4h na pecuária, 25%, sem hora reduzida). Cada 52min30s noturnos vale 1 hora: os minutos a mais entram como hora extra "estrutural", que contratar não elimina. Quem cumpre toda a noite e continua depois das 5h segue com adicional (Súmula 60, II).
6. **12x36.** Os plantões têm horários fixos a partir da janela mais longa (dois de 12 h; numa janela entre 12 e 24 h eles se sobrepõem, com um aviso). Cada posto é uma "linha" de plantões vividos em ordem, e as pessoas se revezam nela: com 4 porteiros, A 7h–19h, B 19h–7h, C 7h–19h, D 19h–7h; com 5, cada um trabalha um plantão a cada 5 e a média cai para 33,6 h, o que resolve a etapa de 40 h sem hora extra. Sempre há 36 horas de descanso. Com acordo coletivo, o que passa de 40 h na média é compensado; sem ele, é pago. Feriados e prorrogação noturna já estão cobertos pela remuneração (art. 59-A, parágrafo único), e o intervalo é tratado como indenizado.
7. **Ajustes manuais e ausências.** Quem está ausente fica fora do planejamento. Os ajustes feitos na grade são aplicados por último e a cobertura daquele dia é medida de novo.
8. **Verificação e recomendação.** `ComplianceService` verifica de novo a escala pronta, sem confiar no planejador: folgas (ou a média no ciclo, com acordo), limites diário e semanal, teto de hora extra e de 10 h, intervalo, 11 horas e repouso semanal de 35 h, dias seguidos, rodízio de domingos (alternado para mulheres), menores, hora extra em tempo parcial, 36 h na 12x36 e feriados trabalhados. `StaffingAdvisor` remonta cada função com pessoas extras para descobrir quantas contratações são inevitáveis (busca binária), quantas eliminam a hora extra evitável (parando quando mais gente deixa de ajudar), a equipe mínima e o custo mensal de cada tamanho para a empresa: novas contratações (salário em tempo integral pela média por hora da função, nunca abaixo do mínimo, mais encargos, benefícios e admissão ÷ 12) + hora extra, DSR, adicional noturno, feriados e intervalo indenizado, com encargos + custo indireto.

Custos: a hora vale o salário dividido pelo divisor do contrato (horas semanais × 5, no máximo o legal: 220, 210 ou 200), nunca menos que o salário mínimo por hora. O reflexo no DSR é a razão entre domingos e feriados e os demais dias dos próximos 12 meses (Súmula 172). Feriados trabalhados, quando a empresa abre, saem em dobro (Súmula 146); no comércio isso exige convenção coletiva (Lei 10.101/2000, art. 6º-A).

A suíte de testes monta todas as combinações de atividade × regime × etapa da emenda com equipes próximas do tamanho sugerido e confirma que não há nenhum erro legal, e cada regra tem um teste em que uma escala escrita à mão a quebra e o alerta aparece.

## O banco de dados (`src/db`)

| Arquivo | Conteúdo |
|---|---|
| `labor-rules.json` | jornada por etapa (44 → 42 → 40 h, folgas, limite diário, divisor), teto e adicional de hora extra e o dia de 10 h, intervalos, repouso semanal e dias seguidos, rodízio de domingos (e o das mulheres), período noturno, tempo parcial, menores, reflexo no DSR, custos de contratação padrão, intervalo indenizado da 12x36, salário mínimo por ano, custo indireto padrão da hora extra. `provisional: true` marca valores ainda não definitivos (as 8h24 da cautelar do STF, o mínimo de 2027), mostrados com ressalva |
| `regimes.json` | tipos de escala: `5x2`, `12x36` (alternado), `revezamento` (turnos de 6 horas) |
| `sectors.json` | setores → atividades com horário padrão, funções com `minStaff` (e `bands` opcionais: `from`, `to`, `staff`), regimes permitidos, rodízio de domingos, limites da atividade (ex.: call centers) e período noturno próprio (`nightWork`, ex.: rural) |
| `sources.json` | fontes legais e como são agrupadas na página |
| `content.json` | avisos, explicações, cartões do método, textos dos alertas de conformidade, rótulos, rodapé |
| `form-text.json` | títulos e introduções das etapas, nomes dos dias, preferências de turno, abas, colunas e instruções da planilha |
| `meta.json` | nome do site, data da última revisão, repositório, desenvolvedor, site irmão |

Os horários usam chaves de dia (`mon-fri`, `sat`, `sun`, `mon-sun`…) e `["HH:MM", "HH:MM"]`; um horário de fechamento igual ou anterior ao de abertura significa após a meia-noite, e o mesmo horário significa 24 horas, com a troca de turno nesse horário.

### Versionamento

Qualquer item pode ter `validFrom` / `validTo` (AAAA-MM-DD, inclusive). O site usa o que está em vigor na data de referência (hoje, ou `?data=`):

- **Tabelas de valor único** (ex.: `workweek`): a versão ativa com o `validFrom` mais recente. Se nada estiver ativo, usa a versão passada mais recente para que o site nunca quebre.
- **Coleções** (setores, explicações, fontes): todos os itens ativos; quando vários têm o mesmo `id`, vale o mais recente.

### Atualizações comuns

- **Nova etapa de regra:** adicione uma versão a `workweek` em `labor-rules.json` com o seu `validFrom`; o site mostra a mudança futura no resultado com antecedência.
- **Nova atividade:** adicione-a a um setor em `sectors.json` com `hours`, `roles`, `regimes` e, opcionalmente, `limits`, `callouts`, `sources`.
- **Novo texto ou explicação de regra:** adicione um aviso ou explicação em `content.json`. O texto aceita `**negrito**`, `[rótulo](source:id)` e `{{variável}}`.
- **Nova fonte:** adicione-a em `sources.json` e a um grupo.

`npm run db:validate` verifica datas reais, continuidade das versões (sem lacuna nem sobreposição), chaves de dia, horários, funções, faixas, limites e período noturno das atividades, regimes, avisos, códigos de alerta (de `services/issueCodes.js`), fontes e grupos, e lista (sem falhar) as versões provisórias e as tabelas cuja versão mais recente termina nos próximos 60 dias.

## Base legal e ressalvas

As regras vêm da EC 141/2026 e da sua regulamentação (decreto, portarias do Ministério do Trabalho, decisão do STF sobre a transição), da CLT (arts. 58-A, 59, 59-A, 66, 67, 71, 73, 386, 404, 413), da Lei 605/1949 (repouso e feriados), das Súmulas 60, 110, 146 e 172 e das OJs 396 e 410 do TST, da Lei 10.101/2000 (domingos e feriados no comércio), da NR-17 (call centers), da Lei 5.889/1973 (trabalho rural) e da LC 150/2015 (trabalho doméstico). A regulamentação ainda está mudando e há regimes setoriais em tramitação no Congresso: consulte os textos oficiais listados no site antes de confiar em um valor, e a convenção coletiva da categoria, que pode definir regras diferentes. As 8h24 por dia vêm de uma cautelar do STF ainda sem referendo do plenário. O site é uma ferramenta de planejamento, não uma orientação jurídica.

## Publicação

Pull requests e pushes em `main` rodam lint, validação do banco, testes e build (`.github/workflows/ci.yml`, cancelando execuções antigas da mesma branch). Toda segunda-feira, `links.yml` confere os links das fontes. Todo push em `main` gera o build e publica no GitHub Pages (`.github/workflows/deploy.yml`); o build lê a URL base do Pages para que os arquivos funcionem em `/escala-5x2/`. O Pages precisa usar **GitHub Actions** como fonte (Settings → Pages).
