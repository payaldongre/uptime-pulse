const STATUS_LABELS = {
  up: 'Up',
  late: 'Late',
  down: 'Down',
  paused: 'Paused',
  pending: 'Pending',
  unknown: 'Unknown',
};

// Shows a color-coded pill for a job status so the table can be scanned at a glance.
function StatusBadge({ status }) {
  const safeStatus = Object.prototype.hasOwnProperty.call(STATUS_LABELS, status)
    ? status
    : 'unknown';

  return (
    <span className={`status-badge status-${safeStatus}`}>
      <span className="status-dot" aria-hidden="true"></span>
      {STATUS_LABELS[safeStatus]}
    </span>
  );
}

export default StatusBadge;
