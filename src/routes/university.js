import express from 'express';
import { universityStatus, requestUniversityCode, confirmUniversityCode } from '../services/universityService.js';

export function createUniversityRouter(sendEmail) {
  const router = express.Router();
  router.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (!req.isAuthenticated()) return res.status(401).json({ error: 'Please sign in' });
    // A session cookie plus an explicit JSON request is required for mutations.
    // HTML forms cannot send this media type; cross-origin scripts need CORS (not enabled).
    if (req.method !== 'GET' && !req.is('application/json')) return res.status(415).json({ error: 'Use a JSON request' });
    next();
  });
  const handle = fn => async (req, res) => {
    try { res.json(await fn(req)); }
    catch (error) {
      const status = error.status || 500;
      res.status(status).json({ error: status === 500 ? 'Verification temporarily unavailable' : error.message });
    }
  };
  router.get('/', handle(req => universityStatus(req.user.id)));
  router.post('/request', handle(req => requestUniversityCode(req.user.id, req.body?.email, sendEmail)));
  router.post('/confirm', handle(req => confirmUniversityCode(req.user.id, req.body?.code)));
  return router;
}
