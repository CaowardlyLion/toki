import { useEffect, useMemo, useState } from 'react';
import { tokiClient } from '../api.ts';
import { DEFAULT_AVAILABLE_MODELS } from '../mockData.ts';

export const AVAILABLE_MODELS: string[] = [...DEFAULT_AVAILABLE_MODELS];

export interface ModelSelectProps {
  value: string;
  models?: string[];
  disabled?: boolean;
  id?: string;
  className?: string;
  ariaLabel?: string;
  onChange: (model: string) => void;
}

export function ModelSelect({
  value,
  models,
  disabled,
  id,
  className,
  ariaLabel = 'Model',
  onChange,
}: ModelSelectProps) {
  const [runtimeModels, setRuntimeModels] = useState<string[]>(
    () => tokiClient.getState().availableModels,
  );

  useEffect(() => {
    if (models !== undefined) return;
    setRuntimeModels(tokiClient.getState().availableModels);
    return tokiClient.subscribe((nextState) => {
      setRuntimeModels(nextState.availableModels);
    });
  }, [models]);

  const options = useMemo(() => {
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
    const trimmedVal = value.trim();
    if (trimmedVal && !seen.has(trimmedVal)) {
      list.unshift(trimmedVal);
    }
    return list;
  }, [models, runtimeModels, value]);

  return (
    <select
      id={id}
      className={className ? `field-select ${className}` : 'field-select'}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      aria-label={ariaLabel}
    >
      <option value="">Default model</option>
      {options.map((m) => (
        <option key={m} value={m}>
          {m}
        </option>
      ))}
    </select>
  );
}
