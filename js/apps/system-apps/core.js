/* ============ FILE MANAGER ============ */
let fmCurrentPath = '/home';
let fmHistory = ['/home'];
let fmHistoryIndex = 0;

function initFileManager(win) {
    renderFileManager(win);
}

function renderFileManager(win, searchQuery = '') {
    if (!win) {
        for (const [wid, w] of Object.entries(windows)) {
            if (w.appId === 'file-manager') { win = w.el; break; }
        }
    }
    if (!win) return;

    const content = win.querySelector('.fm-content');
    const pathEl = win.querySelector('.fm-path');
    if (!content || !pathEl) return;

    // Render Breadcrumbs
    pathEl.innerHTML = '';
    const parts = fmCurrentPath.split('/').filter(Boolean);
    let tempPath = '';

    // Root breadcrumb
    const rootPart = document.createElement('span');
    rootPart.className = 'fm-breadcrumb';
    rootPart.innerHTML = '<span class="material-icons-round">home</span>';
    rootPart.onclick = () => fmGoTo('/home');
    pathEl.appendChild(rootPart);

    parts.forEach((part, index) => {
        if (part === 'home' && index === 0) return; // Skip if it's the root we already added
        pathEl.appendChild(document.createTextNode(' / '));
        tempPath += '/' + part;
        const bPath = tempPath;
        const span = document.createElement('span');
        span.className = 'fm-breadcrumb';
        span.textContent = part;
        span.onclick = () => fmGoTo(bPath);
        pathEl.appendChild(span);
    });

    content.innerHTML = '';
    const node = getVfsNode(fmCurrentPath);
    if (!node || !node.children) return;

    let entries = Object.entries(node.children);

    // Search filter
    if (searchQuery) {
        entries = entries.filter(([name]) => name.toLowerCase().includes(searchQuery.toLowerCase()));
    }

    // Sort: dirs first
    entries.sort((a, b) => {
        if (a[1].type === 'dir' && b[1].type !== 'dir') return -1;
        if (a[1].type !== 'dir' && b[1].type === 'dir') return 1;
        return a[0].localeCompare(b[0]);
    });

    for (const [name, item] of entries) {
        const el = document.createElement('div');
        el.className = 'fm-item ' + (item.type === 'dir' ? 'folder' : 'file');
        const itemPath = fmCurrentPath === '/' ? '/' + name : fmCurrentPath + '/' + name;

        let icon = item.type === 'dir' ? 'folder' : 'description';
        if (item.type === 'file') {
            const ext = name.split('.').pop().toLowerCase();
            const iconMap = {
                'png': 'image', 'jpg': 'image', 'jpeg': 'image', 'gif': 'image',
                'mp3': 'headphones', 'wav': 'audio_file',
                'mp4': 'videocam', 'webm': 'movie', 'ogg': 'movie',
                'pdf': 'picture_as_pdf',
                'txt': 'description', 'md': 'edit_note',
                'html': 'html', 'js': 'javascript', 'css': 'css'
            };
            icon = iconMap[ext] || 'description';
        }

        el.innerHTML = `
            <span class="material-icons-round">${icon}</span>
            <span class="fm-item-name">${name}</span>
        `;

        el.addEventListener('dblclick', () => {
            if (item.type === 'dir') {
                fmCurrentPath = fmCurrentPath === '/' ? '/' + name : fmCurrentPath + '/' + name;
                fmHistory = fmHistory.slice(0, fmHistoryIndex + 1);
                fmHistory.push(fmCurrentPath);
                fmHistoryIndex = fmHistory.length - 1;
                renderFileManager(win);
            } else {
                const ext = name.split('.').pop().toLowerCase();
                if (['mp4', 'webm', 'ogg'].includes(ext)) {
                    openVideoInPlayer(name, item.content);
                } else if (isIdeFile(name)) {
                    openFileInIde(itemPath);
                } else {
                    openFileInEditor(name, item.content);
                }
            }
        });

        // Context Menu for Items
        el.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
            fmShowItemContextMenu(e.clientX, e.clientY, name, item.type);
        });

        content.appendChild(el);
    }

    // Update sidebar active
    win.querySelectorAll('.fm-nav-item').forEach(n => {
        const navPath = n.getAttribute('onclick').match(/'([^']+)'/)[1];
        n.classList.toggle('active', fmCurrentPath === navPath);
    });
}

function fmNavigate(dir) {
    if (dir === 'back' && fmHistoryIndex > 0) {
        fmHistoryIndex--;
        fmCurrentPath = fmHistory[fmHistoryIndex];
        renderFileManager();
    } else if (dir === 'up') {
        const parts = fmCurrentPath.split('/').filter(Boolean);
        if (parts.length > 1) {
            parts.pop();
            fmCurrentPath = '/' + parts.join('/');
            fmHistory.push(fmCurrentPath);
            fmHistoryIndex = fmHistory.length - 1;
            renderFileManager();
        }
    }
}

function fmGoTo(path) {
    fmCurrentPath = path;
    fmHistory.push(path);
    fmHistoryIndex = fmHistory.length - 1;
    renderFileManager();
}

function fmNewFolder() {
    const name = prompt('Folder name:');
    if (!name) return;
    const node = getVfsNode(fmCurrentPath);
    if (node && node.children) {
        if (node.children[name]) {
            alert('A folder or file with this name already exists.');
            return;
        }
        node.children[name] = { type: 'dir', children: {} };
        renderFileManager();
    }
}

function fmNewFile() {
    const name = prompt('File name:');
    if (!name) return;
    const node = getVfsNode(fmCurrentPath);
    if (node && node.children) {
        if (node.children[name]) {
            alert('A folder or file with this name already exists.');
            return;
        }
        node.children[name] = { type: 'file', content: '' };
        renderFileManager();
    }
}

function fmSearch(query) {
    renderFileManager(null, query);
}

function fmDelete(name) {
    if (!confirm(`Are you sure you want to delete "${name}"?`)) return;
    const node = getVfsNode(fmCurrentPath);
    if (node && node.children) {
        delete node.children[name];
        renderFileManager();
    }
}

function fmRename(oldName) {
    const newName = prompt(`Rename "${oldName}" to:`, oldName);
    if (!newName || newName === oldName) return;
    const node = getVfsNode(fmCurrentPath);
    if (node && node.children) {
        if (node.children[newName]) {
            alert('A folder or file with this name already exists.');
            return;
        }
        node.children[newName] = node.children[oldName];
        delete node.children[oldName];
        renderFileManager();
    }
}

function fmShowItemContextMenu(x, y, name, type) {
    const ctx = document.getElementById('context-menu');
    ctx.innerHTML = `
        <div class="ctx-item" onclick="fmItemAction('open', '${name}')"><span class="material-icons-round">open_in_new</span> Open</div>
        <div class="ctx-item" onclick="fmItemAction('rename', '${name}')"><span class="material-icons-round">edit</span> Rename</div>
        <div class="ctx-separator"></div>
        <div class="ctx-item ctx-delete" onclick="fmItemAction('delete', '${name}')"><span class="material-icons-round">delete</span> Delete</div>
    `;
    ctx.style.left = x + 'px';
    ctx.style.top = y + 'px';
    ctx.classList.remove('hidden');

    const closeCtx = () => {
        ctx.classList.add('hidden');
        document.removeEventListener('click', closeCtx);
        // Restore standard context menu
        ctx.innerHTML = `
            <div class="ctx-item" onclick="ctxRefresh()"><span class="material-icons-round">refresh</span> Refresh</div>
            <div class="ctx-separator"></div>
            <div class="ctx-item" onclick="ctxNewFolder()"><span class="material-icons-round">create_new_folder</span> New Folder</div>
            <div class="ctx-item" onclick="openApp('settings')"><span class="material-icons-round">display_settings</span> Display Settings</div>
            <div class="ctx-separator"></div>
            <div class="ctx-item" onclick="openApp('about')"><span class="material-icons-round">info</span> About Web OS</div>
        `;
    };
    setTimeout(() => document.addEventListener('click', closeCtx), 10);
}

function fmItemAction(action, name) {
    if (action === 'open') {
        const node = getVfsNode(fmCurrentPath);
        const item = node.children[name];
        if (item.type === 'dir') {
            fmCurrentPath = fmCurrentPath === '/' ? '/' + name : fmCurrentPath + '/' + name;
            fmHistory.push(fmCurrentPath);
            fmHistoryIndex = fmHistory.length - 1;
            renderFileManager();
        } else {
            const ext = name.split('.').pop().toLowerCase();
            if (['mp4', 'webm', 'ogg'].includes(ext)) {
                openVideoInPlayer(name, item.content);
            } else {
                openFileInEditor(name, item.content);
            }
        }
    } else if (action === 'delete') {
        fmDelete(name);
    } else if (action === 'rename') {
        fmRename(name);
    }
}

/* ============ TERMINAL ============ */
function initTerminal(win) {
    const input = win.querySelector('.term-input');
    const output = win.querySelector('.term-output');

    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            const cmd = input.value.trim();
            input.value = '';

            // Echo command
            appendTermLine(output, `<span class="term-green">user@webos</span>:<span class="term-blue">~</span>$ ${escapeHtml(cmd)}`);

            if (cmd) {
                const result = executeCommand(cmd);
                if (result) appendTermLine(output, result);
            }

            output.scrollTop = output.scrollHeight;
        }
    });

    // Focus input on window click
    win.querySelector('.app-terminal').addEventListener('click', () => input.focus());
    input.focus();
}

function appendTermLine(output, html) {
    const line = document.createElement('div');
    line.className = 'term-line';
    line.innerHTML = html;
    output.appendChild(line);
}

function escapeHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function executeCommand(cmd) {
    const parts = cmd.split(/\s+/);
    const command = parts[0].toLowerCase();
    const args = parts.slice(1);

    switch (command) {
        case 'help':
            return `<span class="term-cyan">Available commands:</span>
  help          - Show this help
  echo [text]   - Print text
  clear         - Clear terminal
  date          - Show current date/time
  whoami        - Show current user
  ls            - List files
  pwd           - Print working directory
  cat [file]    - Show file contents
  mkdir [name]  - Create directory
  touch [name]  - Create file
  neofetch      - System info
  history       - Command history
  uname         - System name
  calc [expr]   - Calculate expression`;

        case 'echo':
            return args.join(' ');

        case 'clear':
            setTimeout(() => {
                for (const [wid, w] of Object.entries(windows)) {
                    if (w.appId === 'terminal') {
                        w.el.querySelector('.term-output').innerHTML = '';
                        break;
                    }
                }
            }, 0);
            return '';

        case 'date':
            return `<span class="term-yellow">${new Date().toString()}</span>`;

        case 'whoami':
            return 'user';

        case 'pwd':
            return fmCurrentPath;

        case 'ls': {
            const path = args[0] || fmCurrentPath;
            const node = getVfsNode(path);
            if (!node || !node.children) return `<span class="term-red">ls: cannot access '${path}'</span>`;
            return Object.entries(node.children).map(([name, item]) =>
                item.type === 'dir' ? `<span class="term-blue">${name}/</span>` : name
            ).join('  ');
        }

        case 'cat': {
            if (!args[0]) return `<span class="term-red">cat: missing file operand</span>`;
            const node = getVfsNode(fmCurrentPath);
            if (node && node.children && node.children[args[0]]) {
                const file = node.children[args[0]];
                if (file.type === 'file') return escapeHtml(file.content || '');
                return `<span class="term-red">cat: ${args[0]}: Is a directory</span>`;
            }
            return `<span class="term-red">cat: ${args[0]}: No such file</span>`;
        }

        case 'mkdir': {
            if (!args[0]) return `<span class="term-red">mkdir: missing operand</span>`;
            const node = getVfsNode(fmCurrentPath);
            if (node && node.children) {
                node.children[args[0]] = { type: 'dir', children: {} };
                renderFileManager();
                return '';
            }
            return `<span class="term-red">mkdir: error</span>`;
        }

        case 'touch': {
            if (!args[0]) return `<span class="term-red">touch: missing operand</span>`;
            const node = getVfsNode(fmCurrentPath);
            if (node && node.children) {
                node.children[args[0]] = { type: 'file', content: '' };
                renderFileManager();
                return '';
            }
            return `<span class="term-red">touch: error</span>`;
        }

        case 'neofetch':
            return `<span class="term-cyan">
  ╔══════════════════════╗
  ║      WEB OS 1.0      ║
  ╠══════════════════════╣
  ║ OS:     Web OS       ║
  ║ Host:   Browser      ║
  ║ Kernel: JavaScript   ║
  ║ Shell:  WebShell 1.0 ║
  ║ DE:     Web Desktop  ║
  ║ Theme:  Glassmorphic ║
  ╚══════════════════════╝</span>`;

        case 'uname':
            return 'WebOS 1.0 JavaScript x86_64 Browser';

        case 'calc': {
            if (!args.length) return `<span class="term-red">calc: missing expression</span>`;
            try {
                const expr = args.join('');
                const safe = expr.replace(/[^0-9+\-*/.()% ]/g, '');
                const result = Function('"use strict"; return (' + safe + ')')();
                return `<span class="term-yellow">${result}</span>`;
            } catch {
                return `<span class="term-red">calc: invalid expression</span>`;
            }
        }

        case 'history':
            return `<span class="term-yellow">Command history not saved in this session.</span>`;

        default:
            return `<span class="term-red">${command}: command not found. Type 'help' for available commands.</span>`;
    }
}

/* ============ TEXT EDITOR ============ */
let teCurrentFile = 'Untitled';
let ideState = {
    openFiles: [],
    activePath: null,
    runtimeLogs: []
};
let ideBackgroundState = null;

function initTextEditor(win) {
    const area = win.querySelector('.te-area');
    area.addEventListener('input', () => updateWordCount(win));

    // Load saved content
    const saved = localStorage.getItem('webos-editor-content');
    if (saved) area.value = saved;
    updateWordCount(win);
}

function updateWordCount(win) {
    const area = win.querySelector('.te-area');
    const wc = win.querySelector('.te-wordcount');
    if (area && wc) {
        const text = area.value.trim();
        const words = text ? text.split(/\s+/).length : 0;
        wc.textContent = `Words: ${words}`;
    }
}

function teNew() {
    for (const [wid, w] of Object.entries(windows)) {
        if (w.appId === 'text-editor') {
            w.el.querySelector('.te-area').value = '';
            w.el.querySelector('.te-filename').textContent = 'Untitled';
            updateWordCount(w.el);
            break;
        }
    }
}

function teOpen() {
    // Show simple file picker from virtual FS
    const files = [];
    function collectFiles(node, path) {
        if (node.children) {
            for (const [name, item] of Object.entries(node.children)) {
                if (item.type === 'file' && (name.endsWith('.txt') || name.endsWith('.md') || name.endsWith('.js') || name.endsWith('.css') || name.endsWith('.html'))) {
                    files.push({ name, path: path + '/' + name, content: item.content });
                }
                if (item.type === 'dir') collectFiles(item, path + '/' + name);
            }
        }
    }
    collectFiles(vfs['/home'], '/home');

    if (files.length === 0) { alert('No compatible files found.'); return; }

    const choice = prompt('Open file:\n' + files.map((f, i) => `${i + 1}. ${f.path}`).join('\n') + '\n\nEnter number:');
    const idx = parseInt(choice) - 1;
    if (idx >= 0 && idx < files.length) {
        openFileInEditor(files[idx].name, files[idx].content);
    }
}

function teSave() {
    for (const [wid, w] of Object.entries(windows)) {
        if (w.appId === 'text-editor') {
            const content = w.el.querySelector('.te-area').value;
            const filename = w.el.querySelector('.te-filename').textContent;
            localStorage.setItem('webos-editor-content', content);

            // Save to virtual FS
            const node = getVfsNode(fmCurrentPath || '/home/Documents');
            if (node && node.children) {
                const fn = filename === 'Untitled' ? 'untitled.txt' : filename;
                node.children[fn] = { type: 'file', content: content };
                renderFileManager();
            }

            showNotification('File Saved', `${filename} has been saved.`);
            break;
        }
    }
}

function teUndo() { document.execCommand('undo'); }
function teRedo() { document.execCommand('redo'); }

function openFileInEditor(name, content) {
    openApp('text-editor');
    setTimeout(() => {
        for (const [wid, w] of Object.entries(windows)) {
            if (w.appId === 'text-editor') {
                const area = w.el.querySelector('.te-area');
                const fn = w.el.querySelector('.te-filename');
                if (area) area.value = content || '';
                if (fn) fn.textContent = name;
                updateWordCount(w.el);
                break;
            }
        }
    }, 100);
}

/* ============ IDE CODE EDITOR ============ */
function isIdeFile(name = '') {
    return /\.(js|ts|jsx|tsx|json|css|scss|html|xml|py|java|c|cpp|cs|php|rb|go|rs|sh)$/i.test(name);
}

function ideCollectFiles(root = vfs['/home'], basePath = '/home', files = []) {
    if (!root?.children) return files;
    Object.entries(root.children).forEach(([name, item]) => {
        const path = `${basePath}/${name}`;
        if (item.type === 'dir') ideCollectFiles(item, path, files);
        else if (item.type === 'file' && isIdeFile(name)) files.push({ name, path, content: item.content || '' });
    });
    return files;
}

function ideGetWindowEl() {
    for (const [, w] of Object.entries(windows)) {
        if (w.appId === 'ide-editor') return w.el;
    }
    return null;
}

function ideLerp(start, end, alpha) {
    return start + (end - start) * alpha;
}

function initIdeEditor(win) {
    const area = win.querySelector('#ide-editor-area');
    if (area && !area.dataset.bound) {
        area.dataset.bound = '1';
        area.addEventListener('input', () => {
            const active = ideState.openFiles.find(file => file.path === ideState.activePath);
            if (!active) return;
            active.content = area.value;
            active.dirty = true;
            ideRenderTabs(win);
            ideUpdateStatus(win);
        });
        area.addEventListener('click', () => ideUpdateStatus(win));
        area.addEventListener('keyup', () => ideUpdateStatus(win));
    }
    ideInitAnimatedBackground(win);
    ideRenderExplorer(win);
    ideRenderTabs(win);
    ideUpdateEditor(win);
    ideRenderRuntime(win);
}

function ideInitAnimatedBackground(win) {
    const bg = win.querySelector('#ide-animated-bg');
    if (!bg || bg.dataset.bound === '1') return;
    bg.dataset.bound = '1';

    const blobs = Array.from(bg.querySelectorAll('.ide-bg-blob'));
    ideBackgroundState = {
        win,
        bg,
        blobs: blobs.map((el, index) => ({
            el,
            currentX: 18 + index * 22,
            currentY: 24 + index * 16,
            targetX: 18 + index * 22,
            targetY: 24 + index * 16,
            amplitudeX: 8 + index * 4,
            amplitudeY: 10 + index * 5,
            speed: 0.00035 + index * 0.00014
        })),
        mouseX: 0.5,
        mouseY: 0.5,
        rafId: 0
    };

    const onPointerMove = (event) => {
        const rect = bg.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        ideBackgroundState.mouseX = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
        ideBackgroundState.mouseY = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    };

    bg.addEventListener('pointermove', onPointerMove);
    bg.addEventListener('pointerleave', () => {
        if (!ideBackgroundState) return;
        ideBackgroundState.mouseX = 0.5;
        ideBackgroundState.mouseY = 0.5;
    });

    const tick = (time) => {
        if (!ideBackgroundState || !ideBackgroundState.bg.isConnected) {
            if (ideBackgroundState?.rafId) cancelAnimationFrame(ideBackgroundState.rafId);
            ideBackgroundState = null;
            return;
        }

        ideBackgroundState.blobs.forEach((blob, index) => {
            const waveX = Math.sin(time * blob.speed + index * 1.6);
            const waveY = Math.cos(time * (blob.speed * 0.78) + index * 2.1);
            blob.targetX = 50 + waveX * blob.amplitudeX + (ideBackgroundState.mouseX - 0.5) * (8 + index * 4);
            blob.targetY = 50 + waveY * blob.amplitudeY + (ideBackgroundState.mouseY - 0.5) * (10 + index * 3);
            blob.currentX = ideLerp(blob.currentX, blob.targetX, 0.055);
            blob.currentY = ideLerp(blob.currentY, blob.targetY, 0.055);
            blob.el.style.transform = `translate(${blob.currentX - 50}%, ${blob.currentY - 50}%)`;
        });

        ideBackgroundState.rafId = requestAnimationFrame(tick);
    };

    ideBackgroundState.rafId = requestAnimationFrame(tick);
}

function ideRenderExplorer(win = ideGetWindowEl()) {
    const tree = win?.querySelector('#ide-file-tree');
    if (!tree) return;
    const files = ideCollectFiles();
    tree.innerHTML = '';
    files.forEach(file => {
        const item = document.createElement('button');
        item.className = 'ide-file-item' + (file.path === ideState.activePath ? ' active' : '');
        item.innerHTML = `<span class="material-icons-round">description</span><span class="ide-file-name">${file.name}</span><span class="ide-file-path">${file.path.replace('/home/', '')}</span>`;
        item.onclick = () => openFileInIde(file.path);
        tree.appendChild(item);
    });
}

