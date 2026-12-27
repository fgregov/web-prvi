/** Mali tipizirani event bus; render/audio/UI slušaju, domena emitira. */
export class EventBus<M> {
  private map = new Map<keyof M, Set<(p: never) => void>>();
  on<K extends keyof M>(k: K, fn: (p: M[K]) => void): () => void {
    let set = this.map.get(k);
    if (!set) this.map.set(k, (set = new Set()));
    set.add(fn as (p: never) => void);
    return () => set.delete(fn as (p: never) => void);
  }
  emit<K extends keyof M>(k: K, p: M[K]) {
    this.map.get(k)?.forEach((fn) => (fn as (p: M[K]) => void)(p));
  }
  clear() { this.map.clear(); }
}
