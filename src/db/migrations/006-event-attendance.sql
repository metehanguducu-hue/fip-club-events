-- Explicit organizer check-in; legacy registrations are never treated as attendance.
CREATE TABLE event_attendance (
  registration_id INTEGER PRIMARY KEY REFERENCES registrations(id) ON DELETE CASCADE,
  marked_by INTEGER NOT NULL REFERENCES users(id),
  checked_in_at TEXT NOT NULL
);
