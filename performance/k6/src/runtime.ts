/**
 * Minimal browser-global shims required by @outcometrik/* SDK modules when
 * executing inside Grafana k6's Goja JavaScript runtime.
 */

class K6URLSearchParams {
  private entriesList: [string, string][] = [];

  constructor(init?: string | Record<string, string> | [string, string][]) {
    if (!init) return;
    if (typeof init === 'string') {
      const cleaned = init.startsWith('?') ? init.slice(1) : init;
      if (!cleaned) return;
      for (const pair of cleaned.split('&')) {
        if (!pair) continue;
        const idx = pair.indexOf('=');
        const key = idx >= 0 ? pair.slice(0, idx) : pair;
        const val = idx >= 0 ? pair.slice(idx + 1) : '';
        this.entriesList.push([
          decodeURIComponent(key.replace(/\+/g, ' ')),
          decodeURIComponent(val.replace(/\+/g, ' ')),
        ]);
      }
      return;
    }
    if (Array.isArray(init)) {
      for (const [k, v] of init) {
        this.entriesList.push([String(k), String(v)]);
      }
      return;
    }
    for (const [k, v] of Object.entries(init)) {
      this.entriesList.push([k, String(v)]);
    }
  }

  append(name: string, value: string): void {
    this.entriesList.push([String(name), String(value)]);
  }

  set(name: string, value: string): void {
    const key = String(name);
    const val = String(value);
    const idx = this.entriesList.findIndex(([k]) => k === key);
    if (idx >= 0) {
      this.entriesList[idx] = [key, val];
      this.entriesList = this.entriesList.filter(
        ([k], i) => i === idx || k !== key,
      );
    } else {
      this.entriesList.push([key, val]);
    }
  }

  get(name: string): string | null {
    const found = this.entriesList.find(([k]) => k === name);
    return found ? found[1] : null;
  }

  has(name: string): boolean {
    return this.entriesList.some(([k]) => k === name);
  }

  delete(name: string): void {
    this.entriesList = this.entriesList.filter(([k]) => k !== name);
  }

  toString(): string {
    return this.entriesList
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');
  }
}

class K6Blob {
  readonly size: number;
  readonly type: string;
  private readonly raw: string;

  constructor(parts: unknown[] = [], options?: { type?: string }) {
    this.type = options?.type ?? '';
    let content = '';
    for (const part of parts) {
      if (typeof part === 'string') {
        content += part;
      } else if (part instanceof ArrayBuffer) {
        content +=
          new Uint8Array(part).length > 0 ? ' '.repeat(part.byteLength) : '';
      } else if (ArrayBuffer.isView(part)) {
        content += part.byteLength > 0 ? ' '.repeat(part.byteLength) : '';
      } else if (part !== null && part !== undefined) {
        content += String(part);
      }
    }
    this.raw = content;
    this.size = content.length;
  }

  async text(): Promise<string> {
    return this.raw;
  }
}

export function ensureK6Globals(): void {
  const g = globalThis as Record<string, unknown>;
  if (typeof g.URLSearchParams === 'undefined') {
    g.URLSearchParams = K6URLSearchParams;
  }
  if (typeof g.Blob === 'undefined') {
    g.Blob = K6Blob;
  }
}
