const byId = (id) => document.getElementById(id);
const authForm = byId('authForm');
const authPanel = byId('authPanel');
const authSubmit = byId('authSubmit');
const authMessage = byId('authMessage');
const eventsContainer = byId('eventsContainer');
const logoutBtn = byId('logoutBtn');
let currentUser = null;
let universityVerified = false;
let registering = false;
let editingEventId = null;
let loadedEvents = [];
let recommendationVersion = 0;
let mcpToken = null;
let eventsVersion = 0;
let attendeesVersion = 0;
let attendeesEventId = null;
let attendeesOffset = 0;
let attendanceVersion = 0;
let attendanceEventId = null;
let attendanceOffset = 0;
let attendanceBusy = false;
let loadedClubs = [];
let clubsLoaded = false;
let clubsVersion = 0;
let clubFeedVersion = 0;
let clubFeedId = null;
let clubFeedOffset = 0;
let announcementVersion = 0;
let announcementEventId = null;

function showMessage(text, isError = false) {
  byId('notification').textContent = text;
  byId('notification').className = `notification ${isError ? 'error' : 'success'}`;
}

async function request(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Request failed. Please try again.');
  return data;
}

function renderAuth(user) {
  eventsVersion += 1;
  closeAttendees();
  closeAttendance();
  closeClubFeed();
  closeAnnouncement();
  clubsVersion += 1;
  loadedClubs = [];
  clubsLoaded = false;
  resetRecommendations();
  currentUser = user;
  byId('eventView').value = 'all';
  byId('eventView').disabled = !user;
  byId('useRegistrationHistory').checked = false;
  byId('useRegistrationHistory').disabled = !user;
  byId('historyHelp').textContent = user
    ? 'Personalize using your past event registrations. These records stay within Club Events and are not sent to Gemini.'
    : 'Sign in to use your past registrations. These records stay within Club Events and are not sent to Gemini.';
  universityVerified = false;
  byId('createClubPanel').hidden = true;
  byId('clubName').value = '';
  byId('clubDescription').value = '';
  byId('createClubMessage').textContent = '';
  renderClubs();
  byId('universityPanel').hidden = !user;
  byId('universityForms').hidden = false;
  byId('universityStatus').textContent = 'Checking university verification...';
  byId('universityMessage').textContent = '';
  byId('universityEmail').value = '';
  byId('universityCode').value = '';
  clearMcpToken();
  byId('mcpPanel').hidden = true;
  byId('authStatus').textContent = user ? `Signed in as ${user.name || user.email}` : 'Not signed in';
  byId('showLoginBtn').hidden = Boolean(user);
  logoutBtn.hidden = !user;
  authPanel.hidden = Boolean(user);
  byId('createEventPanel').hidden = true;
  if (!user) {
    byId('createEventPanel').open = false;
    resetEventEditor();
    byId('createEventMessage').textContent = '';
  }
}

async function checkAuth() {
  try {
    const data = await request('/auth/me');
    renderAuth(data.user);
    await refreshUniversityStatus();
  } catch {
    renderAuth(null);
    byId('authStatus').textContent = 'Could not check sign-in. Try again.';
  }
}

