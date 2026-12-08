import qrcode from 'qrcode-generator';
import { dropCode, sealDrop } from '../../src/lib/drop-core';
import { importFile } from '../../src/lib/import';
import { makePack } from '../../src/lib/import/pack';
import type { ParsedDive } from '../../src/lib/types';

/**
 * Logged on a computer: read dives from a Garmin plugged in by USB, or from dive
 * files, then send them to the Logged app on your phone. Everything is read here
 * in the browser; nothing is uploaded unless you choose Send to my phone, and then
 * only encrypted, for up to an hour.
 */
declare const CLOUD_URL: string;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let dives: ParsedDive[] = [];
const errors: string[] = [];

const key = (d: ParsedDive) => `${d.start.slice(0, 16)}|${d.maxDepth.toFixed(1)}`;

async function addFiles(files: File[]) {
  const fits = files.filter((f) => /\.(fit|zip|uddf|ssrf|xml|json)$/i.test(f.name));
  $('status').textContent = fits.length ? `Reading ${fits.length} ${fits.length === 1 ? 'file' : 'files'}…` : 'No dive files there.';
  const seen = new Set(dives.map(key));
  let skipped = 0;
  for (const f of fits) {
    const r = importFile(new Uint8Array(await f.arrayBuffer()), f.name);
    for (const d of r.dives) if (!seen.has(key(d))) { seen.add(key(d)); dives.push(d); }
    // Garmin folders hold runs and swims too: those just aren't dives.
    for (const e of r.errors) if (/no dive/i.test(e.message)) skipped++; else errors.push(`${e.file}: ${e.message}`);
  }
  dives.sort((a, b) => b.start.localeCompare(a.start));
  $('status').textContent = skipped ? `${skipped} ${skipped === 1 ? 'activity that isn’t a dive was' : 'activities that aren’t dives were'} skipped.` : '';
  render();
}

function render() {
  const list = $('list');
  list.innerHTML = '';
  for (const d of dives) {
    const li = document.createElement('li');
    const when = new Date(d.start).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    li.innerHTML = `<span></span><b></b>`;
    li.querySelector('span')!.textContent = `${when}${d.site ? ` · ${d.site}` : ''}`;
    li.querySelector('b')!.textContent = `${d.maxDepth.toFixed(1)} m · ${Math.round(d.durationSec / 60)} min`;
    list.appendChild(li);
  }
  $('errors').textContent = errors.slice(-5).join('\n');
  $('count').textContent = dives.length ? `${dives.length} ${dives.length === 1 ? 'dive' : 'dives'} ready` : '';
  $('send').hidden = !dives.length;
  $('cloud').hidden = !CLOUD_URL;
}

function download() {
  const blob = new Blob([JSON.stringify(makePack(dives, 'computer'))], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `logged-${dives.length}-dives.logged.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function sendToPhone() {
  const btn = $<HTMLButtonElement>('cloud');
  btn.disabled = true;
  btn.textContent = 'Encrypting…';
  try {
    const k = crypto.getRandomValues(new Uint8Array(16));
    const body = sealDrop(JSON.stringify(makePack(dives, 'computer')), k, crypto.getRandomValues(new Uint8Array(12)));
    const r = await fetch(`${CLOUD_URL}/v1/drop`, { method: 'POST', body: body as unknown as BodyInit });
    if (!r.ok) throw new Error(r.status === 413 ? 'That’s too many dives at once. Send them in smaller batches.' : 'Logged cloud didn’t take them. Try again in a moment.');
    const { id } = (await r.json()) as { id: string };
    const qr = qrcode(0, 'M');
    qr.addData(dropCode(CLOUD_URL, id, k));
    qr.make();
    $('qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    $('qrbox').hidden = false;
  } catch (e) {
    alert(e instanceof Error ? e.message : String(e));
  } finally {
    btn.disabled = false;
    btn.textContent = 'Send to my phone';
  }
}

async function pickFolder() {
  // Chrome and Edge: pick the GARMIN drive. Other browsers use the folder input instead.
  const w = window as unknown as { showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle> };
  if (!w.showDirectoryPicker) { $<HTMLInputElement>('folder').click(); return; }
  let root: FileSystemDirectoryHandle;
  try { root = await w.showDirectoryPicker(); } catch { return; }
  const files: File[] = [];
  const walk = async (dir: FileSystemDirectoryHandle, depth: number) => {
    for await (const entry of (dir as unknown as { values(): AsyncIterable<FileSystemHandle> }).values()) {
      if (entry.kind === 'file' && /\.fit$/i.test(entry.name)) files.push(await (entry as FileSystemFileHandle).getFile());
      else if (entry.kind === 'directory' && depth < 3 && /^(garmin|activity|activities|dive|dives)$/i.test(entry.name)) await walk(entry as FileSystemDirectoryHandle, depth + 1);
    }
  };
  await walk(root, 0);
  await addFiles(files);
}

$('pick-folder').addEventListener('click', pickFolder);
$('folder').addEventListener('change', (e) => addFiles([...((e.target as HTMLInputElement).files ?? [])].filter((f) => /\.fit$/i.test(f.name))));
$('files').addEventListener('change', (e) => addFiles([...((e.target as HTMLInputElement).files ?? [])]));
$('download').addEventListener('click', download);
$('cloud').addEventListener('click', sendToPhone);
$('clear').addEventListener('click', () => { dives = []; errors.length = 0; $('qrbox').hidden = true; render(); });
const drop = $('drop');
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles([...(e.dataTransfer?.files ?? [])]); });
render();
