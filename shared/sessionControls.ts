import type { AgentSession } from './types.ts';

export function isNativePi(session: AgentSession): boolean {
  return session.agent === 'pi' && session.renderer === 'pi-native';
}