function ideRenderTabs(win = ideGetWindowEl()) {
    const tabs = win?.querySelector('#ide-tabs');
    if (!tabs) return;
    tabs.innerHTML = '';
    if (ideState.openFiles.length === 0) {
        tabs.innerHTML = '<div class="ide-empty-tabs">No files open</div>';
        return;
    }
    ideState.openFiles.forEach(file => {
        const tab = document.createElement('button');
        tab.className = 'ide-tab' + (file.path === ideState.activePath ? ' active' : '');
        tab.innerHTML = `<span>${file.name}${file.dirty ? ' •' : ''}</span><span class="material-icons-round">close</span>`;
        tab.onclick = () => ideSetActiveFile(file.path);
        tab.querySelector('.material-icons-round').onclick = (event) => {
            event.stopPropagation();
            ideCloseTab(file.path);
        };
        tabs.appendChild(tab);
    });
}

function ideUpdateEditor(win = ideGetWindowEl()) {
    const area = win?.querySelector('#ide-editor-area');
    const active = ideState.openFiles.find(file => file.path === ideState.activePath);
    if (!area) return;
    area.value = active ? active.content : '';
    area.disabled = !active;
    ideRenderExplorer(win);
    ideRenderTabs(win);
    ideUpdateStatus(win);
    ideRenderRuntime(win);
}

function ideUpdateStatus(win = ideGetWindowEl()) {
    const area = win?.querySelector('#ide-editor-area');
    const pathEl = win?.querySelector('#ide-status-path');
    const metaEl = win?.querySelector('#ide-status-meta');
    const active = ideState.openFiles.find(file => file.path === ideState.activePath);
    if (pathEl) pathEl.textContent = active ? active.path : 'No file selected';
    if (!metaEl || !area) return;
    const beforeCursor = area.value.slice(0, area.selectionStart);
    const line = beforeCursor.split('\n').length;
    const column = beforeCursor.length - beforeCursor.lastIndexOf('\n');
    metaEl.textContent = active ? `Ln ${line}, Col ${column}` : 'Ln 1, Col 1';
}

function ideRenderRuntime(win = ideGetWindowEl()) {
    const consoleEl = win?.querySelector('#ide-runtime-console');
    if (!consoleEl) return;
    const active = ideState.openFiles.find(file => file.path === ideState.activePath);
    if (ideState.runtimeLogs.length === 0) {
        consoleEl.innerHTML = `<div class="ide-runtime-empty">${active ? 'Press Run to execute the active file.' : 'Open a file to run code.'}</div>`;
        return;
    }
    consoleEl.innerHTML = ideState.runtimeLogs.map(log => `<div class="ide-runtime-line ${log.type || 'info'}">${log.text}</div>`).join('');
    consoleEl.scrollTop = consoleEl.scrollHeight;
}

function ideSetRuntimeLogs(logs) {
    ideState.runtimeLogs = logs;
    ideRenderRuntime();
}

function ideAppendRuntimeLog(text, type = 'info') {
    ideState.runtimeLogs.push({ text, type });
    ideRenderRuntime();
}

function ideClearOutput() {
    ideState.runtimeLogs = [];
    const frame = ideGetWindowEl()?.querySelector('#ide-runtime-frame');
    if (frame) frame.srcdoc = '';
    ideRenderRuntime();
}

function ideSetActiveFile(path) {
    ideState.activePath = path;
    ideUpdateEditor();
}

function openFileInIde(path) {
    const node = getVfsNode(path);
    if (!node || node.type !== 'file') return;
    openApp('ide-editor');
    setTimeout(() => {
        const existing = ideState.openFiles.find(file => file.path === path);
        if (!existing) {
            ideState.openFiles.push({
                path,
                name: path.split('/').pop(),
                content: node.content || '',
                dirty: false
            });
        }
        ideState.activePath = path;
        ideUpdateEditor();
        ideGetWindowEl()?.querySelector('#ide-editor-area')?.focus();
    }, 100);
}

function ideSaveFile() {
    const active = ideState.openFiles.find(file => file.path === ideState.activePath);
    if (!active) return;
    const node = getVfsNode(active.path);
    if (!node || node.type !== 'file') return;
    node.content = active.content;
    active.dirty = false;
    ideUpdateEditor();
    renderFileManager();
    showNotification('IDE', `${active.name} saved.`);
}

function ideRunFile() {
    const win = ideGetWindowEl();
    const frame = win?.querySelector('#ide-runtime-frame');
    const active = ideState.openFiles.find(file => file.path === ideState.activePath);
    if (!active || !frame) {
        ideSetRuntimeLogs([{ text: 'No active file to run.', type: 'warn' }]);
        return;
    }

    const ext = active.name.split('.').pop().toLowerCase();
    ideState.runtimeLogs = [];

    if (ext === 'html') {
        frame.srcdoc = active.content;
        ideSetRuntimeLogs([{ text: `Rendered ${active.name} in preview.`, type: 'success' }]);
        return;
    }

    if (ext === 'js') {
        const runtimeHtml = `<!doctype html>
<html><body>
<script>
const send = (type, value) => parent.postMessage({ source: 'webos-ide-runtime', type, value }, '*');
console.log = (...args) => send('log', args.map(String).join(' '));
console.error = (...args) => send('error', args.map(String).join(' '));
window.onerror = (msg, src, line, col) => send('error', msg + ' (' + line + ':' + col + ')');
try {
${active.content}
send('success', 'Execution finished.');
} catch (error) {
send('error', error && error.stack ? error.stack : String(error));
}
</script>
</body></html>`;
        frame.srcdoc = runtimeHtml;
        ideSetRuntimeLogs([{ text: `Running ${active.name}...`, type: 'info' }]);
        return;
    }

    if (ext === 'css') {
        frame.srcdoc = `<!doctype html><html><head><style>${active.content}</style></head><body><div style="padding:20px;font-family:sans-serif">CSS preview loaded. Styles apply to this preview page.</div></body></html>`;
        ideSetRuntimeLogs([{ text: `Previewing stylesheet ${active.name}.`, type: 'success' }]);
        return;
    }

    if (ext === 'json') {
        try {
            JSON.parse(active.content);
            frame.srcdoc = '';
            ideSetRuntimeLogs([{ text: `${active.name} is valid JSON.`, type: 'success' }]);
        } catch (error) {
            frame.srcdoc = '';
            ideSetRuntimeLogs([{ text: error.message, type: 'error' }]);
        }
        return;
    }

    frame.srcdoc = '';
    ideSetRuntimeLogs([{ text: `Run is not supported yet for .${ext} files.`, type: 'warn' }]);
}

function ideCloseTab(path) {
    const index = ideState.openFiles.findIndex(file => file.path === path);
    if (index === -1) return;
    ideState.openFiles.splice(index, 1);
    if (ideState.activePath === path) {
        ideState.activePath = ideState.openFiles[Math.max(0, index - 1)]?.path || ideState.openFiles[0]?.path || null;
    }
    ideUpdateEditor();
}

function ideCloseActiveTab() {
    if (ideState.activePath) ideCloseTab(ideState.activePath);
}

function ideOpenQuickPick() {
    const files = ideCollectFiles();
    if (files.length === 0) {
        alert('No compatible code files found.');
        return;
    }
    const choice = prompt('Open file in IDE:\n' + files.map((file, index) => `${index + 1}. ${file.path}`).join('\n') + '\n\nEnter number:');
    const index = parseInt(choice, 10) - 1;
    if (index >= 0 && index < files.length) openFileInIde(files[index].path);
}

function ideNewFile() {
    const name = prompt('New code file name:', 'untitled.js');
    if (!name) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    const parent = getVfsNode('/home/Downloads');
    if (!parent?.children) return;
    if (parent.children[trimmed]) {
        alert('A file with this name already exists in Downloads.');
        return;
    }
    parent.children[trimmed] = { type: 'file', content: '' };
    ideRenderExplorer();
    renderFileManager();
    openFileInIde(`/home/Downloads/${trimmed}`);
}

window.addEventListener('message', (event) => {
    if (event.data?.source !== 'webos-ide-runtime') return;
    ideAppendRuntimeLog(event.data.value || '', event.data.type === 'success' ? 'success' : event.data.type);
});

/* ============ BROWSER ============ */
function initBrowser(win) {
    const urlInput = win.querySelector('.br-url');
    urlInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') brGo();
    });
}

function brGo() {
    for (const [wid, w] of Object.entries(windows)) {
        if (w.appId === 'browser') {
            const url = w.el.querySelector('.br-url').value;
            const frame = w.el.querySelector('.br-frame');
            let fullUrl = url;
            if (!url.startsWith('http://') && !url.startsWith('https://')) {
                fullUrl = 'https://' + url;
            }
            frame.src = fullUrl;
            break;
        }
    }
}

function brBack() {
    for (const [wid, w] of Object.entries(windows)) {
        if (w.appId === 'browser') {
            try { w.el.querySelector('.br-frame').contentWindow.history.back(); } catch (e) { }
            break;
        }
    }
}
function brForward() {
    for (const [wid, w] of Object.entries(windows)) {
        if (w.appId === 'browser') {
            try { w.el.querySelector('.br-frame').contentWindow.history.forward(); } catch (e) { }
            break;
        }
    }
}
function brReload() {
    for (const [wid, w] of Object.entries(windows)) {
        if (w.appId === 'browser') {
            try { w.el.querySelector('.br-frame').contentWindow.location.reload(); } catch (e) {
                const url = w.el.querySelector('.br-url').value;
                w.el.querySelector('.br-frame').src = url;
            }
            break;
        }
    }
}

/* ============ CALCULATOR ============ */
let calcDisplay = '0';
let calcExpression = '';
let calcNewNumber = true;
let calcOperator = null;
let calcPrevValue = null;

function initCalculator(win) {
    // Keyboard support
    win.addEventListener('keydown', (e) => {
        if (e.key >= '0' && e.key <= '9') calcAction('num', e.key);
        else if (e.key === '+') calcAction('op', '+');
        else if (e.key === '-') calcAction('op', '-');
        else if (e.key === '*') calcAction('op', '*');
        else if (e.key === '/') calcAction('op', '/');
        else if (e.key === '.') calcAction('dot');
        else if (e.key === 'Enter' || e.key === '=') calcAction('eq');
        else if (e.key === 'Escape') calcAction('clear');
        else if (e.key === '%') calcAction('percent');
    });
}

