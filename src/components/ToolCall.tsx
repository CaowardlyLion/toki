import React, { useState } from 'react';
import type { ToolCallRecord } from '../../shared/types.ts';
import { Icon } from './Icons.tsx';
import { toolLabel, toolSummary } from '../toolLabels.ts';
import { usePresence } from '../usePresence.ts';

export function ToolCall({ tool }: { tool: ToolCallRecord }) {
  const [open, setOpen] = useState(false);
  const { mounted, closing } = usePresence(open);

  const summary = toolSummary(tool);
  const isRunning = tool.status === 'running';
  const isError = tool.status === 'error';

  return (
    <div className={`tool-call-row${isRunning ? ' is-active' : ''}${isError ? ' is-error' : ''}`}>
      <button
        type="button"
        className={`tool-call-head${open ? ' open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        {isRunning && <Icon name="working" size={13} className="tool-call-status" />}
        {isError && <Icon name="error" size={13} className="tool-call-status" />}
        <span className="tool-call-label">{toolLabel(tool.name)}</span>
        {summary && <span className="tool-call-summary">{summary}</span>}
        {tool.durationMs !== undefined && (
          <span className="mini-head-meta tabular">{tool.durationMs}ms</span>
        )}
        <Icon name="chevron" size={13} className="row-chevron" />
      </button>
      {mounted && (
        <div className={`reveal${closing ? ' closing' : ''}`}>
          <div className="reveal-inner">
            <div className="tool-call-detail">
              <div className="tool-call-section">
                <span className="tool-call-key">Input</span>
                <pre className="tool-call-pre">{JSON.stringify(tool.input, null, 2)}</pre>
              </div>
              {tool.output && (
                <div className="tool-call-section">
                  <span className="tool-call-key">Output</span>
                  <pre className="tool-call-pre">{tool.output}</pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
