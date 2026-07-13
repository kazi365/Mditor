type Props = {
  title: string;
  body: string;
  okLabel: string;
  onClose: () => void;
};

export function AboutDialog({ title, body, okLabel, onClose }: Props) {
  return (
    <div className="dialog-overlay" role="dialog" aria-modal="true">
      <div className="dialog">
        <h2>{title}</h2>
        <p>{body}</p>
        <div className="dialog-actions">
          <button type="button" className="primary" onClick={onClose}>
            {okLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
