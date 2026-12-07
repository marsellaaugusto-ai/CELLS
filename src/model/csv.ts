/** Parses CSV text, guessing ',' or ';' (Spanish Excel exports use ';'). Handles quoted fields. */
export function parseCsv(text: string): string[][] {
  const firstLine = text.slice(0, text.indexOf('\n') === -1 ? undefined : text.indexOf('\n'));
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  return parseDelimited(text, delim);
}

export function parseDelimited(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === '') quoted = true;
    else if (ch === delim) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function toCsv(rows: string[][]): string {
  return rows
    .map((row) => row.map((f) => (/[",\n\r]/.test(f) ? `"${f.replace(/"/g, '""')}"` : f)).join(','))
    .join('\r\n');
}

type Downloads = { save(req: { filename: string; data: Blob }): Promise<unknown> };
type ClaudeHost = { use?(name: string): Promise<unknown> };

/**
 * Hands a generated file to the person. Inside a published claude.ai page the browser can't
 * download directly, so the page's `downloads` capability asks the viewer to confirm the save;
 * anywhere else a normal browser download starts.
 */
export async function download(filename: string, content: BlobPart, type: string): Promise<void> {
  const blob = new Blob([content], { type });
  const host = (window as unknown as { claude?: ClaudeHost }).claude;
  const downloads = (host?.use ? await host.use('downloads').catch(() => null) : null) as Downloads | null;
  if (downloads) {
    try {
      await downloads.save({ filename, data: blob });
    } catch {
      // declined or unavailable: nothing to do, the person stays where they were
    }
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  // In the page while it's clicked, and the address kept a while: revoked at once, the browser
  // can lose the file's name (it saves "download") or the file itself.
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Opens a link in a new tab with a plain link click (published pages block window.open). */
export function openLink(href: string) {
  if (!/^https?:\/\//i.test(href)) return;
  const a = document.createElement('a');
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.click();
}
