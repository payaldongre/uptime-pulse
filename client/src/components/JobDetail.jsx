import { useState } from 'react';
import StatusBadge from './StatusBadge.jsx';
import { formatDateTime, formatRelativeTime } from '../utils/formatTime.js';

// Shows one job's ping URL, curl snippet, timing facts, and recent ping history.
function JobDetail({ job, isLoading, error, onClose, onRetry }) {
  const [hasCopied, setHasCopied] = useState(false);
  const [copyError, setCopyError] = useState('');

  // Copies the ping URL to the clipboard and shows a short success or failure message.
  async function handleCopy() {
    if (!job) {
      return;
    }

    setCopyError('');

    try {
      await navigator.clipboard.writeText(job.pingUrl);
      setHasCopied(true);
    } catch {
      setHasCopied(false);
      setCopyError('Could not copy automatically. Select the URL and copy it manually.');
    }
  }

  // The panel can be opened before the first detail request has finished.
  if (!job && isLoading) {
    return (
      <section className="panel job-detail" aria-label="Job detail">
        <div className="state-box" role="status">
          <span className="spinner" aria-hidden="true"></span>
          <p>Loading job details...</p>
        </div>
      </section>
    );
  }

  // If the first detail request fails there is no job to show, so offer retry and close.
  if (!job && error) {
    return (
      <section className="panel job-detail" aria-label="Job detail">
        <div className="detail-header">
          <div>
            <p className="eyebrow">Job detail</p>
            <h2>Could not load this job</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-small" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-small btn-secondary" onClick={onRetry}>
            Retry
          </button>
        </div>
      </section>
    );
  }

  if (!job) {
    return null;
  }

  const pings = job.pings || [];
  const curlCommand = `curl -fsS "${job.pingUrl}"`;

  return (
    <section className="panel job-detail" aria-label={`Details for ${job.name}`}>
      <div className="detail-header">
        <div className="detail-title">
          <p className="eyebrow">Job detail</p>
          <h2>{job.name}</h2>
        </div>

        <div className="detail-header-actions">
          <StatusBadge status={job.status} />
          <button type="button" className="btn btn-ghost btn-small" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      {isLoading && <p className="refresh-note">Refreshing details...</p>}

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-small btn-secondary" onClick={onRetry}>
            Retry
          </button>
        </div>
      )}

      <div className="detail-grid">
        <div className="detail-item">
          <span className="detail-label">Interval</span>
          <span className="detail-value">Every {job.intervalMinutes} minutes</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">Grace period</span>
          <span className="detail-value">{job.graceMinutes} minutes</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">Last ping</span>
          <span className="detail-value">
            {job.lastPingAt ? formatDateTime(job.lastPingAt) : 'Never'}
          </span>
        </div>
        <div className="detail-item">
          <span className="detail-label">Next deadline</span>
          <span className="detail-value">{formatDateTime(job.nextDeadline)}</span>
        </div>
      </div>

      <div className="detail-section">
        <label className="detail-label" htmlFor="ping-url">
          Ping URL
        </label>
        <div className="copy-row">
          <input
            id="ping-url"
            className="ping-url-input"
            type="text"
            value={job.pingUrl}
            readOnly
            onFocus={(event) => event.target.select()}
          />
          <button type="button" className="btn btn-primary" onClick={handleCopy}>
            {hasCopied ? 'Copied!' : 'Copy'}
          </button>
        </div>
        {copyError && (
          <p className="field-error copy-error" role="alert">
            {copyError}
          </p>
        )}
      </div>

      <div className="detail-section">
        <p className="detail-label">Curl snippet</p>
        <pre className="curl-snippet">
          <code>{curlCommand}</code>
        </pre>
      </div>

      <div className="detail-section">
        <div className="history-header">
          <h3 className="history-title">Recent pings</h3>
          {pings.length > 0 && <span className="history-note">Newest first · last 20</span>}
        </div>

        {pings.length === 0 ? (
          <p className="muted">
            No pings received yet. Run the curl command above to send the first one.
          </p>
        ) : (
          <ul className="ping-list">
            {pings.map((ping) => (
              <li key={ping._id}>
                <span className="ping-relative">{formatRelativeTime(ping.receivedAt)}</span>
                <span className="ping-exact">{formatDateTime(ping.receivedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export default JobDetail;
