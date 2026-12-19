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
2. **Funcionamento:** ajusta os dias e horários de funcionamento (inclusive após a meia-noite e operação 24 horas), quantas pessoas cada função precisa ao mesmo tempo e, se quiser, faixas de horário com outro número (ex.: 3 garçons das 11:30 às 14:30, 1 porteiro das 19:00 às 07:00).
3. **Funcionários:** cadastra as pessoas uma a uma ou em lote, ou baixa o modelo de planilha, preenche e importa. Por pessoa: nome, função, horas semanais, salário (opcional; em branco, vale o salário mínimo), turno preferido, folga fixa e dias em que não pode trabalhar.
4. **Escala:** recebe a escala de um ciclo completo de semanas com datas, pessoas presentes contra pessoas necessárias, hora extra mensal e seu custo, horas noturnas, alertas de conformidade e, por função, a comparação **hora extra ou contratar?**: quantas contratações são inevitáveis para manter o horário de atendimento, quantas zeram a hora extra e qual opção custa menos por mês (novos salários + hora extra + custo indireto da hora extra, ajustável, para cansaço, faltas por doença e imprevistos; padrão de 20%). Sem salário informado, o cálculo usa o salário mínimo e avisa. Pode ser impressa (todas as semanas, em paisagem) ou baixada como planilha Excel.

## Planilhas Excel

`SpreadsheetService` transforma o formulário e a escala em modelos simples de planilha e lê de volta para o formulário uma planilha preenchida. `lib/xlsx.js` é o único módulo que conhece o formato do arquivo: grava e lê `.xlsx` com ExcelJS, importado dinamicamente para que a biblioteca de 900 kB só seja baixada quando alguém importa ou exporta.

**Modelo / cadastro** (`escala-5x2-modelo.xlsx`, `escala-5x2-cadastro.xlsx`):

| Aba | Conteúdo |
|---|---|
| `Instruções` | como preencher |
| `Funcionários` | uma linha por pessoa: nome, função (lista de `Funções`), horas semanais, salário mensal, turno preferido (lista), folga fixa (lista), uma coluna Sim/Não para cada dia em que não pode trabalhar (lista) |
| `Funções` | função e quantas pessoas ao mesmo tempo |
| `Faixas` | opcional: função, das, às e quantas pessoas naquela parte do dia |
| `Funcionamento` | dia, aberto (Sim/Não), horário de abertura e de fechamento (HH:MM) |
| `Empresa` | ramo, atividade e tipo de escala, para que um cadastro exportado os restaure |

O modelo já traz as funções e os horários do formulário atual. A importação aceita o que as pessoas realmente digitam (`36,5`, `R$ 2.500,00`, `8h`, `08h30`, horários do Excel, `S`/`X`/`Sim`), cria funções que aparecem só em `Funcionários`, limita as horas a 44 e nunca rejeita o arquivo inteiro por causa de uma célula: corrige ou ignora a célula e lista cada alteração por aba e linha. Um arquivo sem a aba `Funcionários`, maior que 5 MB ou que não seja `.xlsx` é recusado com uma mensagem. Importar sobre um cadastro existente pede confirmação e pode ser desfeito.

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
  lib/                datas, horários, números, templates, download, adaptador xlsx, rolagem
  components/ui/      UI genérica: campos, avisos, explicações, tabelas, abas, diálogo, toasts, ícones
  components/layout/  cabeçalho, topo, regras, método, fontes, rodapé
  features/wizard/    stepper, navegação, resumo ao vivo, lista de etapas (steps.js)
  features/steps/     uma pasta por etapa