async function refreshUniversityStatus() {
  if (!currentUser) return;
  const owner = currentUser.id;
  try {
    const data = await request('/auth/university');
    if (currentUser?.id !== owner) return;
    universityVerified = data.verified === true;
    byId('universityStatus').textContent = universityVerified ? `Verified university address: ${data.email}` : 'Verify your university email to unlock student features.';
    byId('universityForms').hidden = universityVerified;
    byId('createEventPanel').hidden = !universityVerified;
    byId('mcpPanel').hidden = !universityVerified;
    byId('createClubPanel').hidden = !universityVerified;
    renderClubs();
  } catch {
    if (currentUser?.id === owner) byId('universityStatus').textContent = 'Could not check university verification. Refresh to try again.';
  }
}
for (const [formId, buttonId, endpoint, fieldId, key] of [
  ['universityEmailForm', 'sendUniversityCode', 'request', 'universityEmail', 'email'],
  ['universityCodeForm', 'confirmUniversityCode', 'confirm', 'universityCode', 'code']
]) {
  byId(formId).addEventListener('submit', async event => {
    event.preventDefault();
    const owner = currentUser?.id;
    const button = byId(buttonId);
    button.disabled = true;
    byId(formId).setAttribute('aria-busy', 'true');
    const message = byId('universityMessage');
    message.className = 'form-message';
    message.textContent = endpoint === 'request' ? 'Sending code...' : 'Checking code...';
    try {
      await request(`/auth/university/${endpoint}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [key]: byId(fieldId).value.trim() }) });
      if (currentUser?.id !== owner) return;
      message.className = 'form-message success';
      if (endpoint === 'request') {
        message.textContent = 'Code sent. Check your university inbox and spam folder. Wait at least one minute before requesting another.';
        byId('universityCode').value = '';
        byId('universityCode').focus();
      } else {
        byId('universityCode').value = '';
        message.textContent = 'University email verified. Student features are now available.';
        await refreshUniversityStatus();
        await loadClubs();
        await loadEvents();
        byId('eventFormHeading').focus();
      }
    } catch (error) {
      if (currentUser?.id === owner) { message.className = 'form-message error'; message.textContent = error.message; }
    } finally {
      button.disabled = false;
      byId(formId).setAttribute('aria-busy', 'false');
    }
  });
}

byId('showLoginBtn').addEventListener('click', () => {
  authPanel.hidden = false;
  byId('email').focus();
});
byId('googleLoginBtn').addEventListener('click', () => { window.location.href = '/auth/google'; });

byId('toggleAuthBtn').addEventListener('click', () => {
  registering = !registering;
  byId('nameField').hidden = !registering;
  byId('name').disabled = !registering;
  byId('authTitle').textContent = registering ? 'Create your account' : 'Sign in to Club Events';
  authSubmit.textContent = registering ? 'Create account' : 'Sign in';
  byId('toggleAuthBtn').textContent = registering ? 'Already have an account? Sign in' : 'New here? Create an account';
  byId('password').autocomplete = registering ? 'new-password' : 'current-password';
  byId('password').minLength = registering ? 8 : 1;
  byId('password').value = '';
  byId('passwordHelp').textContent = registering ? 'Use at least 8 characters, up to 72 UTF-8 bytes.' : 'Enter your account password.';
  authMessage.textContent = '';
  byId('email').focus();
});

authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const password = byId('password').value;
  authMessage.className = 'form-message error';
  if (new TextEncoder().encode(password).length > 72) {
    authMessage.textContent = 'Password must be at most 72 UTF-8 bytes.';
    byId('password').focus();
    return;
  }
  const payload = { email: byId('email').value.trim(), password };
  if (registering) payload.name = byId('name').value.trim();
  authForm.setAttribute('aria-busy', 'true');
  authMessage.textContent = '';
  authSubmit.textContent = registering ? 'Creating account...' : 'Signing in...';
  const controls = [...authForm.elements, byId('toggleAuthBtn'), byId('googleLoginBtn')];
  controls.forEach((control) => { control.disabled = true; });
  let succeeded = false;
  try {
    const data = await request(registering ? '/auth/register' : '/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    renderAuth(data.user);
    await refreshUniversityStatus();
    byId('password').value = '';
    showMessage(registering ? 'Account created. You are now signed in.' : 'You are now signed in.');
    logoutBtn.focus();
    succeeded = true;
    await loadClubs();
    await loadEvents();
  } catch (error) {
    authMessage.textContent = error.message;
  } finally {
    controls.forEach((control) => { control.disabled = false; });
    byId('name').disabled = !registering;
    authForm.setAttribute('aria-busy', 'false');
    authSubmit.textContent = registering ? 'Create account' : 'Sign in';
    if (!succeeded) byId('password').focus();
  }
});

logoutBtn.addEventListener('click', async () => {
  logoutBtn.disabled = true;
  logoutBtn.textContent = 'Signing out...';
  try {
    await request('/auth/logout', { method: 'POST' });
    renderAuth(null);
    authMessage.textContent = '';
    byId('password').value = '';
    showMessage('You have signed out.');
    byId('email').focus();
    await loadClubs();
    await loadEvents();
  } catch (error) { showMessage(error.message, true); }
  finally { logoutBtn.disabled = false; logoutBtn.textContent = 'Sign out'; }
});

function resetEventEditor() {
  editingEventId = null;
  byId('createEventForm').reset();
  byId('eventClub').value = '';
  byId('eventFormHeading').textContent = 'Create an event';
  byId('createEventSubmit').textContent = 'Create event';
  byId('discardEventEdit').hidden = true;
}

byId('discardEventEdit').addEventListener('click', () => {
  resetEventEditor();
  byId('createEventMessage').textContent = '';
  byId('eventTitle').focus();
});

function editEvent(eventId) {
  const event = loadedEvents.find(item => item.id === eventId);
  if (!event || event.cancelled_at || event.organizer_id !== currentUser?.id) return;
  editingEventId = event.id;
  byId('eventFormHeading').textContent = 'Edit event';
  byId('createEventSubmit').textContent = 'Save changes';
  byId('discardEventEdit').hidden = false;
  byId('eventTitle').value = event.title;
  byId('eventDescription').value = event.description || '';
  byId('eventLocation').value = event.location || '';
  byId('eventCapacity').value = event.capacity;
  byId('eventClub').value = event.club_id ? String(event.club_id) : '';
  const date = new Date(event.date);
  const pad = value => String(value).padStart(2, '0');
  byId('eventDate').value = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  byId('createEventMessage').textContent = '';
  byId('createEventPanel').open = true;
  byId('eventTitle').focus();
}

byId('createEventForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = byId('createEventForm');
  const message = byId('createEventMessage');
  const button = byId('createEventSubmit');
  message.className = 'form-message error';
  message.textContent = '';
  const date = new Date(byId('eventDate').value);
  if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
    message.textContent = 'Choose a valid future date and time.';
    byId('eventDate').focus();
    return;
  }
  const payload = {
    title: byId('eventTitle').value.trim(),
    description: byId('eventDescription').value.trim(),
    date: date.toISOString(),
    location: byId('eventLocation').value.trim(),
    capacity: Number(byId('eventCapacity').value)
  };
  if (!byId('eventClub').disabled) {
    payload.clubId = byId('eventClub').value ? Number(byId('eventClub').value) : null;
  }
  const updateId = editingEventId;
  const controls = [...form.elements];
  controls.forEach(control => { control.disabled = true; });
  form.setAttribute('aria-busy', 'true');
  button.textContent = updateId ? 'Saving changes...' : 'Creating event...';
  try {
    const data = await request(updateId ? `/api/events/${updateId}` : '/api/events', {
      method: updateId ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    resetEventEditor();
    message.className = 'form-message success';
    message.textContent = updateId ? 'Event updated. Your changes are now visible.' : 'Event created. It is now visible in Campus Events.';
    showMessage(`${updateId ? 'Updated' : 'Created'} event: ${data.event.title}`);
    await loadEvents();
  } catch (error) { message.textContent = error.message; }
  finally {
    controls.forEach(control => { control.disabled = false; });
    form.setAttribute('aria-busy', 'false');
    renderClubOptions();
    button.textContent = editingEventId ? 'Save changes' : 'Create event';
    byId('eventTitle').focus();
  }
});

function formatEventDate(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
    : value;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function renderClubOptions() {
  const select = byId('eventClub');
  const selected = select.value;
  const owned = loadedClubs.filter(club => club.is_owner);
  select.replaceChildren();
  const none = document.createElement('option'); none.value = ''; none.textContent = 'No club'; select.appendChild(none);
  for (const club of owned) {
    const option = document.createElement('option'); option.value = String(club.id); option.textContent = club.name; select.appendChild(option);
  }
  select.value = owned.some(club => String(club.id) === selected) ? selected : '';
  select.disabled = !universityVerified || !clubsLoaded || !owned.length;
}
function renderClubs() {
  renderClubOptions();
  byId('clubsContainer').innerHTML = loadedClubs.map(club => `<article class="club-card" id="club-${Number(club.id)}" tabindex="-1">
    <h3 class="event-title">${escapeHtml(club.name)}</h3><p>${escapeHtml(club.description)}</p>
    <p class="muted">${Number(club.member_count)} member${club.member_count === 1 ? '' : 's'}${club.is_owner ? ' · Organized by you' : club.is_member ? ' · You are a member' : ''}</p>
    <div class="manage-actions">
      ${club.is_member ? `<button id="club-feed-button-${Number(club.id)}" type="button" data-club-action="feed" data-club-id="${Number(club.id)}">Read announcements</button>` : `<button type="button" data-club-action="join" data-club-id="${Number(club.id)}">${currentUser ? universityVerified ? 'Join club' : 'Verify university email' : 'Sign in to join'}</button>`}
      ${club.is_member && !club.is_owner ? `<button type="button" data-club-action="ask-leave" data-club-id="${Number(club.id)}">Leave club</button>` : ''}
    </div>
    ${club.is_member && !club.is_owner ? `<div class="club-leave-confirm" role="group" aria-label="Confirm leaving club" hidden><p>Leave this club? Your event registrations will be kept. Member announcements will no longer be available to this account.</p><div class="manage-actions"><button class="danger" type="button" data-club-action="leave" data-club-id="${Number(club.id)}">Confirm leave</button><button type="button" data-club-action="keep">Stay in club</button></div></div>` : ''}
  </article>`).join('');
}
async function loadClubs() {
  const version = ++clubsVersion;
  closeClubFeed();
  closeAnnouncement();
  byId('clubsContainer').setAttribute('aria-busy', 'true');
  byId('clubsStatus').textContent = 'Loading clubs...';
  try {
    const clubs = await request('/api/clubs');
    if (version !== clubsVersion) return;
    if (!Array.isArray(clubs)) throw new Error('Unexpected club list');
    loadedClubs = clubs;
    clubsLoaded = true;
    byId('clubsStatus').textContent = clubs.length ? `${clubs.length} club${clubs.length === 1 ? '' : 's'} found.` : 'No clubs yet. Verified students can create the first club.';
    renderClubs();
  } catch {
    if (version === clubsVersion) {
      loadedClubs = []; clubsLoaded = false; renderClubs();
      byId('clubsStatus').textContent = 'Could not load clubs. Try Refresh clubs.';
    }
  } finally { if (version === clubsVersion) byId('clubsContainer').setAttribute('aria-busy', 'false'); }
}
byId('refreshClubs').addEventListener('click', loadClubs);
byId('createClubForm').addEventListener('submit', async event => {
  event.preventDefault();
  const owner = currentUser?.id, version = clubsVersion;
  byId('createClubSubmit').disabled = true;
  byId('createClubForm').setAttribute('aria-busy', 'true');
  byId('createClubMessage').className = 'form-message';
  byId('createClubMessage').textContent = 'Creating club...';
  try {
    await request('/api/clubs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: byId('clubName').value.trim(), description: byId('clubDescription').value.trim() }) });
    if (currentUser?.id !== owner || version !== clubsVersion) return;
    byId('clubName').value = ''; byId('clubDescription').value = '';
    byId('createClubMessage').className = 'form-message success';
    byId('createClubMessage').textContent = 'Club created. You are its organizer and first member. Choose it in an event’s Club field to link an event.';
    await loadClubs();
    await loadEvents();
  } catch (error) { if (currentUser?.id === owner && version === clubsVersion) { byId('createClubMessage').className = 'form-message error'; byId('createClubMessage').textContent = error.message; } }
  finally { byId('createClubSubmit').disabled = false; byId('createClubForm').setAttribute('aria-busy', 'false'); }
});
byId('clubsContainer').addEventListener('click', async event => {
  const button = event.target.closest('[data-club-action]');
  if (!button || button.disabled) return;
  const clubId = Number(button.dataset.clubId), action = button.dataset.clubAction;
  if (action === 'feed') { await loadClubFeed(clubId); return; }
  const card = button.closest('.club-card');
  if (action === 'ask-leave') { card.querySelector('.club-leave-confirm').hidden = false; card.querySelector('[data-club-action="keep"]').focus(); return; }
  if (action === 'keep') { card.querySelector('.club-leave-confirm').hidden = true; card.querySelector('[data-club-action="ask-leave"]').focus(); return; }
  if (!['join', 'leave'].includes(action)) return;
  if (!currentUser) { authPanel.hidden = false; byId('email').focus(); showMessage('Sign in to join a club.', true); return; }
  if (action === 'join' && !universityVerified) { byId('universityEmail').focus(); showMessage('Verify your university email to join a club.', true); return; }
  const owner = currentUser.id, version = clubsVersion;
  button.disabled = true;
  button.textContent = action === 'join' ? 'Joining...' : 'Leaving...';
  try {
    await request(`/api/clubs/${clubId}/membership`, { method: action === 'join' ? 'POST' : 'DELETE' });
    if (currentUser?.id !== owner || version !== clubsVersion) return;
    showMessage(action === 'join' ? 'You joined the club. Event registration is separate.' : 'You left the club. Existing event registrations were kept.');
    await loadClubs();
    byId(`club-${clubId}`)?.focus();
  } catch (error) { if (currentUser?.id === owner && version === clubsVersion) { showMessage(error.message, true); button.disabled = false; button.textContent = action === 'join' ? 'Join club' : 'Confirm leave'; } }
});
function closeClubFeed(restoreFocus = false) {
  const oldId = clubFeedId;
  clubFeedVersion += 1; clubFeedId = null; clubFeedOffset = 0;
  byId('clubFeedItems').replaceChildren();
  byId('clubFeedItems').setAttribute('aria-busy', 'false');
  byId('clubFeedStatus').textContent = '';
  byId('clubFeedPanel').hidden = true;
  if (restoreFocus) (byId(`club-feed-button-${oldId}`) || byId('clubsHeading')).focus();
}
async function loadClubFeed(clubId, offset = 0) {
  const club = loadedClubs.find(row => row.id === clubId);
  if (!currentUser || !club?.is_member) return;
  const version = ++clubFeedVersion;
  clubFeedId = clubId; clubFeedOffset = offset;
  byId('clubFeedPanel').hidden = false;
  byId('clubFeedHeading').textContent = `${club.name}: event announcements`;
  const list = byId('clubFeedItems'); list.replaceChildren(); list.setAttribute('aria-busy', 'true');
  byId('clubFeedStatus').textContent = 'Loading announcements...';
  for (const id of ['previousClubFeed', 'nextClubFeed', 'refreshClubFeed']) byId(id).disabled = true;
  byId('clubFeedPanel').focus();
  try {
    const data = await request(`/api/clubs/${clubId}/announcements?offset=${offset}`);
    if (version !== clubFeedVersion) return;
    if (!Array.isArray(data.announcements)) throw new Error('Unexpected announcement list');
    byId('clubFeedStatus').textContent = data.total === 0 ? 'No event announcements yet.' : data.announcements.length ? `Showing ${data.offset + 1}-${data.offset + data.announcements.length} of ${data.total} announcements.` : 'No announcements on this page. Try Previous or Refresh.';
    list.setAttribute('start', String(data.offset + 1));
    for (const row of data.announcements) {
      const item = document.createElement('li');
      const title = document.createElement('h3'); title.className = 'event-title'; title.textContent = row.eventTitle;
      const meta = document.createElement('p'); meta.className = 'muted'; meta.textContent = `${formatEventDate(row.eventDate)} · ${row.eventLocation || 'Campus'}`;
      const message = document.createElement('p'); message.textContent = row.message;
      const published = document.createElement('p'); published.className = 'muted'; published.textContent = row.publishedAt ? `Published ${formatEventDate(row.publishedAt)}` : 'Published announcement';
      const note = document.createElement('p'); note.className = 'muted'; note.textContent = row.eventCancelledAt ? 'Event cancelled.' : row.currentClubId !== clubId ? 'Event is no longer linked to this club.' : Date.parse(row.eventDate) <= Date.now() ? 'This event has started.' : '';
      const link = document.createElement('a'); link.className = 'event-link'; link.href = `#event-${row.eventId}`; link.textContent = 'View event';
      item.append(title, meta, message, published, note, link); list.appendChild(item);
    }
    byId('previousClubFeed').disabled = offset === 0;
    byId('nextClubFeed').disabled = !data.hasMore;
  } catch (error) { if (version === clubFeedVersion) byId('clubFeedStatus').textContent = error.message; }
  finally { if (version === clubFeedVersion) { list.setAttribute('aria-busy', 'false'); byId('refreshClubFeed').disabled = false; } }
}
byId('closeClubFeed').addEventListener('click', () => closeClubFeed(true));
byId('refreshClubFeed').addEventListener('click', () => loadClubFeed(clubFeedId, clubFeedOffset));
byId('previousClubFeed').addEventListener('click', () => loadClubFeed(clubFeedId, Math.max(0, clubFeedOffset - 20)));
byId('nextClubFeed').addEventListener('click', () => loadClubFeed(clubFeedId, clubFeedOffset + 20));
function closeAnnouncement() {
  announcementVersion += 1; announcementEventId = null;
  byId('announcementPanel').hidden = true;
  byId('announcementMessage').value = '';
  byId('announcementStatus').textContent = '';
  byId('announcementForm').setAttribute('aria-busy', 'false');
  byId('publishAnnouncement').disabled = false;
}
function beginAnnouncement(eventId) {
  const event = loadedEvents.find(row => row.id === eventId);
  if (!universityVerified || !event || event.organizer_id !== currentUser?.id || !loadedClubs.some(club => club.id === event.club_id && club.is_owner)) return;
  closeAnnouncement(); announcementEventId = eventId;
  byId('announcementPanel').hidden = false;
  byId('announcementHeading').textContent = `Announce ${event.title}`;
  byId('announcementMessage').focus();
}
byId('cancelAnnouncement').addEventListener('click', () => { const id = announcementEventId; closeAnnouncement(); byId(`event-${id}`)?.focus(); });
byId('announcementForm').addEventListener('submit', async event => {
  event.preventDefault();
  const selected = loadedEvents.find(row => row.id === announcementEventId);
  if (!selected || !currentUser) return;
  const version = ++announcementVersion;
  byId('publishAnnouncement').disabled = true;
  byId('announcementForm').setAttribute('aria-busy', 'true');
  byId('announcementStatus').className = 'form-message';
  byId('announcementStatus').textContent = 'Publishing announcement...';
  try {
    await request(`/api/clubs/${selected.club_id}/announcements`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId: selected.id, message: byId('announcementMessage').value.trim() }) });
    if (version !== announcementVersion) return;
    closeAnnouncement(); showMessage('Announcement published in this club’s member feed.');
    await loadClubFeed(selected.club_id);
  } catch (error) { if (version === announcementVersion) { byId('announcementStatus').className = 'form-message error'; byId('announcementStatus').textContent = error.message; } }
  finally { if (version === announcementVersion) { byId('publishAnnouncement').disabled = false; byId('announcementForm').setAttribute('aria-busy', 'false'); } }
});

