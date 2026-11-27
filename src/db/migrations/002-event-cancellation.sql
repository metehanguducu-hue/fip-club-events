-- Preserve events and their registrations when an organizer cancels an event.
ALTER TABLE events ADD COLUMN cancelled_at TEXT;
