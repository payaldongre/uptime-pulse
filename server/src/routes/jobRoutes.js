const express = require('express');
const {
  createJob,
  listJobs,
  getJob,
  updateJob,
  togglePause,
  deleteJob,
} = require('../controllers/jobController');
const { validateCreateJob, validateUpdateJob } = require('../middleware/validateJob');

const router = express.Router();

router.post('/', validateCreateJob, createJob);
router.get('/', listJobs);
router.get('/:id', getJob);
router.put('/:id', validateUpdateJob, updateJob);
router.patch('/:id/pause', togglePause);
router.delete('/:id', deleteJob);

module.exports = router;
