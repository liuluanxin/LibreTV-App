function closeLibraryFilterSheet() {
    const sheet = document.getElementById('library-filter-sheet');
    if (!sheet) return;
    sheet.classList.add('hidden');
    sheet.hidden = true;
}

function persistLibraryFilterState() {
    if (typeof saveFilterPageState === 'function') saveFilterPageState();
    if (window.libraryActiveType) sessionStorage.setItem('libraryActiveType', window.libraryActiveType);
}

function renderLibraryChrome() {
    const tabs = document.getElementById('library-type-tabs');
    const pills = document.getElementById('library-filter-pills');
    if (!tabs || !pills) return;
    const useOnlyOldApi = typeof isDoubanOldApiOnly === 'function' ? isDoubanOldApiOnly() : localStorage.getItem('doubanApiMode') !== 'true';
    const typeOptions = ['全部', '电影', '电视剧', '综艺', '动漫', '短剧'];
    let activeType = window.libraryActiveType || sessionStorage.getItem('libraryActiveType') || '';
    if (!typeOptions.includes(activeType)) {
        activeType = '全部';
        if (useOnlyOldApi) {
            const theme = window.currentOldApiFilters && window.currentOldApiFilters.selectedTheme;
            const content = window.currentOldApiFilters && window.currentOldApiFilters.selectedContentType;
            if (theme === '综艺') activeType = '综艺';
            else if (theme === '动画' || theme === '日本动画') activeType = '动漫';
            else if (theme === '短片') activeType = '短剧';
            else if (content === '电视剧') activeType = '电视剧';
            else if (content === '电影') activeType = '电影';
        } else {
            const tags = window.currentSearchPageFilters && window.currentSearchPageFilters.tags;
            if (!tags) activeType = '全部';
            else if (tags === '动画') activeType = '动漫';
            else if (tags === '短片') activeType = '短剧';
            else if (typeOptions.includes(tags)) activeType = tags;
        }
    }
    window.libraryActiveType = activeType;
    tabs.innerHTML = typeOptions.map(function (name) {
        return '<button type="button" role="tab" aria-selected="' + (name === activeType ? 'true' : 'false') + '" class="' + (name === activeType ? 'is-on' : '') + '" data-library-type="' + name + '">' + name + '</button>';
    }).join('');

    const pillDefs = useOnlyOldApi
        ? [
            { key: 'region', label: (window.currentOldApiFilters.selectedRegion || '地区') },
            { key: 'genre', label: (window.currentOldApiFilters.selectedTheme && window.currentOldApiFilters.selectedTheme !== '热门' ? window.currentOldApiFilters.selectedTheme : '类型') },
            { key: 'sort', label: ({ recommend: '排序', time: '最新', rank: '评分最高' }[window.currentOldApiFilters.sort] || '排序') }
        ]
        : [
            { key: 'region', label: (window.currentSearchPageFilters.countries || '地区') },
            { key: 'genre', label: (window.currentSearchPageFilters.genres || '类型') },
            { key: 'sort', label: ({ T: '最热', R: '最新', S: '评分最高' }[window.currentSearchPageFilters.sort] || '排序') }
        ];
    pills.innerHTML = pillDefs.map(function (pill) {
        const on = pill.label !== '地区' && pill.label !== '类型' && pill.label !== '排序';
        return '<button type="button" class="' + (on ? 'is-on' : '') + '" data-library-pill="' + pill.key + '">' + pill.label + '</button>';
    }).join('');

    tabs.onclick = function (event) {
        const button = event.target.closest('[data-library-type]');
        if (!button) return;
        applyLibraryType(button.getAttribute('data-library-type'));
    };
    pills.onclick = function (event) {
        const button = event.target.closest('[data-library-pill]');
        if (!button) return;
        openLibraryFilterSheet(button.getAttribute('data-library-pill'));
    };
}

