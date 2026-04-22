'use strict';

document.addEventListener('DOMContentLoaded', () => {

  /* ── Helpers ──────────────────────────────────────────────── */
  const $ = id => document.getElementById(id);

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function trunc(hash, n = 12) {
    return hash ? hash.slice(0, n) + '…' : '—';
  }

  function fmtTs(ts) {
    const d = new Date(ts);
    return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) + ' IST';
  }

  /* ── API ──────────────────────────────────────────────────── */
  async function apiFetch(path, method = 'GET', body = null) {
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (body !== null) opts.body = JSON.stringify(body);
    let res;
    try {
      res = await fetch(path, opts);
    } catch (networkErr) {
      throw new Error('Network error — is the server running?');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  /* ── Loading state ────────────────────────────────────────── */
  function setLoading(btn, on) {
    if (!btn) return;
    if (on) {
      btn.disabled = true;
      btn._orig = btn.innerHTML;
      btn.innerHTML = '<span class="spinner"></span> Working…';
    } else {
      btn.disabled = false;
      if (btn._orig !== undefined) btn.innerHTML = btn._orig;
    }
  }

  /* ── Toast ────────────────────────────────────────────────── */
  function toast(msg, type = 'info') {
    const tc = $('toast-container');
    if (!tc) return;
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = msg;
    tc.appendChild(el);
    setTimeout(() => {
      el.classList.add('hiding');
      el.addEventListener('animationend', () => el.remove(), { once: true });
    }, 3500);
  }

  /* ── Clock (IST) ──────────────────────────────────────────── */
  function updateClock() {
    const el = $('ist-time');
    if (!el) return;
    const now = new Date();
    const time = now.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const day = now.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short' });
    const date = now.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' });
    el.textContent = `${time} IST | ${day}, ${date}`;
  }
  updateClock();
  setInterval(updateClock, 1000);

  /* ── Theme ─────────────────────────────────────────────────── */
  const html = document.documentElement;
  const savedTheme = localStorage.getItem('cg-theme') || 'dark';
  html.setAttribute('data-theme', savedTheme);

  const themeBtn = $('theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      html.setAttribute('data-theme', next);
      localStorage.setItem('cg-theme', next);
    });
  }

  /* ── Chain Status Badge ────────────────────────────────────── */
  function setChainStatus(status) {
    const badge  = $('chain-status-badge');
    const text   = $('chain-status-text');
    const statEl = $('stat-chain');

    if (!badge || !text) return;

    if (status === 'OK') {
      badge.className = 'chain-status-badge';
      text.textContent = 'CHAIN OK';
      if (statEl) { statEl.textContent = 'INTACT'; statEl.style.color = 'var(--green-text)'; }
    } else if (status === 'TAMPERED') {
      badge.className = 'chain-status-badge tampered';
      text.textContent = 'CHAIN COMPROMISED';
      if (statEl) { statEl.textContent = 'COMPROMISED'; statEl.style.color = 'var(--red-text)'; }
    } else {
      badge.className = 'chain-status-badge';
      text.textContent = 'UNVERIFIED';
      if (statEl) { statEl.textContent = 'UNVERIFIED'; statEl.style.color = ''; }
    }
  }

  /* ── Render Log Table ──────────────────────────────────────── */
  function buildRows(logs, tamperedSet) {
    return logs.map(l => {
      const rowCls = tamperedSet.has(l.index) ? ' class="tampered-row"' : '';
      return `<tr${rowCls}>
        <td class="td-idx">${l.index + 1}</td>
        <td class="td-ts">${fmtTs(l.timestamp)}</td>
        <td><span class="td-type">${esc(l.data.event_type)}</span></td>
        <td>${esc(l.data.description)}</td>
        <td class="td-hash" title="${esc(l.prev_hash)}">${trunc(l.prev_hash)}</td>
        <td class="td-hash" title="${esc(l.hash)}">${trunc(l.hash)}</td>
      </tr>`;
    }).join('');
  }

  function renderLogs(logs, tamperedSet = new Set()) {
    const statTotal  = $('stat-total');
    const statHash   = $('stat-hash');
    const countLabel = `${logs.length} entr${logs.length === 1 ? 'y' : 'ies'}`;
    const emptyRow   = '<tr class="empty-row"><td colspan="6">No log entries yet. Add an event to begin.</td></tr>';
    const rowsHtml   = logs.length ? buildRows(logs, tamperedSet) : emptyRow;

    if (statTotal) statTotal.textContent = logs.length;
    if (statHash)  statHash.textContent  = logs.length ? trunc(logs[logs.length - 1].hash, 14) : '—';

    // Dashboard table
    const tbody = $('log-tbody');
    const badge = $('log-count-badge');
    if (tbody) tbody.innerHTML = rowsHtml;
    if (badge) badge.textContent = countLabel;

    // Full logs table
    const tbodyFull = $('log-tbody-full');
    const badgeFull = $('log-count-badge-full');
    if (tbodyFull) tbodyFull.innerHTML = rowsHtml;
    if (badgeFull) badgeFull.textContent = countLabel;

    // Re-apply search filter if active
    const searchInput = $('log-search-input');
    if (searchInput && searchInput.value.trim() !== '') {
      searchInput.dispatchEvent(new Event('input'));
    }
  }

  /* ── Load Logs ─────────────────────────────────────────────── */
  async function loadLogs(tamperedSet = new Set()) {
    try {
      const logs = await apiFetch('/api/logs');
      renderLogs(Array.isArray(logs) ? logs : [], tamperedSet);
      return logs;
    } catch (err) {
      toast(err.message || 'Failed to load logs', 'err');
      return [];
    }
  }

  /* ── Add Event ─────────────────────────────────────────────── */
  const addBtn = $('add-btn');
  if (addBtn) {
    addBtn.addEventListener('click', async () => {
      const msg   = $('add-msg');
      const etype = $('event-type') ? $('event-type').value.trim() : '';
      const desc  = $('description') ? $('description').value.trim() : '';

      if (!etype || !desc) {
        if (msg) { msg.className = 'form-msg err'; msg.textContent = 'Event type and description are required.'; }
        return;
      }

      setLoading(addBtn, true);
      if (msg) msg.textContent = '';

      try {
        const result = await apiFetch('/api/logs', 'POST', { event_type: etype, description: desc });
        if (msg) { msg.className = 'form-msg ok'; msg.textContent = `✓ Entry #${result.index} appended.`; }
        if ($('event-type')) $('event-type').value = '';
        if ($('description')) $('description').value = '';
        await loadLogs();
        toast(`Entry #${result.index} appended to chain`, 'ok');
      } catch (err) {
        if (msg) { msg.className = 'form-msg err'; msg.textContent = err.message; }
        toast(err.message || 'Failed to append entry', 'err');
      }

      setLoading(addBtn, false);
    });
  }

  /* ── Verify Chain ──────────────────────────────────────────── */
  const verifyBtn = $('verify-btn');
  if (verifyBtn) {
    verifyBtn.addEventListener('click', async () => {
      const box   = $('verify-result-box');
      const inner = $('verify-result-inner');

      setLoading(verifyBtn, true);

      try {
        const result = await apiFetch('/api/verify');
        setChainStatus(result.status);

        const verified = $('stat-verified');
        if (verified && result.verified_at) verified.textContent = fmtTs(result.verified_at);

        const tamperedSet = new Set((result.issues || []).map(i => i.index));
        await loadLogs(tamperedSet);

        if (inner) {
          if (result.status === 'OK') {
            inner.innerHTML = `
              <div class="verify-ok">
                <div class="verify-status">✓ Blockchain Integrity Verified</div>
                <div class="verify-meta">${result.total_logs} blocks checked · ${fmtTs(result.verified_at)}</div>
                <div class="report-note">Report saved to <span>verification_report.txt</span></div>
              </div>`;
            toast('Blockchain integrity verified', 'ok');
          } else {
            const firstTamperedIndex = result.issues && result.issues.length > 0 ? result.issues[0].index : '?';
            const issueHtml = (result.issues || []).map(i => `
              <li class="issue-item">
                <div class="issue-type">${esc(i.type)}</div>
                <div>${esc(i.detail)}</div>
              </li>`).join('');
            inner.innerHTML = `
              <div class="verify-tampered">
                <div class="verify-status">⚠ Tampering Detected at Block #${firstTamperedIndex}</div>
                <div class="verify-meta">${(result.issues || []).length} violation(s) found · ${fmtTs(result.verified_at)}</div>
                <ul class="issue-list">${issueHtml}</ul>
                <div class="report-note">Full report saved to <span>verification_report.txt</span></div>
              </div>`;
            toast(`Tampering Detected at Block #${firstTamperedIndex}`, 'err');
          }
        }

        if (box) box.style.display = 'block';
      } catch (err) {
        if (inner) inner.innerHTML = `<div class="verify-tampered"><div class="verify-status">${esc(err.message)}</div></div>`;
        if (box) box.style.display = 'block';
        toast(err.message || 'Verification failed', 'err');
      }

      setLoading(verifyBtn, false);
    });
  }

  /* ── Tamper Data ───────────────────────────────────────────── */
  const tamperBtn = $('tamper-btn');
  if (tamperBtn) {
    tamperBtn.addEventListener('click', async () => {
      setLoading(tamperBtn, true);
      try {
        const res = await apiFetch('/api/tamper', 'POST');
        toast(res.message || 'Data tampered successfully', 'ok');
        await loadLogs();
      } catch (err) {
        toast(err.message || 'Failed to tamper data', 'err');
      }
      setLoading(tamperBtn, false);
    });
  }

  /* ── Refresh ───────────────────────────────────────────────── */
  const refreshBtn = $('refresh-btn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', async () => {
      setLoading(refreshBtn, true);
      await loadLogs();
      toast('Logs refreshed', 'info');
      setLoading(refreshBtn, false);
    });
  }

  /* ── Download PDF Report ─────────────────────────────────────── */
  const downloadBtn = $('download-btn');
  if (downloadBtn) {
    downloadBtn.addEventListener('click', async () => {
      setLoading(downloadBtn, true);
      try {
        const res = await fetch('/api/report/pdf');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const cd = res.headers.get('Content-Disposition') || '';
        const match = cd.match(/filename=(.+)/);
        a.download = match ? match[1] : `chainguard_report_${Date.now()}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        toast('PDF report downloaded', 'ok');
      } catch (err) {
        toast(err.message || 'Failed to generate PDF', 'err');
      }
      setLoading(downloadBtn, false);
    });
  }

  /* ── Clear Logs ────────────────────────────────────────────── */
  const clearBtn = $('clear-btn');
  if (clearBtn) {
    clearBtn.addEventListener('click', async () => {
      if (!confirm('Delete ALL logs? This cannot be undone.')) return;
      setLoading(clearBtn, true);
      try {
        await apiFetch('/api/logs/clear', 'DELETE');
        const box = $('verify-result-box');
        if (box) box.style.display = 'none';
        setChainStatus('UNVERIFIED');
        const verified = $('stat-verified');
        if (verified) verified.textContent = 'Never';
        await loadLogs();
        toast('All logs cleared', 'info');
      } catch (err) {
        toast(err.message || 'Failed to clear logs', 'err');
      }
      setLoading(clearBtn, false);
    });
  }

  /* ── Sidebar Toggle ────────────────────────────────────────── */
  const menuToggle = $('menu-toggle');
  const sidebar    = $('sidebar');

  if (menuToggle && sidebar) {
    menuToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      sidebar.classList.toggle('open');
    });

    document.addEventListener('click', (e) => {
      if (sidebar.classList.contains('open') && !sidebar.contains(e.target)) {
        sidebar.classList.remove('open');
      }
    });
  }

  /* ── SPA Section Navigation ─────────────────────────────────── */
  const navItems = document.querySelectorAll('.nav-item[data-nav]');
  const sections = document.querySelectorAll('.section[data-section]');

  function navigateTo(sectionName) {
    if (document.querySelector('.section.active')?.dataset.section === sectionName) return;

    // Update nav highlight
    navItems.forEach(n => n.classList.remove('active'));
    const activeNav = document.querySelector(`.nav-item[data-nav="${sectionName}"]`);
    if (activeNav) activeNav.classList.add('active');

    // Update workflow steps highlight
    const steps = Array.from(document.querySelectorAll('.workflow-bar .step'));
    const connectors = Array.from(document.querySelectorAll('.workflow-bar .step-connector'));
    let foundActive = false;
    
    steps.forEach((s, i) => {
      s.classList.remove('active', 'completed');
      if (s.dataset.nav === sectionName) {
        s.classList.add('active');
        foundActive = true;
      } else if (!foundActive) {
        s.classList.add('completed');
      }

      // Update the connector before this step
      if (i > 0 && connectors[i - 1]) {
        const connector = connectors[i - 1];
        connector.classList.remove('filled', 'active');
        if (s.classList.contains('completed')) {
          connector.classList.add('filled');
        } else if (s.classList.contains('active')) {
          connector.classList.add('active');
        }
      }
    });

    // Instant switch with CSS-only fade-in for smoothness
    sections.forEach(s => {
      if (s.dataset.section === sectionName) {
        s.classList.add('active');
      } else {
        s.classList.remove('active', 'fade-out');
      }
    });

    // Close mobile sidebar
    if (sidebar) sidebar.classList.remove('open');

    // Refresh logs when switching to dashboard or logs
    if (sectionName === 'dashboard' || sectionName === 'logs') loadLogs();
  }

  navItems.forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo(item.dataset.nav);
    });
  });

  const steps = document.querySelectorAll('.workflow-bar .step');
  steps.forEach(step => {
    step.addEventListener('click', () => {
      if(step.dataset.nav) navigateTo(step.dataset.nav);
    });
  });

  /* ── Search Logs ────────────────────────────────────────────── */
  const searchInput = $('log-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      const term = e.target.value.toLowerCase().trim();
      const rows = document.querySelectorAll('#log-tbody-full tr:not(.empty-row)');
      let visibleCount = 0;
      rows.forEach(row => {
        if (row.children.length >= 4) {
          const timeText = row.children[1].textContent.toLowerCase();
          const typeText = row.children[2].textContent.toLowerCase();
          const descText = row.children[3].textContent.toLowerCase();
          if (timeText.includes(term) || typeText.includes(term) || descText.includes(term)) {
            row.style.display = '';
            visibleCount++;
          } else {
            row.style.display = 'none';
          }
        }
      });
      const badge = $('log-count-badge-full');
      if (badge && rows.length > 0) {
        badge.textContent = term ? `${visibleCount} found` : `${rows.length} entr${rows.length === 1 ? 'y' : 'ies'}`;
      }
    });
  }

  /* ── Init ──────────────────────────────────────────────────── */
  loadLogs();

}); // end DOMContentLoaded