async function loadEvents() {
  const version = ++eventsVersion;
  closeAttendees();
  closeAttendance();
  closeAnnouncement();
  resetRecommendations();
  const params = new URLSearchParams();
  const q = byId('eventSearch').value.trim();
  const status = byId('eventStatus').value || 'all';
  const view = byId('eventView').value || 'all';
  if (q) params.set('q', q);
  if (status !== 'all') params.set('status', status);
  if (view !== 'all') params.set('view', view);
  byId('applyEventFilters').disabled = true;
  byId('eventResultsStatus').textContent = 'Finding events...';
  eventsContainer.setAttribute('aria-busy', 'true');
  eventsContainer.textContent = 'Loading events...';
  try {
    const events = await request(`/api/events${params.size ? '?' + params.toString() : ''}`);
    if (version !== eventsVersion) return;
    if (!Array.isArray(events)) throw new Error('Unexpected event list');
    loadedEvents = events;
    byId('eventResultsStatus').textContent = `${events.length} event${events.length === 1 ? '' : 's'} found.`;
    if (!events.length) { eventsContainer.textContent = 'No events match these filters. Try another search or clear the filters.'; return; }
    eventsContainer.innerHTML = events.map((event) => {
      const full = event.registration_count >= event.capacity;
      const registered = event.is_registered === true;
      const cancelled = Boolean(event.cancelled_at);
      const startsAt = Date.parse(event.date);
      const upcoming = Number.isFinite(startsAt) && startsAt > Date.now();
      const canCancelRegistration = event.can_cancel_registration === true;
      const canManage = currentUser && event.organizer_id === currentUser.id && !cancelled && new Date(event.date).getTime() > Date.now();
      const buttonText = cancelled ? 'Cancelled' : registered ? 'Registered' : !upcoming ? 'Registration closed' : full ? 'Event Full' : currentUser ? universityVerified ? 'Register' : 'Verify university email' : 'Sign in to register';
      return `<article class="event-card" id="event-${Number(event.id)}" tabindex="-1"><div>
        <h3 class="event-title">${escapeHtml(event.title)}</h3>
        <div class="event-meta"><div>${escapeHtml(formatEventDate(event.date))}</div><div>${escapeHtml(event.location || 'Campus')}</div></div>
        <p class="event-desc">${escapeHtml(event.description || '')}</p>${event.club_id ? `<p class="muted">Club: ${escapeHtml(loadedClubs.find(club => club.id === event.club_id)?.name || 'Campus club')}</p>` : ''}${cancelled ? '<p class="error">Event cancelled. Registration is closed.</p>' : ''}${currentUser && event.organizer_id === currentUser.id ? '<p class="muted">Organized by you</p>' : ''}</div><div>
        <span class="capacity-badge ${full ? 'full' : ''}">Registrations: ${Number(event.registration_count)} / ${Number(event.capacity)} ${full ? '(FULL)' : ''}</span><br>
        <button class="btn-register" data-event-id="${Number(event.id)}" ${cancelled || registered || full || !upcoming ? 'disabled' : ''}>${buttonText}</button>
        ${registered && !cancelled ? `<div class="registration-actions">
          <button type="button" data-action="ask-unregister" data-event-id="${Number(event.id)}" ${canCancelRegistration ? '' : 'disabled'}>Cancel my registration</button>
          <p class="muted">${canCancelRegistration
            ? `Cancel by ${escapeHtml(formatEventDate(event.registration_cancellation_deadline))} (24 hours before start).`
            : 'Registration cancellation is closed. You must cancel at least 24 hours before the event starts.'}</p>
        </div>
        <div class="registration-confirm" role="group" aria-label="Confirm your registration cancellation" hidden>
          <p>Cancel your registration for this event? Your place will become available to another student.</p>
          <div class="manage-actions">
            <button type="button" class="danger" data-action="confirm-unregister" data-event-id="${Number(event.id)}">Confirm registration cancellation</button>
            <button type="button" data-action="keep-registration">Keep my place</button>
          </div>
        </div>` : ''}
        ${currentUser && event.organizer_id === currentUser.id ? `<div class="manage-actions"><button id="attendee-button-${Number(event.id)}" type="button" data-action="view-attendees" data-event-id="${Number(event.id)}">View registrations</button><button id="attendance-button-${Number(event.id)}" type="button" data-action="view-attendance" data-event-id="${Number(event.id)}">Manage attendance</button></div>` : ''}
        ${canManage ? `<div class="manage-actions">
          ${universityVerified ? `<button type="button" data-action="edit" data-event-id="${Number(event.id)}">Edit event</button>` : ''}
          ${universityVerified && loadedClubs.some(club => club.id === event.club_id && club.is_owner) ? `<button type="button" data-action="announce-event" data-event-id="${Number(event.id)}">Announce to club</button>` : ''}
          <button type="button" class="danger" data-action="ask-cancel" data-event-id="${Number(event.id)}">Cancel event</button>
        </div>
        <div class="cancel-confirm" role="group" aria-label="Confirm event cancellation" hidden>
          <p>Cancel this event? Existing registrations will be kept, and further registration will close.</p>
          <div class="manage-actions">
            <button type="button" class="danger" data-action="confirm-cancel" data-event-id="${Number(event.id)}">Confirm cancellation</button>
            <button type="button" data-action="keep-event">Keep event</button>
          </div>
        </div>` : ''}
        </div></article>`;
    }).join('');
  } catch (error) {
    if (version === eventsVersion) {
      loadedEvents = [];
      eventsContainer.textContent = 'Could not load events. Try Find events again.';
      byId('eventResultsStatus').textContent = error.message;
    }
  } finally {
    if (version === eventsVersion) {
      eventsContainer.setAttribute('aria-busy', 'false');
      byId('applyEventFilters').disabled = false;
    }
  }
}

