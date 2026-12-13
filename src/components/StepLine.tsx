import React from 'react';

export function StepLine({ text }: { text?: string }) {
  if (!text) return null;
  return <div className="step-line">{text}</div>;
}
