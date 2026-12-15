import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MAX_UPLOAD_BYTES,
  type AgentSession,
  type InlineComment,
  type SkillEntry,
} from '../../shared/types.ts';
import { isNativePi } from '../../shared/sessionControls.ts';
import { tokiClient } from '../api.ts';
import { Icon } from './icons.tsx';
import { commentedMessage, useInlineComments } from './InlineComments.tsx';
import { AVAILABLE_MODELS } from './ModelSelect.tsx';
import { TurnButton } from './TurnButton.tsx';
import './transcript.css';

interface AttachmentDraft {
  id: string;
  name: string;
  file?: File;
  previewUrl?: string;
  dataUrl?: string;
  isImage: boolean;
  error?: string;
}

const SLASH_QUERY_RE = /^(?:skill:)?([\w-]*)$/;
const LEADING_SLASH_TOKEN_RE = /^(\s*)\/([^\s]*)/;

function shortModelName(model: string): string {
  if (!model) return 'Default model';
  const parts = model.split('/');
  return parts[parts.length - 1] || model;
}

function modelProvider(model: string): string | null {
  const idx = model.indexOf('/');
  return idx > 0 ? model.slice(0, idx) : null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function extractLeadingSlashQuery(text: string, caret: number | null): string | null {
  const m = LEADING_SLASH_TOKEN_RE.exec(text);
  if (!m) return null;
  const slashIdx = m[1].length;
  const token = m[2];
  const tokenEnd = slashIdx + 1 + token.length;

  // Match only while the user is editing the leading slash token (or when no trailing text exists)
  if (caret !== null) {
    if (caret < slashIdx + 1 || caret > tokenEnd) return null;
  } else if (tokenEnd < text.length) {
    return null;
  }

  const queryMatch = SLASH_QUERY_RE.exec(token);
  return queryMatch ? queryMatch[1].toLowerCase() : null;
}

function replaceLeadingSlashWithSkill(text: string, skillName: string): {
  nextText: string;
  nextCaret: number;
} {
  const prefix = `/skill:${skillName} `;
  const m = LEADING_SLASH_TOKEN_RE.exec(text);
  if (m && SLASH_QUERY_RE.test(m[2])) {
    const tokenEnd = m[1].length + 1 + m[2].length;
    const afterToken = text.slice(tokenEnd);
    const rest = afterToken.replace(/^[ \t]+/, '');
    const nextText = rest ? `${prefix}${rest}` : prefix;
    return { nextText, nextCaret: prefix.length };
  }
  const trimmedStart = text.trimStart();
  const nextText = trimmedStart ? `${prefix}${trimmedStart}` : prefix;
  return { nextText, nextCaret: prefix.length };
}

function extractClipboardFiles(dt: DataTransfer): File[] {
  if (dt.files && dt.files.length > 0) {
    return Array.from(dt.files);
  }
  const files: File[] = [];
  if (dt.items) {
    for (const item of Array.from(dt.items)) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
  }
  return files;
}

export interface ComposerProps {
  session?: AgentSession | null;
  skills?: SkillEntry[];
  models?: string[];
  compact?: boolean;
  placeholder?: string;
  disabled?: boolean;
  inlineComments?: InlineComment[];
  onRemoveComment?: (id: string) => void;
  onClearComments?: () => void;
  onSend: (
    text: string,
    images?: Array<{ name: string; url: string }>,
  ) => Promise<boolean | void> | boolean | void;
  onInterrupt?: () => Promise<void> | void;
  onChangeModel?: (model: string) => void;
  focusTrigger?: number;
  prefillText?: string | null;
  onConsumedPrefill?: () => void;
}

export function Composer({
  session,
  skills = [],
  models,
  compact = false,
  placeholder,
  disabled = false,
  inlineComments,
  onRemoveComment,
  onClearComments,
  onSend,
  onInterrupt,
  onChangeModel,
  focusTrigger = 0,
  prefillText,
  onConsumedPrefill,
}: ComposerProps) {
  const [text, setText] = useState('');
  const [caret, setCaret] = useState<number | null>(null);
  const [turns, setTurns] = useState(0);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<AttachmentDraft[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [skillMenuOpen, setSkillMenuOpen] = useState(false);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [skillIdx, setSkillIdx] = useState(0);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [runtimeModels, setRuntimeModels] = useState<string[]>(
    () => tokiClient.getState().availableModels,
  );

  const commentsCtx = useInlineComments();
  const useContextComments = inlineComments === undefined && !compact && commentsCtx.hasProvider;
  const activeComments = useContextComments ? commentsCtx.pendingComments : (inlineComments ?? []);
  const handleRemoveComment = useContextComments ? commentsCtx.removeComment : onRemoveComment;
  const handleClearComments = useContextComments ? commentsCtx.clearComments : onClearComments;

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const modelWrapRef = useRef<HTMLDivElement | null>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());

  const revokeUrl = useCallback((url?: string) => {
    if (!url) return;
    if (objectUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      objectUrlsRef.current.delete(url);
    }
  }, []);

  // Revoke any remaining preview object URLs on unmount
  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  // Keep runtime model list synced if caller does not pass `models`
  useEffect(() => {
    if (models !== undefined) return;
    setRuntimeModels(tokiClient.getState().availableModels);
    return tokiClient.subscribe((nextState) => {
      setRuntimeModels(nextState.availableModels);
    });
  }, [models]);

  useEffect(() => {
    if (focusTrigger > 0) {
      textareaRef.current?.focus();
    }
  }, [focusTrigger]);

  useEffect(() => {
    if (prefillText) {
      setText((prev) => (prev ? `${prev}\n${prefillText}` : prefillText));
      setCaret(null);
      setSlashDismissed(false);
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

  // Match slash skill queries ONLY on /^(?:skill:)?([\w-]*)$/ (leading slash token)
  const rawSlashQuery = useMemo(() => extractLeadingSlashQuery(text, caret), [text, caret]);
  const activeSlashQuery = slashDismissed ? null : rawSlashQuery;

  const filteredSkills = useMemo(() => {
    if (activeSlashQuery === null && !skillMenuOpen) return [];
    const q = activeSlashQuery ?? '';
    return skills.filter(
      (s) => s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q),
    );
  }, [skills, activeSlashQuery, skillMenuOpen]);

  const showSkills = (activeSlashQuery !== null || skillMenuOpen) && filteredSkills.length > 0;

  useEffect(() => {
    setSkillIdx(0);
  }, [activeSlashQuery, skillMenuOpen]);

  const modelOptions = useMemo(() => {
    const source =
      models !== undefined
        ? models
        : runtimeModels.length > 0
          ? runtimeModels
          : AVAILABLE_MODELS;
    const seen = new Set<string>();
    const list: string[] = [];
    for (const raw of source) {
      const m = raw.trim();
      if (m && !seen.has(m)) {
        seen.add(m);
        list.push(m);
      }
    }
    const current = session?.model?.trim();
    if (current && !seen.has(current)) {
      list.unshift(current);
    }
    return list;
  }, [models, runtimeModels, session?.model]);

  const addFiles = useCallback((files: FileList | File[]) => {
    const arr = Array.from(files);
    for (const f of arr) {
      const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      if (f.size > MAX_UPLOAD_BYTES) {
        setAttachments((prev) => [
          ...prev,
          { id, name: f.name, isImage: false, error: 'Exceeds 15 MiB limit' },
        ]);
        continue;
      }
      const isImage = f.type.startsWith('image/');
      const previewUrl = URL.createObjectURL(f);
      objectUrlsRef.current.add(previewUrl);
      setAttachments((prev) => [...prev, { id, name: f.name, file: f, previewUrl, isImage }]);

      if (isImage) {
        void readFileAsDataUrl(f)
          .then((dataUrl) => {
            if (!dataUrl) return;
            setAttachments((prev) =>
              prev.map((item) => (item.id === id ? { ...item, dataUrl } : item)),
            );
          })
          .catch(() => {
            // Keep previewUrl fallback if FileReader fails
          });
      }
    }
  }, []);

  const removeAttachment = useCallback(
    (attId: string) => {
      setAttachments((prev) => {
        const target = prev.find((x) => x.id === attId);
        if (target?.previewUrl) revokeUrl(target.previewUrl);
        return prev.filter((x) => x.id !== attId);
      });
    },
    [revokeUrl],
  );

  const applySkill = (skill: SkillEntry) => {
    const { nextText, nextCaret } = replaceLeadingSlashWithSkill(text, skill.name);
    setText(nextText);
    setCaret(nextCaret);
    setSkillMenuOpen(false);
    setSlashDismissed(false);
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const canStop =
    Boolean(onInterrupt) &&
    session?.state === 'working' &&
    isNativePi(session) &&
    Boolean(session.pluginControls?.canInterrupt) &&
    !text.trim() &&
    attachments.length === 0;

  const hasErrorAttachment = attachments.some((a) => Boolean(a.error));
  const validAttachments = attachments.filter((a) => !a.error && a.previewUrl);

  const handleSend = async () => {
    if (disabled || sending || hasErrorAttachment) return;
    const rawBody = text.trim();
    if (!rawBody && validAttachments.length === 0 && activeComments.length === 0) return;

    const body =
      activeComments.length > 0 ? commentedMessage(rawBody, activeComments) : rawBody;

    setSending(true);
    setSendError(null);

    try {
      let imagePayload: Array<{ name: string; url: string }> | undefined;
      if (validAttachments.length > 0) {
        imagePayload = await Promise.all(
          validAttachments.map(async (a) => {
            if (a.dataUrl) return { name: a.name, url: a.dataUrl };
            if (a.isImage && a.file) {
              try {
                const dataUrl = await readFileAsDataUrl(a.file);
                if (dataUrl) return { name: a.name, url: dataUrl };
              } catch {
                // Fall back to empty/name if FileReader fails
              }
            }
            return { name: a.name, url: a.previewUrl ?? '' };
          }),
        );
      }

      const result = await onSend(body, imagePayload);
      if (result === false) {
        return;
      }

      // Send succeeded: revoke all preview object URLs and reset draft state
      for (const att of attachments) {
        if (att.previewUrl) revokeUrl(att.previewUrl);
      }
      if (activeComments.length > 0) {
        handleClearComments?.();
      }
      setTurns((t) => t + 1);
      setText('');
      setCaret(null);
      setAttachments([]);
      setSkillMenuOpen(false);
      setSlashDismissed(false);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const resolvedPlaceholder =
    placeholder ??
    (session ? (session.isManager ? 'Message your manager' : `Message ${session.name}`) : 'Message…');

  return (
    <div
      className={`composer-box${compact ? ' composer-compact' : ''}${dragOver ? ' drag-over' : ''}`}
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

      {activeComments.length > 0 && (
        <div className="composer-comments-bar">
          {activeComments.map((c) => (
            <span key={c.id} className="comment-chip">
              <Icon name="comment" size={14} />
              <span className="comment-chip-text">
                “{c.quote.slice(0, 28)}”: {c.comment}
              </span>
              <button
                type="button"
                className="icon-btn comment-chip-remove"
                onClick={() => handleRemoveComment?.(c.id)}
                aria-label="Remove inline comment"
              >
                <Icon name="close" size={14} />
              </button>
            </span>
          ))}
        </div>
      )}

      {attachments.length > 0 && (
        <div className="composer-attachments">
          {attachments.map((att) => (
            <div key={att.id} className={`attach-thumb${att.error ? ' attach-error' : ''}`}>
              {att.isImage && att.previewUrl && <img src={att.previewUrl} alt={att.name} />}
              <span>{att.error ? `${att.name}: ${att.error}` : att.name}</span>
              <button
                type="button"
                className="icon-btn attach-remove"
                onClick={() => removeAttachment(att.id)}
                aria-label="Remove attachment"
              >
                <Icon name="close" size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {sendError && (
        <div className="composer-error" role="alert">
          {sendError}
        </div>
      )}

      <textarea
        ref={textareaRef}
        className="composer-textarea"
        rows={compact ? 2 : 1}
        disabled={disabled}
        placeholder={resolvedPlaceholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setCaret(e.target.selectionStart);
          setSlashDismissed(false);
          if (sendError) setSendError(null);
        }}
        onClick={(e) => setCaret(e.currentTarget.selectionStart)}
        onKeyUp={(e) => setCaret(e.currentTarget.selectionStart)}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onPaste={(e) => {
          const files = extractClipboardFiles(e.clipboardData);
          if (files.length > 0) {
            e.preventDefault();
            addFiles(files);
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
              const chosen = filteredSkills[skillIdx];
              if (chosen) applySkill(chosen);
              return;
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              setSkillMenuOpen(false);
              setSlashDismissed(true);
              return;
            }
          }
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            void handleSend();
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
          {skills.length > 0 && (
            <button
              type="button"
              className={`icon-btn${skillMenuOpen ? ' active' : ''}`}
              title="Insert skill (/)"
              aria-label="Insert skill"
              disabled={disabled}
              onClick={() => {
                setSlashDismissed(false);
                setSkillMenuOpen((v) => !v);
              }}
            >
              <Icon name="skills" size={16} />
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            title="Attach file or image (<= 15 MiB)"
            aria-label="Attach file or image"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
          >
            <Icon name="attach" size={16} />
          </button>

          {onChangeModel && session && (
            <div ref={modelWrapRef} className="composer-model-wrap">
              <button
                type="button"
                className="composer-model-btn"
                disabled={disabled || session.state === 'working'}
                aria-haspopup="listbox"
                aria-expanded={modelMenuOpen}
                title={`Model: ${session.model || 'Default model'}`}
                onClick={() => setModelMenuOpen((v) => !v)}
              >
                <span>{shortModelName(session.model)}</span>
                <span className="composer-model-caret" aria-hidden="true">
                  ·
                </span>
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

          {!compact && session?.state === 'working' && (
            <span className="composer-hint">Session working — sending queues a steering card</span>
          )}
        </div>

        <div className="composer-actions">
          <TurnButton
            canStop={canStop}
            sending={sending || (session?.state === 'working' && !canStop)}
            disabled={
              disabled ||
              sending ||
              (!text.trim() && validAttachments.length === 0 && activeComments.length === 0) ||
              hasErrorAttachment
            }
            turns={turns}
            onSend={() => void handleSend()}
            onStop={() => {
              void onInterrupt?.();
            }}
          />
        </div>
      </div>
    </div>
  );
}
