import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AgentSession, InlineComment, SkillEntry } from '../../shared/types.ts';
import { isNativePi } from '../../shared/sessionControls.ts';
import { Icon } from './Icons.tsx';
import { AVAILABLE_MODELS } from './ModelSelect.tsx';
import { TurnButton } from './TurnButton.tsx';
import './transcript.css';

const MAX_BYTES = 15 * 1024 * 1024;

interface AttachmentDraft {
  id: string;
  name: string;
  url?: string;
  isImage: boolean;
  error?: string;
}

function shortModelName(model: string): string {
  const parts = model.split('/');
  return parts[parts.length - 1] || model;
}

function modelProvider(model: string): string | null {
  const idx = model.indexOf('/');
  return idx > 0 ? model.slice(0, idx) : null;
}

export function Composer({
  session,
  skills,
  compact = false,
  inlineComments = [],
  onRemoveComment,
  onClearComments,
  onSend,
  onInterrupt,
  onChangeModel,
  focusTrigger = 0,
  prefillText,
  onConsumedPrefill,
}: {
  session: AgentSession;
  skills: SkillEntry[];
  compact?: boolean;
  inlineComments?: InlineComment[];
  onRemoveComment?: (id: string) => void;
  onClearComments?: () => void;
  onSend: (text: string, images?: Array<{ name: string; url: string }>) => void;
  onInterrupt: () => void;
  onChangeModel?: (model: string) => void;
  focusTrigger?: number;
  prefillText?: string | null;
  onConsumedPrefill?: () => void;
}) {
  const [text, setText] = useState('');
  const [turns, setTurns] = useState(0);
  const [attachments, setAttachments] = useState<AttachmentDraft[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [skillMenuOpen, setSkillMenuOpen] = useState(false);
  const [skillIdx, setSkillIdx] = useState(0);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const modelWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (focusTrigger > 0) {
      textareaRef.current?.focus();
    }
  }, [focusTrigger]);

  useEffect(() => {
    if (prefillText) {
      setText((prev) => (prev ? `${prev}\n${prefillText}` : prefillText));
      onConsumedPrefill?.();
      window.setTimeout(() => textareaRef.current?.focus(), 20);
    }
  }, [prefillText, onConsumedPrefill]);

  // Close inline model menu on outside click or Escape
  useEffect(() => {
    if (!modelMenuOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (modelWrapRef.current && !modelWrapRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModelMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [modelMenuOpen]);

  // Auto-grow textarea up to 300px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(300, el.scrollHeight)}px`;
  }, [text]);

  // Detect / or /skill: at start of composer
  const skillQuery = useMemo(() => {
    const m = /^\/(?:skill:)?([a-zA-Z0-9_-]*)$/.exec(text.trimStart());
    return m ? m[1].toLowerCase() : null;
  }, [text]);

  const filteredSkills = useMemo(() => {
    if (skillQuery === null && !skillMenuOpen) return [];
    const q = skillQuery ?? '';
    return skills.filter(
      (s) => s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q),
    );
  }, [skills, skillQuery, skillMenuOpen]);

  const showSkills = (skillQuery !== null || skillMenuOpen) && filteredSkills.length > 0;

  useEffect(() => {
    setSkillIdx(0);
  }, [skillQuery, skillMenuOpen]);

  const modelOptions = useMemo(
    () =>
      AVAILABLE_MODELS.includes(session.model)
        ? AVAILABLE_MODELS
        : [session.model, ...AVAILABLE_MODELS],
    [session.model],
  );

  const addFiles = (files: FileList | File[]) => {
    const arr = Array.from(files);
    for (const f of arr) {
      const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      if (f.size > MAX_BYTES) {
        setAttachments((prev) => [
          ...prev,
          { id, name: f.name, isImage: false, error: 'Exceeds 15 MiB limit' },
        ]);
        continue;
      }
      const isImage = f.type.startsWith('image/');
      const url = URL.createObjectURL(f);
      setAttachments((prev) => [...prev, { id, name: f.name, url, isImage }]);
    }
  };

  const applySkill = (skill: SkillEntry) => {
    setText(`/skill:${skill.name} `);
    setSkillMenuOpen(false);
    textareaRef.current?.focus();
  };

  const canStop =
    session.state === 'working' &&
    isNativePi(session) &&
    Boolean(session.pluginControls?.canInterrupt) &&
    !text.trim() &&
    attachments.length === 0;

  const hasErrorAttachment = attachments.some((a) => Boolean(a.error));
  const validAttachments = attachments.filter((a) => !a.error && a.url);

  const handleSend = () => {
    if (hasErrorAttachment) return;
    let body = text.trim();
    if (!body && validAttachments.length === 0 && inlineComments.length === 0) return;

    if (inlineComments.length > 0) {
      const suffix = inlineComments
        .map((c) => `> ${c.quote}\nComment: ${c.comment}`)
        .join('\n\n');
      body = body ? `${body}\n\n${suffix}` : suffix;
      onClearComments?.();
    }

    setTurns((t) => t + 1);
    onSend(
      body,
      validAttachments.length > 0
        ? validAttachments.map((a) => ({ name: a.name, url: a.url! }))
        : undefined,
    );
    setText('');
    setAttachments([]);
    setSkillMenuOpen(false);
  };

  return (
    <div
      className={`chat-composer composer-editorial${compact ? ' composer-compact' : ''}${dragOver ? ' drag-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
      }}
    >
      {showSkills && (
        <div className="skills-menu" role="listbox" aria-label="Skills">
          {filteredSkills.map((s, idx) => (
            <button
              key={s.name}
              type="button"
              role="option"
              aria-selected={idx === skillIdx}
              className={`skill-item${idx === skillIdx ? ' active' : ''}`}
              onClick={() => applySkill(s)}
            >
              <span className="skill-item-name">/skill:{s.name}</span>
              <span className="skill-item-desc">{s.description}</span>
            </button>
          ))}
        </div>
      )}

      {inlineComments.length > 0 && (
        <div className="composer-comments-bar">
          {inlineComments.map((c) => (
            <span key={c.id} className="comment-chip">
              <Icon name="comment" size={12} />
              <span className="comment-chip-text">
                “{c.quote.slice(0, 28)}”: {c.comment}
              </span>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 18, height: 18 }}
                onClick={() => onRemoveComment?.(c.id)}
                aria-label="Remove inline comment"
              >
                <Icon name="close" size={11} />
              </button>
            </span>
          ))}
        </div>
      )}

      {attachments.length > 0 && (
        <div className="composer-attachments">
          {attachments.map((att) => (
            <div key={att.id} className={`attach-thumb${att.error ? ' attach-error' : ''}`}>
              {att.isImage && att.url && <img src={att.url} alt={att.name} />}
              <span>{att.error ? `${att.name}: ${att.error}` : att.name}</span>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 20, height: 20 }}
                onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                aria-label="Remove attachment"
              >
                <Icon name="close" size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      <textarea
        ref={textareaRef}
        className="composer-textarea"
        rows={compact ? 2 : 1}
        placeholder={session.isManager ? 'Message your manager' : `Message ${session.name}`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onPaste={(e) => {
          if (e.clipboardData.files?.length) {
            addFiles(e.clipboardData.files);
          }
        }}
        onKeyDown={(e) => {
          if (showSkills) {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSkillIdx((i) => (i + 1) % filteredSkills.length);
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSkillIdx((i) => (i - 1 + filteredSkills.length) % filteredSkills.length);
              return;
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
              e.preventDefault();
              applySkill(filteredSkills[skillIdx]);
              return;
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              setSkillMenuOpen(false);
              return;
            }
          }
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
          }
        }}
      />

      <div className="composer-bar">
        <div className="composer-tools">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) addFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className={`icon-btn${skillMenuOpen ? ' active' : ''}`}
            title="Insert skill (/)"
            onClick={() => setSkillMenuOpen((v) => !v)}
          >
            <Icon name="skills" size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Attach file or image (<= 15 MiB)"
            onClick={() => fileInputRef.current?.click()}
          >
            <Icon name="attach" size={16} />
          </button>

          {onChangeModel && (
            <div ref={modelWrapRef} className="composer-model-wrap">
              <button
                type="button"
                className="composer-model-btn"
                disabled={session.state === 'working'}
                aria-haspopup="listbox"
                aria-expanded={modelMenuOpen}
                title={`Model: ${session.model}`}
                onClick={() => setModelMenuOpen((v) => !v)}
              >
                <span>{shortModelName(session.model)}</span>
                <span className="composer-model-caret" aria-hidden="true">·</span>
              </button>
              {modelMenuOpen && (
                <div className="composer-model-menu" role="listbox" aria-label="Select model">
                  {modelOptions.map((m) => {
                    const selected = m === session.model;
                    const prov = modelProvider(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={`composer-model-item${selected ? ' selected' : ''}`}
                        onClick={() => {
                          onChangeModel(m);
                          setModelMenuOpen(false);
                        }}
                      >
                        <span>{shortModelName(m)}</span>
                        {prov && <span className="composer-model-provider">{prov}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {!compact && session.state === 'working' && (
            <span className="composer-hint">Session working — sending queues a steering card</span>
          )}
        </div>

        <div className="composer-actions">
          <TurnButton
            canStop={canStop}
            sending={session.state === 'working' && !canStop}
            disabled={
              (!text.trim() && validAttachments.length === 0 && inlineComments.length === 0) ||
              hasErrorAttachment
            }
            turns={turns}
            onSend={handleSend}
            onStop={onInterrupt}
          />
        </div>
      </div>
    </div>
  );
}
