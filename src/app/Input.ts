import type { Intent } from '../systems/types';
import { ACTIONS, type Action, type Settings } from './Settings';

export interface InputHost { onAction(a: Action): void; onFire(): void; onEscape(): void; onTab(): void; gameplay(): boolean; lockFailed(): void; lockLost(): void; captureKey(code: string): boolean }
const ARROWS: Record<string, Action> = { ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right' };

/** Tipkovnica, miš i dodir → Intent i jednokratne radnje. Slušatelji se dodaju samo jednom, u konstruktoru. */
export class Input {
  yaw = 2.5; pitch = 0.22; aim = false; idle = 9;
  readonly held = new Set<Action>();
  touch = { x: 0, z: 0, sprint: false };
  private rmb = false; private qAim = false; private drag: number | undefined; private last: [number, number] = [0, 0]; private wantLock = false; private lockBroken = false;
  constructor(readonly canvas: HTMLCanvasElement, private host: InputHost, private set: () => Settings) {
    addEventListener('keydown', (e) => this.key(e, true));
    addEventListener('keyup', (e) => this.key(e, false));
    addEventListener('blur', () => this.reset());
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    addEventListener('pointerup', (e) => this.up(e));
    addEventListener('pointercancel', (e) => this.up(e));
    addEventListener('pointermove', (e) => this.move(e));
    document.addEventListener('pointerlockchange', () => { if (!this.locked && this.wantLock) { this.wantLock = false; this.reset(); host.lockLost(); } });
    document.addEventListener('pointerlockerror', () => this.noLock());
  }
  get locked() { return document.pointerLockElement === this.canvas; }
  private noLock() { if (!this.lockBroken) this.host.lockFailed(); this.lockBroken = true; this.wantLock = false; }
  requestLock() {
    if (!this.set().pointerLock || this.lockBroken || this.locked || typeof this.canvas.requestPointerLock !== 'function') return;
    try { this.wantLock = true; const r = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined; r?.catch?.(() => this.noLock()); } catch { this.noLock(); }
  }
  releaseLock() { this.wantLock = false; if (this.locked) document.exitPointerLock(); }
  reset() { this.held.clear(); this.rmb = this.qAim = this.aim = false; this.drag = undefined; this.touch.x = this.touch.z = 0; this.touch.sprint = false; }

  private key(e: KeyboardEvent, on: boolean) {
    if (on && this.host.captureKey(e.code)) { e.preventDefault(); return; }
    if (e.code === 'Escape') { if (on && !e.repeat) { e.preventDefault(); this.host.onEscape(); } return; }
    const play = this.host.gameplay(), k = this.set().keys, a = ACTIONS.find((x) => k[x.id] === e.code)?.id ?? ARROWS[e.code] ?? (e.code === 'ShiftRight' ? 'sprint' : undefined);
    if (!play) { if (a && !on) this.held.delete(a); if (on && !e.repeat && a && (a === 'inventory' || a === 'map' || a === 'journal') && !(e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement)) this.host.onAction(a); return; }
    if (e.ctrlKey && a !== 'aim' || e.metaKey) return;
    if (e.code === 'Tab') { e.preventDefault(); if (on && !e.repeat) this.host.onTab(); return; }
    if (!a) return;
    e.preventDefault();
    if (!on) { this.held.delete(a); if (a === 'aim' && !this.set().aimToggle) { this.qAim = false; this.sync(); } return; }
    if (e.repeat) return;
    this.held.add(a);
    if (a === 'aim') { this.qAim = this.set().aimToggle ? !this.aim : true; if (this.set().aimToggle) this.rmb = false; this.sync(); } else this.host.onAction(a);
  }
  private sync() { this.aim = this.rmb || this.qAim; }
  toggleAim() { this.qAim = !this.qAim; this.sync(); }
  private down(e: PointerEvent) {
    if (!this.host.gameplay()) return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.canvas.focus({ preventScroll: true });
    this.drag ??= e.pointerId; this.last = [e.clientX, e.clientY];
    if (e.pointerType === 'touch') return;
    if (e.button === 2) { if (this.set().aimToggle) { this.qAim = false; this.rmb = !this.aim; } else this.rmb = true; this.sync(); }
    if (e.button === 0) { if (this.locked || this.aim) this.host.onFire(); else this.requestLock(); }
  }
  private up(e: PointerEvent) {
    if (e.pointerId === this.drag && (e.pointerType === 'touch' || e.buttons === 0)) this.drag = undefined;
    if (e.button === 2 && !this.set().aimToggle) { this.rmb = false; this.sync(); }
  }
  private move(e: PointerEvent) {
    // Pritisnut drugi gumb dok je prvi već dolje dolazi kao pointermove
    if (e.pointerType !== 'touch' && e.button === 0 && this.host.gameplay() && this.aim && (e.buttons & 1) && e.target === this.canvas) this.host.onFire();
    if (e.pointerType !== 'touch' && e.button === 2 && e.target === this.canvas && this.host.gameplay() && !this.set().aimToggle) { this.rmb = (e.buttons & 2) > 0; this.sync(); }
    if (!this.host.gameplay()) return;
    let dx = 0, dy = 0;
    if (this.locked) { dx = clampMove(e.movementX); dy = clampMove(e.movementY); }
    else if (this.drag === e.pointerId || (this.aim && e.pointerType !== 'touch')) { dx = clampMove(e.clientX - this.last[0]); dy = clampMove(e.clientY - this.last[1]); this.last = [e.clientX, e.clientY]; }
    else { this.last = [e.clientX, e.clientY]; return; }
    if (!dx && !dy) return;
    const s = this.set(), k = 0.0026 * s.sens * (this.aim ? 0.6 : 1) * (e.pointerType === 'touch' ? 1.9 : 1);
    this.yaw -= dx * k; this.pitch = Math.max(-0.55, Math.min(1.2, this.pitch + dy * k * (s.invertY ? -1 : 1))); this.idle = 0;
  }
  intent(): Intent {
    const h = this.held; let r = (h.has('right') ? 1 : 0) - (h.has('left') ? 1 : 0) + this.touch.x, f = (h.has('forward') ? 1 : 0) - (h.has('back') ? 1 : 0) - this.touch.z;
    const l = Math.hypot(r, f); if (l > 1) { r /= l; f /= l; }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return { mx: s * f - c * r, mz: c * f + s * r, sprint: h.has('sprint') || this.touch.sprint, aim: this.aim, aimYaw: this.yaw };
  }
}
const clampMove = (v: number) => (Math.abs(v) > 400 ? 0 : v);
