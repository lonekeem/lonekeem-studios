// Require a signed-in account before a new player starts, so progress can be restored or backed up.
// Under-13 (Google off) stays local-only. Players who already have a local story can keep playing
// and are asked to sign in so a new phone can pick up their save.
import { googleAllowed } from './gate.js';
import { hasStoryProgress, loadSave } from '../game/data.js';

const LS = () => { try { return localStorage; } catch (e) { return { getItem: () => null }; } };

function el() {
  let d = document.getElementById('accountGate');
  if (d) return d;
  d = document.createElement('div');
  d.id = 'accountGate';
  d.className = 'screen hidden';
  d.innerHTML = `<div class="panel" style="max-width:420px">
    <h2>Sign in to save your game</h2>
    <p class="small">Sign in with Google before you play so your story, cash, looks and unlocks are saved to your account. If you already played on another phone, this will load that progress.</p>
    <div class="wpb" style="display:flex;flex-direction:column;gap:10px;margin-top:12px">
      <button id="agGoogle" class="primary">Sign in with Google</button>
      <button id="agBack" class="back2">Back</button>
    </div>
    <p id="agErr" class="small" style="color:#f0b0a0;margin-top:10px"></p>
  </div>`;
  document.body.appendChild(d);
  return d;
}

function hide() { const d = document.getElementById('accountGate'); if (d) d.classList.add('hidden'); }

/** @param {{ must?: boolean }} opts  must=true blocks starting a new game until signed in. */
export async function ensureAccount(opts = {}) {
  const must = !!opts.must;
  try {
    if (!googleAllowed()) return { ok: true, skipped: 'age' };
    const { getUser, signInGoogle } = await import('../mp/online.js');
    const u = await getUser().catch(() => null);
    if (u && u.id) {
      try { const c = await import('../mp/cloud.js'); await c.autoSync(); } catch (e) { /* ignore */ }
      return { ok: true, user: u };
    }
    const has = hasStoryProgress(loadSave(LS()));
    if (!must && has) return { ok: true, skipped: 'local' };
    if (!must && !has) {
      // New player trying to start: require sign-in.
    }
    return await showGate();
  } catch (e) {
    if (!must) return { ok: true, skipped: 'error' };
    return { ok: false, error: e };
  }
}

function showGate() {
  return new Promise((resolve) => {
    const d = el();
    const err = d.querySelector('#agErr');
    if (err) err.textContent = '';
    d.classList.remove('hidden');
    const done = (r) => { hide(); resolve(r); };
    d.querySelector('#agBack').onclick = () => done({ ok: false, skipped: 'back' });
    d.querySelector('#agGoogle').onclick = async () => {
      const b = d.querySelector('#agGoogle');
      b.disabled = true; b.textContent = 'Opening Google…';
      if (err) err.textContent = '';
      try {
        const o = await import('../mp/online.js');
        await o.signInGoogle('title');
        const c = await import('../mp/cloud.js');
        await c.syncOnSignIn().catch(() => c.autoSync().catch(() => {}));
        try { window.__atq && window.__atq.reloadSave && window.__atq.reloadSave(); } catch (e) { /* ignore */ }
        b.disabled = false; b.textContent = 'Sign in with Google';
        done({ ok: true, signedIn: true });
      } catch (e) {
        b.disabled = false; b.textContent = 'Sign in with Google';
        if (err) err.textContent = 'Google sign-in unavailable: ' + ((e && e.message) || e);
      }
    };
  });
}

export function markCloudReset() {
  try { localStorage.setItem('atq.cloud.reset', '1'); } catch (e) { /* ignore */ }
}
