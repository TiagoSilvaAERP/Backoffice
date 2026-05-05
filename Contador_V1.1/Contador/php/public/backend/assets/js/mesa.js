document.addEventListener('DOMContentLoaded', async () => {
    // Endpoints PHP usados pela mesa.
    // A mesa lê partidos, temas, tempos e faz logout via API.
    const api = {
        partidos: '/api/partidos',
        temas: '/api/temas',
        tempos: '/api/tempos',
        settings: '/api/settings',
        authLogout: '/api/auth/logout',
    };

    // Guarda os dados que vêm do backend.
    // A mesa continua a usar localStorage para os estados da sessão de fala.
    const data = {
        partidos: [],
        temas: [],
        tempofala: [],
        settings: {
            defaultSessionMinutes: 20,
            enabled: true,
        },
    };

    // Só entra na mesa quem estiver autenticado como mesa.
    const currentUser = JSON.parse(sessionStorage.getItem('backofficeUser') || 'null');

    if (!currentUser) {
        window.location.href = '../auth/login.html';
        return;
    }

    if ((currentUser.role || '').toString() === 'admin') {
        window.location.href = '../admin/index.html';
        return;
    }

    if ((currentUser.role || '').toString() !== 'mesa') {
        window.location.href = '../auth/login.html';
        return;
    }

    const storageKey = 'backofficeMesaDatabase';
    const speechesKey = 'backofficeMesaSpeeches';
    const themeKey = 'backofficeMesaTheme';
    const unlockKey = 'backofficeMesaThemesUnlocked';
    const lockKey = 'backofficeMesaThemeLocked';
    const lastSpeechKey = 'backofficeMesaLastSpeech';

    const els = {
        userName: document.getElementById('userName'),
        userRole: document.getElementById('userRole'),
        logoutBtn: document.getElementById('logoutBtn'),
        resetBtn: document.getElementById('resetBtn'),
        themeButtons: document.getElementById('themeButtons'),
        themeHint: document.getElementById('themeHint'),
        selectedThemeLabel: document.getElementById('selectedThemeLabel'),
        partiesGrid: document.getElementById('partiesGrid'),
        infoBanner: document.getElementById('infoBanner'),
    };

    let tick = null;
    let themeUnlocked = localStorage.getItem(unlockKey) === '1';
    let themeLocked = localStorage.getItem(lockKey) === '1';

    const getParty = (id) => data.partidos.find((item) => Number(item.id) === Number(id));
    const getTheme = (id) => data.temas.find((item) => Number(item.id) === Number(id));
    const getConfig = (themeId, partyId) => data.tempofala.find(
        (item) => Number(item.themeId) === Number(themeId) && Number(item.partyId) === Number(partyId)
    );

    // Converte caminhos relativos ou absolutos para URL válida no browser.
    const resolveImagePath = (path) => {
        const value = (path || '').toString().trim();
        if (!value) return '';

        if (/^(https?:|data:|blob:)/i.test(value)) return value;
        if (value.startsWith('/')) return value;

        return new URL(value, window.location.href).href;
    };

    // Usa a imagem gravada na BD; se não existir, usa uma imagem fixa por sigla.
    const getPartyImage = (party) => {
        const image = resolveImagePath(party?.image);
        if (image) return image;

        const code = (party?.short || '').toString().trim().toUpperCase();
        const imageMap = {
            PS: '/BackOffice/admin/assets/image/PS.webp',
            CIM: '/BackOffice/admin/assets/image/CIM.png',
            PSD: '/BackOffice/admin/assets/image/PSD.png',
            VM: '/BackOffice/admin/assets/image/VM.webp',
            CDU: '/BackOffice/admin/assets/image/CDU.webp',
            CHEGA: '/BackOffice/admin/assets/image/Chega.png',
        };

        return resolveImagePath(imageMap[code] || '');
    };

    const getPartyFallbackImage = (party) => {
        const code = (party?.short || '').toString().trim().toUpperCase();
        return {
            PS: '/BackOffice/admin/assets/image/PS.webp',
            CIM: '/BackOffice/admin/assets/image/CIM.png',
            PSD: '/BackOffice/admin/assets/image/PSD.png',
            VM: '/BackOffice/admin/assets/image/VM.webp',
            CDU: '/BackOffice/admin/assets/image/CDU.webp',
            CHEGA: '/BackOffice/admin/assets/image/Chega.png',
        }[code] || '';
    };

    // Junta dados base com dados guardados localmente.
    // Serve para não perder ajustes manuais do browser.
    const mergeById = (baseItems, storedItems) => {
        const merged = new Map();
        baseItems.forEach((item) => merged.set(Number(item.id), { ...item }));

        storedItems.forEach((item) => {
            const key = Number(item.id);
            const current = merged.get(key) || {};
            const next = { ...current, ...item };

            if (!String(item.image || '').trim() && String(current.image || '').trim()) {
                next.image = current.image;
            }

            merged.set(key, next);
        });

        return Array.from(merged.values());
    };

    // Pequeno helper para GETs à API.
    // Se a API falhar, devolve um fallback vazio.
    const loadJson = async (url, fallback) => {
        try {
            const response = await fetch(url, { cache: 'no-store' });
            if (!response.ok) return fallback;
            return await response.json();
        } catch {
            return fallback;
        }
    };

    // Carrega os dados do PHP e, se existirem, mistura com ajustes guardados no browser.
    const normalizeParty = (item) => ({
        id: Number(item.id || 0),
        name: item.nome ?? item.name ?? '',
        short: item.abreviacao ?? item.short ?? '',
        image: item.logo ?? item.image ?? '',
    });

    const normalizeTheme = (item) => ({
        id: Number(item.id || 0),
        name: item.titulo ?? item.name ?? '',
        notes: item.descricao ?? item.notes ?? '',
    });

    const normalizeTime = (item) => ({
        id: Number(item.id || 0),
        themeId: Number(item.id_tema ?? item.themeId ?? 0),
        partyId: Number(item.id_partido ?? item.partyId ?? 0),
        minutes: Number(item.minutes ?? (item.tempo ? Number(item.tempo) / 60 : 0)),
    });

    const loadDatabase = async () => {
        const [partidosRaw, temasRaw, temposRaw, settingsRaw] = await Promise.all([
            loadJson(api.partidos, []),
            loadJson(api.temas, []),
            loadJson(api.tempos, []),
            loadJson(api.settings, {}),
        ]);

        data.partidos = Array.isArray(partidosRaw) ? partidosRaw.map(normalizeParty) : [];
        data.temas = Array.isArray(temasRaw) ? temasRaw.map(normalizeTheme) : [];
        data.tempofala = Array.isArray(temposRaw) ? temposRaw.map(normalizeTime) : [];
        data.settings = settingsRaw && typeof settingsRaw === 'object'
        ? { ...data.settings, ...settingsRaw }
        : { ...data.settings };

            // mantém o teu bloco de merge localStorage se quiseres
    };

    const formatSeconds = (value) => {
        const total = Math.floor(value || 0);
        const absTotal = Math.abs(total);
        const sign = total < 0 ? '-' : '';
        const minutes = Math.floor(absTotal / 60);
        const seconds = absTotal % 60;
        return `${sign}${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    };

    const speechKey = (themeId, partyId) => `${Number(themeId)}:${Number(partyId)}`;

    const readSpeeches = () => {
        try {
            const raw = localStorage.getItem(speechesKey);
            const parsed = raw ? JSON.parse(raw) : {};
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch {
            return {};
        }
    };

    const saveSpeeches = (states) => {
        localStorage.setItem(speechesKey, JSON.stringify(states));
    };

    const clearSpeeches = () => {
        localStorage.removeItem(speechesKey);
        localStorage.removeItem(lastSpeechKey);
    };

    const getLastSpeech = () => {
        try {
            const raw = localStorage.getItem(lastSpeechKey);
            const parsed = raw ? JSON.parse(raw) : null;
            if (!parsed || typeof parsed !== 'object') return null;
            if (!Number(parsed.themeId) || !Number(parsed.partyId)) return null;
            return {
                themeId: Number(parsed.themeId),
                partyId: Number(parsed.partyId),
            };
        } catch {
            return null;
        }
    };

    const setLastSpeech = (themeId, partyId) => {
        localStorage.setItem(lastSpeechKey, JSON.stringify({
            themeId: Number(themeId),
            partyId: Number(partyId),
        }));
    };

    const getSelectedThemeId = () => {
        const stored = Number(localStorage.getItem(themeKey) || 0);
        if (stored) return stored;
        return Number(data.temas[0]?.id || 0);
    };

    const setSelectedThemeId = (themeId) => {
        localStorage.setItem(themeKey, String(themeId || ''));
    };

    const setThemesUnlocked = (value) => {
        themeUnlocked = Boolean(value);
        localStorage.setItem(unlockKey, themeUnlocked ? '1' : '0');
    };

    const setThemeLocked = (value) => {
        themeLocked = Boolean(value);
        localStorage.setItem(lockKey, themeLocked ? '1' : '0');
    };

    const syncHeader = () => {
        if (els.userName) els.userName.textContent = currentUser.name || currentUser.username || 'Mesa';
        if (els.userRole) els.userRole.textContent = currentUser.role || 'mesa';
    };

    const setBanner = (type, title, text) => {
        if (!els.infoBanner) return;

        const alertClass =
            type === 'danger' ? 'alert-danger' :
            type === 'success' ? 'alert-success' :
            type === 'warning' ? 'alert-warning' : 'alert-info';

        els.infoBanner.innerHTML = `
            <div class="mesa-alert alert ${alertClass} mb-0 shadow-sm">
                <strong>${title}</strong>
                <div>${text}</div>
            </div>
        `;
    };

    const getMinutesForCurrentSelection = (themeId, partyId) => {
        const config = getConfig(themeId, partyId);
        return Number(config?.minutes) || 0;
    };

    const getStateSnapshot = (state) => {
        if (!state) {
            return { elapsedSeconds: 0, remainingSeconds: 0, running: false };
        }

        const startedAt = Number(state.startedAt || 0);
        const elapsedSeconds =
            Number(state.elapsedSeconds || 0) +
            (state.running ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0);
        const remainingSeconds = Number(state.totalSeconds || 0) - elapsedSeconds;

        return {
            elapsedSeconds,
            remainingSeconds,
            running: Boolean(state.running),
        };
    };

    const stopTick = () => {
        if (tick) {
            clearInterval(tick);
            tick = null;
        }
    };

    const startTick = () => {
        stopTick();
        tick = setInterval(renderAll, 1000);
    };
        const renderThemeButtons = () => {
        if (!els.themeButtons) return;

        if (!data.temas.length) {
            els.themeButtons.innerHTML = '<div class="mesa-empty">Ainda não existem temas configurados.</div>';
            return;
        }

        const selectedThemeId = getSelectedThemeId();

        els.themeButtons.innerHTML = data.temas.map((theme) => {
            const active = Number(theme.id) === Number(selectedThemeId);
            const disabled = !themeUnlocked || (themeLocked && !active);

            return `
                <button class="btn mesa-theme-btn ${active ? 'is-active' : ''}" type="button" data-theme-id="${theme.id}" ${disabled ? 'disabled' : ''}>
                    <span class="mesa-theme-index">${String(theme.id).padStart(2, '0')}</span>
                    <span class="mesa-theme-name">${theme.name || 'Tema'}</span>
                </button>
            `;
        }).join('');

        if (els.themeHint) {
            els.themeHint.textContent = themeUnlocked
                ? 'Agora já podes trocar entre temas.'
                : 'Primeiro clica em reset para poderes escolher os temas.';
        }

        if (els.selectedThemeLabel) {
            const theme = getTheme(selectedThemeId);
            els.selectedThemeLabel.textContent = theme ? theme.name : 'Nenhum';
        }
    };

    const renderPartyList = () => {
        if (!els.partiesGrid) return;

        if (!data.partidos.length) {
            els.partiesGrid.innerHTML = '<div class="mesa-empty">Ainda não existem partidos configurados.</div>';
            return;
        }

        const selectedThemeId = getSelectedThemeId();
        const theme = getTheme(selectedThemeId);
        const states = readSpeeches();

        els.partiesGrid.innerHTML = data.partidos.map((party) => {
            const key = speechKey(selectedThemeId, party.id);
            const state = states[key] || null;
            const snapshot = getStateSnapshot(state);
            const baseSeconds = Number(state?.totalSeconds || getMinutesForCurrentSelection(selectedThemeId, party.id) * 60);
            const remainingSeconds = snapshot.running || snapshot.elapsedSeconds > 0
                ? baseSeconds - snapshot.elapsedSeconds
                : baseSeconds;
            const progress = baseSeconds > 0 ? Math.min(100, ((baseSeconds - remainingSeconds) / baseSeconds) * 100) : 0;
            const statusLabel = snapshot.running
                ? 'A falar'
                : remainingSeconds <= 0 && snapshot.elapsedSeconds > 0
                    ? 'Tempo esgotado'
                    : snapshot.elapsedSeconds > 0 && remainingSeconds > 0
                    ? 'Em pausa'
                    : 'Pronto';

            return `
                <article class="mesa-party ${snapshot.running ? 'is-running' : ''} ${remainingSeconds <= 0 && snapshot.elapsedSeconds > 0 && snapshot.running ? 'is-expired' : ''}">
                    <div class="mesa-party-image-wrap">
                        <img class="mesa-party-image" src="${getPartyImage(party)}" data-fallback="${getPartyFallbackImage(party)}" alt="${party.name || 'Partido'}" onerror="if (this.dataset.fallback && this.src !== this.dataset.fallback) { this.src = this.dataset.fallback; } else { this.removeAttribute('onerror'); }">
                    </div>
                    <div class="mesa-party-content">
                        <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                            <div>
                                <h3 class="mesa-party-name mb-1">${party.name || 'Partido'}</h3>
                                <div class="mesa-party-meta">${theme ? theme.name : 'Tema'} • ${party.short || '--'}</div>
                            </div>
                            <span class="badge ${snapshot.running ? 'text-bg-success' : 'text-bg-light text-dark border'}">${statusLabel}</span>
                        </div>
                        <div class="mesa-time-line">
                            <div>
                                <small class="text-muted d-block">Tempo</small>
                                <strong class="mesa-time-value ${remainingSeconds <= 0 && snapshot.elapsedSeconds > 0 && snapshot.running ? 'is-expired' : ''}">${formatSeconds(remainingSeconds)}</strong>
                            </div>
                            <div>
                                <div class="progress mesa-progress" role="progressbar" aria-valuenow="${Math.round(progress)}" aria-valuemin="0" aria-valuemax="100">
                                    <div class="progress-bar" style="width: ${progress}%"></div>
                                </div>
                                <small class="text-muted">${Math.round(progress)}% usado</small>
                            </div>
                        </div>
                        <div class="mesa-party-actions">
                            <button class="btn btn-outline-dark btn-sm" type="button" data-action="play-speech" data-theme="${selectedThemeId}" data-party="${party.id}">
                                <i class="bx bx-play"></i> Play
                            </button>
                            <button class="btn btn-outline-secondary btn-sm" type="button" data-action="pause-speech" data-theme="${selectedThemeId}" data-party="${party.id}" ${snapshot.running ? '' : 'disabled'}>
                                <i class="bx bx-pause"></i> Pausa
                            </button>
                        </div>
                    </div>
                </article>
            `;
        }).join('');
    };

    const getMainSpeechSelection = () => {
        const speeches = readSpeeches();
        const activeSpeech = Object.values(speeches).find((state) => Boolean(state?.running)) || null;
        if (activeSpeech) {
            return {
                themeId: Number(activeSpeech.themeId),
                partyId: Number(activeSpeech.partyId),
                state: activeSpeech,
            };
        }

        const lastSpeech = getLastSpeech();
        if (lastSpeech) {
            const state = speeches[speechKey(lastSpeech.themeId, lastSpeech.partyId)] || null;
            if (state) {
                return {
                    themeId: Number(lastSpeech.themeId),
                    partyId: Number(lastSpeech.partyId),
                    state,
                };
            }
        }

        const selectedThemeId = getSelectedThemeId();
        const fallbackPartyId = Number(data.partidos[0]?.id || 0);
        const fallbackState = speeches[speechKey(selectedThemeId, fallbackPartyId)] || null;

        return {
            themeId: Number(fallbackState?.themeId || selectedThemeId),
            partyId: Number(fallbackState?.partyId || fallbackPartyId),
            state: fallbackState,
        };
    };

    const updateMainView = () => {
        const selection = getMainSpeechSelection();
        const theme = getTheme(selection.themeId);
        const party = getParty(selection.partyId);
        const snapshot = getStateSnapshot(selection.state);
        const totalSeconds = Number(selection.state?.totalSeconds || getMinutesForCurrentSelection(selection.themeId, selection.partyId) * 60);
        const remainingSeconds = selection.state ? snapshot.remainingSeconds : totalSeconds;
        const progress = totalSeconds > 0 ? Math.min(100, ((totalSeconds - remainingSeconds) / totalSeconds) * 100) : 0;
        const expired = remainingSeconds <= 0 && (snapshot.elapsedSeconds > 0 || Boolean(selection.state)) && snapshot.running;
        const warning = remainingSeconds > 0 && remainingSeconds <= 60;
        const critical = remainingSeconds > 0 && remainingSeconds <= 30;

        if (els.partyName) els.partyName.textContent = party ? (party.short || party.name || '---') : '---';
        if (els.partyLogo) {
            const logo = getPartyImageFallback(party);
            els.partyLogo.src = logo || '';
            els.partyLogo.alt = party ? (party.name || party.short || 'Partido') : 'Logotipo';
            els.partyLogo.style.visibility = logo ? 'visible' : 'hidden';
        }
        if (els.timer) {
            els.timer.textContent = formatSeconds(remainingSeconds);
            els.timer.classList.toggle('negative', expired && snapshot.running);
            els.timer.classList.toggle('warning', warning);
        }
        if (els.statusIndicator) {
            const indicatorColor = expired
                ? data.settings.colors.danger
                : critical
                    ? data.settings.colors.danger
                    : warning
                        ? data.settings.colors.warning
                        : data.settings.colors.normal;

            els.statusIndicator.style.background = indicatorColor;
        }
        if (els.statusText) {
            if (selection.state?.running) els.statusText.textContent = 'EM CURSO';
            else if (expired) els.statusText.textContent = 'TEMPO PARADO';
            else if (snapshot.elapsedSeconds > 0) els.statusText.textContent = 'EM PAUSA';
            else els.statusText.textContent = 'EM ESPERA';
        }
        if (els.progressBar) {
            els.progressBar.style.width = `${progress}%`;
            els.progressBar.classList.toggle('negative', expired && snapshot.running);
            els.progressBar.classList.toggle('warning', warning && !critical);
            els.progressBar.classList.toggle('critical', critical);
        }
    };

    const renderAll = () => {
        renderThemeButtons();
        renderPartyList();
    };

    const pauseSpeech = (themeId, partyId) => {
        const states = readSpeeches();
        const key = speechKey(themeId, partyId);
        const current = states[key];

        if (!current || !current.running) return;

        const elapsedSeconds = Number(current.elapsedSeconds || 0) + Math.max(0, Math.floor((Date.now() - Number(current.startedAt || Date.now())) / 1000));
        states[key] = {
            ...current,
            elapsedSeconds,
            running: false,
            startedAt: undefined,
        };

        saveSpeeches(states);
        setLastSpeech(themeId, partyId);
        stopTick();
        renderAll();

        const party = getParty(partyId);
        const theme = getTheme(themeId);
        setBanner('info', 'Palavra em pausa', `${party ? party.name : 'O partido'} ficou em pausa em ${theme ? theme.name : 'tema'} com ${formatSeconds(Math.max(0, Number(current.totalSeconds || 0) - elapsedSeconds))} restantes.`);
    };

    const playSpeech = (themeId, partyId) => {
        const theme = getTheme(themeId);
        const party = getParty(partyId);

        if (!theme || !party) return;

        if (!themeUnlocked) {
            setBanner('warning', 'Temas bloqueados', 'Primeiro clica em reset para poderes escolher os temas.');
            return;
        }

        const totalSeconds = getMinutesForCurrentSelection(themeId, partyId) * 60;
        const states = readSpeeches();

        Object.entries(states).forEach(([key, state]) => {
            if (!state?.running) return;
            if (key === speechKey(themeId, partyId)) return;
            const elapsedSeconds = Number(state.elapsedSeconds || 0) + Math.max(0, Math.floor((Date.now() - Number(state.startedAt || Date.now())) / 1000));
            states[key] = {
                ...state,
                elapsedSeconds,
                running: false,
                startedAt: undefined,
            };
        });

        const key = speechKey(themeId, partyId);
        const current = states[key] || { themeId: Number(themeId), partyId: Number(partyId), totalSeconds, elapsedSeconds: 0, running: false };
        const snapshot = getStateSnapshot(current);
        const remainingSeconds = totalSeconds - snapshot.elapsedSeconds;

        states[key] = {
            themeId: Number(themeId),
            partyId: Number(partyId),
            totalSeconds,
            elapsedSeconds: snapshot.elapsedSeconds,
            running: true,
            startedAt: Date.now(),
        };

        saveSpeeches(states);
        setSelectedThemeId(themeId);
        setThemeLocked(true);
        startTick();
        renderAll();
        setBanner('success', 'Palavra atribuída', `${party.name} começou a falar em ${theme.name}.`);
    };

    const resetMesa = () => {
        clearSpeeches();
        setThemesUnlocked(true);
        setThemeLocked(false);

        if (!localStorage.getItem(themeKey) && data.temas.length) {
            setSelectedThemeId(data.temas[0].id);
        }

        stopTick();
        renderAll();
        setBanner('warning', 'Reset feito', 'Os temas ficaram desbloqueados e os tempos foram limpos.');
    };

    const bindEvents = () => {
        els.resetBtn?.addEventListener('click', resetMesa);

        document.addEventListener('click', (event) => {
            const themeButton = event.target.closest('[data-theme-id]');
            if (themeButton) {
                if (!themeUnlocked) {
                    setBanner('warning', 'Temas bloqueados', 'Primeiro clica em reset para poderes escolher os temas.');
                    return;
                }

                const themeId = Number(themeButton.dataset.themeId);
                if (!themeId) return;
                setSelectedThemeId(themeId);
                setThemeLocked(true);
                renderAll();
                const theme = getTheme(themeId);
                setBanner('info', 'Tema selecionado', theme ? `A mesa ficou em ${theme.name}.` : 'Tema selecionado.');
                return;
            }

            const actionButton = event.target.closest('[data-action]');
            if (!actionButton) return;

            const action = actionButton.dataset.action;
            const themeId = Number(actionButton.dataset.theme);
            const partyId = Number(actionButton.dataset.party);

            if (!themeId || !partyId) return;

            if (action === 'play-speech') {
                playSpeech(themeId, partyId);
            }

            if (action === 'pause-speech') {
                pauseSpeech(themeId, partyId);
            }
        });

        els.logoutBtn?.addEventListener('click', () => {
            sessionStorage.removeItem('backofficeUser');
            clearSpeeches();
            window.location.href = '../auth/login.html';
        });
    };

    const init = async () => {
        await loadDatabase();
        syncHeader();

        if (!localStorage.getItem(themeKey) && data.temas.length) {
            setSelectedThemeId(data.temas[0].id);
        }

        if (!localStorage.getItem(unlockKey)) {
            setThemesUnlocked(false);
        }

        if (!localStorage.getItem(lockKey)) {
            setThemeLocked(false);
        }

        renderAll();
        bindEvents();

        const hasRunning = Object.values(readSpeeches()).some((state) => Boolean(state?.running));
        if (hasRunning) {
            startTick();
            setBanner('warning', 'Palavra em curso', 'Existe pelo menos uma fila ativa guardada nesta sessão.');
            return;
        }

        setBanner('info', 'Mesa pronta', themeUnlocked ? 'Podes escolher um tema e controlar a fila.' : 'Primeiro clica em reset para desbloquear os temas.');
    };

    init().catch((error) => {
        if (els.infoBanner) {
            els.infoBanner.innerHTML = `
                <div class="mesa-alert alert alert-danger mb-0 shadow-sm">
                    <strong>Erro ao carregar a mesa:</strong>
                    <div>${error.message}</div>
                </div>
            `;
        }
    });
});