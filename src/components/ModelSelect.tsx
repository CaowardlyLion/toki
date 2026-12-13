import React from 'react';

export const AVAILABLE_MODELS = [
  'anthropic/claude-opus-5-5',
  'cbhq-openai/gpt-6.1-sol',
  'cbhq-google/gemini-4-hydrogen',
  'cbhq-openai/gpt-6.2-astra',
  'anthropic/claude-haiku-4-5',
];

export function ModelSelect({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled?: boolean;
  onChange: (model: string) => void;
}) {
  const options = AVAILABLE_MODELS.includes(value) ? AVAILABLE_MODELS : [value, ...AVAILABLE_MODELS];
  return (
    <select
      className="field-select"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Model"
    >
      {options.map((m) => (
        <option key={m} value={m}>
          {m}
        </option>
      ))}
    </select>
  );
}
