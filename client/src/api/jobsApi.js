const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

// Parses a JSON response and turns error statuses into readable Error messages.
async function readJsonResponse(response) {
  let data = null;

  try {
    data = await response.json();
  } catch {
    // Some server or proxy errors have no JSON body, so data stays null.
  }

  if (!response.ok) {
    if (data && Array.isArray(data.details) && data.details.length > 0) {
      throw new Error(data.details.join(' '));
    }

    throw new Error((data && data.error) || `Request failed with status ${response.status}`);
  }

  return data;
}

// Sends one request to the API and keeps fetch error handling in this single file.
async function request(path, options = {}) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, options);
  } catch {
    throw new Error('Cannot reach the API. Make sure the server is running and VITE_API_URL is correct.');
  }

  return readJsonResponse(response);
}

// Fetches every job for the dashboard table.
export async function getJobs() {
  return request('/api/jobs');
}

// Fetches one job together with its latest pings for the detail panel.
export async function getJob(jobId) {
  return request(`/api/jobs/${jobId}`);
}

// Creates a new job from the Add job form values.
export async function createJob(jobData) {
  return request('/api/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(jobData),
  });
}

// Flips a job between paused and active.
export async function toggleJobPause(jobId) {
  return request(`/api/jobs/${jobId}/pause`, {
    method: 'PATCH',
  });
}

// Deletes a job and all of its ping history.
export async function deleteJob(jobId) {
  return request(`/api/jobs/${jobId}`, {
    method: 'DELETE',
  });
}
