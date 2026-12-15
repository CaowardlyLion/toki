import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { AgentSession, CodeRepo, SkillEntry } from '../../shared/types.ts';
import { tokiClient } from '../api.ts';
import { usePresence } from '../usePresence.ts';
import { Icon } from './icons.tsx';
import { ModelSelect } from './ModelSelect.tsx';

export interface SpawnDialogSubmitPayload {
  name: string;
  repo: string;
  worktree: boolean;
  model: string;
  prompt: string;
  agent: AgentSession['agent'];
  supervised: boolean;
}

export interface SpawnDialogProps {
  open: boolean;
  repos: CodeRepo[];
  skills?: SkillEntry[];
  models?: string[];
  onSpawn: (req: SpawnDialogSubmitPayload) => Promise<void> | void;
  onClose: () => void;
}

function isRepoGit(repo: CodeRepo | undefined): boolean {
  if (!repo) return false;
  return repo.isGit !== false;
}

export function SpawnDialog({
  open,
  repos,
  skills,
  models,
  onSpawn,
  onClose,
}: SpawnDialogProps) {
  const { mounted, closing } = usePresence(open);
  const titleId = useId();
  const nameId = useId();
  const repoId = useId();
  const agentId = useId();
  const modelId = useId();
  const promptId = useId();

  const initialRepo = repos[0]?.path ?? '';
  const initialIsGit = isRepoGit(repos[0]);

  const [name, setName] = useState('');
  const [repo, setRepo] = useState(initialRepo);
  const [worktree, setWorktree] = useState(initialIsGit);
  const [agent, setAgent] = useState<AgentSession['agent']>('pi');
  const [model, setModel] = useState('');
  const [supervised, setSupervised] = useState(true);
  const [prompt, setPrompt] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runtimeSkills, setRuntimeSkills] = useState<SkillEntry[]>(
    () => tokiClient.getState().skills,
  );

  const promptRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (skills !== undefined) return;
    setRuntimeSkills(tokiClient.getState().skills);
    return tokiClient.subscribe((nextState) => {
      setRuntimeSkills(nextState.skills);
    });
  }, [skills]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const selectedRepo = useMemo(
    () => (repo ? repos.find((r) => r.path === repo || r.id === repo) : undefined),
    [repos, repo],
  );
  const canWorktree = Boolean(repo) && isRepoGit(selectedRepo);

  const allSkills = skills ?? runtimeSkills;
  const scopedSkills = useMemo(() => {
    if (!selectedRepo) {
      return allSkills.filter((s) => !s.repo);
    }
    return allSkills.filter(
      (s) =>
        !s.repo ||
        s.repo === selectedRepo.id ||
        s.repo === selectedRepo.name ||
        s.repo === selectedRepo.path,
    );
  }, [allSkills, selectedRepo]);

  if (!mounted) return null;

  const trimmedName = name.trim();
  const trimmedPrompt = prompt.trim();
  const canSubmit = Boolean(trimmedName) && Boolean(trimmedPrompt) && !submitting;

  const handleRepoChange = (nextRepoPath: string) => {
    setRepo(nextRepoPath);
    if (!nextRepoPath) {
      setWorktree(false);
      return;
    }
    const nextRepoObj = repos.find((r) => r.path === nextRepoPath || r.id === nextRepoPath);
    setWorktree(isRepoGit(nextRepoObj));
  };

  const insertSkillChip = (skillName: string) => {
    const token = `/skill:${skillName} `;
    setPrompt((prev) => {
      if (prev.startsWith(token)) return prev;
      return prev ? `${token}${prev.trimStart()}` : token;
    });
    window.requestAnimationFrame(() => promptRef.current?.focus());
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSpawn({
        name: trimmedName,
        repo,
        worktree: canWorktree ? worktree : false,
        model,
        prompt: trimmedPrompt,
        agent,
        supervised,
      });
      setName('');
      setPrompt('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to spawn worker');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={`overlay${closing ? ' closing' : ''}`} onClick={onClose}>
      <form
        className={`dialog${closing ? ' closing' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => void submit(e)}
      >
        <div className="dialog-head">
          <h2 id={titleId} className="dialog-title">
            New Worker Agent
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className="dialog-body">
          <div className="spawn-field">
            <label className="section-label" htmlFor={nameId}>
              Session name
            </label>
            <input
              id={nameId}
              type="text"
              className="field-input"
              placeholder="e.g. Escapement Benchmark"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="spawn-field">
            <label className="section-label" htmlFor={repoId}>
              Repository
            </label>
            <select
              id={repoId}
              className="field-select"
              value={repo}
              onChange={(e) => handleRepoChange(e.target.value)}
            >
              <option value="">No repository</option>
              {repos.map((r) => (
                <option key={r.id} value={r.path}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <label className="check">
            <input
              type="checkbox"
              checked={canWorktree ? worktree : false}
              disabled={!canWorktree}
              onChange={(e) => setWorktree(e.target.checked)}
            />
            <span>New worktree</span>
          </label>

          <div className="spawn-field">
            <label className="section-label" htmlFor={agentId}>
              Agent runtime
            </label>
            <select
              id={agentId}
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

          <div className="spawn-field">
            <label className="section-label" htmlFor={modelId}>
              Model
            </label>
            <ModelSelect id={modelId} value={model} models={models} onChange={setModel} />
          </div>

          {scopedSkills.length > 0 && (
            <div className="spawn-field">
              <span className="section-label">Skills</span>
              <div className="spawn-skills" role="group" aria-label="Repository skills">
                {scopedSkills.map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    className="ghost small spawn-skill-chip"
                    title={s.description}
                    onClick={() => insertSkillChip(s.name)}
                  >
                    <Icon name="skills" size={14} />
                    <span>{s.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="spawn-field">
            <label className="section-label" htmlFor={promptId}>
              Initial prompt
            </label>
            <textarea
              id={promptId}
              ref={promptRef}
              className="field-textarea"
              rows={4}
              placeholder="Describe the task for this worker…"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              required
            />
          </div>

          <label className="check">
            <input
              type="checkbox"
              checked={supervised}
              onChange={(e) => setSupervised(e.target.checked)}
            />
            <span>Supervised by manager (deliver [Console] wakes)</span>
          </label>

          {error && (
            <div className="dialog-error" role="alert">
              {error}
            </div>
          )}
        </div>

        <div className="dialog-foot">
          <button type="button" className="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!canSubmit}>
            {submitting ? 'Spawning…' : 'Spawn worker'}
          </button>
        </div>
      </form>
    </div>
  );
}
