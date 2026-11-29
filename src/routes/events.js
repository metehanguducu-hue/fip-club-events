import { getEventAttendance, setEventAttendance } from '../services/attendanceService.js';
import express from 'express';
import { registerUserForEvent, cancelEventRegistration, getEventsForUser, getEventById, createEvent, updateEvent, cancelEvent, getEventAttendees } from '../services/eventService.js';
import { getRecommendations } from '../services/recommendation.js';

const router = express.Router();

// Client-supplied demo emails and IDs are never authentication credentials.
function authenticateUser(req, res, next) {
  if (!req.isAuthenticated() || !req.user) {
    return res.status(401).json({ error: 'Unauthorized: Please sign in' });
  }
  next();
}

router.get('/events', (req, res) => {
  try {
    const events = getEventsForUser(req.user?.id, Date.now(), { q: req.query.q, status: req.query.status, view: req.query.view });
    // The response includes the current user's registration state.
    res.set('Cache-Control', 'private, no-store').json(events);
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ error: status === 500 ? 'Could not load events' : err.message });
  }
});

router.post('/events', authenticateUser, (req, res) => {
  try {
    const event = createEvent(req.user.id, req.body);
    res.status(201).json({ event });
  } catch (error) {
    const status = error.status || 500;
    res.status(status).json({ error: status === 500 ? 'Could not create event' : error.message });
  }
});

router.patch('/events/:id', authenticateUser, (req, res) => {
  try {
    const event = updateEvent(req.user.id, Number(req.params.id), req.body);
    res.json({ event });
  } catch (error) {
    const status = error.status || 500;
    res.status(status).json({ error: status === 500 ? 'Could not update event' : error.message });
  }
});

router.post('/events/:id/cancel', authenticateUser, (req, res) => {
  try {
    const event = cancelEvent(req.user.id, Number(req.params.id));
    res.json({ event });
  } catch (error) {
    const status = error.status || 500;
    res.status(status).json({ error: status === 500 ? 'Could not cancel event' : error.message });
  }
});

// Actor and timestamp come only from the trusted session and server clock.
router.get('/events/:id/attendance', authenticateUser, (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  try {
    res.json(getEventAttendance(req.user.id, Number(req.params.id), req.query.offset));
  } catch (error) {
    const status = error.status || 500;
    res.status(status).json({ error: status === 500 ? 'Could not load attendance' : error.message });
  }
});
router.put('/events/:id/attendance/:registrationId', authenticateUser, (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  try {
    res.json(setEventAttendance(req.user.id, Number(req.params.id), Number(req.params.registrationId), req.body));
  } catch (error) {
    const status = error.status || 500;
    res.status(status).json({ error: status === 500 ? 'Could not save attendance' : error.message });
  }
});

router.get('/events/:id/attendees', authenticateUser, (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  try {
    res.json(getEventAttendees(req.user.id, Number(req.params.id), req.query.offset));
  } catch (error) {
    const status = error.status || 500;
    res.status(status).json({ error: status === 500 ? 'Could not load attendees' : error.message });
  }
});

router.get('/events/:id', (req, res) => {
  try {
    const event = getEventById(req.params.id);
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }
    res.json(event);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/events/:id/register', authenticateUser, (req, res) => {
  try {
    const eventId = Number(req.params.id);
    const userId = req.user.id;

    const result = registerUserForEvent(userId, eventId);
    res.status(201).json({ success: true, message: 'Successfully registered', ...result });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ error: err.message });
  }
});

router.delete('/events/:id/registration', authenticateUser, (req, res) => {
  try {
    const result = cancelEventRegistration(req.user.id, Number(req.params.id));
    res.json({ ...result, message: 'Your registration has been cancelled' });
  } catch (error) {
    const status = error.status || 500;
    res.status(status).json({ error: status === 500 ? 'Could not cancel registration' : error.message });
  }
});

router.post('/recommendations', async (req, res) => {
  try {
    const userContext = req.body?.userContext || {};
    // Only Passport's session supplies the actor. Body IDs/history cannot select an account.
    const result = await getRecommendations(userContext, null, undefined, req.user?.id);
    res.set('Cache-Control', 'private, no-store').json(result);
  } catch (err) {
    const status = err.status === 400 || err.status === 401 ? err.status : 500;
    res.status(status).json({
      error: status === 500 ? 'Failed to get recommendations' : err.message
    });
  }
});

export default router;