function calcAction(type, value) {
    let calcResult, calcExpr;
    for (const [wid, w] of Object.entries(windows)) {
        if (w.appId === 'calculator') {
            calcResult = w.el.querySelector('.calc-result');
            calcExpr = w.el.querySelector('.calc-expression');
            break;
        }
    }
    if (!calcResult) return;

    switch (type) {
        case 'num':
            if (calcNewNumber) { calcDisplay = value; calcNewNumber = false; }
            else { calcDisplay = calcDisplay === '0' ? value : calcDisplay + value; }
            break;
        case 'op':
            if (calcOperator && !calcNewNumber) {
                calcPrevValue = calcCompute(calcPrevValue, parseFloat(calcDisplay), calcOperator);
                calcDisplay = String(calcPrevValue);
            } else { calcPrevValue = parseFloat(calcDisplay); }
            calcOperator = value;
            calcExpression = calcDisplay + ' ' + getOpSymbol(value);
            calcNewNumber = true;
            break;
        case 'eq':
            if (calcOperator) {
                calcExpression = calcPrevValue + ' ' + getOpSymbol(calcOperator) + ' ' + calcDisplay + ' =';
                calcPrevValue = calcCompute(calcPrevValue, parseFloat(calcDisplay), calcOperator);
                calcDisplay = String(calcPrevValue);
                calcOperator = null;
                calcNewNumber = true;
            }
            break;
        case 'clear':
            calcDisplay = '0'; calcExpression = ''; calcOperator = null; calcPrevValue = null; calcNewNumber = true;
            break;
        case 'sign': calcDisplay = String(-parseFloat(calcDisplay)); break;
        case 'percent': calcDisplay = String(parseFloat(calcDisplay) / 100); break;
        case 'dot':
            if (calcNewNumber) { calcDisplay = '0.'; calcNewNumber = false; }
            else if (!calcDisplay.includes('.')) { calcDisplay += '.'; }
            break;
    }

    if (calcDisplay.length > 12) { calcDisplay = parseFloat(calcDisplay).toPrecision(10); }
    calcResult.textContent = calcDisplay;
    calcExpr.textContent = calcExpression;
}

function calcCompute(a, b, op) {
    switch (op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': return b !== 0 ? a / b : 'Error';
        default: return b;
    }
}

function getOpSymbol(op) {
    switch (op) {
        case '+': return '+'; case '-': return '−'; case '*': return '×'; case '/': return '÷';
        default: return op;
    }
}

/* ============ SETTINGS ============ */
let currentUser = 'User';
let users = JSON.parse(localStorage.getItem('webos-users')) || ['User'];
let desktopEnv = localStorage.getItem('webos-desktop-env') || 'default';

function initSettings(win) {
    const keyInput = win.querySelector('#gemini-api-key');
    if (keyInput) {
        keyInput.value = localStorage.getItem('webos-gemini-key') || '';
    }

    const pollinationsKeyInput = win.querySelector('#pollinations-api-key');
    if (pollinationsKeyInput) {
        pollinationsKeyInput.value = localStorage.getItem('webos-pollinations-key') || '';
    }

    // Load Lock Settings
    const lockBlur = win.querySelector('#set-lock-blur');
    if (lockBlur) lockBlur.checked = localStorage.getItem('webos-lock-blur') !== 'false';

    const lockStartup = win.querySelector('#set-lock-startup');
    if (lockStartup) lockStartup.checked = localStorage.getItem('webos-lock-startup') !== 'false';

    const lockTimer = win.querySelector('#set-lock-timer');
    if (lockTimer) lockTimer.value = localStorage.getItem('webos-lock-timer') || '0';

    const recoveryVal = win.querySelector('#set-recovery-key-val');
    if (recoveryVal) {
        let key = localStorage.getItem('webos-recovery-key');
        if (!key) {
            key = generateRecoveryKey();
            localStorage.setItem('webos-recovery-key', key);
        }
        recoveryVal.textContent = key;
    }

    // Load Cursor Settings
    const cursorEnabled = win.querySelector('#set-cursor-enabled');
    if (cursorEnabled) cursorEnabled.checked = localStorage.getItem('webos-cursor-enabled') === 'true';
    
    if (typeof cursorState !== 'undefined') {
        const cursorStyle = cursorState.style || 'default';
        win.querySelectorAll('#set-cursor-styles .set-cursor-style-card').forEach(card => {
            const onclick = card.getAttribute('onclick') || '';
            card.classList.toggle('active', onclick.includes(cursorStyle));
        });
        
        const cursorSize = cursorState.size || 'medium';
        win.querySelectorAll('#set-cursor-sizes .set-cursor-size-card').forEach(card => {
            const onclick = card.getAttribute('onclick') || '';
            card.classList.toggle('active', onclick.includes(cursorSize));
        });
        
        if (typeof updateCursorPreview === 'function') updateCursorPreview(cursorStyle, cursorSize);
    }

    // Load Desktop Environment Settings
    const savedEnv = localStorage.getItem('webos-desktop-env') || 'default';
    setDesktopEnv(savedEnv, null, true);

    renderUsersList(win);
    refreshLanguageSettingsUI();
}

async function saveLockPassword(pwd) {
    if (!pwd) {
        localStorage.removeItem('webos-lock-password');
        showNotification('Security', 'Lock screen password removed.');
        return;
    }
    const hashed = await hashPassword(pwd);
    localStorage.setItem('webos-lock-password', hashed);
    showNotification('Security', 'Lock screen password updated and hashed.');
}

function setAutoLockTimer(minutes) {
    localStorage.setItem('webos-lock-timer', minutes);
    showNotification('Behavior', `Auto-lock set to ${minutes === '0' ? 'Never' : minutes + ' minutes'}.`);
    // Logic to update main timer needs to happen in main.js
}

function copyRecoveryKey() {
    const key = localStorage.getItem('webos-recovery-key');
    if (key) {
        navigator.clipboard.writeText(key);
        showNotification('System', 'Recovery key copied to clipboard.');
    }
}

function setLockStartup(checked) {
    localStorage.setItem('webos-lock-startup', checked ? 'true' : 'false');
    showNotification('Lock Screen', `Lock on Startup ${checked ? 'enabled (login required at startup)' : 'disabled'}.`);
}

function setDesktopEnv(env, el, silent) {
    desktopEnv = env;
    localStorage.setItem('webos-desktop-env', env);
    document.body.dataset.desktopEnv = env;

    // Update active state of the environment cards
    if (el) {
        el.closest('#set-desktop-env-options')?.querySelectorAll('.set-desktop-card').forEach(c => c.classList.remove('active'));
        el.classList.add('active');
    } else {
        const options = document.getElementById('set-desktop-env-options');
        if (options) {
            options.querySelectorAll('.set-desktop-card').forEach(card => {
                card.classList.toggle('active', card.getAttribute('data-env') === env);
            });
        }
    }

    if (!silent) showNotification('Desktop Environment', `Desktop environment set to ${env}.`);
}

/* --- Multi-User Management --- */
function renderUsersList(win) {
    const list = win.querySelector('#set-users-list');
    if (!list) return;
    list.innerHTML = '';
    users.forEach(u => {
        const el = document.createElement('div');
        el.className = 'user-mgmt-item';
        el.innerHTML = `
            <span class="material-icons-round">account_circle</span>
            <div class="user-mgmt-info">
                <div class="user-mgmt-name">${u}</div>
                <div class="user-mgmt-role">${u === 'User' ? 'Administrator' : 'Standard User'}</div>
            </div>
            ${u !== 'User' ? `<button class="set-btn-small" onclick="deleteUser('${u}')">Remove</button>` : ''}
        `;
        list.appendChild(el);
    });
}

function showAddUserDialog() {
    showAddUserDialogWithOptions();
}

function showAddUserDialogWithOptions(options = {}) {
    const promptText = options.promptText || 'Enter new user name:';
    const successLabel = options.successLabel || 'User';
    const switchDelay = typeof options.switchDelay === 'number' ? options.switchDelay : 1500;
    const rawName = prompt(promptText);
    const name = rawName ? rawName.trim() : '';
    if (name && !users.includes(name)) {
        users.push(name);
        localStorage.setItem('webos-users', JSON.stringify(users));
        renderUsersList(document.querySelector('.app-settings'));
        if (typeof renderLockUsers === 'function') renderLockUsers();
        showNotification('System', `${successLabel} ${name} added. Switching to new account...`);

        // Switch to the newly created user after a brief delay
        setTimeout(() => {
            if (typeof selectUser === 'function') selectUser(name);
            if (typeof switchUser === 'function') switchUser();
        }, switchDelay);
    } else if (name && users.includes(name)) {
        showNotification('System', `Account ${name} already exists.`);
    }
}

function createChatAiAccount() {
    showAddUserDialogWithOptions({
        promptText: 'Enter new Chat AI account name:',
        successLabel: 'Chat AI account'
    });
}

function deleteUser(name) {
    if (confirm(`Remove user ${name}? All their data will be lost.`)) {
        users = users.filter(u => u !== name);
        localStorage.setItem('webos-users', JSON.stringify(users));
        renderUsersList(document.querySelector('.app-settings'));
        showNotification('System', `User ${name} removed.`);
    }
}

function setTab(tab) {
    for (const [wid, w] of Object.entries(windows)) {
        if (w.appId === 'settings') {
            w.el.querySelectorAll('.set-panel').forEach(p => p.classList.add('hidden'));
            w.el.querySelector('#set-' + tab)?.classList.remove('hidden');
            w.el.querySelectorAll('.set-nav').forEach(n => n.classList.remove('active'));
            w.el.querySelectorAll('.set-nav').forEach(n => {
                if (n.getAttribute('onclick')?.includes(tab)) n.classList.add('active');
            });
            if (tab === 'language') {
                refreshLanguageSettingsUI();
            }
            break;
        }
    }
}

/* --- Language & Translation System --- */
const AVAILABLE_LANGUAGES = [
    { code: 'en.js', name: 'English (US)', native: 'English', flag: '🇺🇸' },
    { code: 'ko.js', name: 'Korean', native: '한국어', flag: '🇰🇷' },
    { code: 'zh-CN.js', name: 'Chinese (Simplified)', native: '简体中文', flag: '🇨🇳' },
    { code: 'zh-TW.js', name: 'Chinese (Traditional)', native: '繁體中文', flag: '🇹🇼' },
    { code: 'ja.js', name: 'Japanese', native: '日本語', flag: '🇯🇵' },
    { code: 'de.js', name: 'German', native: 'Deutsch', flag: '🇩🇪' },
    { code: 'fr.js', name: 'French', native: 'Français', flag: '🇫🇷' },
    { code: 'es.js', name: 'Spanish', native: 'Español', flag: '🇪🇸' },
    { code: 'it.js', name: 'Italian', native: 'Italiano', flag: '🇮🇹' },
    { code: 'nl.js', name: 'Dutch', native: 'Nederlands', flag: '🇳🇱' },
    { code: 'pt-BR.js', name: 'Portuguese (Brazil)', native: 'Português (Brasil)', flag: '🇧🇷' },
    { code: 'pt-PT.js', name: 'Portuguese (Portugal)', native: 'Português (Portugal)', flag: '🇵🇹' },
    { code: 'ru.js', name: 'Russian', native: 'Русский', flag: '🇷🇺' },
    { code: 'tr.js', name: 'Turkish', native: 'Türkçe', flag: '🇹🇷' },
    { code: 'uk.js', name: 'Ukrainian', native: 'Українська', flag: '🇺🇦' },
    { code: 'vi.js', name: 'Vietnamese', native: 'Tiếng Việt', flag: '🇻🇳' }
];

function getSelectedLanguage() {
    return localStorage.getItem('webos-language') || 'en.js';
}

