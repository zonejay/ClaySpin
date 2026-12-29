/** Immutable snapshots: pointermove previews never enter this timeline. */
export class History<T> {
  private past: T[] = []
  private future: T[] = []
  constructor(
    public current: T,
    private readonly capacity = 50,
  ) {}
  get canUndo() {
    return this.past.length > 0
  }
  get canRedo() {
    return this.future.length > 0
  }
  commit(next: T) {
    if (next === this.current) return
    this.past.push(this.current)
    if (this.past.length > this.capacity) this.past.shift()
    this.future = []
    this.current = next
  }
  undo() {
    if (this.canUndo) {
      this.future.push(this.current)
      this.current = this.past.pop()!
    }
    return this.current
  }
  redo() {
    if (this.canRedo) {
      this.past.push(this.current)
      this.current = this.future.pop()!
    }
    return this.current
  }
}