byId('eventFilters').addEventListener('submit', async event => { event.preventDefault(); await loadEvents(); });
byId('clearEventFilters').addEventListener('click', async () => {
  byId('eventSearch').value = '';
  byId('eventStatus').value = 'all';
  byId('eventView').value = 'all';
  await loadEvents();
  byId('eventSearch').focus();
});

function closeAttendance(restoreFocus = false) {
  const previousId = attendanceEventId;
  attendanceVersion += 1;
  attendanceEventId = null;
  attendanceOffset = 0;
  attendanceBusy = false;
  byId('attendanceList').replaceChildren();
  byId('attendanceList').setAttribute('aria-busy', 'false');
  byId('attendanceSummary').textContent = '';
  byId('attendanceStatus').textContent = '';
  byId('attendancePanel').hidden = true;
  if (restoreFocus) (byId(`attendance-button-${previousId}`) || byId('eventsTitle')).focus();
}

async function showAttendance(eventId, offset = 0) {
  const event = loadedEvents.find(item => item.id === eventId);
  if (!currentUser || !event || event.organizer_id !== currentUser.id) return;
  const version = ++attendanceVersion;
  attendanceEventId = eventId;
  attendanceOffset = offset;
  attendanceBusy = true;
  const panel = byId('attendancePanel'), list = byId('attendanceList');
  panel.hidden = false;
  byId('attendanceHeading').textContent = `Attendance for ${event.title}`;
  list.replaceChildren();
  list.setAttribute('aria-busy', 'true');
  byId('attendanceSummary').textContent = '';
  byId('attendanceStatus').textContent = 'Loading attendance...';
  byId('previousAttendance').disabled = true;
  byId('nextAttendance').disabled = true;
  byId('refreshAttendance').disabled = true;
  panel.focus();
  try {
    const data = await request(`/api/events/${eventId}/attendance?offset=${offset}`);
    if (version !== attendanceVersion) return;
    if (!Array.isArray(data.registrations)) throw new Error('Unexpected attendance list');
    byId('attendanceSummary').textContent = `${data.checkedIn} checked in / ${data.total} registered. ${data.reason || ''}`;
    byId('attendanceStatus').textContent = data.total === 0 ? 'No registrations yet.'
      : data.registrations.length ? `Showing ${data.offset + 1}-${data.offset + data.registrations.length} of ${data.total} registrations.`
      : 'No registrations on this page. Try the previous page or refresh.';
    list.setAttribute('start', String(data.offset + 1));
    for (const row of data.registrations) {
      const item = document.createElement('li'), name = document.createElement('strong');
      name.textContent = row.name;
      const registered = document.createElement('div');
      registered.className = 'muted';
      registered.textContent = row.registeredAt ? `Registered ${formatEventDate(row.registeredAt)}` : 'Registration time unavailable';
      const status = document.createElement('div');
      status.textContent = row.checkedInAt ? `Checked in ${formatEventDate(row.checkedInAt)}` : 'Not recorded';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = row.checkedInAt ? 'Undo check-in' : 'Mark attended';
      button.setAttribute('aria-label', `${button.textContent}: ${row.name}`);
      button.disabled = data.canMark !== true;
      button.addEventListener('click', async () => {
        if (version !== attendanceVersion || attendanceBusy || button.disabled) return;
        attendanceBusy = true;
        // Prevent another row/page action until the write has settled. Close/logout remain available.
        for (const control of list.querySelectorAll('button')) control.disabled = true;
        byId('previousAttendance').disabled = true;
        byId('nextAttendance').disabled = true;
        byId('refreshAttendance').disabled = true;
        byId('attendanceStatus').textContent = 'Saving attendance...';
        try {
          await request(`/api/events/${eventId}/attendance/${row.registrationId}`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ attended: !row.checkedInAt })
          });
          if (version !== attendanceVersion) return;
          await showAttendance(eventId, offset);
        } catch (error) {
          if (version !== attendanceVersion) return;
          // A disconnected response may still have reached the server. Reload before any retry.
          list.replaceChildren();
          byId('attendanceSummary').textContent = '';
          byId('attendanceStatus').textContent = `${error.message} Refresh attendance to check the saved state before retrying.`;
          byId('refreshAttendance').disabled = false;
        } finally {
          if (version === attendanceVersion) attendanceBusy = false;
        }
      });
      item.append(name, registered, status, button);
      list.appendChild(item);
    }
    byId('previousAttendance').disabled = offset === 0;
    byId('nextAttendance').disabled = !data.hasMore;
  } catch (error) {
    if (version === attendanceVersion) byId('attendanceStatus').textContent = error.message;
  } finally {
    if (version === attendanceVersion) {
      attendanceBusy = false;
      list.setAttribute('aria-busy', 'false');
      byId('refreshAttendance').disabled = false;
    }
  }
}
byId('closeAttendance').addEventListener('click', () => closeAttendance(true));
byId('refreshAttendance').addEventListener('click', () => showAttendance(attendanceEventId, attendanceOffset));
byId('previousAttendance').addEventListener('click', () => showAttendance(attendanceEventId, Math.max(0, attendanceOffset - 50)));
byId('nextAttendance').addEventListener('click', () => showAttendance(attendanceEventId, attendanceOffset + 50));

