import { useState } from 'react';
import type { ToolCallRecord } from '../../shared/types.ts';
import { htmlRenderInput } from '../../shared/toolCalls.ts';
import { tokiClient } from '../api.ts';
import { isAgentControlTool, toolPair } from '../toolLabels.ts';
import { usePresence } from '../usePresence.ts';
import { HtmlRender } from './HtmlRender.tsx';
import { Icon } from './icons.tsx';

export interface ToolCallFullDetails {
  input: Record<string, unknown>;
  output: string | null;
}

export function ToolCall({
  tool,
  sessionId,
  onLoadFull,
  defaultOpen = false,
}: {
  tool: ToolCallRecord;
  sessionId?: string;
  onLoadFull?: (toolCallId: string) => Promise<ToolCallFullDetails | null> | ToolCallFullDetails | null;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [loadingFull, setLoadingFull] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fullDetails, setFullDetails] = useState<ToolCallFullDetails | null>(null);
  const { mounted, closing } = usePresence(open);

  const effectiveInput = fullDetails?.input ?? tool.input ?? {};
  const hasOutputProp =
    fullDetails !== null
      ? fullDetails.output !== null
      : (tool.output !== undefined && tool.output !== null) ||
        (tool.result !== undefined && tool.result !== null);
  const effectiveOutput =
    fullDetails !== null
      ? fullDetails.output
      : tool.output !== undefined
        ? tool.output
        : tool.result ?? null;

  const { label, summary } = toolPair({ ...tool, input: effectiveInput });
  const isRunning = tool.status === 'running';
  const isError = tool.status === 'error' || Boolean(tool.isError);
  const isAgent = isAgentControlTool(tool.name, effectiveInput);
  const htmlRender = htmlRenderInput(tool.name, effectiveInput);
  const canLoadFull = Boolean(tool.truncated) && fullDetails === null;

  const handleLoadFull = async () => {
    if (loadingFull) return;
    setLoadingFull(true);
    setLoadError(null);
    try {
      let details: ToolCallFullDetails | null = null;
      if (onLoadFull) {
        details = await onLoadFull(tool.id);
      } else if (sessionId) {
        details = tokiClient.getToolCallDetails(sessionId, tool.id);
      } else if (tool.fullInput || tool.fullOutput !== undefined) {
        details = {
          input: tool.fullInput ?? tool.input,
          output: tool.fullOutput ?? tool.output ?? tool.result ?? null,
        };
      }
      if (details) {
        setFullDetails(details);
      } else {
        setLoadError('Full tool details unavailable.');
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load full details.');
    } finally {
      setLoadingFull(false);
    }
  };

  // Render html_render tool calls inline via HtmlRender
  if (htmlRender) {
    return (
      <div className={`tool-call-row tc-html${isError ? ' is-error' : ''}`}>
        {htmlRender.title && (
          <div className="tc-html-title">
            <span className="tc-label">{htmlRender.title}</span>
          </div>
        )}
        <HtmlRender html={htmlRender.html} title={htmlRender.title} />
      </div>
    );
  }

  return (
    <div
      className={`tool-call-row${isAgent ? ' tc-agent' : ''}${isRunning ? ' is-active' : ''}${isError ? ' is-error' : ''}`}
    >
      <button
        type="button"
        className={`tool-call-head${open ? ' open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        {isRunning && <Icon name="working" size={14} className="tool-call-status" />}
        {isError && <Icon name="error" size={14} className="tool-call-status" />}
        <span className="tc-label">{label}</span>
        {summary && <span className="tool-call-summary">{summary}</span>}
        {tool.durationMs !== undefined && (
          <span className="mini-head-meta tabular">{tool.durationMs}ms</span>
        )}
        <Icon name="chevron" size={14} className="row-chevron" />
      </button>
      {mounted && (
        <div className={`reveal${closing ? ' closing' : ''}`}>
          <div className="reveal-inner">
            <div className="tool-call-detail">
              <div className="tool-call-section">
                <span className="tool-call-key">Input</span>
                <pre className="tool-call-pre">{JSON.stringify(effectiveInput, null, 2)}</pre>
              </div>
              {hasOutputProp && (
                <div className="tool-call-section">
                  <span className="tool-call-key">Output</span>
                  {effectiveOutput === '' ? (
                    <div className="tc-empty-output">Empty output</div>
                  ) : (
                    <pre className="tool-call-pre">{effectiveOutput}</pre>
                  )}
                </div>
              )}
              {canLoadFull && (
                <div className="tc-load-full">
                  <button
                    type="button"
                    className="ghost small"
                    disabled={loadingFull}
                    onClick={handleLoadFull}
                  >
                    {loadingFull ? 'Loading full output…' : 'Load full input & output'}
                  </button>
                </div>
              )}
              {loadError && (
                <div className="tc-error-note" role="alert">
                  {loadError}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
