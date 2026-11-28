
import express from 'express';
import session from 'express-session';
import passport from 'passport';
import eventRouter from './routes/events.js';
import authRouter from './routes/auth.js';
import path from 'node:path';
import { createUniversityRouter } from './routes/university.js';
import clubRouter from './routes/clubs.js';

export function createApp(options = {}) {
  const app = express();

  app.set('trust proxy', 1);
  app.get('/health', (req, res) => res.set('Cache-Control', 'no-store').json({ status: 'ok' }));

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: 'auto',
      sameSite: 'lax'
    }
  }));

  app.use(passport.initialize());
  app.use(passport.session());

  app.use(express.static(path.join(process.cwd(), 'src', 'public')));

  app.use('/auth/university', createUniversityRouter(options.sendVerificationEmail));
  app.use('/auth', authRouter);
  app.use('/api/clubs', clubRouter);
  app.use('/api', eventRouter);

  return app;
}
