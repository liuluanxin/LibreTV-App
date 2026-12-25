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
    const allowed = ['home', 'filter', 'discover', 'history', 'favorites', 'subscribe', 'settings'];
    return allowed.includes(tabId) ? tabId : 'home';
}

function normalizeHistoryTitle(title) {
    return String(title || '').replace(/\s+/g, ' ').trim();
}

function getHistoryItemKey(item) {
    if (!item) return '';
    return [item.sourceCode || item.source_code || item.sourceName || '', item.vodId || item.vod_id || item.id || '', normalizeHistoryTitle(item.title)].join('::');
}

function getLegacyHistoryItemKey(item) {
    if (!item) return '';
    return [item.sourceCode || item.source_code || item.sourceName || '', normalizeHistoryTitle(item.title)].join('::');
}

function historySourceCode(item) {
    return String((item && (item.sourceCode || item.source_code)) || '');
}

function historyVodId(item) {
    return String((item && (item.vodId || item.vod_id || item.id)) || '');
}

function historyItemsMatch(left, right) {
    if (!left || !right) return false;
    const leftTitle = normalizeHistoryTitle(left.title);
    const rightTitle = normalizeHistoryTitle(right.title);
    if (leftTitle && rightTitle && leftTitle === rightTitle) return true;

    const leftVod = historyVodId(left);
    const rightVod = historyVodId(right);
    const leftSource = historySourceCode(left);
    const rightSource = historySourceCode(right);
    if (leftVod && rightVod && leftVod === rightVod && (!leftSource || !rightSource || leftSource === rightSource)) {
        return true;
    }

    const leftKey = left.historyKey || getHistoryItemKey(left);
    const rightKey = right.historyKey || getHistoryItemKey(right);
    if (leftKey && rightKey && leftKey === rightKey) return true;
    return getLegacyHistoryItemKey(left) === getLegacyHistoryItemKey(right);
}

function findHistoryItemIndex(history, videoInfo) {
    if (!Array.isArray(history) || !videoInfo) return -1;
    return history.findIndex(function (item) { return historyItemsMatch(item, videoInfo); });
}

function mergeHistoryItems(primary, secondary) {
    const merged = Object.assign({}, secondary || {}, primary || {});
    merged.title = normalizeHistoryTitle((primary && primary.title) || (secondary && secondary.title) || '');
    merged.sourceCode = (primary && (primary.sourceCode || primary.source_code)) || (secondary && (secondary.sourceCode || secondary.source_code)) || '';
    merged.sourceName = (primary && primary.sourceName) || (secondary && secondary.sourceName) || '';
    merged.vodId = historyVodId(primary) || historyVodId(secondary) || '';
    merged.directVideoUrl = (primary && primary.directVideoUrl) || (secondary && secondary.directVideoUrl) || '';
    merged.url = (primary && primary.url) || (secondary && secondary.url) || '';
    merged.episodeIndex = primary && primary.episodeIndex !== undefined ? primary.episodeIndex : (secondary && secondary.episodeIndex);
    merged.timestamp = Math.max(Number(primary && primary.timestamp) || 0, Number(secondary && secondary.timestamp) || 0) || Date.now();
    const primaryPosition = Number(primary && primary.playbackPosition) || 0;
    const secondaryPosition = Number(secondary && secondary.playbackPosition) || 0;
    merged.playbackPosition = Math.max(primaryPosition, secondaryPosition) || undefined;
    merged.duration = Number(primary && primary.duration) || Number(secondary && secondary.duration) || undefined;
    const primaryEpisodes = primary && Array.isArray(primary.episodes) ? primary.episodes : [];
    const secondaryEpisodes = secondary && Array.isArray(secondary.episodes) ? secondary.episodes : [];
    merged.episodes = primaryEpisodes.length >= secondaryEpisodes.length ? primaryEpisodes.slice() : secondaryEpisodes.slice();
    merged.historyKey = getHistoryItemKey(merged);
    return merged;
}

