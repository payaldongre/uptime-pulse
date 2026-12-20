// Creates an Error that carries an HTTP status, so controllers can report expected failures safely.
function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Answers unknown routes with JSON instead of Express's default HTML "Cannot GET" page.
function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

// Handles every error in one place so responses stay consistent and never include stack traces.
function errorHandler(err, req, res, next) {
  // If a response has already started, let Express close it with its built-in handler.
  if (res.headersSent) {
    return next(err);
  }

  // Malformed JSON is a client mistake, so report it as a 400 instead of a server error.
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }

  // Mongoose validation errors become the same { error, details } shape as request validation.
  if (err.name === 'ValidationError') {
    // Collect each field's readable message for the client.
    const details = Object.values(err.errors).map((fieldError) => fieldError.message);
    return res.status(400).json({ error: 'Validation failed', details });
  }

  // A CastError means a value could not be converted to the type the schema expects.
  if (err.name === 'CastError') {
    return res.status(400).json({ error: `Invalid value for ${err.path}` });
  }

  const status = err.status || 500;

  // Only expected (4xx) errors expose their message; unexpected errors get a generic message.
  const message = status >= 500 ? 'Internal server error' : err.message;

  // Log unexpected failures on the server for debugging, but never send the stack to the client.
  if (status >= 500) {
    console.error(err);
  }

  return res.status(status).json({ error: message });
}

module.exports = { createHttpError, notFoundHandler, errorHandler };
