import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const base = 'http://localhost:3100';
const libs = ['sv', 'ss'];
const scenarios = [
  'rsc-handle', 'rsc-encoded', 'rsc-evidence', 'hydrate-state', 'identity-deps',
  'client-render-key', 'server-render-key', 'action-handle', 'action-encoded',
  'action-returns-handle', 'client-evidence',
];
const mode = process.argv[2] ?? 'dev';

function start(args) {
  const child = spawn('npx', ['next', ...args, ...(args[0] === 'build' ? [] : ['-p', '3100'])], { stdio: ['ignore', 'pipe', 'pipe'] });
  const log = [];
  child.stdout.on('data', chunk => log.push(String(chunk)));
  child.stderr.on('data', chunk => log.push(String(chunk)));
  return { child, log };
}

async function waitForServer() {
  for (let index = 0; index < 120; index += 1) {
    try { await fetch(base); return; } catch { await new Promise(resolve => setTimeout(resolve, 500)); }
  }
  throw new Error('server did not start');
}

async function visit(browser, path, action) {
  const page = await browser.newPage();
  const console = [];
  page.on('console', message => { if (['error', 'warning'].includes(message.type())) console.push(message.text().slice(0, 400)); });
  page.on('pageerror', error => console.push(`pageerror: ${error.message.slice(0, 400)}`));
  const response = await page.goto(base + path);
  const status = response?.status();
  let result = null;
  try {
    await page.waitForSelector('#result[data-done]', { timeout: 15000 });
    if (action) result = await action(page);
    else result = JSON.parse(await page.textContent('#result'));
  } catch (error) {
    result = { timeout: String(error).slice(0, 200), body: (await page.textContent('body'))?.slice(0, 400) };
  }
  await page.close();
  return { status, result, console };
}

async function hmr(browser, lib) {
  const file = new URL(`./lib/${lib}.js`, import.meta.url);
  const original = readFileSync(file, 'utf8');
  try {
    return await visit(browser, `/${lib}/hmr`, async page => {
      await page.waitForFunction(() => document.querySelector('#evaluation')?.dataset.evaluation);
      const before = await page.getAttribute('#evaluation', 'data-evaluation');
      writeFileSync(file, `${original}\nexport const edited = ${Date.now()};\n`);
      await page.waitForFunction(previous => (document.querySelector('#evaluation')?.dataset.evaluation || previous) !== previous, before, { timeout: 20000 });
      await page.click('#read');
      await page.waitForTimeout(300);
      return { before, after: await page.getAttribute('#evaluation', 'data-evaluation'), ...JSON.parse(await page.textContent('#result')) };
    });
  } finally {
    writeFileSync(file, original);
  }
}

if (mode === 'prod') {
  const build = start(['build']);
  const code = await new Promise(resolve => build.child.on('exit', resolve));
  if (code !== 0) { console.log(build.log.join('')); process.exit(1); }
}
const server = start(mode === 'prod' ? ['start'] : ['dev']);
await waitForServer();
const browser = await chromium.launch();
const report = { mode };
try {
  for (const lib of libs) {
    report[lib] = {};
    for (const scenario of scenarios) report[lib][scenario] = await visit(browser, `/${lib}/${scenario}`);
    const edge = await fetch(`${base}/${lib}/edge`);
    report[lib].edge = { status: edge.status, body: (await edge.text()).slice(0, 600) };
    if (mode === 'dev') report[lib].hmr = await hmr(browser, lib);
  }
} finally {
  await browser.close();
  server.child.kill();
}
report.serverLog = server.log.join('').split('\n').filter(line => /error|Error|warn/.test(line)).slice(0, 60);
writeFileSync(`report-${mode}.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
