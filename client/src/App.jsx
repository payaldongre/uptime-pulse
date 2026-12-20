import { useEffect, useState } from 'react';
import JobForm from './components/JobForm.jsx';
import JobTable from './components/JobTable.jsx';
import JobDetail from './components/JobDetail.jsx';
import {
  createJob,
  deleteJob,
  getJob,
  getJobs,
  toggleJobPause,
} from './api/jobsApi.js';
import './App.css';

// Makes the job count read naturally ("1 job" instead of "1 jobs").
function formatJobCount(count) {
  return count === 1 ? '1 job' : `${count} jobs`;
}

// Holds the dashboard state: the polling job list, the selected job detail, and all job actions.
function App() {
  const [jobs, setJobs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [listRefreshKey, setListRefreshKey] = useState(0);
  const [refreshCount, setRefreshCount] = useState(0);
  const [actionError, setActionError] = useState('');
  const [busyJobId, setBusyJobId] = useState(null);

  const [selectedJobId, setSelectedJobId] = useState(null);
  const [selectedJob, setSelectedJob] = useState(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailRefreshKey, setDetailRefreshKey] = useState(0);

  // Fetches the job list on mount and every 10 seconds; the cleanup stops the timer on unmount.
  useEffect(() => {
    let isActive = true;

    // Fetches the job list for the first render and for each 10-second tick after that.
    async function refreshJobs() {
      try {
        const jobsData = await getJobs();

        if (!isActive) {
          return;
        }

        setJobs(jobsData);
        setListError('');
        setLastUpdatedAt(new Date());

        // A finished list refresh also tells an open detail panel to refresh its pings.
        setRefreshCount((count) => count + 1);
      } catch (error) {
        if (isActive) {
          setListError(error.message);
        }
      } finally {
        if (isActive) {
          setIsLoading(false);
        }
      }
    }

    refreshJobs();

    const intervalId = setInterval(refreshJobs, 10000);

    return () => {
      isActive = false;
      clearInterval(intervalId);
    };
  }, [listRefreshKey]);

  // Loads the selected job's pings when it is opened and again after each successful list refresh.
  useEffect(() => {
    if (!selectedJobId) {
      return undefined;
    }

    let isActive = true;

    // Fetches the selected job and its newest pings while keeping old details visible during refresh.
    async function refreshDetail() {
      setIsDetailLoading(true);
      setDetailError('');

      try {
        const jobData = await getJob(selectedJobId);

        if (isActive) {
          setSelectedJob(jobData);
        }
      } catch (error) {
        if (isActive) {
          setDetailError(error.message);
        }
      } finally {
        if (isActive) {
          setIsDetailLoading(false);
        }
      }
    }

    refreshDetail();

    return () => {
      isActive = false;
    };
  }, [selectedJobId, detailRefreshKey, refreshCount]);

  // Closes the detail panel if a successful refresh shows that the selected job no longer exists.
  useEffect(() => {
    if (!selectedJobId || isLoading) {
      return;
    }

    const jobStillExists = jobs.some((job) => job._id === selectedJobId);

    if (!jobStillExists) {
      setSelectedJobId(null);
      setSelectedJob(null);
      setDetailError('');
      setIsDetailLoading(false);
    }
  }, [jobs, selectedJobId, isLoading]);

  // Creates a job and adds it to the top of the table without waiting for the next poll.
  async function handleCreateJob(jobData) {
    const createdJob = await createJob(jobData);

    setJobs((previousJobs) => [createdJob, ...previousJobs]);
    setActionError('');
  }

  // Toggles a job's pause flag and replaces only that row with the server's updated job.
  async function handleTogglePause(jobId) {
    setActionError('');
    setBusyJobId(jobId);

    try {
      const updatedJob = await toggleJobPause(jobId);

      setJobs((previousJobs) =>
        previousJobs.map((job) => (job._id === jobId ? updatedJob : job))
      );

      // Refresh the open detail panel if it belongs to the job that was just changed.
      if (selectedJobId === jobId) {
        setRefreshCount((count) => count + 1);
      }
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusyJobId(null);
    }
  }

  // Asks for confirmation, deletes the job, and closes its detail panel if it was open.
  async function handleDeleteJob(jobId) {
    const jobToDelete = jobs.find((job) => job._id === jobId);
    const jobName = jobToDelete ? jobToDelete.name : 'this job';
    const confirmed = window.confirm(
      `Delete "${jobName}" and all of its ping history? This cannot be undone.`
    );

    if (!confirmed) {
      return;
    }

    setActionError('');
    setBusyJobId(jobId);

    try {
      await deleteJob(jobId);

      setJobs((previousJobs) => previousJobs.filter((job) => job._id !== jobId));

      if (selectedJobId === jobId) {
        setSelectedJobId(null);
        setSelectedJob(null);
        setDetailError('');
        setIsDetailLoading(false);
      }
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusyJobId(null);
    }
  }

  // Opens a job's detail panel and forces a fresh fetch even when View is clicked again.
  function handleViewJob(jobId) {
    setActionError('');
    setSelectedJobId(jobId);
    setSelectedJob(null);
    setDetailError('');
    setIsDetailLoading(false);
    setDetailRefreshKey((key) => key + 1);
  }

  // Hides the detail panel and clears any detail-specific error.
  function handleCloseDetail() {
    setSelectedJobId(null);
    setSelectedJob(null);
    setDetailError('');
    setIsDetailLoading(false);
  }

  // Retries the job list after an error by restarting the polling effect.
  function handleRetryList() {
    setListError('');

    if (jobs.length === 0) {
      setIsLoading(true);
    }

    setListRefreshKey((key) => key + 1);
  }

  // Retries the detail request without closing the panel.
  function handleRetryDetail() {
    setDetailError('');
    setDetailRefreshKey((key) => key + 1);
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-inner">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true"></div>
            <div>
              <h1>Heartbeat Monitor</h1>
              <p className="brand-subtitle">Dead-man&apos;s switch for your scheduled jobs</p>
            </div>
          </div>

          <div className="header-note">
            <span className="header-note-dot" aria-hidden="true"></span>
            Auto-refresh every 10 seconds
          </div>
        </div>
      </header>

      <main className="app-main">
        <JobForm onCreate={handleCreateJob} />

        <section className="panel jobs-panel" aria-labelledby="jobs-heading">
          <div className="panel-heading">
            <div>
              <h2 id="jobs-heading">Monitored jobs</h2>
              <p>
                {formatJobCount(jobs.length)}
                {lastUpdatedAt ? ` · Last updated ${lastUpdatedAt.toLocaleTimeString()}` : ''}
              </p>
            </div>
          </div>

          {actionError && (
            <div className="alert alert-error" role="alert">
              <span>{actionError}</span>
              <button
                type="button"
                className="btn btn-small btn-secondary"
                onClick={() => setActionError('')}
              >
                Dismiss
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="state-box" role="status">
              <span className="spinner" aria-hidden="true"></span>
              <p>Loading jobs...</p>
            </div>
          ) : listError && jobs.length === 0 ? (
            <div className="state-box state-error" role="alert">
              <h3>Could not load jobs</h3>
              <p>{listError}</p>
              <button type="button" className="btn btn-primary" onClick={handleRetryList}>
                Retry
              </button>
            </div>
          ) : jobs.length === 0 ? (
            <div className="state-box">
              <h3>No jobs yet</h3>
              <p>
                Add your first scheduled job above. It will show as pending until its first ping,
                then up once the job checks in.
              </p>
            </div>
          ) : (
            <>
              {listError && (
                <div className="alert alert-error" role="alert">
                  <span>Could not refresh jobs: {listError}</span>
                  <button
                    type="button"
                    className="btn btn-small btn-secondary"
                    onClick={handleRetryList}
                  >
                    Retry
                  </button>
                </div>
              )}

              <JobTable
                jobs={jobs}
                selectedJobId={selectedJobId}
                busyJobId={busyJobId}
                onView={handleViewJob}
                onTogglePause={handleTogglePause}
                onDelete={handleDeleteJob}
              />
            </>
          )}
        </section>

        {selectedJobId && (
          <JobDetail
            key={selectedJobId}
            job={selectedJob}
            isLoading={isDetailLoading || (!selectedJob && !detailError)}
            error={detailError}
            onClose={handleCloseDetail}
            onRetry={handleRetryDetail}
          />
        )}
      </main>
    </div>
  );
}

export default App;
