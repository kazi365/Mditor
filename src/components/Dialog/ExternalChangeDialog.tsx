type Props = {
  title: string;
  message: string;
  hint?: string;
  reloadLabel: string;
  keepLabel: string;
  onReload: () => void;
  onKeep: () => void;
};

export function ExternalChangeDialog({
  title,
  message,
  hint,
  reloadLabel,
  keepLabel,
  onReload,
  onKeep,
}: Props) {
  return (
    <div className="dialog-overlay" role="dialog" aria-modal="true">
      <div className="dialog">
        <h2>{title}</h2>
        <p>{message}</p>
        {hint ? <p>{hint}</p> : null}
        <div className="dialog-actions">
          <button type="button" onClick={onKeep}>
            {keepLabel}
          </button>
          <button type="button" className="primary" onClick={onReload}>
            {reloadLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
