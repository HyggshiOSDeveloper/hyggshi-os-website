/* ============================================================================
 * Hyggshi OS Shell Enhancements (1.5.0 & 2.0.0)
 * - Global Search / Spotlight (Ctrl+Space / Alt+Space)
 * - Window Snapping Keyboard Shortcuts
 * - Notification Center History & Toasts
 * - Quick Settings Popup (Night Light, Brightness, DND, Volume, Theme)
 * - System Monitor (Task Manager)
 * - VFS + Settings Export / Import Backup
 * ============================================================================ */

(function () {
    'use strict';

    /* ============ OVERLAY ELEMENTS ============ */
    function ensureShellOverlays() {
        if (!document.getElementById('brightness-overlay')) {
            const br = document.createElement('div');
            br.id = 'brightness-overlay';
            document.body.appendChild(br);
        }
        if (!document.getElementById('night-light-overlay')) {
            const nl = document.createElement('div');
            nl.id = 'night-light-overlay';
            document.body.appendChild(nl);
        }
        if (!document.getElementById('notif-toast-container')) {
            const tc = document.createElement('div');
            tc.id = 'notif-toast-container';
            document.body.appendChild(tc);
        }
        if (!document.getElementById('snap-preview')) {
            const sp = document.createElement('div');
            sp.id = 'snap-preview';
            sp.className = 'hidden';
            document.body.appendChild(sp);
        }
    }

    /* ============ NOTIFICATION CENTER & TOASTS ============ */
    const osNotifications = [];
    let unreadNotifCount = 0;
    let notifCenterOpen = false;

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function updateNotifBadge() {
        const badge = document.getElementById('tray-notif-badge');
        if (!badge) return;
        if (unreadNotifCount > 0) {
            badge.textContent = unreadNotifCount > 99 ? '99+' : String(unreadNotifCount);
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }

    function renderNotificationList() {
        const list = document.getElementById('notif-list');
        if (!list) return;

        const header = document.querySelector('#notification-center .notif-header');
        if (header && !header.querySelector('.notif-clear-btn')) {
            header.innerHTML = `<span>Notifications</span><button class="notif-clear-btn" onclick="clearAllNotifications()">Clear All</button>`;
        }

        if (osNotifications.length === 0) {
            list.innerHTML = '<div class="notif-empty">No new notifications</div>';
            return;
        }

        list.innerHTML = osNotifications.map((n, idx) => `
            <div class="notif-item-row ${n.tone === 'error' ? 'error' : ''}">
                <div style="min-width:0;flex:1;">
                    <div style="font-weight:600;font-size:13px;margin-bottom:2px;">${escapeHtml(n.title)}</div>
                    <div style="font-size:12px;color:var(--text-secondary);word-break:break-word;">${escapeHtml(n.body)}</div>
                    <div style="font-size:10.5px;color:var(--text-secondary);opacity:0.7;margin-top:4px;">${escapeHtml(n.time)}</div>
                </div>
                <button class="notif-item-dismiss" title="Dismiss" onclick="dismissNotification(${idx})">&times;</button>
            </div>
        `).join('');
    }

    function showToast(title, body, tone) {
        if (localStorage.getItem('webos-dnd') === 'true') return;
        const container = document.getElementById('notif-toast-container');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = `notif-toast ${tone === 'error' ? 'error' : ''}`;
        toast.innerHTML = `
            <div style="font-weight:600;font-size:13px;margin-bottom:3px;">${escapeHtml(title)}</div>
            <div style="font-size:12px;color:var(--text-secondary);">${escapeHtml(body)}</div>
        `;
        container.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(18px)';
            toast.style.transition = 'all 0.2s ease';
            setTimeout(() => toast.remove(), 220);
        }, 4000);
    }

    window.showNotification = function (title, body, tone = 'default') {
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        osNotifications.unshift({ title, body, tone, time });
        if (osNotifications.length > 50) osNotifications.pop();

        if (!notifCenterOpen) {
            unreadNotifCount++;
            updateNotifBadge();
        }
        renderNotificationList();
        showToast(title, body, tone);
    };

    window.dismissNotification = function (idx) {
        osNotifications.splice(idx, 1);
        renderNotificationList();
    };

    window.clearAllNotifications = function () {
        osNotifications.length = 0;
        unreadNotifCount = 0;
        updateNotifBadge();
        renderNotificationList();
    };

    window.toggleNotificationCenter = function () {
        const panel = document.getElementById('notification-center');
        if (!panel) return;
        notifCenterOpen = !notifCenterOpen;
        panel.classList.toggle('hidden', !notifCenterOpen);
        if (notifCenterOpen) {
            unreadNotifCount = 0;
            updateNotifBadge();
            renderNotificationList();
            const qs = document.getElementById('quick-settings-popup');
            if (qs) qs.classList.add('hidden');
            if (typeof calendarOpen !== 'undefined' && calendarOpen && typeof toggleCalendar === 'function') {
                toggleCalendar();
            }
        }
    };

    /* ============ QUICK SETTINGS ============ */
    function applyShellDisplaySettings() {
        const nightLight = localStorage.getItem('webos-night-light') === 'true';
        const nlEl = document.getElementById('night-light-overlay');
        if (nlEl) nlEl.classList.toggle('active', nightLight);

        const brightness = parseInt(localStorage.getItem('webos-brightness') || '100', 10);
        const brEl = document.getElementById('brightness-overlay');
        if (brEl) {
            const clamped = Math.max(40, Math.min(100, brightness));
            brEl.style.opacity = ((100 - clamped) / 100 * 0.75).toFixed(2);
        }
    }

    function syncQuickSettingsUI() {
        const popup = document.getElementById('quick-settings-popup');
        if (!popup) return;
        const wifiOn = localStorage.getItem('webos-wifi') !== 'false';
        const nightOn = localStorage.getItem('webos-night-light') === 'true';
        const dndOn = localStorage.getItem('webos-dnd') === 'true';
        const isDark = (localStorage.getItem('webos-theme-mode') || 'dark') === 'dark';
        const vol = parseInt(localStorage.getItem('webos-volume') || '80', 10);
        const br = parseInt(localStorage.getItem('webos-brightness') || '100', 10);

        const setTile = (id, active) => {
            const el = document.getElementById(id);
            if (el) el.classList.toggle('active', active);
        };
        setTile('qs-wifi', wifiOn);
        setTile('qs-night', nightOn);
        setTile('qs-dnd', dndOn);
        setTile('qs-theme', isDark);

        const volSlider = document.getElementById('qs-volume-slider');
        if (volSlider) volSlider.value = String(vol);
        const brSlider = document.getElementById('qs-brightness-slider');
        if (brSlider) brSlider.value = String(br);
    }

    window.toggleQuickSettings = function () {
        const popup = document.getElementById('quick-settings-popup');
        if (!popup) return;
        const willOpen = popup.classList.contains('hidden');
        popup.classList.toggle('hidden', !willOpen);
        if (willOpen) {
            syncQuickSettingsUI();
            if (notifCenterOpen) window.toggleNotificationCenter();
            if (typeof calendarOpen !== 'undefined' && calendarOpen && typeof toggleCalendar === 'function') {
                toggleCalendar();
            }
        }
    };

    window.qsToggleWifi = function () {
        const next = localStorage.getItem('webos-wifi') === 'false';
        localStorage.setItem('webos-wifi', next ? 'true' : 'false');
        const trayWifi = document.querySelector('#tray-wifi .material-icons-round');
        if (trayWifi) trayWifi.textContent = next ? 'wifi' : 'wifi_off';
        syncQuickSettingsUI();
    };

    window.qsToggleNightLight = function () {
        const next = localStorage.getItem('webos-night-light') !== 'true';
        localStorage.setItem('webos-night-light', next ? 'true' : 'false');
        applyShellDisplaySettings();
        syncQuickSettingsUI();
    };

    window.qsToggleDnd = function () {
        const next = localStorage.getItem('webos-dnd') !== 'true';
        localStorage.setItem('webos-dnd', next ? 'true' : 'false');
        syncQuickSettingsUI();
    };

    window.qsToggleTheme = function () {
        const current = localStorage.getItem('webos-theme-mode') || 'dark';
        const next = current === 'dark' ? 'light' : 'dark';
        if (typeof setThemeMode === 'function') {
            setThemeMode(next);
        } else {
            localStorage.setItem('webos-theme-mode', next);
            document.documentElement.setAttribute('data-theme', next);
        }
        syncQuickSettingsUI();
    };

    window.qsSetVolume = function (val) {
        const num = parseInt(val, 10);
        localStorage.setItem('webos-volume', String(num));
        const iconEl = document.querySelector('#tray-volume .material-icons-round');
        if (iconEl) {
            iconEl.textContent = num === 0 ? 'volume_off' : num < 45 ? 'volume_down' : 'volume_up';
        }
    };

    window.qsSetBrightness = function (val) {
        localStorage.setItem('webos-brightness', String(val));
        applyShellDisplaySettings();
    };

    /* ============ SPOTLIGHT GLOBAL SEARCH ============ */
    let spotlightOpen = false;
    let spotlightItems = [];
    let spotlightIndex = 0;

    function collectVfsItems(node, basePath, results) {
        if (!node) return;
        const children = node.children || (node['/home'] ? { home: node['/home'] } : null);
        if (!children) return;
        for (const [name, child] of Object.entries(children)) {
            const fullPath = basePath === '/' ? `/${name}` : `${basePath}/${name}`;
            results.push({ name, path: fullPath, type: child.type, content: child.content });
            if (child.type === 'dir') {
                collectVfsItems(child, fullPath, results);
            }
        }
    }

    function safeEvalMath(expr) {
        const trimmed = expr.trim();
        if (!trimmed || !/^[0-9+\-*/().%\s]+$/.test(trimmed) || !/[0-9]/.test(trimmed)) return null;
        if (!/[+\-*/%]/.test(trimmed)) return null;
        try {
            const val = Function(`"use strict"; return (${trimmed});`)();
            if (typeof val === 'number' && Number.isFinite(val)) return val;
        } catch (_) { /* ignore invalid partial math */ }
        return null;
    }

    function getSpotlightCandidates(query) {
        const q = query.trim().toLowerCase();
        const items = [];

        // 1. Math calculator
        const mathVal = safeEvalMath(query);
        if (mathVal !== null) {
            items.push({
                icon: 'calculate',
                title: `= ${mathVal}`,
                sub: `Copy result (${query.trim()})`,
                tag: 'Math',
                action: () => {
                    navigator.clipboard?.writeText(String(mathVal));
                    showNotification('Spotlight', `Copied ${mathVal} to clipboard.`);
                }
            });
        }

        // 2. System Actions
        const actions = [
            { icon: 'monitoring', title: 'System Monitor', sub: 'View running apps, CPU, RAM & VFS backup', tag: 'Action', kw: 'task manager process cpu ram monitor', action: () => openApp('system-monitor') },
            { icon: 'download', title: 'Export OS Backup (VFS + Settings)', sub: 'Download .json snapshot of your files & config', tag: 'Backup', kw: 'export backup vfs save download', action: () => exportOsBackup() },
            { icon: 'upload', title: 'Import OS Backup (.json)', sub: 'Restore VFS files & settings from backup', tag: 'Backup', kw: 'import restore backup vfs upload', action: () => triggerImportOsBackup() },
            { icon: 'tune', title: 'Quick Settings', sub: 'Wi-Fi, Night Light, Volume, Brightness', tag: 'Action', kw: 'quick settings brightness night light dnd', action: () => toggleQuickSettings() },
            { icon: 'notifications', title: 'Notification Center', sub: 'View recent system & app notifications', tag: 'Action', kw: 'notifications alerts center', action: () => toggleNotificationCenter() },
            { icon: 'contrast', title: 'Toggle Dark / Light Theme', sub: 'Switch desktop appearance', tag: 'Action', kw: 'theme dark light mode', action: () => qsToggleTheme() },
            { icon: 'lock', title: 'Lock Screen', sub: 'Lock Hyggshi OS session', tag: 'Action', kw: 'lock screen security', action: () => { if (typeof lockOS === 'function') lockOS(); } }
        ];

        actions.forEach(a => {
            if (!q || a.title.toLowerCase().includes(q) || a.kw.includes(q)) {
                items.push(a);
            }
        });

        // 3. Installed Apps
        if (typeof appMeta !== 'undefined') {
            for (const [appId, meta] of Object.entries(appMeta)) {
                const startItem = document.querySelector(`.start-app-item[data-app="${appId}"]`);
                if (startItem && startItem.classList.contains('app-not-installed')) continue;
                if (!q || meta.title.toLowerCase().includes(q) || appId.toLowerCase().includes(q)) {
                    items.push({
                        icon: meta.icon || 'apps',
                        title: meta.title,
                        sub: `Open ${meta.title}`,
                        tag: 'App',
                        action: () => openApp(appId)
                    });
                }
            }
        }

        // 4. VFS Files & Folders
        if (typeof vfs !== 'undefined' && q.length >= 1) {
            const vfsEntries = [];
            collectVfsItems(vfs, '', vfsEntries);
            for (const entry of vfsEntries) {
                if (entry.name.toLowerCase().includes(q) || entry.path.toLowerCase().includes(q)) {
                    items.push({
                        icon: entry.type === 'dir' ? 'folder' : 'description',
                        title: entry.name,
                        sub: entry.path,
                        tag: entry.type === 'dir' ? 'Folder' : 'File',
                        action: () => {
                            if (entry.type === 'file' && typeof openFileInEditor === 'function' && !String(entry.content || '').startsWith('image:') && !String(entry.content || '').startsWith('video:')) {
                                openFileInEditor(entry.name, entry.content || '');
                            } else {
                                openApp('file-manager');
                            }
                        }
                    });
                }
            }
        }

        return items.slice(0, 14);
    }

    function renderSpotlightResults() {
        const container = document.getElementById('spotlight-results');
        if (!container) return;
        if (spotlightItems.length === 0) {
            container.innerHTML = '<div class="spotlight-empty">No matching apps, files, or actions</div>';
            return;
        }
        container.innerHTML = spotlightItems.map((item, i) => `
            <div class="spotlight-item ${i === spotlightIndex ? 'selected' : ''}" data-idx="${i}">
                <span class="material-icons-round">${escapeHtml(item.icon)}</span>
                <div class="spotlight-item-info">
                    <div class="spotlight-item-title">${escapeHtml(item.title)}</div>
                    <div class="spotlight-item-sub">${escapeHtml(item.sub)}</div>
                </div>
                <span class="spotlight-item-tag">${escapeHtml(item.tag)}</span>
            </div>
        `).join('');

        container.querySelectorAll('.spotlight-item').forEach(el => {
            el.addEventListener('click', () => {
                const idx = parseInt(el.dataset.idx, 10);
                executeSpotlightItem(idx);
            });
        });
    }

    function executeSpotlightItem(idx) {
        const item = spotlightItems[idx];
        if (!item) return;
        closeSpotlight();
        item.action();
    }

    window.openSpotlight = function () {
        const overlay = document.getElementById('spotlight-overlay');
        const input = document.getElementById('spotlight-input');
        if (!overlay || !input) return;
        spotlightOpen = true;
        overlay.classList.remove('hidden');
        input.value = '';
        spotlightIndex = 0;
        spotlightItems = getSpotlightCandidates('');
        renderSpotlightResults();
        setTimeout(() => input.focus(), 20);
    };

    window.closeSpotlight = function () {
        const overlay = document.getElementById('spotlight-overlay');
        if (!overlay) return;
        spotlightOpen = false;
        overlay.classList.add('hidden');
    };

    window.toggleSpotlight = function () {
        if (spotlightOpen) closeSpotlight();
        else openSpotlight();
    };

    function bindSpotlightEvents() {
        const overlay = document.getElementById('spotlight-overlay');
        const input = document.getElementById('spotlight-input');
        if (!overlay || !input) return;

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeSpotlight();
        });

        input.addEventListener('input', () => {
            spotlightIndex = 0;
            spotlightItems = getSpotlightCandidates(input.value);
            renderSpotlightResults();
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (spotlightItems.length) {
                    spotlightIndex = (spotlightIndex + 1) % spotlightItems.length;
                    renderSpotlightResults();
                }
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (spotlightItems.length) {
                    spotlightIndex = (spotlightIndex - 1 + spotlightItems.length) % spotlightItems.length;
                    renderSpotlightResults();
                }
            } else if (e.key === 'Enter') {
                e.preventDefault();
                executeSpotlightItem(spotlightIndex);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                closeSpotlight();
            }
        });
    }

    /* ============ SYSTEM MONITOR APP ============ */
    const sysmonIntervals = {};
    const cpuHistory = Array(20).fill(18);

    function calcStorageBytes() {
        let lsBytes = 0;
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            lsBytes += (k.length + (localStorage.getItem(k) || '').length) * 2;
        }
        let vfsBytes = 0;
        try {
            if (typeof vfs !== 'undefined') vfsBytes = JSON.stringify(vfs).length * 2;
        } catch (_) { /* ignore */ }
        return { lsKB: (lsBytes / 1024).toFixed(1), vfsKB: (vfsBytes / 1024).toFixed(1) };
    }

    function renderSystemMonitor(win, state) {
        const body = win.querySelector('.sysmon-body');
        if (!body) return;

        const openWins = typeof windows !== 'undefined' ? Object.entries(windows) : [];
        const cpuSample = Math.min(95, Math.max(6, 12 + openWins.length * 7 + Math.floor(Math.random() * 10)));
        cpuHistory.push(cpuSample);
        if (cpuHistory.length > 20) cpuHistory.shift();

        const memUsedMB = 420 + openWins.length * 64;
        const memPct = Math.min(92, Math.round((memUsedMB / 8192) * 100));
        const storage = calcStorageBytes();

        if (state.tab === 'processes') {
            const rows = openWins.map(([wid, w]) => {
                const meta = (typeof appMeta !== 'undefined' && appMeta[w.appId]) || { title: w.appId, icon: 'apps' };
                const appCpu = (1.2 + ((wid.charCodeAt(wid.length - 1) % 7) * 0.9) + Math.random() * 1.4).toFixed(1);
                const appMem = 48 + (wid.charCodeAt(wid.length - 1) % 5) * 24;
                return `
                    <tr>
                        <td>
                            <div class="sysmon-proc-name">
                                <span class="material-icons-round">${escapeHtml(meta.icon)}</span>
                                <span>${escapeHtml(meta.title)}</span>
                            </div>
                        </td>
                        <td>${escapeHtml(wid)}</td>
                        <td>${appCpu}%</td>
                        <td>${appMem} MB</td>
                        <td style="text-align:right;white-space:nowrap;">
                            <button class="qs-footer-btn" style="margin-right:4px;" onclick="focusWindow('${wid}')">Focus</button>
                            <button class="sysmon-btn-end" onclick="closeWindow('${wid}')">End Task</button>
                        </td>
                    </tr>
                `;
            }).join('');

            body.innerHTML = `
                <table class="sysmon-table">
                    <thead>
                        <tr><th>Process</th><th>PID / Window</th><th>CPU</th><th>Memory</th><th style="text-align:right;">Action</th></tr>
                    </thead>
                    <tbody>
                        ${rows || '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary);padding:24px;">No active app processes</td></tr>'}
                    </tbody>
                </table>
            `;
        } else {
            const points = cpuHistory.map((v, i) => `${(i / 19) * 100},${100 - v}`).join(' ');
            body.innerHTML = `
                <div class="sysmon-cards">
                    <div class="sysmon-card">
                        <div class="sysmon-card-label">Virtual CPU Usage</div>
                        <div class="sysmon-card-val">${cpuSample}%</div>
                        <div class="sysmon-bar"><div class="sysmon-bar-fill" style="width:${cpuSample}%"></div></div>
                    </div>
                    <div class="sysmon-card">
                        <div class="sysmon-card-label">Memory (${memUsedMB} / 8192 MB)</div>
                        <div class="sysmon-card-val">${memPct}%</div>
                        <div class="sysmon-bar"><div class="sysmon-bar-fill" style="width:${memPct}%;background:#10b981;"></div></div>
                    </div>
                    <div class="sysmon-card">
                        <div class="sysmon-card-label">VFS &amp; LocalStorage</div>
                        <div class="sysmon-card-val">${storage.vfsKB} KB</div>
                        <div style="font-size:11.5px;color:var(--text-secondary);">LocalStorage: ${storage.lsKB} KB</div>
                    </div>
                </div>
                <div class="sysmon-card" style="margin-bottom:14px;">
                    <div class="sysmon-card-label" style="margin-bottom:8px;">CPU History</div>
                    <svg viewBox="0 0 100 100" preserveAspectRatio="none" style="width:100%;height:90px;background:rgba(0,0,0,0.2);border-radius:8px;">
                        <polyline fill="none" stroke="var(--accent, #3b82f6)" stroke-width="2" points="${points}" />
                    </svg>
                </div>
                <div class="sysmon-backup-box">
                    <div>
                        <div style="font-weight:600;font-size:13.5px;">OS Backup &amp; Restore</div>
                        <div style="font-size:12px;color:var(--text-secondary);">Export or restore your Virtual File System and OS settings (.json)</div>
                    </div>
                    <div style="display:flex;gap:8px;">
                        <button class="qs-footer-btn" onclick="exportOsBackup()"><span class="material-icons-round" style="font-size:15px;">download</span>Export Backup</button>
                        <button class="qs-footer-btn" onclick="triggerImportOsBackup()"><span class="material-icons-round" style="font-size:15px;">upload</span>Import Backup</button>
                    </div>
                </div>
            `;
        }
    }

    window.initSystemMonitor = function (win, wid) {
        const state = { tab: 'processes' };
        win.querySelectorAll('.sysmon-tab').forEach(btn => {
            btn.addEventListener('click', () => {
                win.querySelectorAll('.sysmon-tab').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                state.tab = btn.dataset.tab;
                renderSystemMonitor(win, state);
            });
        });
        renderSystemMonitor(win, state);
        sysmonIntervals[wid] = setInterval(() => {
            if (!document.body.contains(win)) {
                clearInterval(sysmonIntervals[wid]);
                delete sysmonIntervals[wid];
                return;
            }
            renderSystemMonitor(win, state);
        }, 1500);
    };

    window.destroySystemMonitor = function (wid) {
        if (sysmonIntervals[wid]) {
            clearInterval(sysmonIntervals[wid]);
            delete sysmonIntervals[wid];
        }
    };

    /* ============ VFS + SETTINGS EXPORT / IMPORT BACKUP ============ */
    window.exportOsBackup = function () {
        try {
            const settings = {};
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && k.startsWith('webos-') && k !== 'webos-vfs-backup') {
                    settings[k] = localStorage.getItem(k);
                }
            }
            const payload = {
                format: 'hyggshi-os-backup',
                exportedAt: new Date().toISOString(),
                vfs: typeof vfs !== 'undefined' ? vfs : {},
                settings
            };
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const dateStr = new Date().toISOString().slice(0, 10);
            a.href = url;
            a.download = `hyggshi-os-backup-${dateStr}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            showNotification('Backup Exported', `Saved hyggshi-os-backup-${dateStr}.json`);
        } catch (err) {
            showNotification('Backup Failed', err.message || 'Could not export backup.', 'error');
        }
    };

    window.triggerImportOsBackup = function () {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.onchange = async () => {
            const file = input.files && input.files[0];
            if (!file) return;
            try {
                const text = await file.text();
                const data = JSON.parse(text);
                if (!data || data.format !== 'hyggshi-os-backup' || !data.vfs) {
                    throw new Error('Invalid Hyggshi OS backup file.');
                }
                localStorage.setItem('webos-vfs-backup', JSON.stringify(data.vfs));
                if (data.settings && typeof data.settings === 'object') {
                    for (const [k, v] of Object.entries(data.settings)) {
                        if (k.startsWith('webos-')) localStorage.setItem(k, String(v));
                    }
                }
                if (typeof applyVfsBackupObject === 'function') {
                    applyVfsBackupObject(data.vfs);
                }
                showNotification('Backup Restored', 'VFS & settings restored. Reloading session...');
                setTimeout(() => location.reload(), 1200);
            } catch (err) {
                showNotification('Import Failed', err.message || 'Could not parse backup file.', 'error');
            }
        };
        input.click();
    };

    /* ============ GLOBAL KEYBOARD SHORTCUTS ============ */
    document.addEventListener('keydown', (e) => {
        // Ctrl+Space or Alt+Space -> Spotlight
        if ((e.ctrlKey || e.altKey) && e.code === 'Space') {
            e.preventDefault();
            toggleSpotlight();
            return;
        }
        // Escape closes Spotlight / Quick Settings / Notification Center
        if (e.key === 'Escape') {
            if (spotlightOpen) closeSpotlight();
            const qs = document.getElementById('quick-settings-popup');
            if (qs && !qs.classList.contains('hidden')) qs.classList.add('hidden');
            if (notifCenterOpen) toggleNotificationCenter();
            return;
        }
        // Alt + Arrow keys -> Window Snapping
        if (e.altKey && typeof activeWindowId !== 'undefined' && activeWindowId && typeof snapWindow === 'function') {
            if (e.key === 'ArrowLeft') { e.preventDefault(); snapWindow(activeWindowId, 'left'); }
            else if (e.key === 'ArrowRight') { e.preventDefault(); snapWindow(activeWindowId, 'right'); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); snapWindow(activeWindowId, 'maximize'); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); snapWindow(activeWindowId, 'restore'); }
        }
    });

    /* ============ INIT ============ */
    document.addEventListener('DOMContentLoaded', () => {
        ensureShellOverlays();
        applyShellDisplaySettings();
        bindSpotlightEvents();
        renderNotificationList();
    });
})();