function applyLibraryType(typeName) {
    const useOnlyOldApi = typeof isDoubanOldApiOnly === 'function' ? isDoubanOldApiOnly() : localStorage.getItem('doubanApiMode') !== 'true';
    window.libraryActiveType = typeName || '全部';
    if (useOnlyOldApi) {
        if (typeName === '电视剧') {
            window.currentOldApiFilters.selectedContentType = '电视剧';
            window.currentOldApiFilters.apiType = 'tv';
            window.currentOldApiFilters.apiTag = '热门';
            window.currentOldApiFilters.selectedTheme = '热门';
        } else {
            window.currentOldApiFilters.selectedContentType = '电影';
            window.currentOldApiFilters.apiType = 'movie';
            window.currentOldApiFilters.apiTag = '电影';
            window.currentOldApiFilters.selectedTheme = typeName === '综艺' ? '综艺' : typeName === '动漫' ? '动画' : typeName === '短剧' ? '短片' : '热门';
        }
        persistLibraryFilterState();
        if (typeof initDoubanFilterControls === 'function') initDoubanFilterControls('douban-filter-controls-area');
        if (typeof applyOldApiFilters === 'function') applyOldApiFilters();
        persistLibraryFilterState();
        renderLibraryChrome();
        return;
    }
    const tagMap = { '全部': '', '电影': '电影', '电视剧': '电视剧', '综艺': '综艺', '动漫': '动画', '短剧': '短片' };
    window.currentSearchPageFilters.tags = tagMap[typeName] || '';
    window.currentSearchPageFilters.start = 0;
    persistLibraryFilterState();
    if (typeof initDoubanFilterControls === 'function') initDoubanFilterControls('douban-filter-controls-area');
    if (typeof applySearchPageFilters === 'function') applySearchPageFilters();
    persistLibraryFilterState();
    renderLibraryChrome();
}

function openLibraryFilterSheet(kind) {
    const sheet = document.getElementById('library-filter-sheet');
    const title = document.getElementById('library-filter-sheet-title');
    const opts = document.getElementById('library-filter-sheet-opts');
    if (!sheet || !title || !opts) return;
    const useOnlyOldApi = typeof isDoubanOldApiOnly === 'function' ? isDoubanOldApiOnly() : localStorage.getItem('doubanApiMode') !== 'true';
    let options = [];
    let current = '';
    if (kind === 'region') {
        title.textContent = '地区';
        options = useOnlyOldApi ? ['全部', '华语', '欧美', '韩国', '日本'] : ['全部', '中国大陆', '美国', '香港', '台湾', '日本', '韩国'];
        current = useOnlyOldApi ? (window.currentOldApiFilters.selectedRegion || '全部') : (window.currentSearchPageFilters.countries || '全部');
    } else if (kind === 'genre') {
        title.textContent = '类型';
        options = ['全部', '喜剧', '爱情', '动作', '科幻', '悬疑', '剧情', '动画'];
        current = useOnlyOldApi ? (window.currentOldApiFilters.selectedTheme || '全部') : (window.currentSearchPageFilters.genres || '全部');
        if (current === '热门') current = '全部';
    } else {
        title.textContent = '排序';
        options = useOnlyOldApi ? ['综合', '最新', '评分最高'] : ['最热', '最新', '评分最高'];
        current = useOnlyOldApi
            ? ({ recommend: '综合', time: '最新', rank: '评分最高' }[window.currentOldApiFilters.sort] || '综合')
            : ({ T: '最热', R: '最新', S: '评分最高' }[window.currentSearchPageFilters.sort] || '最热');
    }
    opts.innerHTML = options.map(function (name) {
        return '<button type="button" class="' + (name === current ? 'is-on' : '') + '" data-library-opt="' + name + '">' + name + '</button>';
    }).join('');
    opts.onclick = function (event) {
        const button = event.target.closest('[data-library-opt]');
        if (!button) return;
        applyLibraryFilter(kind, button.getAttribute('data-library-opt'));
        closeLibraryFilterSheet();
    };
    sheet.hidden = false;
    sheet.classList.remove('hidden');
}

