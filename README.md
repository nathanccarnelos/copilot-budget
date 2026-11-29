# Copilot Budget

Extensão do VS Code que mostra na status bar quanto da cota mensal de **premium requests do GitHub Copilot** você "deveria" ter usado até hoje, com base nos dias úteis do mês — e compara com o seu uso real.

```
$(dashboard) Rec: 45% · Uso: 52%
```

- **Rec** — recomendação: percentual da cota liberado até hoje se o uso fosse distribuído igualmente pelos dias úteis do mês.
- **Uso** — quanto da cota você já consumiu (lido da API do GitHub ou informado manualmente).

## Como funciona

1. Conta os dias úteis do mês atual (segunda a sexta), descontando feriados.
2. Calcula `Rec = dias úteis decorridos / dias úteis do mês × 100`.
   Exemplo: mês com 20 dias úteis, 9 já passados → `Rec: 45%`.
3. Busca o uso real dos premium requests usando a sessão do GitHub já logada no VS Code. Se não conseguir, usa o valor informado manualmente para o mês.
4. Colore o item da status bar:
   - sem cor — uso dentro do ritmo (`Uso ≤ Rec`)
   - amarelo — acima do ritmo (`Uso > Rec`)
   - vermelho — bem acima do ritmo (`Uso > Rec + 10 p.p.`)

Passando o mouse sobre o item, o tooltip mostra:

- dias úteis decorridos / total
- cota por dia útil
- uso atual e a origem (API ou manual)
- folga ou quanto está acima do ritmo, em pontos percentuais
- quanto ainda dá para usar por dia útil restante

Atualiza ao abrir o VS Code, a cada `refreshMinutes` minutos, ao mudar as configurações e ao trocar a sessão do GitHub.

## Feriados

Por padrão são descontados os feriados nacionais do Brasil:

| Data  | Feriado                 |
|-------|-------------------------|
| 01-01 | Confraternização        |
| 04-21 | Tiradentes              |
| 05-01 | Dia do Trabalho         |
| 09-07 | Independência           |
| 10-12 | Nossa Senhora Aparecida |
| 11-02 | Finados                 |
| 11-15 | Proclamação da República|
| 11-20 | Consciência Negra       |
| 12-25 | Natal                   |

Mais a **Sexta-feira Santa**, calculada a partir da data da Páscoa. Feriados municipais, folgas e recessos podem ser adicionados em `copilotBudget.extraHolidays`.

## Comandos

| Comando | O que faz |
|---|---|
| `Copilot Budget: Atualizar` | Recalcula e busca o uso de novo. |
| `Copilot Budget: Informar uso atual (%) manualmente` | Salva o uso do mês à mão (também abre ao clicar no item da status bar). |
| `Copilot Budget: Conectar ao GitHub` | Pede login no GitHub caso nenhuma sessão seja encontrada. |
| `Copilot Budget: Mostrar log` | Abre o canal de output com o log de diagnóstico. |

## Configurações

| Chave | Padrão | Descrição |
|---|---|---|
| `copilotBudget.excludeHolidays` | `true` | Desconta feriados dos dias úteis. |
| `copilotBudget.fixedHolidays` | feriados nacionais | Feriados fixos no formato `MM-DD`. |
| `copilotBudget.includeGoodFriday` | `true` | Considera a Sexta-feira Santa como feriado. |
| `copilotBudget.extraHolidays` | `[]` | Feriados extras no formato `YYYY-MM-DD`. |
| `copilotBudget.countToday` | `true` | Inclui o dia de hoje na cota liberada até agora. |
| `copilotBudget.fetchUsage` | `true` | Tenta ler o uso real pela API do GitHub. |
| `copilotBudget.refreshMinutes` | `15` | Intervalo de atualização, em minutos. |

Exemplo no `settings.json`:

```json
{
  "copilotBudget.extraHolidays": ["2026-01-25", "2026-12-24", "2026-12-31"],
  "copilotBudget.countToday": false
}
```

## Uso real via API

A leitura do uso chama `https://api.github.com/copilot_internal/user` com o token da sessão do GitHub que o VS Code já tem e lê `quota_snapshots.premium_interactions`. O token não é salvo nem enviado para nenhum outro lugar.

Esse endpoint é **interno e não documentado** pelo GitHub — pode mudar ou parar de funcionar. Nesse caso, desative `copilotBudget.fetchUsage` ou simplesmente informe o uso manualmente (o valor fica salvo por mês). Para diagnosticar, use `Copilot Budget: Mostrar log`.

Se a sua cota for ilimitada, só a recomendação é exibida.

## Instalação

Gere o pacote e instale:

```bash
npx @vscode/vsce package
code --install-extension copilot-budget-0.1.1.vsix
```

Requer VS Code 1.85 ou superior.

## Licença

MIT
