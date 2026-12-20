const MINUTE_IN_MS = 60 * 1000;
const HOUR_IN_MS = 60 * MINUTE_IN_MS;
const DAY_IN_MS = 24 * HOUR_IN_MS;

// Formats a timestamp as a short label like "3 min ago" so last pings are easy to scan.
export function formatRelativeTime(dateString) {
  if (!dateString) {
    return 'Never';
  }

  const date = new Date(dateString);
  const elapsedMs = Date.now() - date.getTime();

  if (Number.isNaN(elapsedMs)) {
    return 'Unknown';
  }

  if (elapsedMs < MINUTE_IN_MS) {
    return 'Just now';
  }

  if (elapsedMs < HOUR_IN_MS) {
    return `${Math.floor(elapsedMs / MINUTE_IN_MS)} min ago`;
  }

  if (elapsedMs < DAY_IN_MS) {
    return `${Math.floor(elapsedMs / HOUR_IN_MS)} hr ago`;
  }

  return `${Math.floor(elapsedMs / DAY_IN_MS)} d ago`;
}

// Formats a timestamp as a readable local date and time for deadlines and ping history.
export function formatDateTime(dateString) {
  if (!dateString) {
    return 'Unknown';
  }

  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) {
    return 'Unknown';
  }

  return date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}
