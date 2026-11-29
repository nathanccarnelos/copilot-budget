const vscode = require('vscode');

let item;
let timer;
let ctx;

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Páscoa (algoritmo de Meeus/Jones/Butcher)
function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function holidaySet(year, cfg) {
  const set = new Set();
  if (!cfg.get('excludeHolidays')) return set;
  for (const md of cfg.get('fixedHolidays') || []) set.add(`${year}-${md}`);
  if (cfg.get('includeGoodFriday')) {
    const gf = easter(year);
    gf.setDate(gf.getDate() - 2);
    set.add(ymd(gf));
  }
  for (const d of cfg.get('extraHolidays') || []) set.add(d);
  return set;
}

function businessDays(now, cfg) {
  const year = now.getFullYear(), month = now.getMonth();
  const holidays = holidaySet(year, cfg);
  const last = new Date(year, month + 1, 0).getDate();
  const limit = cfg.get('countToday') ? now.getDate() : now.getDate() - 1;
  let total = 0, elapsed = 0;
  for (let day = 1; day <= last; day++) {
    const d = new Date(year, month, day);
    const wd = d.getDay();
    if (wd === 0 || wd === 6 || holidays.has(ymd(d))) continue;
    total++;
    if (day <= limit) elapsed++;
  }
  return { total, elapsed };
}

const SCOPE_SETS = [
  ['user:email'],
  ['read:user'],
  ['read:user', 'user:email', 'repo', 'workflow'],
  ['repo', 'workflow', 'user:email'],
  ['user:email', 'read:org']
];

async function getGithubSession(interactive) {
  for (const scopes of SCOPE_SETS) {
    try {
      const s = await vscode.authentication.getSession('github', scopes, { silent: true });
      if (s) { log(`sessão encontrada com escopos [${scopes.join(', ')}]`); return s; }
    } catch (e) { log(`erro ao buscar sessão [${scopes}]: ${e.message}`); }
  }
  if (interactive) {
    return vscode.authentication.getSession('github', ['user:email'], { createIfNone: true });
  }
  log('nenhuma sessão GitHub encontrada. Rode "Copilot Budget: Conectar ao GitHub".');
  return undefined;
}

let output;
function log(msg) {
  if (!output) output = vscode.window.createOutputChannel('Copilot Budget');
  output.appendLine(`[${new Date().toLocaleTimeString()}] ${msg}`);
}

async function fetchUsedPercent(interactive = false) {
  try {
    const session = await getGithubSession(interactive);
    if (!session) return undefined;
    const res = await fetch('https://api.github.com/copilot_internal/user', {
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        Accept: 'application/json',
        'User-Agent': 'copilot-budget-vscode'
      }
    });
    if (!res.ok) { log(`API respondeu HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`); return undefined; }
    const data = await res.json();
    const p = data?.quota_snapshots?.premium_interactions;
    if (!p) { log(`resposta sem quota_snapshots.premium_interactions. Chaves: ${Object.keys(data).join(', ')}`); return undefined; }
    if (p.unlimited) { log('cota marcada como ilimitada'); return undefined; }
    log(`uso lido: ${JSON.stringify(p)}`);
    if (typeof p.percent_remaining === 'number') return 100 - p.percent_remaining;
    if (p.entitlement > 0 && typeof p.remaining === 'number') {
      return ((p.entitlement - p.remaining) / p.entitlement) * 100;
    }
  } catch (e) { log(`falha ao ler uso: ${e.message}`); }
  return undefined;
}

function manualKey(now) {
  return `manualUsage:${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
}

async function update(interactive = false) {
  const cfg = vscode.workspace.getConfiguration('copilotBudget');
  const now = new Date();
  const { total, elapsed } = businessDays(now, cfg);
  const rec = total ? (elapsed / total) * 100 : 0;

  let used = cfg.get('fetchUsage') ? await fetchUsedPercent(interactive === true) : undefined;
  let source = 'API';
  if (used === undefined) {
    used = ctx.globalState.get(manualKey(now));
    source = 'manual';
  }

  let text = `$(dashboard) Rec: ${rec.toFixed(0)}%`;
  item.backgroundColor = undefined;
  if (typeof used === 'number') {
    text += ` · Uso: ${used.toFixed(0)}%`;
    if (used > rec + 10) item.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
    else if (used > rec) item.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
  }
  item.text = text;

  const md = new vscode.MarkdownString();
  md.appendMarkdown(`**Month usage recommendation: ${rec.toFixed(1)}%**\n\n`);
  md.appendMarkdown(`Dias úteis: ${elapsed} de ${total}\n\n`);
  md.appendMarkdown(`Cota por dia útil: ${total ? (100 / total).toFixed(1) : 0}%\n\n`);
  if (typeof used === 'number') {
    const diff = rec - used;
    md.appendMarkdown(`Uso atual (${source}): ${used.toFixed(1)}%\n\n`);
    md.appendMarkdown(diff >= 0 ? `Folga: ${diff.toFixed(1)} p.p.` : `Acima do ritmo: ${(-diff).toFixed(1)} p.p.`);
    const remainingDays = total - elapsed;
    if (remainingDays > 0) {
      md.appendMarkdown(`\n\nDisponível por dia útil restante: ${((100 - used) / remainingDays).toFixed(1)}%`);
    }
  } else {
    md.appendMarkdown(`_Uso real indisponível. Clique para informar manualmente._`);
  }
  item.tooltip = md;
  item.show();
}

async function setUsage() {
  const v = await vscode.window.showInputBox({
    prompt: 'Uso atual dos créditos do Copilot (%)',
    validateInput: (s) => (isNaN(parseFloat(s)) ? 'Digite um número' : undefined)
  });
  if (v === undefined) return;
  await ctx.globalState.update(manualKey(new Date()), parseFloat(v));
  update();
}

function schedule() {
  if (timer) clearInterval(timer);
  const min = vscode.workspace.getConfiguration('copilotBudget').get('refreshMinutes') || 15;
  timer = setInterval(update, min * 60 * 1000);
}

function activate(context) {
  ctx = context;
  item = vscode.window.createStatusBarItem('copilotBudget', vscode.StatusBarAlignment.Right, 100);
  item.name = 'Copilot Budget';
  item.command = 'copilotBudget.setUsage';
  context.subscriptions.push(
    item,
    vscode.commands.registerCommand('copilotBudget.refresh', () => update()),
    vscode.commands.registerCommand('copilotBudget.connect', () => update(true)),
    vscode.commands.registerCommand('copilotBudget.showLog', () => { log('abrindo log'); output.show(); }),
    vscode.authentication.onDidChangeSessions((e) => { if (e.provider.id === 'github') update(); }),
    vscode.commands.registerCommand('copilotBudget.setUsage', setUsage),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('copilotBudget')) { schedule(); update(); }
    }),
    { dispose: () => timer && clearInterval(timer) }
  );
  schedule();
  update();
}

function deactivate() {}

module.exports = { activate, deactivate };