function getLanguageTranslations(langCode) {
    const raw = localStorage.getItem('webos-translations-' + langCode);
    if (raw) {
        try { return JSON.parse(raw); } catch (e) { return {}; }
    }
    if (window.WebOSLanguages && window.WebOSLanguages[langCode]) {
        return { ...window.WebOSLanguages[langCode] };
    }
    if (langCode === 'en.js') {
        return {
            'Settings': 'Settings',
            'Appearance': 'Appearance',
            'Display': 'Display',
            'About': 'About',
            'Lock Screen': 'Lock Screen',
            'Users': 'Users',
            'AI Settings': 'AI Settings',
            'Cursor': 'Cursor',
            'Language': 'Language'
        };
    }
    return {};
}

function saveLanguageTranslations(langCode, trans) {
    localStorage.setItem('webos-translations-' + langCode, JSON.stringify(trans));
}

function selectLanguage(langCode) {
    localStorage.setItem('webos-language', langCode);
    showNotification('Language', `System language switched to ${langCode}.`);
    refreshLanguageSettingsUI();
}

function filterLanguageList(query) {
    refreshLanguageSettingsUI(query);
}

function refreshLanguageSettingsUI(queryFilter = '') {
    const win = document.querySelector('.app-settings');
    if (!win) return;

    const currentLang = getSelectedLanguage();
    const searchInput = win.querySelector('#set-language-search');
    const query = (queryFilter !== undefined && queryFilter !== null ? queryFilter : (searchInput ? searchInput.value : '')).toLowerCase().trim();

    const filtered = AVAILABLE_LANGUAGES.filter(l =>
        l.code.toLowerCase().includes(query) ||
        l.name.toLowerCase().includes(query) ||
        l.native.toLowerCase().includes(query)
    );

    const countEl = win.querySelector('#set-lang-count');
    if (countEl) {
        countEl.textContent = `Showing ${filtered.length} of ${AVAILABLE_LANGUAGES.length} languages`;
    }

    const grid = win.querySelector('#set-language-list');
    if (grid) {
        grid.innerHTML = '';
        if (filtered.length === 0) {
            grid.innerHTML = `<div style="grid-column:1/-1; padding:16px; text-align:center; color:var(--text-secondary); font-size:12px;">No matching languages found for "${escapeHtml(query)}"</div>`;
        } else {
            filtered.forEach(lang => {
                const isActive = lang.code === currentLang;
                const card = document.createElement('div');
                card.className = 'set-lang-card' + (isActive ? ' active' : '');
                card.onclick = () => selectLanguage(lang.code);
                card.innerHTML = `
                    <div class="set-lang-flag">${lang.flag}</div>
                    <div class="set-lang-info">
                        <div class="set-lang-name">${escapeHtml(lang.name)}</div>
                        <div class="set-lang-code-row">
                            <span class="set-lang-code-badge">${escapeHtml(lang.code)}</span>
                            <span class="set-lang-native">${escapeHtml(lang.native)}</span>
                        </div>
                    </div>
                    <span class="set-lang-status-badge">${isActive ? 'Active' : ''}</span>
                `;
                grid.appendChild(card);
            });
        }
    }

    const activeBadge = win.querySelector('#set-lang-active-title');
    if (activeBadge) {
        activeBadge.textContent = `Active: ${currentLang}`;
    }

    const noticeText = win.querySelector('#set-lang-notice-text');
    if (noticeText) {
        const trans = getLanguageTranslations(currentLang);
        const transCount = Object.keys(trans).length;
        if (transCount === 0) {
            noticeText.innerHTML = `Notice: If you select <strong>${escapeHtml(currentLang)}</strong> (or an unpopulated language), the text translation will be lost, and you will have to manually create the text again below.`;
        } else {
            noticeText.innerHTML = `Language <strong>${escapeHtml(currentLang)}</strong> currently has ${transCount} text translation(s) configured.`;
        }
    }

    renderTranslationTable(win, currentLang);
}

function renderTranslationTable(win, langCode) {
    const tbody = win.querySelector('#set-trans-table-body');
    if (!tbody) return;

    const trans = getLanguageTranslations(langCode);
    const keys = Object.keys(trans);

    tbody.innerHTML = '';
    if (keys.length === 0) {
        tbody.innerHTML = `<tr><td colspan="3" style="text-align:center; padding:16px; color:var(--text-secondary);">No custom text translations created for ${escapeHtml(langCode)}. Add key-value entries above.</td></tr>`;
        return;
    }

    keys.forEach(k => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${escapeHtml(k)}</strong></td>
            <td>${escapeHtml(trans[k])}</td>
            <td style="text-align:center;">
                <button class="set-lang-delete-btn" onclick="deleteCustomTranslationUI('${escapeHtml(k)}')" title="Delete entry">
                    <span class="material-icons-round" style="font-size:16px;">delete</span>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function addCustomTranslationFromUI() {
    const win = document.querySelector('.app-settings');
    if (!win) return;
    const keyInput = win.querySelector('#set-trans-key');
    const valInput = win.querySelector('#set-trans-val');
    const key = (keyInput?.value || '').trim();
    const val = (valInput?.value || '').trim();

    if (!key || !val) {
        showNotification('Translation Error', 'Please provide both original text and translation value.', 'error');
        return;
    }

    const langCode = getSelectedLanguage();
    const trans = getLanguageTranslations(langCode);
    trans[key] = val;
    saveLanguageTranslations(langCode, trans);

    keyInput.value = '';
    valInput.value = '';

    showNotification('Translation', `Added translation for "${key}".`);
    refreshLanguageSettingsUI();
}

function deleteCustomTranslationUI(key) {
    const langCode = getSelectedLanguage();
    const trans = getLanguageTranslations(langCode);
    delete trans[key];
    saveLanguageTranslations(langCode, trans);
    showNotification('Translation', `Removed translation for "${key}".`);
    refreshLanguageSettingsUI();
}

function clearCustomTranslationsUI() {
    const langCode = getSelectedLanguage();
    saveLanguageTranslations(langCode, {});
    showNotification('Translation', `Reset all custom text translations for ${langCode}.`);
    refreshLanguageSettingsUI();
}

function applySystemTranslationsUI() {
    const langCode = getSelectedLanguage();
    const trans = getLanguageTranslations(langCode);

    let appliedCount = 0;
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (trans[key]) {
            el.textContent = trans[key];
            appliedCount++;
        }
    });

    showNotification('Language System', `Applied ${Object.keys(trans).length} text translations to system UI.`);
}

function setAccent(color, silent) {
    document.documentElement.style.setProperty('--accent', color);
    document.documentElement.style.setProperty('--accent-soft', color + '40');
    document.documentElement.style.setProperty('--accent-glow', color + '80');
    localStorage.setItem('webos-accent', color);
    document.querySelectorAll('.set-color').forEach(c => {
        c.classList.toggle('active', c.style.background === color || c.style.backgroundColor === color);
    });
    if (!silent) showNotification('Appearance', 'Accent color updated.');
}

function setWallpaper(wp, silent) {
    const desktop = document.getElementById('desktop');
    const wallpaperVideo = document.getElementById('desktop-wallpaper-video');
    const wallpaperYoutube = document.getElementById('desktop-wallpaper-youtube');
    const wallpaperImage = document.getElementById('desktop-wallpaper-image');
    const wallpaperValue = String(wp || '');
    const gradients = {
        'gradient1': 'linear-gradient(135deg, #0c0c1d, #1a1a3e, #2d1b69)',
        'gradient2': 'linear-gradient(135deg, #0f2027, #203a43, #2c5364)',
        'gradient3': 'linear-gradient(135deg, #1a0533, #3b1f5e, #6c2c91)',
        'gradient4': 'linear-gradient(135deg, #141e30, #243b55)',
    };

    if (wallpaperValue.startsWith('image-url:')) {
        const imageUrl = wallpaperValue.slice(10); // strip "image-url:"
        const scalingMode = localStorage.getItem('webos-wallpaper-scaling') || 'cover';
        const sizeValue = scalingMode === 'stretch' ? '100% 100%'
                        : scalingMode === 'contain'  ? 'contain'
                        : 'cover';

        // Hide video / youtube layers
        if (wallpaperVideo) {
            wallpaperVideo.pause();
            wallpaperVideo.removeAttribute('src');
            wallpaperVideo.load();
            wallpaperVideo.classList.remove('active');
        }
        if (wallpaperYoutube) {
            wallpaperYoutube.classList.remove('active');
            wallpaperYoutube.removeAttribute('src');
        }

        // Apply image to wallpaper image layer
        if (wallpaperImage) {
            wallpaperImage.style.backgroundImage = `url("${imageUrl}")`;
            wallpaperImage.style.backgroundSize   = sizeValue;
            wallpaperImage.style.backgroundPosition = 'center';
            wallpaperImage.style.backgroundRepeat  = 'no-repeat';
        }

        if (desktop) {
            desktop.dataset.wallpaper     = wallpaperValue;
            desktop.dataset.wallpaperType = 'image-url';
            desktop.dataset.scalingMode   = scalingMode;
        }

        try {
            localStorage.setItem('webos-wallpaper', wallpaperValue);
            sessionStorage.setItem('webos-wallpaper', wallpaperValue);
        } catch (_) {}

        if (!silent) showNotification('Appearance', 'Wallpaper updated.');
        return; // ← early return, skip gradient / video logic below
    }
    // ────────────────────────────────────────────────────

    const isVideo = wallpaperValue.startsWith('video:');
    const isYoutube = wallpaperValue.startsWith('youtube:');
    const videoSrc = isVideo ? wallpaperValue.slice(6) : '';
    const youtubeId = isYoutube ? wallpaperValue.slice(8) : '';
    
    // Scaling Mode: cover, contain, stretch (fill)
    const scalingMode = localStorage.getItem('webos-wallpaper-scaling') || 'cover';
    const loopVideo = localStorage.getItem('webos-wallpaper-loop') !== 'false';
    
    const sizeMap = {
        'cover': 'cover',
        'contain': 'contain',
        'stretch': '100% 100%'
    };
    
    const objectFitMap = {
        'cover': 'cover',
        'contain': 'contain',
        'stretch': 'fill'
    };

    if (wallpaperImage) {
        if (isVideo || isYoutube) {
            wallpaperImage.style.background = 'none';
        } else if (wallpaperValue.startsWith('gradient')) {
            wallpaperImage.style.background = gradients[wallpaperValue] || gradients['gradient1'];
        } else {
            wallpaperImage.style.background = `url('${wallpaperValue}') center/${sizeMap[scalingMode]} no-repeat`;
        }
    }
    if (wallpaperVideo) {
        if (isVideo) {
            if (wallpaperVideo.src !== videoSrc) {
                wallpaperVideo.src = videoSrc;
            }
            wallpaperVideo.classList.add('active');
            wallpaperVideo.style.objectFit = objectFitMap[scalingMode];
            wallpaperVideo.loop = loopVideo;
            wallpaperVideo.play().catch(() => { });
        } else {
            wallpaperVideo.pause();
            wallpaperVideo.removeAttribute('src');
            wallpaperVideo.load();
            wallpaperVideo.classList.remove('active');
        }
    }
    if (wallpaperYoutube) {
        if (isYoutube) {
            // Check if YouTube interactive mode is enabled
            const ytInteractive = localStorage.getItem('webos-wallpaper-yt-interactive') === 'true';
            const controlsParam = ytInteractive ? 'controls=1' : 'controls=0';
            const pointerStyle = ytInteractive ? 'pointer-events:none' : 'pointer-events:none';
            // Inner iframe always has pointer-events:none; outer iframe CSS handles interaction via .yt-interactive class
            const embedUrl = `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&mute=1&loop=1&playlist=${youtubeId}&${controlsParam}&modestbranding=1&rel=0&playsinline=1&iv_load_policy=3&fs=0`;
            const srcdocHtml = `<!DOCTYPE html><html><head><style>*{margin:0;padding:0;overflow:hidden;background:#000}iframe{width:100vw;height:100vh;border:none;${pointerStyle}}</style></head><body><iframe src="${embedUrl}" allow="autoplay;encrypted-media" allowfullscreen></iframe></body></html>`;
            const currentId = wallpaperYoutube.dataset.ytId || '';
            const wasInteractive = wallpaperYoutube.dataset.ytInteractive === 'true';
            // Rebuild srcdoc if video changed or interactive mode toggled
            if (currentId !== youtubeId || wasInteractive !== ytInteractive) {
                wallpaperYoutube.dataset.ytId = youtubeId;
                wallpaperYoutube.dataset.ytInteractive = ytInteractive ? 'true' : 'false';
                wallpaperYoutube.removeAttribute('src');
                wallpaperYoutube.srcdoc = srcdocHtml;
            }
            wallpaperYoutube.classList.add('active');
            // Apply interactive class
            if (ytInteractive) {
                wallpaperYoutube.classList.add('yt-interactive');
            } else {
                wallpaperYoutube.classList.remove('yt-interactive');
            }
        } else {
            wallpaperYoutube.classList.remove('active');
            wallpaperYoutube.srcdoc = '';
            wallpaperYoutube.removeAttribute('src');
            delete wallpaperYoutube.dataset.ytId;
        }
    }
    if (desktop) {
        desktop.dataset.wallpaper = wallpaperValue;
        desktop.dataset.wallpaperType = isYoutube ? 'youtube' : (isVideo ? 'video' : 'image');
        desktop.dataset.scalingMode = scalingMode;
    }
    try {
        localStorage.setItem('webos-wallpaper', wallpaperValue);
        sessionStorage.setItem('webos-wallpaper', wallpaperValue);
    } catch (_) { }
    document.querySelectorAll('.set-wp').forEach(w => {
        const onclick = w.getAttribute('onclick') || '';
        w.classList.toggle('active', onclick.includes(wallpaperValue));
    });
    if (!silent) showNotification('Appearance', 'Wallpaper updated.');
}

