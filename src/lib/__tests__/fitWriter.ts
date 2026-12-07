/** Tiny FIT encoder used only by tests, to build dive files with known contents. */
type F = { num: number; size: number; bt: number; value: number | string };
export class FitWriter {
  private parts: number[] = [];
  private le = true;
  bigEndian() { this.le = false; return this; }
  def(local: number, global: number, fields: { num: number; size: number; bt: number }[], dev?: { size: number }[]) {
    this.parts.push(0x40 | (dev ? 0x20 : 0) | local, 0, this.le ? 0 : 1);
    this.parts.push(...(this.le ? [global & 0xff, global >> 8] : [global >> 8, global & 0xff]));
    this.parts.push(fields.length);
    for (const f of fields) this.parts.push(f.num, f.size, f.bt);
    if (dev) { this.parts.push(dev.length); for (const d of dev) this.parts.push(0, d.size, 0); }
    return this;
  }
  data(local: number, fields: F[], devBytes = 0, compressedTs?: number) {
    this.parts.push(compressedTs !== undefined ? 0x80 | (local << 5) | (compressedTs & 0x1f) : local);
    for (const f of fields) this.parts.push(...this.enc(f));
    for (let i = 0; i < devBytes; i++) this.parts.push(0xaa);
    return this;
  }
  private enc(f: F): number[] {
    const b = new DataView(new ArrayBuffer(f.size));
    const bt = f.bt & 0x1f;
    if (bt === 7) { const s = String(f.value); for (let i = 0; i < f.size; i++) b.setUint8(i, i < s.length ? s.charCodeAt(i) : 0); }
    else if (f.size === 1) bt === 1 ? b.setInt8(0, Number(f.value)) : b.setUint8(0, Number(f.value));
    else if (f.size === 2) bt === 3 ? b.setInt16(0, Number(f.value), this.le) : b.setUint16(0, Number(f.value), this.le);
    else if (f.size === 4) bt === 5 ? b.setInt32(0, Number(f.value), this.le) : b.setUint32(0, Number(f.value), this.le);
    return Array.from(new Uint8Array(b.buffer));
  }
  build(): Uint8Array {
    const data = this.parts;
    const out = new Uint8Array(14 + data.length + 2);
    const v = new DataView(out.buffer);
    v.setUint8(0, 14); v.setUint8(1, 0x20); v.setUint16(2, 2132, true); v.setUint32(4, data.length, true);
    out.set([0x2e, 0x46, 0x49, 0x54], 8);
    out.set(data, 14);
    return out;
  }
}
export const FIT_EPOCH = 631065600;
