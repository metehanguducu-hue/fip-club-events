const byId = (id) => document.getElementById(id);
const authForm = byId('authForm');
const authPanel = byId('authPanel');
const authSubmit = byId('authSubmit');
const authMessage = byId('authMessage');
const eventsContainer = byId('eventsContainer');
const logoutBtn = byId('logoutBtn');
let currentUser = null;
let registering = false;
let editingEventId = null;
let loadedEvents = [];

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
  currentUser = user;
  byId('authStatus').textContent = user ? `Signed in as ${user.name || user.email}` : 'Not signed in';
  byId('showLoginBtn').hidden = Boolean(user);
  logoutBtn.hidden = !user;
  authPanel.hidden = Boolean(user);
  byId('createEventPanel').hidden = !user;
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
  } catch {
    renderAuth(null);
    byId('authStatus').textContent = 'Could not check sign-in. Try again.';
  }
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
    byId('password').value = '';
    showMessage(registering ? 'Account created. You are now signed in.' : 'You are now signed in.');
    logoutBtn.focus();
    succeeded = true;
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
    await loadEvents();
  } catch (error) { showMessage(error.message, true); }
  finally { logoutBtn.disabled = false; logoutBtn.textContent = 'Sign out'; }
});

function resetEventEditor() {
  editingEventId = null;
  byId('createEventForm').reset();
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

async function loadEvents() {
  eventsContainer.setAttribute('aria-busy', 'true');
  eventsContainer.textContent = 'Loading events...';
  try {
    const events = await request('/api/events');
    if (!Array.isArray(events)) throw new Error('Unexpected event list');
    loadedEvents = events;
    if (!events.length) { eventsContainer.textContent = 'No events found.'; return; }
    eventsContainer.innerHTML = events.map((event) => {
      const full = event.registration_count >= event.capacity;
      const registered = event.is_registered === true;
      const cancelled = Boolean(event.cancelled_at);
      const canManage = currentUser && event.organizer_id === currentUser.id && !cancelled && new Date(event.date).getTime() > Date.now();
      const buttonText = cancelled ? 'Cancelled' : registered ? 'Registered' : full ? 'Event Full' : currentUser ? 'Register' : 'Sign in to register';
      return `<article class="event-card"><div>
        <h3 class="event-title">${escapeHtml(event.title)}</h3>
        <div class="event-meta"><div>${escapeHtml(formatEventDate(event.date))}</div><div>${escapeHtml(event.location || 'Campus')}</div></div>
        <p class="event-desc">${escapeHtml(event.description || '')}</p>${cancelled ? '<p class="error">Event cancelled. Registration is closed.</p>' : ''}${currentUser && event.organizer_id === currentUser.id ? '<p class="muted">Organized by you</p>' : ''}</div><div>
        <span class="capacity-badge ${full ? 'full' : ''}">Registrations: ${Number(event.registration_count)} / ${Number(event.capacity)} ${full ? '(FULL)' : ''}</span><br>
        <button class="btn-register" data-event-id="${Number(event.id)}" ${cancelled || registered || full ? 'disabled' : ''}>${buttonText}</button>
        ${canManage ? `<div class="manage-actions">
          <button type="button" data-action="edit" data-event-id="${Number(event.id)}">Edit event</button>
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
  } catch { eventsContainer.textContent = 'Could not load events. Refresh the page to try again.'; }
  finally { eventsContainer.setAttribute('aria-busy', 'false'); }
}

eventsContainer.addEventListener('click', async (event) => {
  const actionButton = event.target.closest('[data-action]');
  if (actionButton && !actionButton.disabled) {
    const card = actionButton.closest('.event-card');
    const eventId = Number(actionButton.dataset.eventId);
    const action = actionButton.dataset.action;
    if (action === 'edit') editEvent(eventId);
    if (action === 'ask-cancel') {
      card.querySelector('.cancel-confirm').hidden = false;
      card.querySelector('[data-action="keep-event"]').focus();
    }
    if (action === 'keep-event') {
      card.querySelector('.cancel-confirm').hidden = true;
      card.querySelector('[data-action="ask-cancel"]').focus();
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
  button.disabled = true;
  button.textContent = 'Registering...';
  try {
    await request(`/api/events/${button.dataset.eventId}/register`, { method: 'POST' });
    showMessage('Successfully registered for the event!');
  } catch (error) { showMessage(error.message, true); }
  finally { await loadEvents(); }
});

byId('recommendBtn').addEventListener('click', async () => {
  const button = byId('recommendBtn');
  const result = byId('recommendationsResult');
  button.disabled = true;
  result.textContent = 'AI is thinking...';
  try {
    const data = await request('/api/recommendations', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userContext: { interests: ['Web Development', 'AI'] } })
    });
    result.textContent = data.fallback ? 'AI is unavailable. Showing fallback event suggestions.' : 'AI suggestions (not verified facts):';
    const details = document.createElement('div');
    details.style.whiteSpace = 'pre-wrap';
    details.textContent = (data.raw || JSON.stringify(data.recommendations, null, 2)).replace(/^#{1,6}\s+/gm, '').replace(/\*\*(.*?)\*\*/g, '$1');
    result.appendChild(details);
  } catch { result.textContent = 'Could not load AI recommendations. Please try again.'; }
  finally { button.disabled = false; }
});

if (new URLSearchParams(window.location.search).get('login') === 'failed') {
  authMessage.className = 'form-message error';
  authMessage.textContent = 'Google sign-in failed. Try again or sign in with email and password.';
}
await checkAuth();
await loadEvents();
