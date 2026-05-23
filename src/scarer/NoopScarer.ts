import type { IScarer } from '../types/index.js';

// NoopScarer: used in dev / when no actuator is attached.
// Logs that it would have fired but does nothing.
export class NoopScarer implements IScarer {
  async trigger(): Promise<void> {
    console.log('[NoopScarer] would trigger scaring action (no-op in dev)');
  }
}
