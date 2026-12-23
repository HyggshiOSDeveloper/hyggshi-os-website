/* Zashi Messaging: report group + discover groups */

const GC_GROUP_REPORT_PREFIX = '[Group] ';

function gcIsGroupReport(item) {
    return !item.message_id && !item.reported_user_id
        && String(item.message_snapshot || '').startsWith(GC_GROUP_REPORT_PREFIX);
}

function gcOpenCommunityModal(title, bodyHtml, footerHtml) {
    const overlay = gcWin?.querySelector('.gc-modal-overlay');
    const modal = gcWin?.querySelector('.gc-modal');
    if (!overlay || !modal) return null;
    modal.classList.add('gc-settings-modal');
    modal.innerHTML = `
        <div class="gc-settings-sheet">
            <div class="gc-settings-header">
                <h3>${gcEscape(title)}</h3>
                <button class="gc-settings-close" type="button" onclick="gcHideModal()" aria-label="Close">
                    <span class="material-icons-round">close</span>
                </button>
            </div>
            ${bodyHtml}
            <div class="gc-settings-footer">${footerHtml}</div>
        </div>`;
    overlay.classList.remove('hidden');
    return modal;
}

/* ---------- Report group ---------- */

function gcShowReportGroupModal() {
    const room = gcGetRoomById(gcCurrentRoom);
    if (!room || room.type !== 'group') return;
    if (gcCurrentUserRoomRole === 'owner') {
        gcNotifyError('You cannot report a group you own.');
        return;
    }
    const modal = gcOpenCommunityModal('Report group', `
        <div class="gc-settings-card">
            <div class="gc-settings-card-title">${gcEscape(room.name)}</div>
            <select id="gc-group-report-reason" class="gc-setup-input">
                <option value="hate speech">Hate speech or slurs</option>
                <option value="harassment">Harassment</option>
                <option value="spam">Spam</option>
                <option value="illegal">Illegal content</option>
                <option value="inappropriate">Inappropriate content</option>
                <option value="impersonation">Impersonation</option>
                <option value="other">Other</option>
            </select>
            <textarea id="gc-group-report-details" class="gc-setup-textarea" maxlength="300" placeholder="What is happening in this group? (optional)"></textarea>
            <div class="gc-settings-card-note">Moderators will review the whole group.</div>
        </div>`, `
        <button class="gc-btn-cancel" type="button" onclick="gcHideModal()">Cancel</button>
        <button class="gc-btn-primary" type="button" data-submit>Submit report</button>`);
    const submit = modal?.querySelector('[data-submit]');
    if (submit) submit.onclick = () => gcSubmitGroupReport(room, submit);
}

async function gcSubmitGroupReport(room, button) {
    if (!sbClient || !gcUserId) return;
    const reason = gcWin.querySelector('#gc-group-report-reason')?.value;
    const details = (gcWin.querySelector('#gc-group-report-details')?.value || '').trim().slice(0, 300);
    if (!reason) return;
    button.disabled = true;
    try {
        const { data: mine, error: checkError } = await sbClient
            .from(GC_TABLES.reports)
            .select('room_id,message_id,reported_user_id,message_snapshot,status,created_at')
            .eq('reporter_user_id', gcUserId)
            .order('created_at', { ascending: false })
            .limit(50);
        if (checkError) {
            gcNotifyError(gcFormatSupabaseError(checkError, GC_TABLES.reports));
            return;
        }
        if ((mine || []).some(item => item.room_id === room.id && item.status === 'open' && gcIsGroupReport(item))) {
            gcNotifyError('You already reported this group. It is waiting for review.');
            return;
        }
        const last = mine?.[0]?.created_at ? new Date(mine[0].created_at).getTime() : 0;
        if (Date.now() - last < GC_REPORT_RATE_LIMIT_MS) {
            gcNotifyError(`Please wait ${Math.ceil(GC_REPORT_RATE_LIMIT_MS / 1000)}s before sending another report.`);
            return;
        }
        const { error } = await sbClient.from(GC_TABLES.reports).insert([{
            room_id: room.id,
            message_id: null,
            reporter_user_id: gcUserId,
            reported_user_id: null,
            reason,
            details: details || null,
            message_snapshot: GC_GROUP_REPORT_PREFIX + room.name
        }]);
        if (error) {
            gcNotifyError(gcFormatSupabaseError(error, GC_TABLES.reports));
            return;
        }
        await gcCreateSystemNotice(gcUserId, 'Report received',
            `Your report of the group "${room.name}" (${reason}) has been received.`, 'info');
        gcHideModal();
        showNotification('Zashi Messaging', 'Group reported. Thank you.');
    } finally {
        button.disabled = false;
    }
}