function applyLibraryFilter(kind, value) {
    const useOnlyOldApi = typeof isDoubanOldApiOnly === 'function' ? isDoubanOldApiOnly() : localStorage.getItem('doubanApiMode') !== 'true';
    if (useOnlyOldApi) {
        if (kind === 'region') {
            window.currentOldApiFilters.selectedRegion = value === '全部' ? '' : value;
        } else if (kind === 'genre') {
            window.currentOldApiFilters.selectedTheme = value === '全部' ? '热门' : value;
        } else if (kind === 'sort') {
            window.currentOldApiFilters.sort = value === '最新' ? 'time' : value === '评分最高' ? 'rank' : 'recommend';
        }
        persistLibraryFilterState();
        if (typeof initDoubanFilterControls === 'function') initDoubanFilterControls('douban-filter-controls-area');
        if (typeof applyOldApiFilters === 'function') applyOldApiFilters();
        persistLibraryFilterState();
        renderLibraryChrome();
        return;
    }
    if (kind === 'region') window.currentSearchPageFilters.countries = value === '全部' ? '' : value;
    if (kind === 'genre') window.currentSearchPageFilters.genres = value === '全部' ? '' : value;
    if (kind === 'sort') window.currentSearchPageFilters.sort = value === '最新' ? 'R' : value === '评分最高' ? 'S' : 'T';
    window.currentSearchPageFilters.start = 0;
    persistLibraryFilterState();
    if (typeof initDoubanFilterControls === 'function') initDoubanFilterControls('douban-filter-controls-area');
    if (typeof applySearchPageFilters === 'function') applySearchPageFilters();
    persistLibraryFilterState();
    renderLibraryChrome();
}

function openMineSection(sectionId, title) {
    const home = document.getElementById('mine-home');
    const panel = document.getElementById('mine-panel');
    const titleEl = document.getElementById('mine-panel-title');
    if (!home || !panel) return;
    home.classList.add('hidden');
    panel.classList.remove('hidden');
    if (titleEl) titleEl.textContent = title || '设置';
    document.querySelectorAll('.mine-section').forEach(function (section) {
        section.classList.toggle('is-on', section.id === sectionId);
    });
    window.scrollTo(0, 0);
}

function closeMineSection() {
    const home = document.getElementById('mine-home');
    const panel = document.getElementById('mine-panel');
    if (!home || !panel || panel.classList.contains('hidden')) return false;
    panel.classList.add('hidden');
    home.classList.remove('hidden');
    document.querySelectorAll('.mine-section').forEach(function (section) {
        section.classList.remove('is-on');
    });
    return true;
}

function getSubscriptions() {
    try {
        return JSON.parse(localStorage.getItem('videoSubscriptions') || '[]');
    } catch (error) {
        return [];
    }
}

function saveSubscriptions(items) {
    localStorage.setItem('videoSubscriptions', JSON.stringify(items));
}

function getCurrentSubscribeTarget(title) {
    return {
        title: title || '',
        vodId: window.currentDetailId || '',
        sourceCode: window.currentDetailSourceCode || ''
    };
}

function isSubscribedItem(target) {
    return getSubscriptions().some(function (item) {
        return typeof mediaItemsMatch === 'function' ? mediaItemsMatch(item, target) : item.title === (target && target.title);
    });
}

function syncModalSubscribeButton(title) {
    const button = document.getElementById('modalSubscribeBtn');
    if (!button) return;
    const target = getCurrentSubscribeTarget(title);
    const active = !!(title && isSubscribedItem(target));
    button.textContent = active ? '已追剧' : '追剧';
    button.classList.toggle('is-active', active);
    button.dataset.title = title || '';
}

function toggleCurrentSubscribe() {
    const titleEl = document.getElementById('modalTitle');
    const title = titleEl ? titleEl.textContent.trim() : '';
    if (!title) return;
    const target = getCurrentSubscribeTarget(title);
    const items = getSubscriptions();
    const index = items.findIndex(function (item) {
        return typeof mediaItemsMatch === 'function' ? mediaItemsMatch(item, target) : item.title === title;
    });
    if (index >= 0) {
        items.splice(index, 1);
        if (typeof showToast === 'function') showToast('已取消追剧', 'info');
    } else {
        items.unshift({ title: title, vodId: target.vodId, sourceCode: target.sourceCode, addedAt: Date.now() });
        if (typeof showToast === 'function') showToast('已加入追剧', 'success');
    }
    saveSubscriptions(items);
    syncModalSubscribeButton(title);
    renderSubscriptions();
}

