import { useState } from 'react';

const NAME_MIN_LENGTH = 2;
const NAME_MAX_LENGTH = 60;
const INTERVAL_MIN = 1;
const INTERVAL_MAX = 10080;
const GRACE_MIN = 0;
const GRACE_MAX = 1440;

// Checks whether a form value is a whole number inside the allowed range.
function isWholeNumberInRange(value, min, max) {
  if (String(value).trim() === '') {
    return false;
  }

  const numberValue = Number(value);
  return Number.isInteger(numberValue) && numberValue >= min && numberValue <= max;
}

// Validates all three fields and returns one readable message per invalid field.
function validateJobForm(name, intervalMinutes, graceMinutes) {
  const errors = {};
  const trimmedName = name.trim();

  if (trimmedName.length < NAME_MIN_LENGTH || trimmedName.length > NAME_MAX_LENGTH) {
    errors.name = `Name must be between ${NAME_MIN_LENGTH} and ${NAME_MAX_LENGTH} characters.`;
  }

  if (!isWholeNumberInRange(intervalMinutes, INTERVAL_MIN, INTERVAL_MAX)) {
    errors.intervalMinutes = `Interval must be a whole number from ${INTERVAL_MIN} to ${INTERVAL_MAX}.`;
  }

  if (!isWholeNumberInRange(graceMinutes, GRACE_MIN, GRACE_MAX)) {
    errors.graceMinutes = `Grace must be a whole number from ${GRACE_MIN} to ${GRACE_MAX}.`;
  }

  return errors;
}

// Renders the Add job form, validates locally, and hands clean values to App for saving.
function JobForm({ onCreate }) {
  const [name, setName] = useState('');
  const [intervalMinutes, setIntervalMinutes] = useState('');
  const [graceMinutes, setGraceMinutes] = useState('5');
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Checks the fields, sends the job to App, and resets the form only after a successful save.
  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError('');

    const nextErrors = validateJobForm(name, intervalMinutes, graceMinutes);
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);

    try {
      await onCreate({
        name: name.trim(),
        intervalMinutes: Number(intervalMinutes),
        graceMinutes: Number(graceMinutes),
      });

      setName('');
      setIntervalMinutes('');
      setGraceMinutes('5');
      setErrors({});
    } catch (error) {
      setSubmitError(error.message || 'Could not add the job. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="add-job-heading">
      <form className="job-form" onSubmit={handleSubmit} noValidate>
        <div className="form-header">
          <h2 id="add-job-heading">Add a job</h2>
          <p>
            Create a heartbeat for any scheduled task. You will get a unique ping URL to call
            after the job succeeds.
          </p>
        </div>

        <div className="form-grid">
          <div className="form-field">
            <label htmlFor="job-name">Job name</label>
            <input
              id="job-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Nightly database backup"
              autoComplete="off"
              aria-invalid={errors.name ? 'true' : 'false'}
              aria-describedby={errors.name ? 'job-name-error' : undefined}
            />
            {errors.name && (
              <p className="field-error" id="job-name-error" role="alert">
                {errors.name}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="job-interval">Interval (minutes)</label>
            <input
              id="job-interval"
              type="number"
              min={INTERVAL_MIN}
              max={INTERVAL_MAX}
              step="1"
              value={intervalMinutes}
              onChange={(event) => setIntervalMinutes(event.target.value)}
              placeholder="60"
              aria-invalid={errors.intervalMinutes ? 'true' : 'false'}
              aria-describedby={errors.intervalMinutes ? 'job-interval-error' : undefined}
            />
            {errors.intervalMinutes && (
              <p className="field-error" id="job-interval-error" role="alert">
                {errors.intervalMinutes}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="job-grace">Grace (minutes)</label>
            <input
              id="job-grace"
              type="number"
              min={GRACE_MIN}
              max={GRACE_MAX}
              step="1"
              value={graceMinutes}
              onChange={(event) => setGraceMinutes(event.target.value)}
              placeholder="5"
              aria-invalid={errors.graceMinutes ? 'true' : 'false'}
              aria-describedby={errors.graceMinutes ? 'job-grace-error' : undefined}
            />
            {errors.graceMinutes && (
              <p className="field-error" id="job-grace-error" role="alert">
                {errors.graceMinutes}
              </p>
            )}
          </div>
        </div>

        {submitError && (
          <p className="form-error" role="alert">
            {submitError}
          </p>
        )}

        <div className="form-footer">
          <p className="form-hint">
            Grace is the extra time allowed after the deadline before a job is marked down.
          </p>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            {isSubmitting ? 'Adding job...' : 'Add job'}
          </button>
        </div>
      </form>
    </section>
  );
}

export default JobForm;
