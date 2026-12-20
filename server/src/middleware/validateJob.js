const NAME_MIN_LENGTH = 2;
const NAME_MAX_LENGTH = 60;
const INTERVAL_MIN = 1;
const INTERVAL_MAX = 10080;
const GRACE_MIN = 0;
const GRACE_MAX = 1440;

// Checks that a value is a real JSON number, a whole number, and inside the allowed range.
function isWholeNumberInRange(value, min, max) {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}

// Validates raw job input once for both create and update, returning readable errors and safe fields.
function checkJobFields(body, isUpdate) {
  const details = [];
  const cleanBody = {};

  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { details: ['Request body must be a JSON object'], cleanBody };
  }

  const hasName = Object.prototype.hasOwnProperty.call(body, 'name');
  const hasInterval = Object.prototype.hasOwnProperty.call(body, 'intervalMinutes');
  const hasGrace = Object.prototype.hasOwnProperty.call(body, 'graceMinutes');

  if (!isUpdate && !hasName) {
    details.push('Name is required');
  } else if (hasName) {
    const trimmedName = typeof body.name === 'string' ? body.name.trim() : '';

    if (trimmedName.length < NAME_MIN_LENGTH || trimmedName.length > NAME_MAX_LENGTH) {
      details.push(`Name must be between ${NAME_MIN_LENGTH} and ${NAME_MAX_LENGTH} characters`);
    } else {
      cleanBody.name = trimmedName;
    }
  }

  if (!isUpdate && !hasInterval) {
    details.push('Interval is required');
  } else if (hasInterval) {
    if (!isWholeNumberInRange(body.intervalMinutes, INTERVAL_MIN, INTERVAL_MAX)) {
      details.push(`Interval must be a whole number between ${INTERVAL_MIN} and ${INTERVAL_MAX}`);
    } else {
      cleanBody.intervalMinutes = body.intervalMinutes;
    }
  }

  if (hasGrace) {
    if (!isWholeNumberInRange(body.graceMinutes, GRACE_MIN, GRACE_MAX)) {
      details.push(`Grace must be a whole number between ${GRACE_MIN} and ${GRACE_MAX}`);
    } else {
      cleanBody.graceMinutes = body.graceMinutes;
    }
  }

  // An update with nothing editable in it is a client mistake, so explain what is accepted.
  if (isUpdate && details.length === 0 && Object.keys(cleanBody).length === 0) {
    details.push('Provide at least one field to update: name, intervalMinutes, or graceMinutes');
  }

  return { details, cleanBody };
}

// Validates a new job and keeps only fields a client is allowed to set.
function validateCreateJob(req, res, next) {
  const { details, cleanBody } = checkJobFields(req.body, false);

  if (details.length > 0) {
    return res.status(400).json({ error: 'Validation failed', details });
  }

  req.body = cleanBody;
  return next();
}

// Validates a partial job update and keeps only the editable fields.
function validateUpdateJob(req, res, next) {
  const { details, cleanBody } = checkJobFields(req.body, true);

  if (details.length > 0) {
    return res.status(400).json({ error: 'Validation failed', details });
  }

  req.body = cleanBody;
  return next();
}

module.exports = { validateCreateJob, validateUpdateJob };