function renderSubscriptions() {
    const listEl = document.getElementById('subscribeList');
    if (!listEl) return;
    const items = getSubscriptions();
    if (!items.length) {
        listEl.innerHTML = '<div class="text-center text-gray-500 py-8">还没有追剧内容。</div>';
        return;
    }
    listEl.innerHTML = items.map(function (item) {
        const safeTitle = typeof escapeHtml === 'function' ? escapeHtml(item.title || '') : (item.title || '');
        const safeVodId = typeof escapeHtml === 'function' ? escapeHtml(item.vodId || '') : (item.vodId || '');
        const safeSource = typeof escapeHtml === 'function' ? escapeHtml(item.sourceCode || '') : (item.sourceCode || '');
        return '<div class="favorite-item" data-action="open-subscribe" data-title="' + safeTitle + '" data-vod-id="' + safeVodId + '" data-source-code="' + safeSource + '">' +
            '<div><div class="favorite-item-title">' + safeTitle + '</div><div class="favorite-item-meta">点击继续观看</div></div>' +
            '<button type="button" data-action="delete-subscribe" data-title="' + safeTitle + '" data-vod-id="' + safeVodId + '" data-source-code="' + safeSource + '" class="text-gray-400">取消</button>' +
            '</div>';
    }).join('');
}

function bindSubscribeActions() {
    const listEl = document.getElementById('subscribeList');
    if (!listEl || listEl.dataset.bound === 'true') return;
    listEl.dataset.bound = 'true';
    listEl.addEventListener('click', function (event) {
        const deleteBtn = event.target.closest('[data-action="delete-subscribe"]');
        if (deleteBtn) {
            const target = {
                title: deleteBtn.getAttribute('data-title') || '',
                vodId: deleteBtn.getAttribute('data-vod-id') || '',
                sourceCode: deleteBtn.getAttribute('data-source-code') || ''
            };
            saveSubscriptions(getSubscriptions().filter(function (item) {
                return !(typeof mediaItemsMatch === 'function' ? mediaItemsMatch(item, target) : item.title === target.title);
            }));
            renderSubscriptions();
            return;
        }
        const row = event.target.closest('[data-action="open-subscribe"]');
        if (!row) return;
        const vodId = row.getAttribute('data-vod-id') || '';
        const sourceCode = row.getAttribute('data-source-code') || '';
        const title = row.getAttribute('data-title') || '';
        if (vodId && sourceCode && typeof showDetails === 'function') {
            showDetails(vodId, title, sourceCode);
        } else if (typeof watchDoubanTitle === 'function') {
            watchDoubanTitle(title);
        }
    });
}

function discoverCardHtml(item) {
    const title = item.title || item.name || '';
    const safeTitle = typeof escapeHtml === 'function' ? escapeHtml(title) : title;
    const cover = typeof normalizeDoubanCoverUrl === 'function' ? normalizeDoubanCoverUrl(item) : (item.cover || '');
    const rate = item.rate || item.rating || '';
    return '<button type="button" class="discover-hcard" data-action="douban-watch" data-title="' + safeTitle + '">' +
        '<span class="discover-hcard-cover">' + (cover ? '<img src="image/nomedia.png?v=yuzhou1" data-cover-url="' + (typeof escapeHtml === 'function' ? escapeHtml(cover) : cover) + '" alt="' + safeTitle + '">' : '') + '</span>' +
        '<b>' + safeTitle + '</b><span>' + (rate ? ('★ ' + rate) : '热播') + '</span></button>';
}

