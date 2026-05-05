document.addEventListener('DOMContentLoaded', async () => {
    const page = document.body.dataset.page || 'overview';

    const api = {
        partidos: '/api/partidos',
        temas: '/api/temas',
        utilizadores: '/api/utilizadores',
        tempos: '/api/tempos',
        settings: '/api/settings',
        authLogout: '/api/auth/logout',
    };

    const database = {
        users: [],
        partidos: [],
        temas: [],
        tempofala: [],
        settings: {
            defaultSessionMinutes: 20,
            enabled: true,
        },
    };

    const currentUser = JSON.parse(sessionStorage.getItem('backofficeUser') || 'null');
    if (!currentUser) {
        window.location.href = '../auth/login.html';
        return;
    }
    if ((currentUser.role || '').toString() === 'mesa') {
        window.location.href = '../backend/index.html';
        return;
    }
    if ((currentUser.role || '').toString() !== 'admin') {
        window.location.href = '../auth/login.html';
        return;
    }

    const currentRole = (currentUser.role || 'guest').toString();
    const isAdmin = currentRole === 'admin';

    let editingPartyId = null;
    let editingUserId = null;
    let editingTemaId = null;
    let editingTempofalaId = null;

    const sidebar = document.getElementById('adminSidebar');
    const sidebarToggle = document.getElementById('sidebarToggle');
    const logoutBtn = document.getElementById('logoutBtn');
    const accessAlert = document.getElementById('accessAlert');

    const sidebarUserName = document.getElementById('sidebarUserName');
    const sidebarUserRole = document.getElementById('sidebarUserRole');
    const topbarUserName = document.getElementById('topbarUserName');
    const topbarUserRole = document.getElementById('topbarUserRole');
    const topbarActions = document.querySelector('.topbar-actions');

    const partyForm = document.getElementById('partyForm');
    const partyGrid = document.getElementById('partyGrid');
    const partyCount = document.getElementById('partyCount');
    const partyNameInput = document.getElementById('partyName');
    const partyShortInput = document.getElementById('partyShort');
    const partyColorInput = document.getElementById('partyColor');
    const partyImageInput = document.getElementById('partyImage');
    const partyImageFileInput = document.getElementById('partyImageFile');
    const partySubmitButton = document.getElementById('partySubmitButton');
    const cancelPartyEdit = document.getElementById('cancelPartyEdit');

    const userForm = document.getElementById('userForm');
    const usersTable = document.getElementById('usersTable');
    const userCount = document.getElementById('userCount');
    const userNameInput = document.getElementById('userName');
    const userUsernameInput = document.getElementById('userUsername');
    const userPasswordInput = document.getElementById('userPassword');
    const userRoleInput = document.getElementById('userRole');
    const userSubmitButton = document.getElementById('userSubmitButton');
    const cancelUserEdit = document.getElementById('cancelUserEdit');

    const themeForm = document.getElementById('themeForm');
    const themeNameInput = document.getElementById('themeName');
    const themeBadges = document.getElementById('themeBadges');
    const temasTable = document.getElementById('temasTable');
    const themeSubmitButton = document.getElementById('themeSubmitButton');
    const cancelThemeEdit = document.getElementById('cancelThemeEdit');

    const speakingTimeForm = document.getElementById('speakingTimeForm');
    const speakingTheme = document.getElementById('speakingTheme');
    const speakingParty = document.getElementById('speakingParty');
    const speakingMinutes = document.getElementById('speakingMinutes');
    const tempofalaTable = document.getElementById('tempofalaTable') || document.getElementById('speakingTimesTable');
    const timeBadges = document.getElementById('timeBadges');
    const timeSummary = document.getElementById('timeSummary');
    const speakingTimeSubmitButton = document.getElementById('speakingTimeSubmitButton');
    const cancelSpeakingTimeEdit = document.getElementById('cancelSpeakingTimeEdit');

    const countCards = {
        parties: document.getElementById('partyCountOverview'),
        users: document.getElementById('userCountOverview'),
        themes: document.getElementById('themeCountOverview'),
        times: document.getElementById('timeCountOverview'),
    };

    const escapeHtml = (value) => String(value ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');

    // Pequeno wrapper para todas as chamadas à API PHP.
    // Centraliza erros e parsing JSON para o resto do admin.
    const apiRequest = async (url, options = {}) => {
        const hasBody = options.body !== undefined && options.body !== null;
        const defaultHeaders = hasBody && !(options.body instanceof FormData)
            ? { 'Content-Type': 'application/json' }
            : {};
        const headers = options.headers ? { ...defaultHeaders, ...options.headers } : defaultHeaders;

        const response = await fetch(url, {
            cache: 'no-store',
            headers,
            ...options,
        });

        const text = await response.text();
        let data = null;

        if (text) {
            try {
                data = JSON.parse(text);
            } catch {
                data = text;
            }
        }

        if (!response.ok) {
            const message = data && data.error ? data.error : `Erro HTTP ${response.status}`;
            const error = new Error(message);
            error.status = response.status;
            throw error;
        }

        return data;
    };

    const normalizeParty = (item) => ({
        id: Number(item.id || 0),
        name: item.nome ?? item.name ?? '',
        short: item.abreviacao ?? item.short ?? '',
        image: item.logo ?? item.image ?? '',
    });

    const normalizeTheme = (item) => ({
        id: Number(item.id || 0),
        name: item.titulo ?? item.name ?? '',
    });

    const normalizeUser = (item) => ({
        id: Number(item.id || 0),
        name: item.name ?? item.username ?? '',
        username: item.username ?? '',
        password: item.password ?? '',
        role: item.role ?? 'user',
    });

    const normalizeTime = (item) => {
        const rawMinutes = item.minutes ?? (item.tempo ? Number(item.tempo) / 60 : 0);

        return {
            id: Number(item.id || 0),
            partyId: Number(item.id_partido ?? item.partyId ?? item.party_id ?? 0),
            themeId: Number(item.id_tema ?? item.themeId ?? item.theme_id ?? 0),
            minutes: Number(rawMinutes || 0),
        };
    };

    // Carrega os dados iniciais já persistidos no backend.
    // Partidos, temas, utilizadores, tempos e settings vêm agora da API.
    const loadDatabase = async () => {
        const [partidosRaw, temasRaw, usersRaw, temposRaw, settingsRaw] = await Promise.all([
            apiRequest(api.partidos).catch(() => []),
            apiRequest(api.temas).catch(() => []),
            apiRequest(api.utilizadores).catch(() => []),
            apiRequest(api.tempos).catch(() => []),
            apiRequest(api.settings).catch(() => ({})),
        ]);

        database.partidos = Array.isArray(partidosRaw) ? partidosRaw.map(normalizeParty) : [];
        database.temas = Array.isArray(temasRaw) ? temasRaw.map(normalizeTheme) : [];
        database.users = Array.isArray(usersRaw) ? usersRaw.map(normalizeUser) : [];
        database.tempofala = Array.isArray(temposRaw) ? temposRaw.map(normalizeTime) : [];
        database.settings = settingsRaw && typeof settingsRaw === 'object'
            ? { ...database.settings, ...settingsRaw }
            : { ...database.settings };
    };

    const refreshAndRender = async () => {
        await loadDatabase();
        renderAll();
    };

    const setHeaderUser = () => {
        const label = currentUser.name || currentUser.username || 'Utilizador';

        if (sidebarUserName) sidebarUserName.textContent = label;
        if (sidebarUserRole) sidebarUserRole.textContent = currentRole;
        if (topbarUserName) topbarUserName.textContent = label;
        if (topbarUserRole) topbarUserRole.textContent = `role: ${currentRole}`;
    };

    const setAccessMessage = () => {
        if (!accessAlert) return;

        if (!isAdmin) {
            accessAlert.innerHTML = `
                <div class="alert alert-warning shadow-sm">
                    <strong>Acesso limitado:</strong> só o utilizador <strong>admin</strong> pode criar, editar ou remover itens.
                </div>
            `;
        } else {
            accessAlert.innerHTML = '';
        }
    };

    const setSidebarState = () => {
        if (!sidebarToggle || !sidebar) return;
        sidebarToggle.addEventListener('click', () => sidebar.classList.toggle('open'));
    };

    const setLogout = () => {
        if (!logoutBtn) return;

        logoutBtn.addEventListener('click', async () => {
            try {
                await apiRequest(api.authLogout, { method: 'POST' }).catch(() => null);
            } finally {
                sessionStorage.removeItem('backofficeUser');
                window.location.href = '../auth/login.html';
            }
        });
    };

    const setBackButton = () => {
        if (!topbarActions || page === 'overview') return;

        const existing = document.getElementById('backToOverviewBtn');
        if (existing) return;

        const backButton = document.createElement('a');
        backButton.id = 'backToOverviewBtn';
        backButton.className = 'btn btn-outline-primary btn-sm d-inline-flex align-items-center gap-1';
        backButton.href = 'index.html';
        backButton.innerHTML = '<i class="bx bx-arrow-back"></i> Voltar';

        topbarActions.insertBefore(backButton, topbarActions.firstChild);
    };

    const updateOverviewCounts = () => {
        if (countCards.parties) countCards.parties.textContent = String(database.partidos.length);
        if (countCards.users) countCards.users.textContent = String(database.users.length);
        if (countCards.themes) countCards.themes.textContent = String(database.temas.length);
        if (countCards.times) countCards.times.textContent = String(database.tempofala.length);
    };

    const syncPartyFormMode = () => {
        if (!partySubmitButton) return;
        partySubmitButton.innerHTML = editingPartyId
            ? '<i class="bx bx-save"></i> Atualizar partido'
            : '<i class="bx bx-plus"></i> Guardar partido';

        if (cancelPartyEdit) cancelPartyEdit.classList.toggle('d-none', !editingPartyId);
    };

    const syncUserFormMode = () => {
        if (!userSubmitButton) return;
        userSubmitButton.innerHTML = editingUserId
            ? '<i class="bx bx-save"></i> Atualizar utilizador'
            : '<i class="bx bx-plus"></i> Adicionar utilizador';

        if (cancelUserEdit) cancelUserEdit.classList.toggle('d-none', !editingUserId);
    };

    const syncThemeFormMode = () => {
        if (!themeSubmitButton) return;
        themeSubmitButton.innerHTML = editingTemaId
            ? '<i class="bx bx-save"></i> Atualizar tema'
            : '<i class="bx bx-plus"></i> Guardar tema';

        if (cancelThemeEdit) cancelThemeEdit.classList.toggle('d-none', !editingTemaId);
    };

    const syncTimeFormMode = () => {
        if (!speakingTimeSubmitButton) return;
        speakingTimeSubmitButton.innerHTML = editingTempofalaId
            ? '<i class="bx bx-save"></i> Atualizar tempo'
            : '<i class="bx bx-plus"></i> Adicionar tempo';

        if (cancelSpeakingTimeEdit) cancelSpeakingTimeEdit.classList.toggle('d-none', !editingTempofalaId);
    };

    const resetPartyForm = () => {
        if (!partyForm) return;
        partyForm.reset();

        if (partyImageFileInput) partyImageFileInput.value = '';
        if (partyColorInput) partyColorInput.value = '#2563eb';

        editingPartyId = null;
        syncPartyFormMode();
    };

    const resetUserForm = () => {
        if (!userForm) return;
        userForm.reset();
        editingUserId = null;
        syncUserFormMode();
    };

    const resetThemeForm = () => {
        if (!themeForm) return;
        themeForm.reset();
        editingTemaId = null;
        syncThemeFormMode();
    };

    const resetTimeForm = () => {
        if (!speakingTimeForm) return;
        speakingTimeForm.reset();
        if (speakingMinutes) speakingMinutes.value = '20';
        editingTempofalaId = null;
        syncTimeFormMode();
    };

    const renderParties = () => {
        if (page !== 'partidos' || !partyGrid || !partyCount) return;

        partyCount.textContent = String(database.partidos.length);
        const linkedPartyIds = new Set(database.tempofala.map((item) => Number(item.partyId)));

        partyGrid.innerHTML = database.partidos.length
            ? database.partidos.map((party) => {
                const image = escapeHtml(party.image || '');
                const hasLinkedTimes = linkedPartyIds.has(Number(party.id));

                return `
                    <article class="party-card" data-id="${party.id}">
                        <div class="party-cover" style="background-image:url('${image}')"></div>
                        <div class="party-body">
                            <div class="d-flex align-items-start justify-content-between gap-2">
                                <div>
                                    <h5>${escapeHtml(party.name || 'Partido')}</h5>
                                    <p>${escapeHtml(party.short || '--')}</p>
                                </div>
                            </div>
                            <div class="party-actions">
                                <button class="btn btn-sm btn-outline-primary" type="button" data-action="edit-party" data-id="${party.id}" onclick="startPartyEdit(${party.id})">
                                    <i class="bx bx-edit"></i> Editar
                                </button>
                                <button class="btn btn-sm btn-outline-danger" type="button" data-action="delete-party" data-id="${party.id}" onclick="deleteParty(${party.id})" ${hasLinkedTimes ? 'title="Este partido tem tempos associados"' : ''}>
                                    <i class="bx bx-trash"></i> Remover
                                </button>
                            </div>
                        </div>
                    </article>
                `;
            }).join('')
            : '<div class="text-muted">Ainda não há partidos adicionados.</div>';
    };

    const renderUsers = () => {
        if (page !== 'utilizadores' || !usersTable || !userCount) return;

        userCount.textContent = String(database.users.length);

        usersTable.innerHTML = database.users.length
            ? database.users.map((user) => `
                <tr>
                    <td><strong>${escapeHtml(user.name || 'Utilizador')}</strong></td>
                    <td>${escapeHtml(user.username || '--')}</td>
                    <td>
                        <span class="badge text-bg-${user.role === 'admin' ? 'primary' : user.role === 'mesa' ? 'success' : 'secondary'}">
                            ${escapeHtml(user.role || 'user')}
                        </span>
                    </td>
                    <td class="text-end">
                        <div class="user-actions justify-content-end">
                            <button class="btn btn-sm btn-outline-primary" type="button" data-action="edit-user" data-id="${user.id}">
                                <i class="bx bx-edit"></i>
                            </button>
                            <button class="btn btn-sm btn-outline-danger" type="button" data-action="delete-user" data-id="${user.id}">
                                <i class="bx bx-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `).join('')
            : '<tr><td colspan="4" class="text-muted">Ainda não há utilizadores.</td></tr>';
    };

    const renderThemes = () => {
        if (page !== 'temas') return;

        if (themeCount) themeCount.textContent = String(database.temas.length);

        if (themeBadges) {
            themeBadges.innerHTML = database.temas.length
                ? database.temas.map((theme) => `
                    <span class="badge text-bg-light text-dark border d-inline-flex align-items-center gap-2">
                        ${escapeHtml(theme.name || 'Tema')}
                        <button type="button" class="btn p-0 border-0 bg-transparent text-danger" data-action="delete-theme" data-id="${theme.id}" aria-label="Remover tema">
                            <i class="bx bx-x"></i>
                        </button>
                    </span>
                `).join('')
                : '<span class="text-muted">Ainda não existem temas.</span>';
        }

        if (temasTable) {
            temasTable.innerHTML = database.temas.length
                ? database.temas.map((theme) => `
                    <tr>
                        <td>${escapeHtml(theme.name || '--')}</td>
                        <td>${theme.notes ? escapeHtml(theme.notes) : '<span class="text-muted">sem notas</span>'}</td>
                        <td class="text-end">
                            <button class="btn btn-sm btn-outline-danger" type="button" data-action="delete-theme" data-id="${theme.id}">
                                <i class="bx bx-trash"></i>
                            </button>
                        </td>
                    </tr>
                `).join('')
                : '<tr><td colspan="3" class="text-muted">Ainda não há temas.</td></tr>';
        }
    };

    const renderSpeakingTimeSelects = () => {
        if (page !== 'tempofala') return;

        const currentItem = editingTempofalaId
            ? database.tempofala.find((entry) => Number(entry.id) === Number(editingTempofalaId))
            : null;

        const selectedThemeId = Number(speakingTheme?.value || currentItem?.themeId || 0);
        const selectedPartyId = Number(speakingParty?.value || currentItem?.partyId || 0);
        const usedPartyIds = new Set(
            database.tempofala
                .filter((entry) => Number(entry.themeId) === Number(selectedThemeId) && Number(entry.id) !== Number(editingTempofalaId))
                .map((entry) => Number(entry.partyId))
        );

        if (speakingTheme) {
            speakingTheme.innerHTML = database.temas.length
                ? [
                    '<option value="">Seleciona um tema</option>',
                    ...database.temas.map((theme) => {
                        const selected = Number(theme.id) === Number(selectedThemeId);
                        return `<option value="${theme.id}" ${selected ? 'selected' : ''}>${escapeHtml(theme.name || 'Tema')}</option>`;
                    }),
                ].join('')
                : '<option value="">Sem temas configurados</option>';

            if (selectedThemeId) {
                speakingTheme.value = String(selectedThemeId);
            }
        }

        if (speakingParty) {
            speakingParty.innerHTML = database.partidos.length
                ? [
                    '<option value="">Seleciona um partido</option>',
                    ...database.partidos.map((party) => {
                        const disabled = usedPartyIds.has(Number(party.id));
                        const selected = Number(party.id) === Number(selectedPartyId);
                        const suffix = disabled ? ' - já usado neste tema' : '';

                        return `<option value="${party.id}" ${selected ? 'selected' : ''} ${disabled && !selected ? 'disabled' : ''}>${escapeHtml((party.name || 'Partido') + suffix)}</option>`;
                    }),
                ].join('')
                : '<option value="">Sem partidos configurados</option>';

            if (selectedPartyId) {
                speakingParty.value = String(selectedPartyId);
            }
        }

        if (currentItem) {
            if (speakingTheme) speakingTheme.value = String(currentItem.themeId || '');
            if (speakingParty) speakingParty.value = String(currentItem.partyId || '');
        }
    };

    const hasSpeakingTimeForThemeParty = (themeId, partyId, excludeId = null) => database.tempofala.some((entry) => {
        return Number(entry.themeId) === Number(themeId)
            && Number(entry.partyId) === Number(partyId)
            && Number(entry.id) !== Number(excludeId);
    });

    if (speakingTheme) {
        speakingTheme.addEventListener('change', () => {
            if (!speakingParty) return;
            const selectedThemeId = Number(speakingTheme.value || 0);
            const currentItem = editingTempofalaId
                ? database.tempofala.find((entry) => Number(entry.id) === Number(editingTempofalaId))
                : null;
            const usedPartyIds = new Set(
                database.tempofala
                    .filter((entry) => Number(entry.themeId) === Number(selectedThemeId) && Number(entry.id) !== Number(editingTempofalaId))
                    .map((entry) => Number(entry.partyId))
            );

            const currentPartyId = Number(speakingParty.value || 0);
            if (usedPartyIds.has(currentPartyId) && Number(currentItem?.partyId || 0) !== currentPartyId) {
                speakingParty.value = '';
            }

            renderSpeakingTimeSelects();
        });
    }

    if (speakingParty) {
        speakingParty.addEventListener('change', () => {
            const selectedThemeId = Number(speakingTheme?.value || 0);
            const selectedPartyId = Number(speakingParty.value || 0);

            if (!selectedThemeId || !selectedPartyId) return;

            if (hasSpeakingTimeForThemeParty(selectedThemeId, selectedPartyId, editingTempofalaId)) {
                alert('Esse partido já tem tempo definido para este tema. Escolhe outro partido.');
                speakingParty.value = '';
            }
        });
    };

    const renderSpeakingTimes = () => {
        if (page !== 'tempofala' || !tempofalaTable || !timeBadges || !timeSummary) return;

        timeSummary.textContent = String(database.tempofala.length);

        const totalMinutes = database.tempofala.reduce((sum, item) => sum + (Number(item.minutes) || 0), 0);

        timeBadges.innerHTML = `
            <span class="badge text-bg-primary">Temas: ${database.temas.length}</span>
            <span class="badge text-bg-dark">Partidos: ${database.partidos.length}</span>
            <span class="badge text-bg-success">Atribuições: ${database.tempofala.length}</span>
            <span class="badge text-bg-warning">Total: ${totalMinutes} min</span>
        `;

        tempofalaTable.innerHTML = database.tempofala.length
            ? database.tempofala.map((item) => {
                const theme = database.temas.find((entry) => Number(entry.id) === Number(item.themeId));
                const party = database.partidos.find((entry) => Number(entry.id) === Number(item.partyId));

                return `
                    <tr>
                        <td>${escapeHtml(theme ? theme.name : 'Tema eliminado')}</td>
                        <td>${escapeHtml(party ? party.name : 'Partido eliminado')}</td>
                        <td><strong>${Number(item.minutes) || 0} min</strong></td>
                        <td class="text-end">
                            <div class="user-actions justify-content-end">
                                <button class="btn btn-sm btn-outline-primary" type="button" data-action="edit-speaking-time" data-id="${item.id}">
                                    <i class="bx bx-edit"></i>
                                </button>
                                <button class="btn btn-sm btn-outline-danger" type="button" data-action="delete-speaking-time" data-id="${item.id}">
                                    <i class="bx bx-trash"></i>
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('')
            : '<tr><td colspan="4" class="text-muted">Ainda não há tempos definidos.</td></tr>';
    };

    const renderOverviewCounts = () => {
        updateOverviewCounts();
    };

    // Re-render principal: mantém a UI sincronizada com a API e com a sessão.
    const renderAll = () => {
        setHeaderUser();
        setAccessMessage();
        setBackButton();
        renderOverviewCounts();
        renderParties();
        renderUsers();
        renderThemes();
        renderSpeakingTimeSelects();
        renderSpeakingTimes();
        syncPartyFormMode();
        syncUserFormMode();
        syncThemeFormMode();
        syncTimeFormMode();
    };

    const uploadPartyImageIfNeeded = async () => {
        if (!partyImageFileInput || !partyImageFileInput.files || !partyImageFileInput.files.length) {
            return null;
        }

        const file = partyImageFileInput.files[0];

        // For now, return the path; actual upload will be handled in submit
        return `/image/partidos/${encodeURIComponent(file.name)}`;
    };

    const getPartyById = (id) => database.partidos.find((party) => Number(party.id) === Number(id));
    const getThemeById = (id) => database.temas.find((theme) => Number(theme.id) === Number(id));
    const getUserById = (id) => database.users.find((user) => Number(user.id) === Number(id));
    const getTimeById = (id) => database.tempofala.find((item) => Number(item.id) === Number(id));

    const startPartyEdit = (id) => {
        const party = getPartyById(id);
        if (!party || !partyForm) return;

        editingPartyId = Number(id);

        if (partyNameInput) partyNameInput.value = party.name || '';
        if (partyShortInput) partyShortInput.value = party.short || '';
        if (partyImageInput) partyImageInput.value = party.image || '';
        if (partyImageFileInput) partyImageFileInput.value = '';

        syncPartyFormMode();
    };

    const startUserEdit = (id) => {
        const user = getUserById(id);
        if (!user || !userForm) return;

        editingUserId = Number(id);

        if (userUsernameInput) userUsernameInput.value = user.username || '';
        if (userPasswordInput) userPasswordInput.value = user.password || '';
        if (userRoleInput) userRoleInput.value = user.role || 'admin';

        syncUserFormMode();
    };

    const startThemeEdit = (id) => {
        const theme = getThemeById(id);
        if (!theme || !themeForm) return;

        editingTemaId = Number(id);

        if (themeNameInput) themeNameInput.value = theme.name || '';

        syncThemeFormMode();
    };

    const startTimeEdit = (id) => {
        const item = getTimeById(id);
        if (!item || !speakingTimeForm) return;

        editingTempofalaId = Number(id);

        if (speakingTheme) speakingTheme.value = String(item.themeId || '');
        if (speakingParty) speakingParty.value = String(item.partyId || '');
        if (speakingMinutes) speakingMinutes.value = String(item.minutes || 20);

        syncTimeFormMode();
    };

    const apiDelete = async (url) => {
        try {
            return await apiRequest(url, { method: 'DELETE' });
        } catch (error) {
            if (error.status === 405) {
                return await apiRequest(url, {
                    method: 'POST',
                    headers: { 'X-HTTP-Method-Override': 'DELETE' },
                });
            }

            throw error;
        }
    };

    const deleteParty = async (id) => {
        if (!isAdmin) return;
        if (!confirm('Remover este partido?')) return;

        try {
            await apiDelete(`${api.partidos}/${id}`);
            await refreshAndRender();
        } catch (error) {
            alert(error.message || 'Não é possível remover este partido.');
        }
    };

    const deleteUser = async (id) => {
        if (!isAdmin) return;
        if (!confirm('Remover este utilizador?')) return;

        await apiDelete(`${api.utilizadores}/${id}`);
        await refreshAndRender();
    };

    const deleteTheme = async (id) => {
        if (!isAdmin) return;
        if (!confirm('Remover este tema?')) return;

        await apiDelete(`${api.temas}/${id}`);
        await refreshAndRender();
    };

    const deleteTime = async (id) => {
        if (!isAdmin) return;
        if (!confirm('Remover este tempo?')) return;

        await apiDelete(`${api.tempos}/${id}`);
        await refreshAndRender();
    };

    const submitPartyForm = async (event) => {
        event.preventDefault();
        if (!isAdmin) return;

        const name = partyNameInput ? partyNameInput.value.trim() : '';
        const short = partyShortInput ? partyShortInput.value.trim() : '';
        const color = partyColorInput ? partyColorInput.value.trim() : '#2563eb';
        const imageFromInput = partyImageInput ? partyImageInput.value.trim() : '';
        const hasFile = partyImageFileInput && partyImageFileInput.files && partyImageFileInput.files.length > 0;

        if (!name) return;

        let logo = imageFromInput;
        if (hasFile) {
            const file = partyImageFileInput.files[0];
            logo = `/image/partidos/${encodeURIComponent(file.name)}`;
        }

        const payload = {
            nome: name,
            abreviacao: short,
            logo,
            cor: color,
        };

        const url = editingPartyId ? `${api.partidos}/${editingPartyId}` : api.partidos;
        const method = editingPartyId ? 'PUT' : 'POST';

        if (hasFile) {
            // Use FormData for file upload
            const formData = new FormData();
            formData.append('nome', name);
            formData.append('abreviacao', short);
            formData.append('logo', logo);
            formData.append('cor', color);
            formData.append('imageFile', partyImageFileInput.files[0]);

            await apiRequest(url, {
                method,
                body: formData,
                headers: {}, // Let browser set Content-Type for FormData
            });
        } else {
            // Use JSON for no file
            await apiRequest(url, {
                method,
                body: JSON.stringify(payload),
            });
        }

        resetPartyForm();
        await refreshAndRender();
    };

    const submitUserForm = async (event) => {
        event.preventDefault();
        if (!isAdmin) return;

        const username = userUsernameInput ? userUsernameInput.value.trim() : '';
        const password = userPasswordInput ? userPasswordInput.value.trim() : '';
        const role = userRoleInput ? userRoleInput.value.trim() : 'admin';

        if (!username || !password || !role) return;

        const payload = {
            username,
            password,
            role,
            name: userNameInput ? userNameInput.value.trim() || username : username,
        };

        if (editingUserId) {
            await apiRequest(`${api.utilizadores}/${editingUserId}`, {
                method: 'PUT',
                body: JSON.stringify(payload),
            });
        } else {
            await apiRequest(api.utilizadores, {
                method: 'POST',
                body: JSON.stringify(payload),
            });
        }

        resetUserForm();
        await refreshAndRender();
    };

    const submitThemeForm = async (event) => {
        event.preventDefault();
        if (!isAdmin) return;

        const name = themeNameInput ? themeNameInput.value.trim() : '';

        if (!name) return;

        const payload = {
            titulo: name,
        };

        if (editingTemaId) {
            await apiRequest(`${api.temas}/${editingTemaId}`, {
                method: 'PUT',
                body: JSON.stringify(payload),
            });
        } else {
            await apiRequest(api.temas, {
                method: 'POST',
                body: JSON.stringify(payload),
            });
        }

        resetThemeForm();
        await refreshAndRender();
    };

    const submitTimeForm = async (event) => {
        event.preventDefault();
        if (!isAdmin) return;

        const themeId = speakingTheme ? Number(speakingTheme.value || 0) : 0;
        const partyId = speakingParty ? Number(speakingParty.value || 0) : 0;
        const minutes = speakingMinutes ? Number(speakingMinutes.value || 0) : 0;

        if (!themeId || !partyId || !minutes) return;

        if (hasSpeakingTimeForThemeParty(themeId, partyId, editingTempofalaId)) {
            alert('Esse partido já está associado a este tema. Escolhe outro partido.');
            return;
        }

        const payload = {
            id_partido: partyId,
            id_tema: themeId,
            tempo: minutes * 60,
        };

        if (editingTempofalaId) {
            await apiRequest(`${api.tempos}/${editingTempofalaId}`, {
                method: 'PUT',
                body: JSON.stringify(payload),
            });
        } else {
            await apiRequest(api.tempos, {
                method: 'POST',
                body: JSON.stringify(payload),
            });
        }

        resetTimeForm();
        await refreshAndRender();
    };

    const bindDelegatedClicks = () => {
        if (partyGrid) {
            partyGrid.addEventListener('click', (event) => {
                const button = event.target.closest('[data-action]');
                if (!button) return;

                const { action, id } = button.dataset;

                if (action === 'edit-party') startPartyEdit(id);
                if (action === 'delete-party') deleteParty(id);
            });
        }

        if (usersTable) {
            usersTable.addEventListener('click', (event) => {
                const button = event.target.closest('[data-action]');
                if (!button) return;

                const { action, id } = button.dataset;

                if (action === 'edit-user') startUserEdit(id);
                if (action === 'delete-user') deleteUser(id);
            });
        }

        if (themeBadges) {
            themeBadges.addEventListener('click', (event) => {
                const button = event.target.closest('[data-action]');
                if (!button) return;

                const { action, id } = button.dataset;
                if (action === 'delete-theme') deleteTheme(id);
            });
        }

        if (temasTable) {
            temasTable.addEventListener('click', (event) => {
                const button = event.target.closest('[data-action]');
                if (!button) return;

                const { action, id } = button.dataset;

                if (action === 'delete-theme') deleteTheme(id);
            });
        }

        if (tempofalaTable) {
            tempofalaTable.addEventListener('click', (event) => {
                const button = event.target.closest('[data-action]');
                if (!button) return;

                const { action, id } = button.dataset;

                if (action === 'edit-speaking-time') startTimeEdit(id);
                if (action === 'delete-speaking-time') deleteTime(id);
            });
        }
    };

    const bindForms = () => {
        if (partyForm) partyForm.addEventListener('submit', submitPartyForm);
        if (userForm) userForm.addEventListener('submit', submitUserForm);
        if (themeForm) themeForm.addEventListener('submit', submitThemeForm);
        if (speakingTimeForm) speakingTimeForm.addEventListener('submit', submitTimeForm);

        if (cancelPartyEdit) cancelPartyEdit.addEventListener('click', resetPartyForm);
        if (cancelUserEdit) cancelUserEdit.addEventListener('click', resetUserForm);
        if (cancelThemeEdit) cancelThemeEdit.addEventListener('click', resetThemeForm);
        if (cancelSpeakingTimeEdit) cancelSpeakingTimeEdit.addEventListener('click', resetTimeForm);
    };

    try {
        setHeaderUser();
        setAccessMessage();
        setSidebarState();
        setLogout();
        setBackButton();
        bindDelegatedClicks();
        bindForms();

        window.startPartyEdit = startPartyEdit;
        window.deleteParty = deleteParty;

        await refreshAndRender();
    } catch (error) {
        console.error(error);
        if (accessAlert) {
            accessAlert.innerHTML = `
                <div class="alert alert-danger shadow-sm">
                    <strong>Erro:</strong> não foi possível carregar os dados da API.
                </div>
            `;
        }
    }
});