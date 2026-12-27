import { Injectable } from '@angular/core';

/** What the settings on screen would lose: each part tells for itself. */
@Injectable({ providedIn: 'root' })
export class UnsavedSettings {
  private readonly parts = new Set<() => boolean>();

  /** Gives back what takes it away. */
  add(part: () => boolean): () => void {
    this.parts.add(part);
    return () => this.parts.delete(part);
  }

  any(): boolean {
    return [...this.parts].some((part) => part());
  }
}