function wpSetScalingMode(mode) {
    localStorage.setItem('webos-wallpaper-scaling', mode);
    const saved = localStorage.getItem('webos-wallpaper') || sessionStorage.getItem('webos-wallpaper');
    setWallpaper(saved, true);
    
    // Sync UI if app is open
    if (typeof windows !== 'undefined') {
        for (const w of Object.values(windows)) {
            if (w.appId === 'wallpaper-engine') {
                const select = w.el.querySelector('#wp-scaling-mode');
                if (select) select.value = mode;
                break;
            }
        }
    }
    
    const modeLabels = {
         'cover': 'Fill Screen (Cover)',
         'contain': 'Fit to Screen (Contain)',
         'stretch': 'Stretch to Fill'
     };
     showNotification('Appearance', `Scaling mode set to ${modeLabels[mode]}.`);
 }
 
 function wpSetLoop(enabled) {
     localStorage.setItem('webos-wallpaper-loop', enabled);
     const saved = localStorage.getItem('webos-wallpaper') || sessionStorage.getItem('webos-wallpaper');
     setWallpaper(saved, true);
     
     // Update preview video in Wallpaper Engine if open
     if (typeof windows !== 'undefined') {
         for (const w of Object.values(windows)) {
             if (w.appId === 'wallpaper-engine') {
                 const previewVideo = w.el.querySelector('#wp-preview-video');
                 if (previewVideo) previewVideo.loop = enabled;
                 const toggle = w.el.querySelector('#wp-loop-toggle');
                 if (toggle) toggle.checked = enabled;
                 break;
             }
         }
     }
     
     showNotification('Appearance', `Video looping ${enabled ? 'enabled' : 'disabled'}.`);
 }

function setScale(value) {
    document.body.style.zoom = value / 100;
    const el = document.getElementById('set-scale-val');
    if (el) el.textContent = value + '%';
}

function saveGeminiKey(key) {
    localStorage.setItem('webos-gemini-key', key);
    localStorage.removeItem('webos-chat-preview-fallbacks');
    showNotification('AI Settings', 'Gemini API key saved.');
}

function savePollinationsKey(key) {
    localStorage.setItem('webos-pollinations-key', key);
    showNotification('AI Settings', 'Pollinations API key saved.');
}

function saveHfToken(token) {
    localStorage.setItem('webos-hf-token', token);
    showNotification('AI Settings', 'Hugging Face Token saved.');
}

function setThemeMode(mode, silent) {
    document.body.classList.remove('light-mode');
    if (mode === 'light') document.body.classList.add('light-mode');
    localStorage.setItem('webos-theme-mode', mode);
    document.querySelectorAll('.set-mode-card').forEach(card => {
        card.classList.toggle('active', card.id === 'mode-' + mode);
    });
    if (!silent) showNotification('Theme Mode', `Switched to ${mode.charAt(0).toUpperCase() + mode.slice(1)} Mode.`);
}

const uiStyles = ['glassmorphism', 'liquid-glass', 'neumorphism', 'acrylic', 'flat', 'hyggshi-os'];
function setUIStyle(style, silent) {
    uiStyles.forEach(s => document.body.classList.remove('theme-' + s));
    if (style !== 'glassmorphism') document.body.classList.add('theme-' + style);
    
    // Set data attribute for advanced theme engine
    const styleDataMap = {
        'glassmorphism': 'glass',
        'liquid-glass': 'liquid',
        'neumorphism': 'neumorphic',
        'acrylic': 'acrylic',
        'flat': 'flat',
        'hyggshi-os': 'hyggshi'
    };
    document.body.dataset.uiStyle = styleDataMap[style] || style;

    localStorage.setItem('webos-ui-style', style);
    document.querySelectorAll('.set-style-card').forEach(card => {
        const onclick = card.getAttribute('onclick') || '';
        card.classList.toggle('active', onclick.includes(style));
    });
    if (!silent) {
        const names = { 
            'glassmorphism': 'Standard Glass', 
            'liquid-glass': 'Liquid Glass', 
            'neumorphism': 'Neumorphic Glass', 
            'acrylic': 'Acrylic Glass', 
            'flat': 'Flat Glass',
            'hyggshi-os': 'Hyggshi OS'
        };
        showNotification('UI Style', `Switched to ${names[style] || style}.`);
    }
}

/* ============ CUSTOM CURSOR ============ */
let cursorState = {
    enabled: false,
    style: 'default',
    size: 'medium',
    dot: null,
    ring: null,
    mouseX: 0,
    mouseY: 0,
    rafId: null
};

function initCustomCursor() {
    // Create cursor elements if they don't exist
    if (!document.getElementById('custom-cursor')) {
        const cursorEl = document.createElement('div');
        cursorEl.id = 'custom-cursor';
        cursorEl.innerHTML = `
            <div class="cursor-dot"></div>
            <div class="cursor-ring"></div>
        `;
        document.body.appendChild(cursorEl);
    }
    
    cursorState.dot = document.querySelector('.cursor-dot');
    cursorState.ring = document.querySelector('.cursor-ring');
    
    // Load saved settings
    const savedEnabled = localStorage.getItem('webos-cursor-enabled') === 'true';
    const savedStyle = localStorage.getItem('webos-cursor-style') || 'default';
    const savedSize = localStorage.getItem('webos-cursor-size') || 'medium';
    
    cursorState.style = savedStyle;
    cursorState.size = savedSize;
    
    // Apply saved style/size classes
    updateCursorClassList();
    
    if (savedEnabled) {
        enableCursor(true);
    }
    
    // Track mouse position
    document.addEventListener('mousemove', (e) => {
        cursorState.mouseX = e.clientX;
        cursorState.mouseY = e.clientY;
        if (cursorState.enabled) {
            moveCursor(e.clientX, e.clientY);
        }
    });
    
    // Track hover on interactive elements
    document.addEventListener('mouseover', (e) => {
        if (!cursorState.enabled) return;
        const target = e.target;
        const isInteractive = target.matches('a, button, input, select, textarea, [onclick], .clickable, .window-titlebar, .set-nav, .set-mode-card, .set-style-card, .set-color, .start-app-item, .desktop-icon, .taskbar-app, .fm-item, .set-cursor-style-card, .set-cursor-size-card');
        if (isInteractive) {
            cursorState.dot?.classList.add('hover');
            cursorState.ring?.classList.add('hover');
        } else {
            cursorState.dot?.classList.remove('hover');
            cursorState.ring?.classList.remove('hover');
        }
    });
    
    // Track mousedown/up for click effect
    document.addEventListener('mousedown', () => {
        if (!cursorState.enabled) return;
        cursorState.ring?.classList.add('clicking');
    });
    
    document.addEventListener('mouseup', () => {
        if (!cursorState.enabled) return;
        cursorState.ring?.classList.remove('clicking');
    });
}

function moveCursor(x, y) {
    if (cursorState.dot) {
        cursorState.dot.style.left = x + 'px';
        cursorState.dot.style.top = y + 'px';
    }
    if (cursorState.ring) {
        cursorState.ring.style.left = x + 'px';
        cursorState.ring.style.top = y + 'px';
    }
}

function enableCursor(enabled) {
    cursorState.enabled = enabled;
    const cursorEl = document.getElementById('custom-cursor');
    if (cursorEl) {
        cursorEl.classList.toggle('active', enabled);
    }
    document.body.classList.toggle('custom-cursor-active', enabled);
    localStorage.setItem('webos-cursor-enabled', enabled);
    
    if (enabled) {
        // Hide default cursor
        document.body.classList.add('custom-cursor-active');
        // Move cursor to current mouse position
        moveCursor(cursorState.mouseX, cursorState.mouseY);
    } else {
        document.body.classList.remove('custom-cursor-active');
    }
}