scripts/validate-db.mjs   validação do banco executada antes de cada build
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
2. **Turnos de origem.** Cada pessoa recebe um turno de origem (abertura, intermediário ou fechamento), em proporção à necessidade semanal de cada turno e à sua preferência. Turnos de origem mantêm as 11 horas entre jornadas e tornam a escala previsível; a pessoa só trabalha em outro turno num dia em que isso tira uma falta (passo 3).
3. **Folgas.** `RestDayPlanner` planeja a função inteira semana a semana: dias fechados, dias indisponíveis e a folga fixa são sempre folga; ninguém trabalha mais que `7 − folgas` dias; a folga de domingo faz rodízio (a cada 3 semanas no comércio, 4 nos demais, 7 antes da emenda); uma pessoa nunca trabalha dois dias seguidos em turnos que deixem menos de 11 horas entre eles, inclusive de domingo para a segunda da semana seguinte. Trocar alguém de turno num dia tem um custo menor que uma falta e maior que qualquer sobra, então só acontece quando cobre um buraco (ex.: um posto de 24 horas na 5x2 fecha com 5 pessoas, e não 6). Uma solução gulosa inicial é melhorada com trocas de uma e de duas pessoas, minimizando a falta por dia e por turno (ao quadrado, para distribuí-la), depois a sobra, e favorecendo folgas juntas.
4. **Alocação.** Em cada dia as pessoas trabalham no seu turno de origem; para cobrir um buraco, podem ser emprestadas a outro turno só se isso mantiver 11 horas antes e depois. Os buracos restantes são cobertos com hora extra do turno vizinho (até 2 horas, também só se for legal); o que sobra é informado como descoberto.
5. **12x36.** Os postos (turno diurno e noturno × pessoas que a demanda pede em cada um) são ocupados por duplas que alternam os dias, na ordem dos dias: com 4 porteiros, A 7h–19h, B 19h–7h, C 7h–19h, D 19h–7h, e de novo A e B. Uma equipe reduzida preenche uma pessoa por turno antes de dobrar qualquer um, e quem sobra reforça os turnos de forma alternada. Com 40 horas, a média semanal acima do limite aparece como hora extra a compensar ou pagar.
6. **Verificação e recomendação.** `ComplianceService` verifica de novo a escala pronta (folgas, limites diário e semanal, teto de hora extra, 11 horas inclusive na virada do ciclo, rodízio de domingos, dias indisponíveis). `StaffingAdvisor` remonta cada função com pessoas extras sem restrições para descobrir quantas contratações são inevitáveis (sem elas, nem a hora extra permitida cobre o horário), quantas eliminam toda a hora extra, a equipe mínima e, para cada tamanho entre os dois, o custo mensal (salários novos pela média da função ou salário mínimo + hora extra + custo indireto).

A suíte de testes monta todas as combinações de atividade × regime × etapa da emenda com equipes próximas do tamanho sugerido e confirma que não há nenhum erro legal.

## O banco de dados (`src/db`)

| Arquivo | Conteúdo |
|---|---|
| `labor-rules.json` | jornada por etapa (44 → 42 → 40 h, folgas, limite diário, divisor), teto e adicional de hora extra, intervalos, rodízio de domingos, período noturno, salário mínimo por ano, custo indireto padrão da hora extra |
| `regimes.json` | tipos de escala: `5x2`, `12x36` (alternado), `revezamento` (turnos de 6 horas) |
| `sectors.json` | setores → atividades com horário padrão, funções com `minStaff` (e `bands` opcionais: `from`, `to`, `staff`), regimes permitidos, rodízio de domingos e limites da atividade (ex.: call centers) |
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

`npm run db:validate` verifica datas, chaves de dia, horários, funções, regimes, avisos, códigos de alerta e referências a fontes, e lista (sem falhar) as tabelas cuja versão mais recente termina nos próximos 60 dias.

## Base legal e ressalvas

As regras vêm da EC 141/2026 e da sua regulamentação (decreto, portarias do Ministério do Trabalho, decisão do STF sobre a transição), da CLT (arts. 59-A, 66, 67, 71, 73), da Lei 10.101/2000 (domingos no comércio), da NR-17 (call centers), da Lei 5.889/1973 (trabalho rural) e da LC 150/2015 (trabalho doméstico). A regulamentação ainda está mudando e há regimes setoriais em tramitação no Congresso: consulte os textos oficiais listados no site antes de confiar em um valor, e a convenção coletiva da categoria, que pode definir regras diferentes. Feriados não fazem parte da escala. O site é uma ferramenta de planejamento, não uma orientação jurídica.

## Publicação

Pull requests e branches diferentes de `main` rodam lint, validação do banco, testes e build (`.github/workflows/ci.yml`). Todo push em `main` gera o build e publica no GitHub Pages (`.github/workflows/deploy.yml`); o build lê a URL base do Pages para que os arquivos funcionem em `/escala-5x2/`. O Pages precisa usar **GitHub Actions** como fonte (Settings → Pages).
