import express from 'express';
import { getClubsForUser, createClub, joinClub, leaveClub, publishClubAnnouncement, getClubAnnouncements } from '../services/clubService.js';

const router = express.Router();
router.use((req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
function authenticated(req, res, next) {
  if (!req.isAuthenticated() || !req.user) return res.status(401).json({ error: 'Please sign in' });
  next();
}
function respond(res, action, status = 200) {
  try { res.status(status).json(action()); }
  catch (error) { const code = error.status || 500; res.status(code).json({ error: code === 500 ? 'Could not complete club request' : error.message }); }
}
router.get('/', (req, res) => respond(res, () => getClubsForUser(req.user?.id)));
router.post('/', authenticated, (req, res) => respond(res, () => ({ club: createClub(req.user.id, req.body) }), 201));
router.post('/:id/membership', authenticated, (req, res) => respond(res, () => ({ club: joinClub(req.user.id, Number(req.params.id)) })));
router.delete('/:id/membership', authenticated, (req, res) => respond(res, () => leaveClub(req.user.id, Number(req.params.id))));
router.get('/:id/announcements', authenticated, (req, res) => respond(res, () => getClubAnnouncements(req.user.id, Number(req.params.id), req.query.offset)));
router.post('/:id/announcements', authenticated, (req, res) => respond(res, () => publishClubAnnouncement(req.user.id, Number(req.params.id), req.body), 201));
export default router;
