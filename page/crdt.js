// The merging. Every device keeps a full copy and may change it at any time, with or without a connection.
// Two copies are joined cell by cell, and the result is the same whatever the order, however often.
//
// A cell is one of two things:
//   { v, t }         a value and when it was written. The latest writing wins. v: null means deleted.
//   { c: { device: [plus, minus] } }    a counter. Every device only ever raises its own two numbers.
//
// Why a counter? You solve one problem on the phone and one on the laptop. "Latest wins" would say 1. This says 2.

export const stampOf = (ms, n, device) => ms.toString(36).padStart(9, '0') + '-' + n.toString(36).padStart(4, '0') + '-' + device;
export const timeOf = stamp => parseInt(stamp.slice(0, 9), 36);

export function join(a, b) {
  if (!a) return b; if (!b) return a;
  if (a.c || b.c) {
    if (!a.c) return b; if (!b.c) return a;                     // can't happen with paths that say what they are
    const c = { ...a.c };
    for (const [d, [up, down]] of Object.entries(b.c)) c[d] = c[d] ? [Math.max(c[d][0], up), Math.max(c[d][1], down)] : [up, down];
    return { c };
  }
  return b.t > a.t ? b : a;                                     // two devices never write the same stamp: the device's name is in it
}
export const same = (a, b) => a === b || !!a && !!b && (a.c ? !!b.c && Object.keys({ ...a.c, ...b.c }).every(d => a.c[d] && b.c[d] && a.c[d][0] === b.c[d][0] && a.c[d][1] === b.c[d][1]) : a.t === b.t);
export const read = cell => !cell ? undefined : cell.c ? Object.values(cell.c).reduce((s, [up, down]) => s + up - down, 0) : cell.v;

export class Copy {
  constructor(device, saved = {}, now = Date.now) {
    this.device = device; this.now = now;
    this.cells = saved.cells || {}; this.dirty = new Set(saved.dirty || []); this.since = saved.since || 0;     // since: how far I have read the hub
    this.skew = saved.skew || 0; this.last = saved.last || [0, 0];
  }
  // A clock that never goes back, and is never behind anything this copy has seen. So "I saw yours and changed it" always wins over yours.
  stamp() {
    const ms = Math.max(this.now() + this.skew, this.last[0]);
    this.last = [ms, ms === this.last[0] ? this.last[1] + 1 : 0];
    return stampOf(ms, this.last[1], this.device);
  }
  saw(stamp) { const ms = timeOf(stamp), n = parseInt(stamp.slice(10, 14), 36); if (ms > this.last[0] || ms === this.last[0] && n > this.last[1]) this.last = [ms, n]; }
  get(path) { return read(this.cells[path]); }
  set(path, v) { this.cells[path] = { v, t: this.stamp() }; this.dirty.add(path); }
  add(path, n) {
    if (!n) return;
    const c = { ...(this.cells[path]?.c || {}) }, [up, down] = c[this.device] || [0, 0];
    c[this.device] = n > 0 ? [up + n, down] : [up, down - n];
    this.cells[path] = { c }; this.dirty.add(path);
  }
  // Take in cells from somewhere else. Returns the paths that changed here.
  take(cells) {
    const changed = [];
    for (const [p, theirs] of Object.entries(cells)) {
      if (theirs.t) this.saw(theirs.t);
      const j = join(this.cells[p], theirs);
      if (!same(j, this.cells[p])) { this.cells[p] = j; changed.push(p); }
    }
    return changed;
  }
  toSave() { return { cells: this.cells, dirty: [...this.dirty], since: this.since, skew: this.skew, last: this.last }; }

  // ---------- talking to the hub ----------
  // One round: send what is new here, take what is new there. If the answer gets lost, the next round sends it again, and that changes nothing.
  async sync(ask) {
    const paths = [...this.dirty].slice(0, 400), sent = Object.fromEntries(paths.map(p => [p, this.cells[p]]));
    const r = await ask({ since: this.since, time: Date.now(), cells: sent });
    if (r.time) this.skew = Math.abs(r.time - this.now()) > 2000 ? r.time - this.now() : 0;        // this device's clock is wrong: go by the hub's
    if (r.retime) {                                             // something here was written "in the future". Write it again with the right time
      for (const p of r.retime) if (this.cells[p]?.t) this.cells[p] = { ...this.cells[p], t: stampOf(Math.min(timeOf(this.cells[p].t), r.time), 0, this.device) };
      this.last = [r.time, 0];
      return { changed: [], more: true };
    }
    for (const p of paths) if (same(sent[p], this.cells[p])) this.dirty.delete(p);                 // unless it was changed again meanwhile
    const changed = this.take(r.cells);
    this.since = r.now;
    return { changed, more: r.more || this.dirty.size > 0 };
  }
}
