// Tests never load .env or use live OAuth/model credentials.
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-only-session-secret-not-for-deployment';
process.env.GOOGLE_CLIENT_ID = 'local-test-client';
process.env.GOOGLE_CLIENT_SECRET = 'local-test-secret';
process.env.PUBLIC_BASE_URL = 'http://localhost:3001';
process.env.GEMINI_API_KEY = '';

// SMTP tests use a fake transport; never use an inherited real sender.
process.env.SMTP_USER = '';
process.env.SMTP_APP_PASSWORD = '';
