(function () {
	if (document.body.dataset.page !== 'settings') {
		return;
	}

	const SETTINGS_KEY = 'backofficeFrontendSettings';
	const DEFAULT_SETTINGS = {
		colors: {
			normal: '#2196f3',
			warning: '#ff9800',
			danger: '#ff3b3b',
		},
		alerts: {
			warningMinutes: 5,
			dangerMinutes: 2,
		},
		appearance: {
			themeMode: 'dark',
		},
	};

	const ALERT_STEP = 0.5;

	const dom = {
		successMessage: document.getElementById('successMessage'),
		colorNormal: document.getElementById('colorNormal'),
		colorNormalHex: document.getElementById('colorNormalHex'),
		colorWarning: document.getElementById('colorWarning'),
		colorWarningHex: document.getElementById('colorWarningHex'),
		colorDanger: document.getElementById('colorDanger'),
		colorDangerHex: document.getElementById('colorDangerHex'),
		warningTime: document.getElementById('warningTime'),
		warningTimeValue: document.getElementById('warningTimeValue'),
		dangerTime: document.getElementById('dangerTime'),
		dangerTimeValue: document.getElementById('dangerTimeValue'),
		themeMode: document.getElementById('themeMode'),
		previewTimer: document.getElementById('previewTimer'),
		previewContainer: document.querySelector('.preview-container'),
	};

	let settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
	let currentPreviewMode = 'normal';

	const readStoredSettings = () => {
		try {
			const raw = localStorage.getItem(SETTINGS_KEY);
			if (!raw) {
				return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
			}

			return mergeWithDefaults(JSON.parse(raw));
		} catch {
			return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
		}
	};

	const writeStoredSettings = (value) => {
		localStorage.setItem(SETTINGS_KEY, JSON.stringify(value));
		window.dispatchEvent(new CustomEvent('frontoffice-settings-changed', { detail: value }));
	};

	const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

	const normalizeColor = (value, fallback) => {
		const text = String(value || '').trim();
		return /^#[0-9a-fA-F]{6}$/.test(text) ? text.toLowerCase() : fallback;
	};

	const mergeWithDefaults = (raw) => ({
		colors: {
			normal: normalizeColor(raw?.colors?.normal, DEFAULT_SETTINGS.colors.normal),
			warning: normalizeColor(raw?.colors?.warning, DEFAULT_SETTINGS.colors.warning),
			danger: normalizeColor(raw?.colors?.danger, DEFAULT_SETTINGS.colors.danger),
		},
		alerts: {
			warningMinutes: clamp(Number(raw?.alerts?.warningMinutes || DEFAULT_SETTINGS.alerts.warningMinutes), 1, 10),
			dangerMinutes: clamp(Number(raw?.alerts?.dangerMinutes || DEFAULT_SETTINGS.alerts.dangerMinutes), 0.5, 5),
		},
		appearance: {
			themeMode: raw?.appearance?.themeMode === 'light' ? 'light' : 'dark',
		},
	});

	const enforceAlertOrdering = (inputSettings) => {
		const next = JSON.parse(JSON.stringify(inputSettings));
		const dangerMinutes = clamp(Number(next?.alerts?.dangerMinutes || DEFAULT_SETTINGS.alerts.dangerMinutes), 0.5, 5);
		let warningMinutes = clamp(Number(next?.alerts?.warningMinutes || DEFAULT_SETTINGS.alerts.warningMinutes), 1, 10);

		if (warningMinutes <= dangerMinutes) {
			warningMinutes = clamp(dangerMinutes + ALERT_STEP, 1, 10);
		}

		if (dangerMinutes >= warningMinutes) {
			next.alerts.dangerMinutes = clamp(warningMinutes - ALERT_STEP, 0.5, 5);
			next.alerts.warningMinutes = clamp(Number(next.alerts.warningMinutes || warningMinutes), next.alerts.dangerMinutes + ALERT_STEP, 10);
		} else {
			next.alerts.dangerMinutes = dangerMinutes;
			next.alerts.warningMinutes = warningMinutes;
		}

		if (next.alerts.warningMinutes <= next.alerts.dangerMinutes) {
			next.alerts.warningMinutes = clamp(next.alerts.dangerMinutes + ALERT_STEP, 1, 10);
		}

		return next;
	};

	const syncAlertSliderBounds = () => {
		if (!dom.warningTime || !dom.dangerTime) {
			return;
		}

		dom.warningTime.min = '1';
		dom.warningTime.max = '10';
		dom.dangerTime.min = '0.5';
		dom.dangerTime.max = '5';
	};

	const setAlertValues = (nextWarning, nextDanger, source) => {
		if (source === 'warning') {
			settings.alerts.warningMinutes = clamp(Number(nextWarning), 1, 10);
			settings.alerts.dangerMinutes = clamp(Number(nextDanger), 0.5, 5);

			if (settings.alerts.warningMinutes <= settings.alerts.dangerMinutes) {
				settings.alerts.warningMinutes = clamp(settings.alerts.dangerMinutes + ALERT_STEP, 1, 10);
			}
		} else if (source === 'danger') {
			settings.alerts.dangerMinutes = clamp(Number(nextDanger), 0.5, 5);
			settings.alerts.warningMinutes = clamp(Number(nextWarning), 1, 10);

			if (settings.alerts.dangerMinutes >= settings.alerts.warningMinutes) {
				settings.alerts.warningMinutes = clamp(settings.alerts.dangerMinutes + ALERT_STEP, 1, 10);
			}
		} else {
			settings.alerts.warningMinutes = clamp(Number(nextWarning), 1, 10);
			settings.alerts.dangerMinutes = clamp(Number(nextDanger), 0.5, 5);

			if (settings.alerts.warningMinutes <= settings.alerts.dangerMinutes) {
				settings.alerts.warningMinutes = clamp(settings.alerts.dangerMinutes + ALERT_STEP, 1, 10);
			}
		}

		syncAlertSliderBounds();

		if (dom.warningTime) {
			dom.warningTime.value = String(settings.alerts.warningMinutes);
		}

		if (dom.dangerTime) {
			dom.dangerTime.value = String(settings.alerts.dangerMinutes);
		}

		refreshRangeLabels();
	};

	const sanitizeSettings = (raw) => {
		const merged = enforceAlertOrdering(mergeWithDefaults(raw));

		return merged;
	};

	const showSuccess = () => {
		if (!dom.successMessage) {
			return;
		}

		dom.successMessage.classList.add('show');
		setTimeout(() => dom.successMessage.classList.remove('show'), 2400);
	};

	const setColorPair = (pickerEl, inputEl, value) => {
		if (pickerEl) {
			pickerEl.value = value;
		}
		if (inputEl) {
			inputEl.value = value;
		}
	};

	const refreshRangeLabels = () => {
		if (dom.warningTimeValue && dom.warningTime) {
			dom.warningTimeValue.textContent = `${Number(dom.warningTime.value)} min`;
		}

		if (dom.dangerTimeValue && dom.dangerTime) {
			dom.dangerTimeValue.textContent = `${Number(dom.dangerTime.value)} min`;
		}
	};

	const updatePreview = (mode = currentPreviewMode) => {
		currentPreviewMode = mode;

		if (!dom.previewTimer) {
			return;
		}

		const colorMap = {
			normal: settings.colors.normal,
			warning: settings.colors.warning,
			danger: settings.colors.danger,
		};

		const activeColor = colorMap[currentPreviewMode] || settings.colors.normal;
		dom.previewTimer.style.color = activeColor;
		dom.previewTimer.style.textShadow = `0 0 20px ${activeColor}55`;

		if (dom.previewContainer) {
			dom.previewContainer.dataset.theme = settings.appearance.themeMode;
		}
	};

	const applySettingsToUI = () => {
		setColorPair(dom.colorNormal, dom.colorNormalHex, settings.colors.normal);
		setColorPair(dom.colorWarning, dom.colorWarningHex, settings.colors.warning);
		setColorPair(dom.colorDanger, dom.colorDangerHex, settings.colors.danger);

		if (dom.warningTime) {
			dom.warningTime.value = String(settings.alerts.warningMinutes);
		}

		if (dom.dangerTime) {
			dom.dangerTime.value = String(settings.alerts.dangerMinutes);
		}

		if (dom.warningTime && dom.dangerTime) {
			syncAlertSliderBounds();
		}

		if (dom.themeMode) {
			dom.themeMode.value = settings.appearance.themeMode;
		}

		refreshRangeLabels();
		updatePreview(currentPreviewMode);
	};

	const readSettingsFromUI = () => {
		settings = {
			colors: {
				normal: normalizeColor(dom.colorNormalHex?.value || dom.colorNormal?.value, DEFAULT_SETTINGS.colors.normal),
				warning: normalizeColor(dom.colorWarningHex?.value || dom.colorWarning?.value, DEFAULT_SETTINGS.colors.warning),
				danger: normalizeColor(dom.colorDangerHex?.value || dom.colorDanger?.value, DEFAULT_SETTINGS.colors.danger),
			},
			alerts: {
				warningMinutes: clamp(Number(dom.warningTime?.value || DEFAULT_SETTINGS.alerts.warningMinutes), 1, 10),
				dangerMinutes: clamp(Number(dom.dangerTime?.value || DEFAULT_SETTINGS.alerts.dangerMinutes), 0.5, 5),
			},
			appearance: {
				themeMode: dom.themeMode?.value === 'light' ? 'light' : 'dark',
			},
		};

		settings = sanitizeSettings(settings);
	};

	const syncColorInputs = (pickerEl, textEl, key) => {
		if (!pickerEl || !textEl) {
			return;
		}

		pickerEl.addEventListener('input', () => {
			const value = normalizeColor(pickerEl.value, settings.colors[key]);
			textEl.value = value;
			settings.colors[key] = value;
			updatePreview(currentPreviewMode);
		});

		textEl.addEventListener('change', () => {
			const value = normalizeColor(textEl.value, settings.colors[key]);
			textEl.value = value;
			pickerEl.value = value;
			settings.colors[key] = value;
			updatePreview(currentPreviewMode);
		});
	};

	const bindLiveInputs = () => {
		syncColorInputs(dom.colorNormal, dom.colorNormalHex, 'normal');
		syncColorInputs(dom.colorWarning, dom.colorWarningHex, 'warning');
		syncColorInputs(dom.colorDanger, dom.colorDangerHex, 'danger');

		if (dom.warningTime) {
			dom.warningTime.addEventListener('input', () => {
				setAlertValues(Number(dom.warningTime.value), settings.alerts.dangerMinutes, 'warning');
			});
		}

		if (dom.dangerTime) {
			dom.dangerTime.addEventListener('input', () => {
				setAlertValues(settings.alerts.warningMinutes, Number(dom.dangerTime.value), 'danger');
			});
		}

		if (dom.themeMode) {
			dom.themeMode.addEventListener('change', () => {
				settings.appearance.themeMode = dom.themeMode.value === 'light' ? 'light' : 'dark';
				updatePreview(currentPreviewMode);
			});
		}
	};

	const loadSettings = async () => {
		settings = sanitizeSettings(readStoredSettings());
		writeStoredSettings(settings);

		applySettingsToUI();
	};

	const saveSettings = async () => {
		readSettingsFromUI();
		settings = sanitizeSettings(settings);
		applySettingsToUI();
		writeStoredSettings(settings);

		showSuccess();
	};

	const resetSettings = async () => {
		settings = sanitizeSettings(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)));
		applySettingsToUI();
		writeStoredSettings(settings);
		showSuccess();
	};

	const init = async () => {
		bindLiveInputs();
		await loadSettings();
	};

	window.previewMode = (mode) => updatePreview(mode);
	window.saveSettings = () => {
		saveSettings().catch((error) => {
			alert(error.message || 'Não foi possível guardar as configurações.');
		});
	};
	window.resetSettings = () => {
		resetSettings().catch((error) => {
			alert(error.message || 'Não foi possível restaurar os padrões.');
		});
	};

	init().catch((error) => {
		console.error(error);
		alert('Erro ao carregar definições.');
	});
})();