function closeAttendees(restoreFocus = false) {
  const previousId = attendeesEventId;
  attendeesVersion += 1;
  attendeesEventId = null;
  attendeesOffset = 0;
  byId('attendeesList').replaceChildren();
  byId('attendeesStatus').textContent = '';
  byId('attendeesPanel').hidden = true;
  byId('attendeesList').setAttribute('aria-busy', 'false');
  if (restoreFocus) (byId(`attendee-button-${previousId}`) || byId('eventsTitle')).focus();
}

async function showAttendees(eventId, offset = 0) {
  const event = loadedEvents.find(item => item.id === eventId);
  if (!currentUser || !event || event.organizer_id !== currentUser.id) return;
  const version = ++attendeesVersion;
  attendeesEventId = eventId;
  attendeesOffset = offset;
  const panel = byId('attendeesPanel');
  const list = byId('attendeesList');
  panel.hidden = false;
  byId('attendeesHeading').textContent = `Registrations for ${event.title}`;
  list.replaceChildren();
  list.setAttribute('aria-busy', 'true');
  byId('attendeesStatus').textContent = 'Loading registrations...';
  byId('previousAttendees').disabled = true;
  byId('nextAttendees').disabled = true;
  byId('refreshAttendees').disabled = true;
  panel.focus();
  try {
    const data = await request(`/api/events/${eventId}/attendees?offset=${offset}`);
    if (version !== attendeesVersion) return;
    if (!Array.isArray(data.attendees)) throw new Error('Unexpected attendee list');
    byId('attendeesStatus').textContent = data.total === 0 ? 'No registrations yet.'
      : data.attendees.length ? `Showing ${data.offset + 1}-${data.offset + data.attendees.length} of ${data.total} registrations.`
      : 'No registrations on this page. Try the previous page or refresh.';
    list.setAttribute('start', String(data.offset + 1));
    for (const attendee of data.attendees) {
      const item = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = attendee.name;
      const date = document.createElement('div');
      date.className = 'muted';
      date.textContent = attendee.registeredAt ? `Registered ${formatEventDate(attendee.registeredAt)}` : 'Registration time unavailable';
      item.append(name, date);
      list.appendChild(item);
    }
    byId('previousAttendees').disabled = offset === 0;
    byId('nextAttendees').disabled = !data.hasMore;
  } catch (error) {
    if (version === attendeesVersion) byId('attendeesStatus').textContent = error.message;
  } finally {
    if (version === attendeesVersion) {
      list.setAttribute('aria-busy', 'false');
      byId('refreshAttendees').disabled = false;
    }
  }
}
byId('closeAttendees').addEventListener('click', () => closeAttendees(true));
byId('refreshAttendees').addEventListener('click', () => showAttendees(attendeesEventId, attendeesOffset));
byId('previousAttendees').addEventListener('click', () => showAttendees(attendeesEventId, Math.max(0, attendeesOffset - 50)));
byId('nextAttendees').addEventListener('click', () => showAttendees(attendeesEventId, attendeesOffset + 50));

