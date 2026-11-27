import { getDb } from './db.js';

export function insertEvent(organizerId, event) {
  return getDb().prepare(`
    INSERT INTO events (title, description, date, location, capacity, organizer_id)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(event.title, event.description, event.date, event.location, event.capacity, organizerId).lastInsertRowid;
}
