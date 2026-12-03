/**
 * The paper and the message that go with a registration code.
 *
 * A code is useless until it reaches a person who can act on it, and these people are handed it
 * on paper, over WhatsApp, or read out on the phone. So the same facts leave the console three
 * ways: a printable letter with a QR that opens the registration page with the code already
 * filled in, a short message that pastes into WhatsApp, and the bare code. They are built from
 * one row, so they cannot disagree.
 */
import { qrMatrix, qrSvgPath } from './qr';
import type { RegistrationCodeRow } from '../api/emergency';

/** Where the public site lives. Overridable at build time for a staging console. */
const SITE: string = ((import.meta.env.VITE_PUBLIC_SITE as string | undefined) || 'https://vacancysl.cloud').replace(/\/$/, '');

export const registerLink = (code: string) => `${SITE}/emergency/register?code=${encodeURIComponent(code)}`;

const GRANT: Record<number, string> = { 1: 'Dispatcher — works the desk of the office they register', 2: 'Supervisor — runs the service\'s desk and every office under it' };

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : null);

const officesWords = (row: RegistrationCodeRow) => {
  const total = row.maxUses === 0 ? 'any number of offices' : row.maxUses === 1 ? 'one office' : `${row.maxUses} offices in all`;
  return row.maxOfficesPerPerson > 0 ? `${row.maxOfficesPerPerson} per person, ${total}` : total;
};

/** What to paste into a message. */
export function shareText(row: RegistrationCodeRow): string {
  const lines = [
    `Emergency Directory — registration code for ${row.institutionName ?? row.sectorName}`,
    '',
    `Code: ${row.code}`,
    `Where it works: ${row.areaWords}`,
    `Offices: ${officesWords(row)}`,
    row.expiresAt ? `Valid until: ${day(row.expiresAt)}` : null,
    '',
    `Register here: ${registerLink(row.code)}`,
    '',
    'Sign in first, then describe your service and each office, and pin it on the map. An administrator verifies every office before the public sees it. Keep this code private.',
  ];
  return lines.filter(l => l !== null).join('\n');
}

const esc = (value: string) => value.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string));

function qrSvg(value: string): string {
  try {
    const drawn = qrSvgPath(qrMatrix(value));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${drawn.extent} ${drawn.extent}" width="150" height="150" shape-rendering="crispEdges"><rect width="${drawn.extent}" height="${drawn.extent}" fill="#fff"/><path d="${drawn.path}" fill="#0f172a"/></svg>`;
  } catch {
    return '';
  }
}

function page(row: RegistrationCodeRow): string {
  const link = registerLink(row.code);
  const facts: [string, string][] = [
    ['Category', row.sectorName],
    ['For', row.institutionName ?? 'Your own service — you will be asked to describe it'],
    ...(row.issuedTo ? [['Issued to', row.issuedTo] as [string, string]] : []),
    ['Where it works', row.areaWords],
    ['You become a', GRANT[row.grant] ?? GRANT[1]],
    ['Offices you may register', officesWords(row)],
    ['Valid until', day(row.expiresAt) ?? 'Until it is withdrawn'],
  ];
  return `<section>
  <div class="kicker">Emergency Directory · Registration letter</div>
  <h1>Your registration code</h1>
  <div class="code">${esc(row.code)}</div>
  <table>${facts.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>
  <div class="how">
    <div class="steps">
      <h2>How to register</h2>
      <ol>
        <li>Open the link, or scan the square, on a phone or computer.</li>
        <li>Sign in. Whoever registers an office becomes its desk.</li>
        <li>Check the code. The form is limited to the area above.</li>
        <li>${row.institutionName ? 'Name each office and give its numbers.' : 'Describe your service, then each office and its numbers.'}</li>
        <li>Pin each office on the map and say what it handles.</li>
        <li>Wait for an administrator to verify it. You will see the answer, and any note, on the same page.</li>
      </ol>
    </div>
    <div class="qr">${qrSvg(link)}<div class="url">${esc(link)}</div></div>
  </div>
  <p class="foot">Keep this code private. Anyone who has it can register offices under it until it is used up, expires or is withdrawn. If it reaches the wrong person, tell the administrator and a new one will be issued.${row.label ? ` · ${esc(row.label)}` : ''}</p>
</section>`;
}

/** Opens a print view with one letter per code. Returns false when the browser blocked the window. */
export function openLetters(rows: RegistrationCodeRow[]): boolean {
  const win = window.open('', '_blank');
  if (!win) return false;
  win.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Registration letters</title><style>
    *{box-sizing:border-box} body{margin:0;font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#0f172a;background:#fff}
    section{width:190mm;min-height:270mm;margin:0 auto;padding:16mm 8mm;page-break-after:always}
    .kicker{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#475569;font-weight:700}
    h1{font-size:26px;margin:6px 0 14px;letter-spacing:-.01em} h2{font-size:14px;margin:0 0 6px}
    .code{font:800 38px/1.1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em;padding:16px 18px;border:2px solid #0f172a;border-radius:10px;text-align:center;margin-bottom:16px}
    table{border-collapse:collapse;width:100%;margin-bottom:16px} th{width:34%;text-align:left;vertical-align:top;padding:7px 10px 7px 0;color:#475569;font-weight:600;border-bottom:1px solid #e2e8f0} td{padding:7px 0;border-bottom:1px solid #e2e8f0}
    .how{display:flex;gap:20px;align-items:flex-start} .steps{flex:1} ol{margin:0;padding-left:20px} li{margin-bottom:5px}
    .qr{text-align:center;width:160px} .url{font-size:9.5px;color:#475569;word-break:break-all;margin-top:6px}
    .foot{margin-top:20px;font-size:12px;color:#475569;border-top:1px solid #e2e8f0;padding-top:10px}
    @media print{@page{size:A4;margin:0} section{padding:14mm 10mm}}
  </style></head><body>${rows.map(page).join('')}<script>window.addEventListener('load',function(){setTimeout(function(){window.print()},250)})</script></body></html>`);
  win.document.close();
  return true;
}