eventsContainer.addEventListener('click', async (event) => {
  const actionButton = event.target.closest('[data-action]');
  if (actionButton && !actionButton.disabled) {
    const card = actionButton.closest('.event-card');
    const eventId = Number(actionButton.dataset.eventId);
    const action = actionButton.dataset.action;
    if (action === 'view-attendees') await showAttendees(eventId);
    if (action === 'view-attendance') await showAttendance(eventId);
    if (action === 'edit') editEvent(eventId);
    if (action === 'announce-event') beginAnnouncement(eventId);
    if (action === 'ask-cancel') {
      const registrationConfirm = card.querySelector('.registration-confirm');
      if (registrationConfirm) registrationConfirm.hidden = true;
      card.querySelector('.cancel-confirm').hidden = false;
      card.querySelector('[data-action="keep-event"]').focus();
    }
    if (action === 'keep-event') {
      card.querySelector('.cancel-confirm').hidden = true;
      card.querySelector('[data-action="ask-cancel"]').focus();
    }
    if (action === 'ask-unregister') {
      const eventConfirm = card.querySelector('.cancel-confirm');
      if (eventConfirm) eventConfirm.hidden = true;
      card.querySelector('.registration-confirm').hidden = false;
      card.querySelector('[data-action="keep-registration"]').focus();
    }
    if (action === 'keep-registration') {
      card.querySelector('.registration-confirm').hidden = true;
      card.querySelector('[data-action="ask-unregister"]').focus();
    }
    if (action === 'confirm-unregister') {
      card.querySelectorAll('button').forEach(control => { control.disabled = true; });
      card.setAttribute('aria-busy', 'true');
      actionButton.textContent = 'Cancelling registration...';
      try {
        await request(`/api/events/${eventId}/registration`, { method: 'DELETE' });
        showMessage('Your registration has been cancelled. Your place is now available.');
      } catch (error) { showMessage(error.message, true); }
      finally {
        await loadEvents();
        byId(`event-${eventId}`)?.focus();
      }
    }
    if (action === 'confirm-cancel') {
      const controls = [...card.querySelectorAll('button')];
      controls.forEach(control => { control.disabled = true; });
      actionButton.textContent = 'Cancelling...';
      try {
        await request(`/api/events/${eventId}/cancel`, { method: 'POST' });
        if (editingEventId === eventId) resetEventEditor();
        showMessage('Event cancelled. Existing registrations have been kept.');
      } catch (error) { showMessage(error.message, true); }
      finally { await loadEvents(); }
    }
    return;
  }
  const button = event.target.closest('.btn-register[data-event-id]');
  if (!button || button.disabled) return;
  if (!currentUser) {
    authPanel.hidden = false;
    byId('email').focus();
    showMessage('Please sign in before registering for an event.', true);
    return;
  }
  if (!universityVerified) {
    byId('universityEmail').focus();
    showMessage('Verify your university email before registering.', true);
    return;
  }
  button.disabled = true;
  button.textContent = 'Registering...';
  try {
    await request(`/api/events/${button.dataset.eventId}/register`, { method: 'POST' });
    showMessage('Successfully registered for the event!');
  } catch (error) { showMessage(error.message, true); }
  finally { await loadEvents(); }
});