function dedupeViewingHistory(history) {
    if (!Array.isArray(history)) return [];
    const deduped = [];
    history.forEach(function(item) {
        if (!item) return;
        const existingIndex = findHistoryItemIndex(deduped, item);
        if (existingIndex === -1) {
            const copy = Object.assign({}, item);
            copy.title = normalizeHistoryTitle(copy.title);
            copy.historyKey = getHistoryItemKey(copy);
            deduped.push(copy);
            return;
        }
        deduped[existingIndex] = mergeHistoryItems(deduped[existingIndex], item);
    });
    return deduped;
}

function getMediaIdentityKey(item) {
    if (!item) return '';
    return [item.sourceCode || item.source_code || '', item.vodId || item.vod_id || item.id || '', item.title || ''].join('::');
}

function mediaItemsMatch(left, right) {
    if (!left || !right) return false;
    const leftSource = String(left.sourceCode || left.source_code || '');
    const rightSource = String(right.sourceCode || right.source_code || '');
    const leftVod = String(left.vodId || left.vod_id || left.id || '');
    const rightVod = String(right.vodId || right.vod_id || right.id || '');
    if (leftSource && rightSource && leftVod && rightVod) {
        return leftSource === rightSource && leftVod === rightVod;
    }
    return String(left.title || '') === String(right.title || '') && (!leftSource || !rightSource || leftSource === rightSource);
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
        const clickStateRaw = sessionStorage.getItem('playerReturnClick');
        let clickState = null;
        if (clickStateRaw) {
            try { clickState = JSON.parse(clickStateRaw); } catch (e) { clickState = null; }
        }
        sessionStorage.setItem('playerReturnPosition', JSON.stringify({
            tab: (typeof getCurrentPageId === 'function' && getCurrentPageId()) || sessionStorage.getItem('activeTab') || 'home',
            scrollTop: window.pageYOffset || document.documentElement.scrollTop || 0,
            searchOpen: typeof isHomeSearchOpen === 'function' && isHomeSearchOpen(),
            click: clickState
        }));
    } catch (error) {
        console.warn('保存离开页面前状态失败:', error);
    }
}

