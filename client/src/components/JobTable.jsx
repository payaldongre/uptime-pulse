import StatusBadge from './StatusBadge.jsx';
import { formatDateTime, formatRelativeTime } from '../utils/formatTime.js';

// Renders the jobs table with status, timing, and row actions for the dashboard.
function JobTable({ jobs, selectedJobId, busyJobId, onView, onTogglePause, onDelete }) {
  const actionsDisabled = busyJobId !== null;

  return (
    <div className="table-wrapper">
      <table className="jobs-table">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Status</th>
            <th scope="col">Last ping</th>
            <th scope="col">Next deadline</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => (
            <tr key={job._id} className={job._id === selectedJobId ? 'is-selected' : ''}>
              <td data-label="Name">
                <div className="cell-value">
                  <span className="job-name">{job.name}</span>
                  <span className="job-subtext">
                    Every {job.intervalMinutes} min · {job.graceMinutes} min grace
                  </span>
                </div>
              </td>

              <td data-label="Status">
                <div className="cell-value">
                  <StatusBadge status={job.status} />
                </div>
              </td>

              <td data-label="Last ping">
                <div className="cell-value time-cell">{formatRelativeTime(job.lastPingAt)}</div>
              </td>

              <td data-label="Next deadline">
                <div className="cell-value time-cell">{formatDateTime(job.nextDeadline)}</div>
              </td>

              <td data-label="Actions">
                <div className="cell-value action-buttons">
                  <button
                    type="button"
                    className="btn btn-small btn-secondary"
                    onClick={() => onView(job._id)}
                    disabled={actionsDisabled}
                    aria-label={`View details for ${job.name}`}
                  >
                    View
                  </button>
                  <button
                    type="button"
                    className="btn btn-small btn-secondary"
                    onClick={() => onTogglePause(job._id)}
                    disabled={actionsDisabled}
                    aria-label={job.isPaused ? `Resume ${job.name}` : `Pause ${job.name}`}
                  >
                    {job.isPaused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-small btn-danger"
                    onClick={() => onDelete(job._id)}
                    disabled={actionsDisabled}
                    aria-label={`Delete ${job.name}`}
                  >
                    Delete
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default JobTable;