function resetRecommendations() {
  recommendationVersion += 1;
  byId('recommendBtn').disabled = false;
  byId('recommendBtn').textContent = 'Get AI Recommendations';
  byId('recommendationsResult').setAttribute('aria-busy', 'false');
  byId('recommendationsResult').textContent = 'Choose your interests and get suggestions.';
}

function renderRecommendations(data) {
  const result = byId('recommendationsResult');
  if (!data || !Array.isArray(data.recommendations)) throw new Error('Unexpected recommendations');
  result.replaceChildren();
  const message = document.createElement('p');
  message.className = data.fallback ? 'recommendation-banner' : 'muted';
  message.textContent = data.fallback
    ? data.history?.status === 'applied'
      ? 'AI recommendations currently unavailable; showing campus events with local personalization.'
      : 'AI recommendations currently unavailable; showing upcoming events instead.'
    : data.recommendations.length ? 'Campus events selected for your interests.' : '';
  if (message.textContent) result.appendChild(message);
  if (data.history) {
    const historyNote = document.createElement('p');
    historyNote.className = 'muted';
    const messages = {
      applied: 'This list also uses topics from your past event registrations, matched privately within Club Events.',
      empty: 'No past event registrations found for this account. Suggestions use your interests and available events.',
      no_matches: 'No matches from your past registrations were found. Suggestions use your interests and available events.',
      unavailable: 'Past registrations could not be loaded. Suggestions use your interests and available events.',
      no_candidates: 'No upcoming events with places available to match against your past registrations.'
    };
    historyNote.textContent = messages[data.history.status] || 'Suggestions use your interests and available events.';
    result.appendChild(historyNote);
  }
  if (!data.recommendations.length) {
    const empty = document.createElement('p');
    empty.textContent = 'No upcoming events with places available. Check back after new events are added.';
    result.appendChild(empty);
    return;
  }
  const grid = document.createElement('div');
  grid.className = 'events-grid';
  for (const event of data.recommendations) {
    if (!Number.isSafeInteger(event.id)) continue;
    const card = document.createElement('article');
    card.className = 'recommendation-card';
    const heading = document.createElement('h3');
    heading.className = 'event-title';
    heading.textContent = event.title;
    const meta = document.createElement('p');
    meta.className = 'event-meta';
    meta.textContent = `${formatEventDate(event.date)} · ${event.location || 'Campus'}`;
    const places = document.createElement('p');
    places.className = 'muted';
    places.textContent = `${Math.max(0, event.capacity - event.registration_count)} places available`;
    const reason = document.createElement('p');
    const sourceLabel = event.match_source === 'history' ? 'Past registration match: '
      : event.match_source === 'interests' ? 'Interest match: '
      : event.match_source === 'upcoming' || data.fallback ? '' : 'AI match: ';
    reason.textContent = `${sourceLabel}${event.reason || ''}`;
    const link = document.createElement('a');
    link.className = 'event-link';
    link.href = `#event-${event.id}`;
    link.textContent = 'View event';
    card.append(heading, meta, places, reason, link);
    grid.appendChild(card);
  }
  result.appendChild(grid);
}

