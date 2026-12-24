// Short-lived login state belongs to this process. Do not retain or log expired credentials.
export class ExpiringStore<T> {
  private values = new Map<string, { value: T; expires: number }>();
  constructor(
    private ttl: number,
    private capacity = 2000,
  ) {
    setInterval(
      () => {
        for (const key of this.values.keys()) this.get(key);
      },
      Math.min(ttl, 30000),
    ).unref();
  }
  set(key: string, value: T) {
    if (this.values.size >= this.capacity && !this.values.has(key))
      throw new Error('Pending login limit reached');
    this.values.set(key, { value, expires: Date.now() + this.ttl });
  }
  get(key: string) {
    const item = this.values.get(key);
    if (!item) return;
    if (item.expires > Date.now()) return item.value;
    this.values.delete(key);
  }
  take(key: string) {
    const value = this.get(key);
    this.values.delete(key);
    return value;
  }
}