function setCursorEnabled(enabled) {
    enableCursor(enabled);
    showNotification('Cursor', enabled ? 'Custom cursor enabled.' : 'Custom cursor disabled.');
}

function updateCursorClassList() {
    const body = document.body;
    // Remove all cursor style/size classes
    body.classList.remove('cursor-style-default', 'cursor-style-neon', 'cursor-style-minimal');
    body.classList.remove('cursor-size-small', 'cursor-size-medium', 'cursor-size-large');
    
    // Apply current style
    if (cursorState.style === 'default') {
        body.classList.add('cursor-style-default');
    } else if (cursorState.style === 'neon') {
        body.classList.add('cursor-style-neon');
    } else if (cursorState.style === 'minimal') {
        body.classList.add('cursor-style-minimal');
    }
    
    // Apply current size
    if (cursorState.size === 'small') {
        body.classList.add('cursor-size-small');
    } else if (cursorState.size === 'large') {
        body.classList.add('cursor-size-large');
    }
    // medium is default - no class needed
}

function setCursorStyle(style, el) {
    cursorState.style = style;
    localStorage.setItem('webos-cursor-style', style);
    
    // Update UI
    if (el) {
        el.closest('#set-cursor-styles')?.querySelectorAll('.set-cursor-style-card').forEach(c => c.classList.remove('active'));
        el.classList.add('active');
    }
    
    // Update preview
    updateCursorPreview(style, cursorState.size);
    
    // Apply changes immediately if cursor is enabled
    updateCursorClassList();
    if (!cursorState.enabled) showNotification('Cursor', `Cursor style set to ${style}.`);
}

function setCursorSize(size, el) {
    cursorState.size = size;
    localStorage.setItem('webos-cursor-size', size);
    
    // Update UI
    if (el) {
        el.closest('#set-cursor-sizes')?.querySelectorAll('.set-cursor-size-card').forEach(c => c.classList.remove('active'));
        el.classList.add('active');
    }
    
    // Update preview
    updateCursorPreview(cursorState.style, size);
    
    // Apply changes immediately if cursor is enabled
    updateCursorClassList();
    if (!cursorState.enabled) showNotification('Cursor', `Cursor size set to ${size}.`);
}

function updateCursorPreview(style, size) {
    const preview = document.getElementById('set-cursor-preview');
    if (!preview) return;
    
    const dot = preview.querySelector('.set-cursor-preview-dot');
    const ring = preview.querySelector('.set-cursor-preview-ring');
    if (!dot || !ring) return;
    
    // Get accent color
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#6c5ce7';
    
    // Apply style
    if (style === 'default') {
        dot.style.cssText = `width:8px;height:8px;background:${accent};border-radius:50%;position:absolute;transition:all 0.3s ease;`;
        ring.style.cssText = `width:36px;height:36px;border:2px solid ${accent};border-radius:50%;position:absolute;transition:all 0.3s ease;`;
    } else if (style === 'neon') {
        dot.style.cssText = `width:6px;height:6px;background:${accent};border-radius:50%;position:absolute;box-shadow:0 0 8px ${accent}, 0 0 16px ${accent};transition:all 0.3s ease;`;
        ring.style.cssText = `width:32px;height:32px;border:2px solid ${accent};border-radius:50%;position:absolute;box-shadow:0 0 6px ${accent}, inset 0 0 6px ${accent};transition:all 0.3s ease;`;
    } else if (style === 'minimal') {
        const textColor = getComputedStyle(document.body).getPropertyValue('--text-primary').trim() || '#fff';
        dot.style.cssText = `width:5px;height:5px;background:${textColor};border-radius:50%;position:absolute;transition:all 0.3s ease;`;
        ring.style.cssText = `width:24px;height:24px;border:1.5px solid ${textColor};border-radius:50%;position:absolute;opacity:0.6;transition:all 0.3s ease;`;
    }
    
    // Apply size
    const sizeMap = {
        'small': { dot: 5, ring: 26 },
        'medium': { dot: 8, ring: 36 },
        'large': { dot: 10, ring: 46 }
    };
    const s = sizeMap[size] || sizeMap['medium'];
    dot.style.width = s.dot + 'px';
    dot.style.height = s.dot + 'px';
    ring.style.width = s.ring + 'px';
    ring.style.height = s.ring + 'px';
}

/* ============ ABOUT ============ */
function initAbout(win) { /* Logic if needed */ }

/* ============ APP STORE ============ */
const appStoreCoreApps = new Set(['file-manager', 'terminal', 'settings', 'calculator', 'about', 'app-store']);
const appStoreRequiredApps = new Set(['file-manager', 'terminal', 'settings', 'calculator', 'about', 'app-store']);
const appStoreCatalog = [
    { id: 'browser', name: 'Browser', icon: 'public', desc: 'Browse websites inside Web OS.' },
    { id: 'weather', name: 'Weather', icon: 'cloud', desc: 'Check live weather and forecasts.' },
    { id: 'music-player', name: 'Music Player', icon: 'headphones', desc: 'Play local audio files.' },
    { id: 'video-player', name: 'Video Player', icon: 'movie', desc: 'Play local video files.' },
    { id: 'chat-ai', name: 'Chat AI', icon: 'psychology', desc: 'AI assistant for writing and coding.' },
    { id: 'global-chat', name: 'Zashi Messaging', icon: 'public', desc: 'Community and group messaging.' },
    { id: 'ide-editor', name: 'IDE Code Editor', icon: 'code', desc: 'Code editor with preview runtime.' },
    { id: 'text-editor', name: 'Text Editor', icon: 'edit_note', desc: 'Write and edit text documents.' },
    { id: 'image-viewer', name: 'Photos', icon: 'image', desc: 'View local images.' },
    { id: 'youtube', name: 'YouTube', icon: 'smart_display', desc: 'Watch YouTube in embedded player.' },
    { id: 'wallpaper-engine', name: 'Wallpaper Engine', icon: 'wallpaper', desc: 'Choose and preview desktop wallpapers.' },
    { id: 'camera', name: 'Camera', icon: 'camera', desc: 'Capture photos and videos.' }
];
const APPSTORE_SB_URL = 'https://kwgxqxffjruykjzjhlkq.supabase.co';
const APPSTORE_SB_KEY = 'sb_publishable_cj9pOUvJFPdOEtZCziWULQ_c-Ch1xPb';
const APPSTORE_PUBLIC_TABLE = 'app_store_items';
const APPSTORE_CODE_PREFIX = '__codehash:';
const APPSTORE_SOURCE_PREFIX = '__source:';
const APPSTORE_STORAGE_BUCKET = 'chat-files';
let appStoreCommunityItems = [];
let appStoreCommunityLoaded = false;

function getInstalledApps() {
    const saved = localStorage.getItem('webos-installed-apps');
    if (saved) {
        try { return new Set(JSON.parse(saved)); } catch (_) { }
    }
    return new Set(['file-manager', 'terminal', 'settings', 'calculator', 'about', 'app-store', 'wallpaper-engine', 'camera']);
}

function saveInstalledApps(installedSet) {
    localStorage.setItem('webos-installed-apps', JSON.stringify(Array.from(installedSet)));
}

function appStoreGetClient() {
    if (typeof supabase === 'undefined') return null;
    const url = (typeof SB_URL !== 'undefined' && SB_URL) ? SB_URL : APPSTORE_SB_URL;
    const key = (typeof SB_KEY !== 'undefined' && SB_KEY) ? SB_KEY : APPSTORE_SB_KEY;
    try {
        if (window.__webosSupabaseClient && window.__webosSupabaseClientMeta) {
            const meta = window.__webosSupabaseClientMeta;
            if (meta.url === url && meta.key === key) {
                return window.__webosSupabaseClient;
            }
        }
        const client = supabase.createClient(url, key);
        window.__webosSupabaseClient = client;
        window.__webosSupabaseClientMeta = { url, key };
        return client;
    } catch (_) {
        return null;
    }
}

function appStoreExtractCodeHash(description = '') {
    const text = String(description || '');
    if (!text.startsWith(APPSTORE_CODE_PREFIX)) return '';
    const end = text.indexOf('__ ');
    if (end === -1) return '';
    return text.slice(APPSTORE_CODE_PREFIX.length, end).trim();
}

function appStoreStripCodeMeta(description = '') {
    const text = String(description || '');
    if (!text.startsWith(APPSTORE_CODE_PREFIX)) return text;
    const chunks = text.split('__ ');
    if (chunks.length < 3) return text;
    return chunks.slice(2).join('__ ').trim();
}

function appStoreExtractSourceUrl(description = '') {
    const text = String(description || '');
    const sourceMark = `${APPSTORE_SOURCE_PREFIX}`;
    const idx = text.indexOf(sourceMark);
    if (idx === -1) return '';
    const sub = text.slice(idx + sourceMark.length);
    const end = sub.indexOf('__ ');
    if (end === -1) return '';
    return sub.slice(0, end).trim();
}

function appStoreSanitizeFileName(name = '') {
    return String(name || 'source.txt').replace(/[^a-zA-Z0-9._-]/g, '_');
}