async function loadDiscoverSubjects(tag, type) {
    if (typeof fetchDoubanData !== 'function') return { items: [], error: true };
    const url = 'https://movie.douban.com/j/search_subjects?type=' + encodeURIComponent(type || 'movie') +
        '&tag=' + encodeURIComponent(tag || '热门') + '&sort=recommend&page_limit=8&page_start=0';
    try {
        const data = await fetchDoubanData(url);
        const items = (data && data.subjects) ? data.subjects : [];
        const tauriReady = typeof tauriConstants !== 'undefined' && tauriConstants.invoke;
        if ((!items.length && data && data.error) || (!items.length && !tauriReady)) {
            return { items: [], error: true };
        }
        return { items: items, error: false };
    } catch (error) {
        return { items: [], error: true };
    }
}

function discoverStatusHtml(message, retryAction) {
    return '<div class="discover-status text-gray-400 p-4">' + message +
        (retryAction ? ' <button type="button" class="mine-action-btn" data-discover-retry="' + retryAction + '">重试</button>' : '') +
        '</div>';
}

function fillDiscoverRank(button, items, fallbackTitle) {
    if (!button) return;
    const cover = button.querySelector('.discover-rank-cover');
    const item = items[0];
    if (!cover) return;
    if (!item) {
        cover.innerHTML = '<span class="discover-rank-badge">' + fallbackTitle + '</span>';
        return;
    }
    const image = typeof normalizeDoubanCoverUrl === 'function' ? normalizeDoubanCoverUrl(item) : '';
    cover.innerHTML = (image ? '<img src="image/nomedia.png?v=yuzhou1" data-cover-url="' + (typeof escapeHtml === 'function' ? escapeHtml(image) : image) + '" alt="">' : '') +
        '<span class="discover-rank-badge">' + fallbackTitle + '</span>';
    if (typeof hydrateCoverImages === 'function') hydrateCoverImages(cover);
}

function renderDiscoverFromCache(cache) {
    fillDiscoverRank(document.querySelector('[data-discover-rank="hot"]'), cache.hot, '热播');
    fillDiscoverRank(document.querySelector('[data-discover-rank="new"]'), cache.newest, '新片');
    fillDiscoverRank(document.querySelector('[data-discover-rank="rating"]'), cache.rated, '口碑');
    const banner = document.getElementById('discover-topic-banner');
    const bannerItem = cache.scifi[0] || cache.hot[0];
    if (banner && bannerItem) {
        const image = typeof normalizeDoubanCoverUrl === 'function' ? normalizeDoubanCoverUrl(bannerItem) : '';
        banner.dataset.title = bannerItem.title || '';
        const titleEl = banner.querySelector('.discover-topic-copy b');
        const copyEl = banner.querySelector('.discover-topic-copy em');
        if (titleEl) titleEl.textContent = bannerItem.title ? ('科幻片单 · ' + bannerItem.title) : '周末科幻片单';
        if (copyEl) copyEl.textContent = '从热门科幻里挑几部连看';
        const img = banner.querySelector('img');
        if (img && image) {
            img.hidden = false;
            img.setAttribute('data-cover-url', image);
            if (typeof hydrateCoverImages === 'function') hydrateCoverImages(banner);
        }
    }
    const watching = document.getElementById('discover-watching');
    const watchingItems = cache.hot.concat(cache.newest).slice(0, 8);
    if (watching) {
        watching.dataset.loaded = 'true';
        watching.innerHTML = watchingItems.length
            ? watchingItems.map(discoverCardHtml).join('')
            : discoverStatusHtml(cache.error ? '发现内容加载失败' : '暂时没有发现内容', cache.error ? 'page' : '');
        if (typeof hydrateCoverImages === 'function') hydrateCoverImages(watching);
    }
    const topicCards = document.getElementById('discover-topic-cards');
    if (topicCards && !topicCards.dataset.topicLocked) {
        const topicItems = cache.rated.concat(cache.hot).slice(0, 4);
        topicCards.innerHTML = topicItems.length
            ? topicItems.map(discoverCardHtml).join('')
            : discoverStatusHtml(cache.error ? '话题内容加载失败' : '暂时没有话题内容', cache.error ? 'page' : '');
        if (typeof hydrateCoverImages === 'function') hydrateCoverImages(topicCards);
    }
}