function rememberPlayerReturnClick(card) {
    if (!card || !card.dataset) return;
    const titleNode = card.querySelector('.history-title, .continue-card-title, .card-title, h3, b');
    sessionStorage.setItem('playerReturnClick', JSON.stringify({
        action: card.dataset.action || '',
        title: card.dataset.title || card.dataset.vodName || '',
        label: ((titleNode && titleNode.textContent) || card.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
        vodId: card.dataset.vodId || '',
        historyKey: card.dataset.historyKey || '',
        sourceCode: card.dataset.sourceCode || ''
    }));
}

function findPlayerReturnClickElement(clickState) {
    if (!clickState) return null;
    const candidates = Array.from(document.querySelectorAll('[data-action]'));
    return candidates.find(function(el) {
        if (clickState.action && el.dataset.action !== clickState.action) return false;
        if (clickState.historyKey && el.dataset.historyKey === clickState.historyKey) return true;
        if (clickState.vodId && el.dataset.vodId) return el.dataset.vodId === clickState.vodId && (!clickState.sourceCode || el.dataset.sourceCode === clickState.sourceCode);
        const title = el.dataset.title || el.dataset.vodName || '';
        if (clickState.title && title === clickState.title) return true;
        const label = (el.textContent || '').replace(/\s+/g, ' ').trim();
        return !!(clickState.label && label.includes(clickState.label.slice(0, 24)));
    }) || null;
}

function restorePlayerReturnPosition() {
    if (/player\.html/i.test(window.location.pathname || '')) return false;
    const raw = sessionStorage.getItem('playerReturnPosition');
    if (!raw) return false;
    let state = null;
    try { state = JSON.parse(raw); } catch (e) { return false; }
    if (!state) return false;

    let attempts = 0;
    const tryRestore = function() {
        attempts += 1;
        const target = findPlayerReturnClickElement(state.click);
        if (target) {
            target.scrollIntoView({ block: 'center', inline: 'nearest' });
            sessionStorage.removeItem('playerReturnPosition');
            return;
        }
        const maxScroll = Math.max(0, (document.documentElement.scrollHeight || 0) - window.innerHeight);
        if (typeof state.scrollTop === 'number' && (maxScroll >= state.scrollTop - 8 || attempts >= 10)) {
            window.scrollTo(0, Math.min(state.scrollTop, Math.max(maxScroll, state.scrollTop)));
            if (attempts >= 10 || maxScroll >= state.scrollTop - 8) {
                sessionStorage.removeItem('playerReturnPosition');
                return;
            }
        }
        if (attempts < 12) setTimeout(tryRestore, 160);
        else sessionStorage.removeItem('playerReturnPosition');
    };
    tryRestore();
    return true;
}

function bindDelegatedClicks() {
    if (window.__yuzhouDelegatedClicksBound) return;
    window.__yuzhouDelegatedClicksBound = true;

    document.addEventListener('click', function(event) {
        const heroDot = event.target.closest('[data-hero-index]');
        if (heroDot) {
            event.preventDefault();
            event.stopPropagation();
            if (typeof showHomeHeroSlide === 'function') {
                showHomeHeroSlide(Number(heroDot.dataset.heroIndex || 0));
            }
            return;
        }

        const searchCard = event.target.closest('[data-action="show-details"]');
        if (searchCard) {
            rememberPlayerReturnClick(searchCard);
            event.preventDefault();
            if (typeof showDetails === 'function') {
                showDetails(searchCard.dataset.vodId, searchCard.dataset.vodName, searchCard.dataset.sourceCode);
            }
            return;
        }

        const doubanWatchCard = event.target.closest('[data-action="douban-watch"]');
        if (doubanWatchCard) {
            rememberPlayerReturnClick(doubanWatchCard);
            event.preventDefault();
            if (typeof watchDoubanTitle === 'function') {
                watchDoubanTitle(doubanWatchCard.dataset.title || '');
            }
            return;
        }

        const doubanCard = event.target.closest('[data-action="douban-search"]');
        if (doubanCard) {
            rememberPlayerReturnClick(doubanCard);
            event.preventDefault();
            if (doubanCard.closest('#page-filter') && typeof watchDoubanTitle === 'function') {
                watchDoubanTitle(doubanCard.dataset.title || '');
            } else if (typeof fillAndSearchWithDouban === 'function') {
                fillAndSearchWithDouban(doubanCard.dataset.title || '');
            }
            return;
        }

        const historyItem = event.target.closest('[data-action="play-history"]');
        if (historyItem && !event.target.closest('[data-action="delete-history"]')) {
            rememberPlayerReturnClick(historyItem);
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

        const deleteFavoriteBtn = event.target.closest('[data-action="delete-favorite"]');
        if (deleteFavoriteBtn) {
            event.preventDefault();
            event.stopPropagation();
            if (typeof deleteFavoriteByTitle === 'function') {
                deleteFavoriteByTitle(
                    deleteFavoriteBtn.dataset.title || '',
                    deleteFavoriteBtn.dataset.vodId || '',
                    deleteFavoriteBtn.dataset.sourceCode || ''
                );
            }
            return;
        }

        const favoriteItem = event.target.closest('[data-action="open-favorite"]');
        if (favoriteItem) {
            rememberPlayerReturnClick(favoriteItem);
            event.preventDefault();
            if (typeof openFavoriteItem === 'function') {
                openFavoriteItem(
                    favoriteItem.dataset.title || '',
                    favoriteItem.dataset.vodId || '',
                    favoriteItem.dataset.sourceCode || ''
                );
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
