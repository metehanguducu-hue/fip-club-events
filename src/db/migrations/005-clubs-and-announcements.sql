-- Additive upgrade: existing events stay unassigned; accounts/proofs/registrations stay intact.
CREATE TABLE clubs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  organizer_id INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE club_memberships (
  club_id INTEGER NOT NULL REFERENCES clubs(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (club_id, user_id)
);
CREATE INDEX club_memberships_user ON club_memberships(user_id, club_id);

ALTER TABLE events ADD COLUMN club_id INTEGER REFERENCES clubs(id);
CREATE INDEX events_club ON events(club_id);

CREATE TABLE club_announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  club_id INTEGER NOT NULL REFERENCES clubs(id),
  event_id INTEGER NOT NULL REFERENCES events(id),
  author_id INTEGER NOT NULL REFERENCES users(id),
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX club_announcements_feed ON club_announcements(club_id, id DESC);
