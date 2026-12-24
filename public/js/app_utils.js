function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function isSafeHttpUrl(url) {
    if (!url || typeof url !== 'string') return false;
    try {
        const parsed = new URL(url, window.location.href);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch (error) {
        return false;
    }
}

function isSafeAppNavigationUrl(url) {
    if (!url || typeof url !== 'string') return false;
    try {
        const parsed = new URL(url, window.location.href);
        if (parsed.origin !== window.location.origin) return false;
        return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'tauri:';
    } catch (error) {
        return false;
    }
}

function isDoubanOldApiOnly() {
    return localStorage.getItem('doubanApiMode') !== 'true';
}

function getValidTabId(tabId) {
    if (tabId === 'search') return 'home';
    const allowed = ['home', 'filter', 'history', 'settings'];
    return allowed.includes(tabId) ? tabId : 'home';
}

function getHistoryItemKey(item) {
    if (!item) return '';
    return [item.sourceCode || item.source_code || item.sourceName || '', item.vodId || item.vod_id || '', item.title || ''].join('::');
}

function extractDirectMediaUrl(url) {
    if (!url || typeof url !== 'string') return '';
    if (url.includes('player.html')) {
        try {
            const nested = new URL(url, window.location.href);
            return nested.searchParams.get('url') || '';
        } catch (error) {
            return '';
        }
    }
    return url;
}

function savePageStateBeforePlayer() {
    try {
        localStorage.setItem('lastPageUrl', window.location.href);
        sessionStorage.setItem('playerReturnTab', sessionStorage.getItem('activeTab') || 'home');
        if (typeof getCurrentPageId === 'function' && typeof saveCurrentPageState === 'function') {
            const pageId = getCurrentPageId() || sessionStorage.getItem('activeTab') || 'home';
            saveCurrentPageState(pageId);
        }
        const resultsArea = document.getElementById('resultsArea');
        const results = document.getElementById('results');
        if (resultsArea && !resultsArea.classList.contains('hidden') && results) {
            sessionStorage.setItem('lastSearchResultsHtmlReady', 'true');
        }
    } catch (error) {
        console.warn('保存离开页面前状态失败:', error);
    }
}

function bindDelegatedClicks() {
    if (window.__libretvDelegatedClicksBound) return;
    window.__libretvDelegatedClicksBound = true;

    document.addEventListener('click', function(event) {
        const searchCard = event.target.closest('[data-action="show-details"]');
        if (searchCard) {
            event.preventDefault();
            if (typeof showDetails === 'function') {
                showDetails(searchCard.dataset.vodId, searchCard.dataset.vodName, searchCard.dataset.sourceCode);
            }
            return;
        }

        const doubanCard = event.target.closest('[data-action="douban-search"]');
        if (doubanCard) {
            event.preventDefault();
            if (typeof fillAndSearchWithDouban === 'function') {
                fillAndSearchWithDouban(doubanCard.dataset.title || '');
            }
            return;
        }

        const historyItem = event.target.closest('[data-action="play-history"]');
        if (historyItem && !event.target.closest('[data-action="delete-history"]')) {
            event.preventDefault();
            if (typeof playFromHistoryByKey === 'function') {
                playFromHistoryByKey(historyItem.dataset.historyKey);
            }
            return;
        }

        const deleteHistoryBtn = event.target.closest('[data-action="delete-history"]');
        if (deleteHistoryBtn) {
            event.preventDefault();
            event.stopPropagation();
            if (typeof deleteHistoryItemByKey === 'function') {
                deleteHistoryItemByKey(deleteHistoryBtn.dataset.historyKey);
            }
            return;
        }

        const episodeBtn = event.target.closest('[data-action="play-episode"]');
        if (episodeBtn) {
            event.preventDefault();
            if (typeof playVideo === 'function') {
                playVideo(
                    episodeBtn.dataset.episodeUrl,
                    episodeBtn.dataset.vodName,
                    episodeBtn.dataset.sourceCode,
                    Number(episodeBtn.dataset.episodeIndex || 0)
                );
            }
        }
    });
}

function setupDesktopWindowControls() {
    const isTauri = !!(window.__TAURI_INTERNALS__ || window.__TAURI__);
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (!isTauri || isMobile) return;

    let bar = document.getElementById('desktopWindowControls');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'desktopWindowControls';
        bar.className = 'window-controls';
        bar.innerHTML = `
            <button type="button" class="window-control-btn" data-window-action="minimize" title="最小化">—</button>
            <button type="button" class="window-control-btn" data-window-action="toggleMaximize" title="最大化">□</button>
            <button type="button" class="window-control-btn" id="close-btn" data-window-action="close" title="关闭">×</button>
        `;
        document.body.appendChild(bar);
    }
    bar.style.display = 'flex';

    bar.addEventListener('click', async function(event) {
        const button = event.target.closest('[data-window-action]');
        if (!button) return;
        const action = button.dataset.windowAction;
        const invoke = window.__TAURI_INTERNALS__ && window.__TAURI_INTERNALS__.invoke;
        if (!invoke) return;
        try {
            if (action === 'minimize') await invoke('plugin:window|minimize');
            if (action === 'toggleMaximize') await invoke('plugin:window|toggle_maximize');
            if (action === 'close') await invoke('plugin:window|close');
        } catch (error) {
            console.warn('窗口控制失败:', error);
        }
    });
}

document.addEventListener('DOMContentLoaded', function() {
    bindDelegatedClicks();
    setupDesktopWindowControls();
});