async function appStoreUploadSourceFile(file, client) {
    const safeName = appStoreSanitizeFileName(file?.name || 'source.txt');
    const path = `app-store/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;
    const { error: upErr } = await client.storage.from(APPSTORE_STORAGE_BUCKET).upload(path, file, {
        cacheControl: '3600',
        upsert: false
    });
    if (upErr) throw upErr;
    const { data } = client.storage.from(APPSTORE_STORAGE_BUCKET).getPublicUrl(path);
    return data?.publicUrl || '';
}

function appStoreSyncInstalledAppsUI() {
    const installed = getInstalledApps();
    const targets = document.querySelectorAll('#desktop-icons .desktop-icon[data-app], #start-apps .start-app-item[data-app]');
    targets.forEach((el) => {
        const appId = el.dataset.app;
        if (!appId) return;
        const visible = appStoreCoreApps.has(appId) || installed.has(appId);
        el.classList.toggle('app-not-installed', !visible);
    });
}

function initAppStore(win) {
    appStoreSyncInstalledAppsUI();
    appStoreRenderSystem('', win);
    appStoreRenderCommunity('', win);
    if (!appStoreCommunityLoaded) appStoreLoadCommunityItems(win);
}

function appStoreGetWindow() {
    for (const [, w] of Object.entries(windows)) {
        if (w.appId === 'app-store') return w.el;
    }
    return null;
}

function appStoreSwitchTab(tab, btn = null) {
    const win = appStoreGetWindow();
    if (!win) return;
    const tabName = tab === 'community' ? 'community' : 'system';
    const root = win.querySelector('.app-app-store');
    if (!root) return;
    root.dataset.tab = tabName;
    root.querySelectorAll('.appstore-tab').forEach(el => el.classList.toggle('active', el.dataset.tab === tabName));
    if (btn) btn.classList.add('active');
}

function appStoreOpenPublish() {
    const win = appStoreGetWindow();
    if (!win) return;
    appStoreSwitchTab('community');
    const publishBox = win.querySelector('.appstore-publish-box');
    const titleInput = win.querySelector('#appstore-publish-title');
    if (publishBox) {
        publishBox.classList.add('highlight');
        setTimeout(() => publishBox.classList.remove('highlight'), 1200);
        publishBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (titleInput) {
        setTimeout(() => titleInput.focus(), 140);
    }
}

function appStoreRenderSystem(query = '', win = null) {
    if (!win) {
        win = appStoreGetWindow();
    }
    if (!win) return;

    const list = win.querySelector('#appstore-list-system');
    if (!list) return;

    const q = String(query || '').trim().toLowerCase();
    const installed = getInstalledApps();
    const items = appStoreCatalog.filter(item =>
        !q || item.name.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q)
    );

    list.innerHTML = items.map(item => {
        const isInstalled = installed.has(item.id);
        const uninstallBtn = isInstalled
            ? `<button class="appstore-btn uninstall" onclick="appStoreUninstall('${item.id}')">Uninstall</button>`
            : '';
        return `
            <div class="appstore-item">
                <div class="appstore-item-icon"><span class="material-icons-round">${item.icon}</span></div>
                <div class="appstore-item-content">
                    <div class="appstore-item-name">${item.name}</div>
                    <div class="appstore-item-desc">${item.desc}</div>
                </div>
                <div class="appstore-item-actions">
                    ${isInstalled
                ? `<button class="appstore-btn launch" onclick="openApp('${item.id}')">Open</button>`
                : `<button class="appstore-btn install" onclick="appStoreInstall('${item.id}')">Install</button>`}
                    ${uninstallBtn}
                </div>
            </div>
        `;
    }).join('');
}

function appStoreInstall(appId) {
    const installed = getInstalledApps();
    if (installed.has(appId)) return;
    installed.add(appId);
    saveInstalledApps(installed);
    appStoreSyncInstalledAppsUI();
    showNotification('App Store', 'App installed successfully.');
    appStoreRenderSystem();
}

function appStoreUninstall(appId) {
    if (appStoreRequiredApps.has(appId)) {
        showNotification('App Store', 'This is a core system app and cannot be uninstalled.', 'error');
        return;
    }
    const installed = getInstalledApps();
    if (!installed.has(appId)) return;
    installed.delete(appId);
    saveInstalledApps(installed);
    appStoreSyncInstalledAppsUI();

    for (const [wid, w] of Object.entries(windows)) {
        if (w.appId === appId) closeWindow(wid);
    }

    showNotification('App Store', 'App removed successfully.');
    appStoreRenderSystem();
}

async function appStoreLoadCommunityItems(win = null) {
    const client = appStoreGetClient();
    if (!client) {
        appStoreCommunityItems = [];
        appStoreRenderCommunity('', win);
        return;
    }
    try {
        const { data, error } = await client
            .from(APPSTORE_PUBLIC_TABLE)
            .select('*')
            .eq('is_public', true)
            .order('created_at', { ascending: false })
            .limit(150);
        if (error) throw error;
        appStoreCommunityItems = Array.isArray(data) ? data : [];
        appStoreCommunityLoaded = true;
        appStoreRenderCommunity('', win);
    } catch (_) {
        appStoreCommunityItems = [];
        appStoreRenderCommunity('', win);
    }
}

function appStoreRenderCommunity(query = '', win = null) {
    if (!win) win = appStoreGetWindow();
    if (!win) return;
    const list = win.querySelector('#appstore-list-community');
    const empty = win.querySelector('#appstore-community-empty');
    if (!list || !empty) return;

    const q = String(query || '').trim().toLowerCase();
    const installed = getInstalledApps();
    const items = appStoreCommunityItems.filter(item => {
        const hay = `${item.title || ''} ${item.description || ''} ${item.category || ''} ${item.author_name || ''}`.toLowerCase();
        return !q || hay.includes(q);
    });

    if (items.length === 0) {
        list.innerHTML = '';
        empty.classList.remove('hidden');
        return;
    }

    empty.classList.add('hidden');
    list.innerHTML = items.map(item => {
        const key = `community:${item.id}`;
        const isInstalled = installed.has(key);
        const icon = item.category === 'game' ? 'sports_esports' : 'apps';
        return `
            <div class="appstore-item">
                <div class="appstore-item-icon"><span class="material-icons-round">${icon}</span></div>
                <div class="appstore-item-content">
                    <div class="appstore-item-name">${item.title || 'Untitled'}</div>
                    <div class="appstore-item-desc">${appStoreStripCodeMeta(item.description) || 'No description.'}</div>
                    <div class="appstore-item-meta">${item.category || 'app'} • by ${item.author_name || 'anonymous'}</div>
                </div>
                <div class="appstore-item-actions">
                    ${isInstalled
                ? `<button class="appstore-btn launch" onclick="appStoreLaunchCommunity('${item.id}')">Open</button>`
                : `<button class="appstore-btn install" onclick="appStoreInstallCommunity('${item.id}')">Install</button>`}
                    ${appStoreExtractSourceUrl(item.description) ? `<button class="appstore-btn launch" onclick="appStoreOpenSource('${item.id}')">Source</button>` : ''}
                    <button class="appstore-btn uninstall" onclick="appStoreDeleteCommunity('${item.id}')">Delete</button>
                </div>
            </div>
        `;
    }).join('');
}

function appStoreSearchSystem(input) {
    appStoreRenderSystem(input?.value || '');
}

function appStoreSearchCommunity(input) {
    appStoreRenderCommunity(input?.value || '');
}

function appStoreInstallCommunity(itemId) {
    const item = appStoreCommunityItems.find(x => String(x.id) === String(itemId));
    if (!item || !item.launch_url) {
        showNotification('App Store', 'Invalid app/game package.', 'error');
        return;
    }
    const installed = getInstalledApps();
    installed.add(`community:${item.id}`);
    saveInstalledApps(installed);
    showNotification('App Store', `${item.title} installed.`);
    appStoreRenderCommunity();
}

function appStoreLaunchCommunity(itemId) {
    const item = appStoreCommunityItems.find(x => String(x.id) === String(itemId));
    if (!item || !item.launch_url) {
        showNotification('App Store', 'Launch URL not available.', 'error');
        return;
    }
    openApp('browser');
    setTimeout(() => {
        for (const [, w] of Object.entries(windows)) {
            if (w.appId !== 'browser') continue;
            const urlInput = w.el.querySelector('.br-url');
            if (urlInput) {
                urlInput.value = item.launch_url;
                brGo();
            }
            break;
        }
    }, 80);
}

async function appStorePublishSubmit() {
    const win = appStoreGetWindow();
    if (!win) return;

    const titleEl = win.querySelector('#appstore-publish-title');
    const typeEl = win.querySelector('#appstore-publish-type');
    const descEl = win.querySelector('#appstore-publish-desc');
    const urlEl = win.querySelector('#appstore-publish-url');
    const authorEl = win.querySelector('#appstore-publish-author');
    const codeEl = win.querySelector('#appstore-publish-code');
    const fileEl = win.querySelector('#appstore-publish-file');
    if (!titleEl || !typeEl || !descEl || !urlEl || !authorEl || !codeEl || !fileEl) return;

    const title = String(titleEl.value || '').trim();
    const category = typeEl.value === 'game' ? 'game' : 'app';
    const description = String(descEl.value || '').trim();
    const launchUrl = String(urlEl.value || '').trim();
    const author = String(authorEl.value || '').trim() || 'anonymous';
    const manageCode = String(codeEl.value || '').trim();
    const sourceFile = fileEl.files && fileEl.files[0] ? fileEl.files[0] : null;

    if (!title || !launchUrl || !manageCode || !sourceFile) {
        showNotification('App Store', 'Title, launch URL, manage code and source file are required.', 'error');
        return;
    }
    if (!/^https?:\/\//i.test(launchUrl)) {
        showNotification('App Store', 'Launch URL must start with http:// or https://', 'error');
        return;
    }

    const client = appStoreGetClient();
    if (!client) {
        showNotification('App Store', 'Supabase is not available.', 'error');
        return;
    }

    try {
        const codeHash = await hashPassword(manageCode);
        const sourceUrl = await appStoreUploadSourceFile(sourceFile, client);
        const safeDescription = `${APPSTORE_CODE_PREFIX}${codeHash}__ ${APPSTORE_SOURCE_PREFIX}${sourceUrl}__ ${description}`;
        const payload = {
            title,
            category,
            description: safeDescription,
            launch_url: launchUrl,
            author_name: author,
            is_public: true
        };
        const { error } = await client.from(APPSTORE_PUBLIC_TABLE).insert([payload]);
        if (error) throw error;
        titleEl.value = '';
        descEl.value = '';
        urlEl.value = '';
        codeEl.value = '';
        fileEl.value = '';
        showNotification('App Store', 'Published publicly. Everyone can see it now.');
        appStoreLoadCommunityItems(win);
    } catch (_) {
        showNotification('App Store', 'Publish failed. Sign in to Zashi Messaging first.', 'error');
    }
}

function appStoreOpenSource(itemId) {
    const item = appStoreCommunityItems.find(x => String(x.id) === String(itemId));
    if (!item) return;
    const sourceUrl = appStoreExtractSourceUrl(item.description);
    if (!sourceUrl) {
        showNotification('App Store', 'No source file found for this app.', 'error');
        return;
    }
    openApp('browser');
    setTimeout(() => {
        for (const [, w] of Object.entries(windows)) {
            if (w.appId !== 'browser') continue;
            const urlInput = w.el.querySelector('.br-url');
            if (urlInput) {
                urlInput.value = sourceUrl;
                brGo();
            }
            break;
        }
    }, 80);
}

async function appStoreDeleteCommunity(itemId) {
    const item = appStoreCommunityItems.find(x => String(x.id) === String(itemId));
    if (!item) return;

    const savedHash = appStoreExtractCodeHash(item.description);
    if (!savedHash) {
        showNotification('App Store', 'This app has no manage code.', 'error');
        return;
    }

    const code = prompt('Enter manage code to delete this app:');
    if (!code) return;
    const codeHash = await hashPassword(String(code).trim());
    if (codeHash !== savedHash) {
        showNotification('App Store', 'Wrong code. Delete denied.', 'error');
        return;
    }

    const client = appStoreGetClient();
    if (!client) {
        showNotification('App Store', 'Supabase is not available.', 'error');
        return;
    }

    try {
        const { data: removed, error } = await client.from(APPSTORE_PUBLIC_TABLE).delete().eq('id', item.id).select('id');
        if (error || !removed?.length) throw error || new Error('not allowed');
        showNotification('App Store', 'App deleted successfully.');
        appStoreLoadCommunityItems();
    } catch (_) {
        showNotification('App Store', 'Delete failed. Only the publisher or an admin can delete this.', 'error');
    }
}
