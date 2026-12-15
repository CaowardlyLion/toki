import type { AgentView } from './types.ts';

export function isNativePi(session?: AgentView | null): boolean {
  return Boolean(session && session.agent === 'pi' && session.renderer === 'pi-native');
}