async function initDiscoverPage(forceReload) {
    const cacheTtl = 10 * 60 * 1000;
    if (!forceReload && window.__discoverCache && (Date.now() - window.__discoverCache.at) < cacheTtl) {
        renderDiscoverFromCache(window.__discoverCache);
        return;
    }
    const watching = document.getElementById('discover-watching');
    const topicCards = document.getElementById('discover-topic-cards');
    if (watching && !watching.dataset.loaded) {
        watching.innerHTML = '<div class="text-gray-400 p-4">正在加载...</div>';
    }
    const hotResult = await loadDiscoverSubjects('热门', 'movie');
    const newestResult = await loadDiscoverSubjects('最新', 'movie');
    const ratedResult = await loadDiscoverSubjects('豆瓣高分', 'movie');
    const scifiResult = await loadDiscoverSubjects('科幻', 'movie');
    window.__discoverCache = {
        at: Date.now(),
        hot: hotResult.items,
        newest: newestResult.items,
        rated: ratedResult.items,
        scifi: scifiResult.items,
        error: hotResult.error && newestResult.error && ratedResult.error
    };
    renderDiscoverFromCache(window.__discoverCache);
}

function bindDiscoverChips() {
    const chips = document.getElementById('discover-chips');
    if (!chips || chips.dataset.bound === 'true') return;
    chips.dataset.bound = 'true';
    chips.addEventListener('click', async function (event) {
        const button = event.target.closest('button[data-topic]');
        if (!button) return;
        chips.querySelectorAll('button').forEach(function (item) { item.classList.remove('is-on'); });
        button.classList.add('is-on');
        const topicCards = document.getElementById('discover-topic-cards');
        if (!topicCards) return;
        topicCards.dataset.topicLocked = 'true';
        topicCards.innerHTML = '<div class="text-gray-400 p-4">正在加载...</div>';
        const result = await loadDiscoverSubjects(button.getAttribute('data-topic'), 'movie');
        topicCards.innerHTML = result.items.length
            ? result.items.slice(0, 4).map(discoverCardHtml).join('')
            : discoverStatusHtml(result.error ? '话题内容加载失败' : '暂时没有话题内容', result.error ? 'topic' : '');
        if (typeof hydrateCoverImages === 'function') hydrateCoverImages(topicCards);
    });
}

function bindDiscoverRetry() {
    document.addEventListener('click', function (event) {
        const retryBtn = event.target.closest('[data-discover-retry]');
        if (!retryBtn) return;
        const kind = retryBtn.getAttribute('data-discover-retry');
        if (kind === 'page') {
            window.__discoverCache = null;
            initDiscoverPage(true);
            return;
        }
        const activeChip = document.querySelector('#discover-chips button.is-on');
        if (activeChip) activeChip.click();
    });
}

function bindPlaybackSettings() {
    const select = document.getElementById('defaultPlaybackRate');
    if (!select || select.dataset.bound === 'true') return;
    select.dataset.bound = 'true';
    select.value = localStorage.getItem('defaultPlaybackRate') || '1';
    select.addEventListener('change', function () {
        localStorage.setItem('defaultPlaybackRate', select.value || '1');
        if (typeof showToast === 'function') showToast('默认倍速已保存', 'success');
    });
}

document.addEventListener('DOMContentLoaded', function () {
    const versionEl = document.getElementById('appVersionLabel');
    if (versionEl) {
        const version = window.APP_VERSION || (window.SITE_CONFIG && SITE_CONFIG.version) || '';
        versionEl.textContent = version ? '版本 ' + version : '';
    }
    bindDiscoverChips();
    bindDiscoverRetry();
    bindSubscribeActions();
    bindPlaybackSettings();
    if (typeof renderLibraryChrome === 'function') renderLibraryChrome();
    const originalShowDetails = window.showDetails;
    if (typeof originalShowDetails === 'function' && !originalShowDetails.__spaceUiWrapped) {
        const wrapped = async function () {
            const result = await originalShowDetails.apply(this, arguments);
            const titleEl = document.getElementById('modalTitle');
            syncModalSubscribeButton(titleEl ? titleEl.textContent.trim() : '');
            return result;
        };
        wrapped.__spaceUiWrapped = true;
        window.showDetails = wrapped;
    }
});
