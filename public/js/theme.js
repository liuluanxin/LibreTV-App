(function () {
    const THEME_MODE_KEY = 'themeMode';
    const DAY_START_HOUR = 6;
    const DAY_END_HOUR = 18;
    const VALID_MODES = ['day', 'night', 'auto'];

    let autoTimer = null;

    function getThemeMode() {
        const stored = localStorage.getItem(THEME_MODE_KEY);
        return VALID_MODES.includes(stored) ? stored : 'auto';
    }

    function isDaytime(date) {
        const hour = (date || new Date()).getHours();
        return hour >= DAY_START_HOUR && hour < DAY_END_HOUR;
    }

    function resolveTheme(mode) {
        if (mode === 'day') return 'light';
        if (mode === 'night') return 'dark';
        return isDaytime() ? 'light' : 'dark';
    }

    function updateThemeColorMeta(theme) {
        let meta = document.querySelector('meta[name="theme-color"]');
        if (!meta) {
            meta = document.createElement('meta');
            meta.setAttribute('name', 'theme-color');
            document.head.appendChild(meta);
        }
        meta.setAttribute('content', theme === 'light' ? '#f6f4f1' : '#0b0b0d');
    }

    function updateThemeControls() {
        const mode = getThemeMode();
        const theme = document.documentElement.getAttribute('data-theme') || resolveTheme(mode);
        document.querySelectorAll('[data-theme-mode]').forEach(function (button) {
            const active = button.getAttribute('data-theme-mode') === mode;
            button.classList.toggle('theme-mode-btn-active', active);
            button.setAttribute('aria-pressed', active ? 'true' : 'false');
        });

        const hint = document.getElementById('themeModeHint');
        if (hint) {
            if (mode === 'auto') {
                hint.textContent = theme === 'light'
                    ? '当前为跟随时间：白天效果（06:00-18:00）'
                    : '当前为跟随时间：晚上效果（18:00-06:00）';
            } else if (mode === 'day') {
                hint.textContent = '当前为白天效果';
            } else {
                hint.textContent = '当前为晚上效果';
            }
        }
    }

    function clearAutoTimer() {
        if (autoTimer) {
            clearTimeout(autoTimer);
            autoTimer = null;
        }
    }

    function scheduleAutoRefresh() {
        clearAutoTimer();
        if (getThemeMode() !== 'auto') return;

        const now = new Date();
        const next = new Date(now);
        if (isDaytime(now)) {
            next.setHours(DAY_END_HOUR, 0, 0, 0);
        } else if (now.getHours() >= DAY_END_HOUR) {
            next.setDate(next.getDate() + 1);
            next.setHours(DAY_START_HOUR, 0, 0, 0);
        } else {
            next.setHours(DAY_START_HOUR, 0, 0, 0);
        }

        const delay = Math.max(1000, next.getTime() - now.getTime());
        autoTimer = setTimeout(function () {
            applyAppTheme();
        }, delay);
    }

    function applyAppTheme() {
        const mode = getThemeMode();
        const theme = resolveTheme(mode);
        const root = document.documentElement;
        root.setAttribute('data-theme', theme);
        root.setAttribute('data-theme-mode', mode);
        root.style.colorScheme = theme;
        updateThemeColorMeta(theme);
        updateThemeControls();
        scheduleAutoRefresh();
        return theme;
    }

    function setThemeMode(mode) {
        if (!VALID_MODES.includes(mode)) return;
        localStorage.setItem(THEME_MODE_KEY, mode);
        applyAppTheme();
    }

    function bindThemeControls() {
        document.querySelectorAll('[data-theme-mode]').forEach(function (button) {
            if (button.dataset.themeBound === 'true') return;
            button.dataset.themeBound = 'true';
            button.addEventListener('click', function () {
                setThemeMode(button.getAttribute('data-theme-mode'));
            });
        });
        updateThemeControls();
    }

    applyAppTheme();

    document.addEventListener('DOMContentLoaded', function () {
        bindThemeControls();
        applyAppTheme();
    });

    document.addEventListener('visibilitychange', function () {
        if (!document.hidden) applyAppTheme();
    });

    window.addEventListener('pageshow', function () {
        applyAppTheme();
    });

    window.getThemeMode = getThemeMode;
    window.setThemeMode = setThemeMode;
    window.applyAppTheme = applyAppTheme;
})();
