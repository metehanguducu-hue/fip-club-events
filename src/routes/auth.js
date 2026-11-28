import express from 'express';
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import * as authService from '../services/authService.js';
import { issueMcpToken, revokeMcpSession } from '../services/toolAuthService.js';

const router = express.Router();

passport.use(new GoogleStrategy({
  clientID: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  callbackURL: `${process.env.PUBLIC_BASE_URL}/auth/google/callback`
}, (accessToken, refreshToken, profile, done) => {
  try {
    return done(null, authService.signInWithGoogle(profile) || false);
  } catch (error) {
    return done(error);
  }
}));

passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser((id, done) => {
  try { done(null, authService.findUserById(id) || false); }
  catch (error) { done(error); }
});

router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'] }));
router.get('/google/callback',
  passport.authenticate('google', { failureRedirect: '/?login=failed' }),
  (req, res) => res.redirect('/')
);

function finishLogin(req, res, next, user, status) {
  // Passport 0.7 regenerates and saves the session inside req.login.
  req.login(user, (error) => {
    if (error) return next(error);
    req.session.save((error) => {
      if (error) return next(error);
      res.status(status).json({ user });
    });
  });
}

function sendAuthError(res, next, error) {
  if (error.status === 400 || error.status === 409) {
    return res.status(error.status).json({ error: error.message });
  }
  next(error);
}

router.post('/register', async (req, res, next) => {
  try {
    const { email, password, name } = req.body || {};
    const user = await authService.registerUser(email, password, name);
    finishLogin(req, res, next, user, 201);
  } catch (error) { sendAuthError(res, next, error); }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    const user = await authService.validateUser(email, password);
    if (!user) return res.status(401).json({ error: 'Invalid email or password' });
    finishLogin(req, res, next, user, 200);
  } catch (error) { sendAuthError(res, next, error); }
});

router.get('/me', (req, res) => {
  res.set('Cache-Control', 'no-store').json({ user: req.user || null });
});

router.post('/mcp-token', (req, res, next) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'Please sign in' });
  try { res.set('Cache-Control', 'no-store').json(issueMcpToken(req.user.id, req.sessionID)); }
  catch (error) {
    const status = error.status || 500;
    res.status(status).json({ error: status === 500 ? 'Could not create MCP access' : error.message });
  }
});

router.post('/mcp-token/revoke', (req, res, next) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'Please sign in' });
  try { revokeMcpSession(req.sessionID); res.json({ success: true }); }
  catch (error) { next(error); }
});

router.post('/logout', (req, res, next) => {
  const tokenSession = req.sessionID;
  req.logout((error) => {
    if (error) return next(error);
    try { revokeMcpSession(tokenSession); } catch (error) { return next(error); }
    req.session.destroy((error) => {
      if (error) return next(error);
      res.clearCookie('connect.sid', { path: '/' });
      res.json({ success: true });
    });
  });
});

export default router;
