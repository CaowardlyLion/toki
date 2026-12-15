export function StepLine({
  text,
  className,
}: {
  text?: string | null;
  className?: string;
}) {
  const trimmed = text?.trim();
  if (!trimmed) return null;
  return (
    <div className={className ? `row-step ${className}` : 'row-step'} title={trimmed}>
      {trimmed}
    </div>
  );
}
