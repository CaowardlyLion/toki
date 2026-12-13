import React, { useEffect, useState } from 'react';
import type { AgentSession, CodeRepo } from '../../shared/types.ts';
import { usePresence } from '../usePresence.ts';
import { Icon } from './Icons.tsx';
import { ModelSelect } from './ModelSelect.tsx';

export function SpawnDialog({
  open,
  repos,
  onSpawn,
  onClose,
}: {
  open: boolean;
  repos: CodeRepo[];
  onSpawn: (req: {
    name: string;
    repo: string;
    model: string;
    agent: AgentSession['agent'];
    prompt: string;
    supervised: boolean;
  }) => void;
  onClose: () => void;
}) {
  const { mounted, closing } = usePresence(open);
  const [name, setName] = useState('');
  const [repo, setRepo] = useState(repos[0]?.path ?? '/Users/ericcao/dev/agent-console');
  const [agent, setAgent] = useState<AgentSession['agent']>('pi');
  const [model, setModel] = useState('cbhq-openai/gpt-6.1-sol');
  const [supervised, setSupervised] = useState(true);
  const [prompt, setPrompt] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!mounted) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onSpawn({ name, repo, model, agent, prompt, supervised });
    setName('');
    setPrompt('');
    onClose();
  };

  return (
    <div className={`overlay${closing ? ' closing' : ''}`} onClick={onClose}>
      <form
        className={`dialog${closing ? ' closing' : ''}`}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <div className="dialog-head">
          <h2 className="dialog-title">New Worker Agent</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className="dialog-body">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <label className="section-label">Session name</label>
            <input
              type="text"
              className="field-input"
              placeholder="e.g. Escapement Benchmark"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <label className="section-label">Repository</label>
              <select className="field-select" value={repo} onChange={(e) => setRepo(e.target.value)}>
                {repos.map((r) => (
                  <option key={r.id} value={r.path}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <label className="section-label">Agent runtime</label>
              <select
                className="field-select"
                value={agent}
                onChange={(e) => setAgent(e.target.value as AgentSession['agent'])}
              >
                <option value="pi">Pi (pi-native)</option>
                <option value="claude">Claude Code</option>
                <option value="cursor">Cursor</option>
                <option value="opencode">OpenCode</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <label className="section-label">Model</label>
            <ModelSelect value={model} onChange={setModel} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <label className="section-label">Initial prompt (optional)</label>
            <textarea
              className="field-textarea"
              rows={3}
              placeholder="Describe the task for this worker…"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13.5 }}>
            <input
              type="checkbox"
              checked={supervised}
              onChange={(e) => setSupervised(e.target.checked)}
              style={{ accentColor: 'var(--accent)' }}
            />
            <span>Supervised by manager (deliver [Console] wakes)</span>
          </label>
        </div>

        <div className="dialog-foot">
          <button type="button" className="ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Spawn worker
          </button>
        </div>
      </form>
    </div>
  );
}