byId('recommendationInterests').addEventListener('input', resetRecommendations);
byId('useRegistrationHistory').addEventListener('change', resetRecommendations);
async function revealEventLink(event) {
  const link = event.target.closest('a.event-link');
  if (link) {
    event.preventDefault();
    const targetId = link.getAttribute('href').slice(1);
    if (!byId(targetId)) {
      byId('eventSearch').value = '';
      byId('eventStatus').value = 'all';
      byId('eventView').value = 'all';
      await loadEvents();
    }
    byId(targetId)?.focus();
  }
}
byId('recommendationsResult').addEventListener('click', revealEventLink);
byId('clubFeedItems').addEventListener('click', revealEventLink);
byId('recommendationForm').addEventListener('submit', async event => {
  event.preventDefault();
  const interests = byId('recommendationInterests').value.split(',').map(value => value.trim()).filter(Boolean);
  const result = byId('recommendationsResult');
  if (interests.length > 6 || interests.some(value => value.length > 80)) {
    result.textContent = 'Use up to six interests, each at most 80 characters.';
    return;
  }
  const version = ++recommendationVersion;
  const button = byId('recommendBtn');
  button.disabled = true;
  button.textContent = 'Finding events...';
  result.setAttribute('aria-busy', 'true');
  result.textContent = 'Finding campus events for you...';
  try {
    const data = await request('/api/recommendations', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userContext: { interests, ...(byId('useRegistrationHistory').checked ? { useHistory: true } : {}) } })
    });
    if (version === recommendationVersion) renderRecommendations(data);
  } catch {
    if (version === recommendationVersion) result.textContent = 'Could not load recommendations. Please try again.';
  } finally {
    if (version === recommendationVersion) {
      button.disabled = false;
      button.textContent = 'Get AI Recommendations';
      result.setAttribute('aria-busy', 'false');
    }
  }
});

function clearMcpToken() {
  mcpToken = null;
  byId('copyMcpToken').hidden = true;
  byId('revokeMcpToken').hidden = true;
  byId('mcpStatus').textContent = '';
}
byId('createMcpToken').addEventListener('click', async () => {
  const button = byId('createMcpToken');
  const owner = currentUser?.id;
  button.disabled = true;
  clearMcpToken();
  byId('mcpStatus').textContent = 'Creating access token...';
  try {
    const data = await request('/auth/mcp-token', { method: 'POST' });
    if (currentUser?.id !== owner) return;
    mcpToken = data.token;
    byId('copyMcpToken').hidden = false;
    byId('revokeMcpToken').hidden = false;
    byId('mcpStatus').textContent = `Access expires ${formatEventDate(data.expiresAt)}. Creating another token replaces this one.`;
  } catch (error) { byId('mcpStatus').textContent = error.message; }
  finally { button.disabled = false; }
});
byId('copyMcpToken').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(mcpToken);
    byId('mcpStatus').textContent = 'Token copied. Keep it private; it grants access to your account.';
  } catch { byId('mcpStatus').textContent = 'Clipboard access failed. Allow clipboard access and try again.'; }
});
byId('revokeMcpToken').addEventListener('click', async () => {
  const button = byId('revokeMcpToken');
  button.disabled = true;
  try {
    await request('/auth/mcp-token/revoke', { method: 'POST' });
    clearMcpToken();
    byId('mcpStatus').textContent = 'MCP access revoked.';
  } catch (error) { byId('mcpStatus').textContent = error.message; }
  finally { button.disabled = false; }
});

if (new URLSearchParams(window.location.search).get('login') === 'failed') {
  authMessage.className = 'form-message error';
  authMessage.textContent = 'Google sign-in failed. Try again or sign in with email and password.';
}
await checkAuth();
await loadClubs();
await loadEvents();
