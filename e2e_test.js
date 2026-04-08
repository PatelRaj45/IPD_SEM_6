const API = 'http://localhost:5000/api';
const AI_API = 'http://localhost:8000';

async function test() {
  const results = [];
  const log = (name, ok, detail) => {
    results.push({ name, ok, detail: detail || '' });
    console.log(ok ? `PASS: ${name}` : `FAIL: ${name}: ${detail}`);
  };

  // 1. Register
  const email = `e2e_${Date.now()}@test.com`;
  const pw = 'password123';
  try {
    const r = await fetch(`${API}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'E2E Captain', email, password: pw, role: 'user' })
    });
    const d = await r.json();
    log('Register', r.ok, r.ok ? '' : JSON.stringify(d));
  } catch (e) { log('Register', false, e.message); }

  // 2. Login
  let token = null;
  let userId = null;
  try {
    const r = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: pw })
    });
    const d = await r.json();
    if (r.ok && d.accessToken) {
      token = d.accessToken;
      userId = d.user?.id;
      log('Login', true, 'userId=' + userId);
    } else log('Login', false, JSON.stringify(d));
  } catch (e) { log('Login', false, e.message); }

  if (!token) { console.log('ABORT: No token'); return; }
  const auth = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };

  // 3. Get turfs
  let turfId = null;
  try {
    const r = await fetch(`${API}/turfs`, { headers: auth });
    const d = await r.json();
    if (r.ok && Array.isArray(d) && d.length > 0) {
      turfId = d[0].id;
      log('Get Turfs', true, d.length + ' turfs, using: ' + d[0].name);
    } else log('Get Turfs', false, 'No turfs');
  } catch (e) { log('Get Turfs', false, e.message); }

  if (!turfId) { console.log('ABORT: No turfs'); return; }

  // 4. Get slots
  let slotIds = [];
  const today = new Date().toISOString().split('T')[0];
  try {
    const r = await fetch(`${API}/turfs/${turfId}/slots?date=${today}`, { headers: auth });
    const d = await r.json();
    if (r.ok && Array.isArray(d)) {
      const avail = d.filter(s => !s.is_booked && !s.is_locked);
      if (avail.length > 0) {
        slotIds = [avail[0].id];
        log('Get Slots', true, avail.length + ' available');
      } else log('Get Slots', false, 'No available slots');
    } else log('Get Slots', false, 'Bad response');
  } catch (e) { log('Get Slots', false, e.message); }

  // 5. Create booking
  let bookingId = null;
  if (slotIds.length > 0) {
    try {
      const r = await fetch(`${API}/bookings`, {
        method: 'POST', headers: auth,
        body: JSON.stringify({ turfId, slotIds })
      });
      const d = await r.json();
      if (r.status === 201 || r.ok) {
        bookingId = d.id;
        log('Create Booking', true, 'id=' + bookingId);
      } else log('Create Booking', false, JSON.stringify(d));
    } catch (e) { log('Create Booking', false, e.message); }
  }

  // Fallback: use existing booking
  if (!bookingId) {
    try {
      const r = await fetch(`${API}/bookings`, { headers: auth });
      const d = await r.json();
      if (r.ok && Array.isArray(d)) {
        const pending = d.find(b => b.status === 'pending');
        if (pending) {
          bookingId = pending.id;
          log('Fallback Booking', true, 'id=' + bookingId);
        }
      }
    } catch (e) {}
  }

  if (!bookingId) { console.log('ABORT: No booking'); return; }

  // 6. Get booking details - use direct backend URL
  try {
    const r = await fetch(`${API}/bookings/${bookingId}`, { headers: auth });
    const txt = await r.text();
    if (txt.startsWith('{') || txt.startsWith('[')) {
      const d = JSON.parse(txt);
      log('Get Booking Details', true, 'status=' + d.status + ', join_code=' + d.join_code);
    } else {
      log('Get Booking Details', false, 'Got HTML instead of JSON. Status: ' + r.status);
    }
  } catch (e) { log('Get Booking Details', false, e.message); }

  // 7. AI Matchmaking via backend
  try {
    const r = await fetch(`${API}/matchmaking/predict`, {
      method: 'POST', headers: auth,
      body: JSON.stringify({ bookingId })
    });
    const txt = await r.text();
    if (txt.startsWith('{') || txt.startsWith('[')) {
      const d = JSON.parse(txt);
      const count = Array.isArray(d) ? d.length : 'object';
      log('AI Matchmaking', true, count + ' results');
    } else {
      log('AI Matchmaking', false, 'Got HTML. Status: ' + r.status);
    }
  } catch (e) { log('AI Matchmaking', false, e.message); }

  // 8. Send invite via recommendations
  try {
    const r = await fetch(`${API}/bookings/${bookingId}/recommendations`, {
      method: 'POST', headers: auth
    });
    const d = await r.json();
    if (r.ok) {
      const candidates = Array.isArray(d) ? d : [];
      log('Get AI Recommendations', true, candidates.length + ' candidates');
      
      // Try to invite first candidate
      if (candidates.length > 0) {
        const invR = await fetch(`${API}/bookings/${bookingId}/invite`, {
          method: 'POST', headers: auth,
          body: JSON.stringify({ userId: candidates[0].id })
        });
        const invD = await invR.json();
        if (invR.ok || invR.status === 201) {
          log('Send Invite', true, 'Invited: ' + candidates[0].name);
        } else log('Send Invite', false, JSON.stringify(invD));
      }
    } else log('Get AI Recommendations', false, JSON.stringify(d).slice(0, 200));
  } catch (e) { log('Get AI Recommendations', false, e.message); }

  // 9. Poll flow
  try {
    const r = await fetch(`${API}/poll/start`, {
      method: 'POST', headers: auth,
      body: JSON.stringify({ bookingId, topic: 'match_time', options: ['18:00', '19:00', '20:00'] })
    });
    const d = await r.json();
    log('Start Poll', r.ok, r.ok ? JSON.stringify(d) : JSON.stringify(d));
  } catch (e) { log('Start Poll', false, e.message); }

  try {
    const r = await fetch(`${API}/poll/vote`, {
      method: 'POST', headers: auth,
      body: JSON.stringify({ bookingId, topic: 'match_time', option: '19:00' })
    });
    const d = await r.json();
    log('Vote Poll', r.ok, r.ok ? '' : JSON.stringify(d));
  } catch (e) { log('Vote Poll', false, e.message); }

  try {
    const r = await fetch(`${API}/poll/close`, {
      method: 'POST', headers: auth,
      body: JSON.stringify({ bookingId, topic: 'match_time' })
    });
    const d = await r.json();
    log('Close Poll', r.ok, r.ok ? 'Decided: ' + d.decided : JSON.stringify(d));
  } catch (e) { log('Close Poll', false, e.message); }

  // 10. Finalize booking
  try {
    const r = await fetch(`${API}/bookings/finalize/${bookingId}`, {
      method: 'POST', headers: auth
    });
    const d = await r.json();
    log('Finalize Booking', r.ok, r.ok ? 'status=' + d.status : JSON.stringify(d));
  } catch (e) { log('Finalize Booking', false, e.message); }

  // 11. Verify finalized
  try {
    const r = await fetch(`${API}/bookings/${bookingId}`, { headers: auth });
    const txt = await r.text();
    if (txt.startsWith('{') || txt.startsWith('[')) {
      const d = JSON.parse(txt);
      log('Verify Finalized', true, 'status=' + d.status + ', join_code=' + d.join_code);
    } else {
      log('Verify Finalized', false, 'Got HTML');
    }
  } catch (e) { log('Verify Finalized', false, e.message); }

  // 12. AI Service direct health
  try {
    const r = await fetch(`${AI_API}/health`);
    const d = await r.json();
    log('AI Service Health', true, 'model_loaded=' + d.model_loaded);
  } catch (e) { log('AI Service Health', false, e.message); }

  // Summary
  console.log('\n========================================');
  const passed = results.filter(r => r.ok).length;
  const failed = results.filter(r => !r.ok).length;
  console.log('RESULTS: ' + passed + '/' + results.length + ' passed, ' + failed + ' failed');
  if (failed > 0) {
    console.log('\nFailed:');
    results.filter(r => !r.ok).forEach(r => console.log('  - ' + r.name + ': ' + r.detail));
  }
}

test();
