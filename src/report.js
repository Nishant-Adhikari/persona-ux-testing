import fs from 'node:fs/promises';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function findingsHtml(markdown) {
  const lines = markdown.split('\n');
  const table = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim().startsWith('|') && lines[i + 1]?.trim().match(/^\|[\s|:-]+\|$/)) {
      const rows = [lines[i]];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(lines[i++]);
      const cells = row => row.split('|').slice(1, -1).map(x => x.trim());
      table.push(`<table><thead><tr>${cells(rows[0]).map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(row=>`<tr>${cells(row).map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
    } else table.push(`<p>${esc(lines[i])}</p>`);
  }
  return table.join('');
}
export async function writeReport(outDir, captures, findings) {
  const cards = captures.map(c => `<article><h2>${esc(c.persona)}</h2><p><b>${esc(c.outcome)}</b> · ${esc(c.time_on_task_s)}s · <a href="${encodeURIComponent(c.persona.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''))}/capture.json">capture</a></p><ul>${(c.friction_points || []).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></article>`).join('');
  await fs.writeFile(`${outDir}/report.html`, `<!doctype html><meta charset="utf-8"><title>Persona UX report</title><style>body{font:16px system-ui;max-width:1100px;margin:3rem auto;padding:0 1rem;color:#18202a}header{padding:1rem;background:#fff4d6}article{border:1px solid #ddd;border-radius:8px;padding:1rem;margin:1rem 0}table{border-collapse:collapse;width:100%;margin:1rem 0}td,th{border:1px solid #ddd;padding:.7rem;text-align:left;vertical-align:top}pre{white-space:pre-wrap}</style><header><h1>Persona UX report</h1><p>Personas are a first pass, not a replacement for real user testing.</p></header><h2>Personas</h2>${cards}<h2>Findings</h2>${findingsHtml(findings)}`);
}