/* ---------- Admin actions on reported groups ---------- */

async function gcModerateGroup(roomId, action) {
    if (!sbClient || !gcUserIsAdmin || !roomId) return;
    const changes = {
        hide: { is_hidden: true },
        lock: { is_hidden: true, is_admin_only: true },
        restore: { is_hidden: false, is_admin_only: false }
    }[action];
    if (!changes) return;
    if (action === 'lock' && !confirm('Lock this group? Only admins will be able to open it.')) return;
    const { error } = await sbClient.from(GC_TABLES.rooms).update(changes).eq('id', roomId);
    if (error) {
        gcNotifyError(gcFormatSupabaseError(error, GC_TABLES.rooms));
        return;
    }
    const cached = gcRoomCache.find(room => room.id === roomId);
    if (cached) Object.assign(cached, changes);
    showNotification('Zashi Messaging', { hide: 'Group removed from Discover.', lock: 'Group locked.', restore: 'Group restored.' }[action]);
}

/* ---------- Discover groups ---------- */

async function gcShowDiscoverGroups() {
    if (!sbClient || !gcUserId) return;
    const modal = gcOpenCommunityModal('Discover groups', `
        <div class="gc-settings-card">
            <input id="gc-discover-search" class="gc-setup-input" type="search" placeholder="Search groups by name">
            <div class="gc-discover-list"><div class="gc-settings-card-note">Loading groups...</div></div>
        </div>`, `
        <button class="gc-btn-cancel" type="button" onclick="gcHideModal()">Close</button>`);
    if (!modal) return;
    const list = modal.querySelector('.gc-discover-list');
    const search = modal.querySelector('#gc-discover-search');

    const { data, error } = await sbClient
        .from(GC_TABLES.rooms)
        .select('*')
        .eq('type', 'group')
        .eq('is_public', true)
        .eq('is_hidden', false)
        .eq('is_admin_only', false)
        .order('created_at', { ascending: false })
        .limit(100);
    if (error) {
        list.innerHTML = '<div class="gc-settings-card-note">Could not load groups. Close this and try again.</div>';
        return;
    }
    const rooms = (data || []).filter(room => !gcIsRoomExpired(room));
    const counts = new Map();
    const joined = new Set();
    if (rooms.length) {
        const { data: members } = await sbClient
            .from(GC_TABLES.roomMembers)
            .select('room_id,user_id')
            .in('room_id', rooms.map(room => room.id));
        (members || []).forEach(member => {
            counts.set(member.room_id, (counts.get(member.room_id) || 0) + 1);
            if (member.user_id === gcUserId) joined.add(member.room_id);
        });
    }
    rooms.sort((a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0));

    const render = () => {
        const query = search.value.trim().toLowerCase();
        const matches = rooms.filter(room => String(room.name).toLowerCase().includes(query));
        if (!matches.length) {
            list.innerHTML = `<div class="gc-settings-card-note">${query ? 'No group matches that name.' : 'No groups yet. Create the first one.'}</div>`;
            return;
        }
        list.innerHTML = matches.map(room => {
            const count = counts.get(room.id) || 0;
            const isJoined = joined.has(room.id) && !gcLeftGroupIds.has(room.id);
            return `
                <div class="gc-discover-item">
                    <div class="gc-discover-avatar">${room.avatar_url
                        ? `<img src="${gcEscape(room.avatar_url).replace(/"/g, '&quot;')}" alt="">`
                        : '<span class="material-icons-round">groups</span>'}</div>
                    <div class="gc-discover-info">
                        <div class="gc-discover-name">${gcEscape(room.name)}</div>
                        <div class="gc-settings-card-note">${count} ${count === 1 ? 'member' : 'members'}</div>
                    </div>
                    <button class="gc-member-action" type="button" data-room="${gcEscape(room.id).replace(/"/g, '&quot;')}">${isJoined ? 'Open' : 'Join'}</button>
                </div>`;
        }).join('');
        list.querySelectorAll('[data-room]').forEach(button => {
            button.onclick = () => {
                button.disabled = true;
                gcJoinDiscoveredGroup(rooms.find(room => room.id === button.dataset.room));
            };
        });
    };
    search.oninput = render;
    render();
}

async function gcJoinDiscoveredGroup(room) {
    if (!room) return;
    /* The owner may have made it private since the list was loaded */
    const { data: current } = await sbClient
        .from(GC_TABLES.rooms)
        .select('is_public,is_hidden,is_admin_only')
        .eq('id', room.id)
        .maybeSingle();
    if (!current?.is_public || current.is_hidden || current.is_admin_only) {
        gcNotifyError('This group is no longer public.');
        gcShowDiscoverGroups();
        return;
    }
    /* ignoreDuplicates keeps an existing owner or deputy role */
    const { error } = await sbClient
        .from(GC_TABLES.roomMembers)
        .upsert([{ room_id: room.id, user_id: gcUserId, role: 'member' }],
            { onConflict: 'room_id,user_id', ignoreDuplicates: true });
    if (error) {
        gcNotifyError(gcFormatSupabaseError(error, GC_TABLES.roomMembers));
        return;
    }
    gcMarkGroupJoined(room.id);
    gcRoomCache = gcSortRooms([...gcRoomCache.filter(item => item.id !== room.id), room]);
    gcRenderRoomList(gcWin, gcGetVisibleRooms(gcRoomCache));
    gcHideModal();
    gcSwitchRoom(room.id);
}

/* ---------- Public / private (owner only) ---------- */

async function gcSetGroupPublic(checkbox) {
    const room = gcGetRoomById(gcCurrentRoom);
    if (!sbClient || !room || room.type !== 'group' || gcCurrentUserRoomRole !== 'owner') return;
    const isPublic = checkbox.checked;
    checkbox.disabled = true;
    const { error } = await sbClient.from(GC_TABLES.rooms).update({ is_public: isPublic }).eq('id', room.id);
    checkbox.disabled = false;
    if (error) {
        checkbox.checked = !isPublic;
        gcNotifyError(gcFormatSupabaseError(error, GC_TABLES.rooms));
        return;
    }
    room.is_public = isPublic;
    showNotification('Zashi Messaging', isPublic ? 'Group is now public.' : 'Group is now private.');
}

/* ---------- Change password ---------- */

function gcShowChangePassword() {
    const modal = gcOpenCommunityModal('Change password', `
        <div class="gc-settings-card">
            <input id="gc-new-pass" class="gc-setup-input" type="password" autocomplete="new-password" placeholder="New password (6+ characters)">
            <input id="gc-new-pass-2" class="gc-setup-input" type="password" autocomplete="new-password" placeholder="Repeat new password">
        </div>`, `
        <button class="gc-btn-cancel" type="button" onclick="gcHideModal()">Cancel</button>
        <button class="gc-btn-primary" type="button" data-submit>Change password</button>`);
    const submit = modal?.querySelector('[data-submit]');
    if (!submit) return;
    submit.onclick = async () => {
        const password = modal.querySelector('#gc-new-pass').value.trim();
        if (password.length < 6) return gcNotifyError('Password must be at least 6 characters.');
        if (password !== modal.querySelector('#gc-new-pass-2').value.trim()) return gcNotifyError('Passwords do not match.');
        submit.disabled = true;
        const { error } = await sbClient.auth.updateUser({ password });
        submit.disabled = false;
        if (error) return gcNotifyError(error.message);
        gcHideModal();
        showNotification('Zashi Messaging', 'Password changed.');
    };
}
