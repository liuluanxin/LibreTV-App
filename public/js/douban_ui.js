// Douban UI rendering helpers.

console.log('douban_ui.js loaded');

const doubanCoverCache = new Map();
const DOUBAN_COVER_PLACEHOLDER = 'image/nomedia.png?v=yuzhou1';

function normalizeDoubanCoverUrl(itemOrUrl) {
    let coverImage = '';
    if (typeof itemOrUrl === 'string') {
        coverImage = itemOrUrl;
    } else if (itemOrUrl) {
        coverImage = itemOrUrl.cover_url || itemOrUrl.cover || '';
    }
    if (coverImage && coverImage.includes('doubanio.com')) {
        coverImage = coverImage.replace(/@.*?$/, '');
    }
    return coverImage;
}

function getTauriInvoke() {
    if (typeof tauriConstants !== 'undefined' && tauriConstants.invoke) {
        return tauriConstants.invoke;
    }
    if (window.__TAURI_INTERNALS__ && typeof window.__TAURI_INTERNALS__.invoke === 'function') {
        return window.__TAURI_INTERNALS__.invoke;
    }
    if (window.__TAURI__ && window.__TAURI__.core && typeof window.__TAURI__.core.invoke === 'function') {
        return window.__TAURI__.core.invoke;
    }
    return null;
}

async function loadCoverImage(img) {
    if (!img) return;
    const coverUrl = img.getAttribute('data-cover-url');
    if (!coverUrl || coverUrl === DOUBAN_COVER_PLACEHOLDER) return;

    if (doubanCoverCache.has(coverUrl)) {
        img.src = doubanCoverCache.get(coverUrl);
        return;
    }

    const invoke = getTauriInvoke();
    if (!invoke) {
        img.src = coverUrl;
        return;
    }

    try {
        const result = await invoke('fetch_image', { url: coverUrl });
        if (result && result.base64) {
            const dataUrl = `data:${result.content_type || 'image/jpeg'};base64,${result.base64}`;
            doubanCoverCache.set(coverUrl, dataUrl);
            img.src = dataUrl;
            return;
        }
    } catch (error) {
        console.warn('[Cover] Failed to load poster:', coverUrl, error);
    }

    img.src = DOUBAN_COVER_PLACEHOLDER;
    img.classList.add('object-contain');
}

function hydrateCoverImages(root) {
    const scope = root || document;
    scope.querySelectorAll('img[data-cover-url]').forEach(img => {
        loadCoverImage(img);
    });
}

let homeHeroItems = [];
let homeHeroIndex = 0;
let homeHeroTimer = null;
let homeHeroSectionTitle = '今日推荐';

function stopHomeHeroAutoplay() {
    if (homeHeroTimer) {
        clearInterval(homeHeroTimer);
        homeHeroTimer = null;
    }
}

function startHomeHeroAutoplay() {
    stopHomeHeroAutoplay();
    if (homeHeroItems.length < 2) return;
    homeHeroTimer = setInterval(() => {
        homeHeroIndex = (homeHeroIndex + 1) % homeHeroItems.length;
        renderHomeHeroSlide();
    }, 5000);
}

function renderHomeHeroSlide() {
    const hero = document.getElementById('home-hero');
    const item = homeHeroItems[homeHeroIndex];
    if (!hero || !item) return;
    const safeTitle = escapeHtml(item.title || '今日推荐');
    const safeRate = escapeHtml(item.rate || '');
    const coverImage = normalizeDoubanCoverUrl(item);
    const hasCover = !!coverImage && coverImage !== DOUBAN_COVER_PLACEHOLDER;
    const ratingHtml = safeRate ? `<span class="cinema-hero-rate">★ ${safeRate}</span>` : '';
    const dotsHtml = homeHeroItems.length > 1
        ? `<div class="cinema-hero-dots">${homeHeroItems.map((_, index) => `<button type="button" class="cinema-hero-dot${index === homeHeroIndex ? ' cinema-hero-dot-active' : ''}" data-hero-index="${index}" aria-label="第${index + 1}张推荐"></button>`).join('')}</div>`
        : '';
    hero.innerHTML = `
        <div class="cinema-hero-media ${hasCover ? '' : 'cinema-hero-fallback'}">
            ${hasCover ? `<img src="${DOUBAN_COVER_PLACEHOLDER}" data-cover-url="${escapeHtml(coverImage)}" alt="${safeTitle}" referrerpolicy="no-referrer">` : ''}
        </div>
        <div class="cinema-hero-overlay">
            <div class="cinema-hero-title">${safeTitle}</div>
            <div class="cinema-hero-subtitle">${escapeHtml(homeHeroSectionTitle || '今日推荐')}</div>
            <div class="cinema-hero-meta">${ratingHtml}</div>
        </div>
        <button type="button" class="cinema-hero-play" data-action="douban-watch" data-title="${escapeHtml(item.title || '')}" aria-label="播放">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5z"/></svg>
        </button>
        ${dotsHtml}
    `;
    hero.dataset.action = 'douban-watch';
    hero.dataset.title = item.title || '';
    hydrateCoverImages(hero);
}

function showHomeHeroSlide(index) {
    if (!homeHeroItems.length) return;
    homeHeroIndex = ((index % homeHeroItems.length) + homeHeroItems.length) % homeHeroItems.length;
    renderHomeHeroSlide();
    startHomeHeroAutoplay();
}

function renderHomeHero(item, sectionTitle) {
    renderHomeHeroCarousel(item ? [item] : [], sectionTitle);
}

function renderHomeHeroCarousel(items, sectionTitle) {
    const list = Array.isArray(items) ? items.filter(item => item && item.title).slice(0, 6) : [];
    if (!list.length) return;
    homeHeroItems = list;
    homeHeroIndex = 0;
    homeHeroSectionTitle = sectionTitle || '今日推荐';
    renderHomeHeroSlide();
    startHomeHeroAutoplay();
}

function resetHomeHero(message) {
    const hero = document.getElementById('home-hero');
    if (!hero) return;
    stopHomeHeroAutoplay();
    homeHeroItems = [];
    homeHeroIndex = 0;
    hero.removeAttribute('data-action');
    hero.removeAttribute('data-title');
    hero.innerHTML = `<div class="cinema-hero-placeholder">${escapeHtml(message || '正在准备今日推荐...')}</div>`;
}

function fillSearchInput(title) {
    if (!title) return;
    const safeTitle = title.replace(/</g, '<').replace(/>/g, '>').replace(/"/g, '"');
    const input = document.getElementById('searchInput');
    if (input) {
        input.value = safeTitle;
        input.focus();
        showToast('已填充搜索内容，点击搜索按钮开始搜索', 'info');
    }
}

function fillAndSearch(title) {
    if (!title) return;
    const safeTitle = title.replace(/</g, '<').replace(/>/g, '>').replace(/"/g, '"');
    const input = document.getElementById('searchInput');
    if (input) {
        input.value = safeTitle;
        search(); 
    }
}

// Note: fillAndSearchWithDouban depends on global 'selectedAPIs', 'updateSelectedAPIs', 
// 'activeDoubanSearchFilterTag', 'currentDoubanSearchFilterPageStart', 
// 'noMoreDoubanSearchFilterItems', 'isLoadingDoubanSearchFilterItems', 'search', 'navigateToTab'
// These will need to be accessible or passed.
async function fillAndSearchWithDouban(title) {
    if (!title) return;
    const safeTitle = title.replace(/</g, '<').replace(/>/g, '>').replace(/"/g, '"');
    if (typeof selectedAPIs !== 'undefined' && !selectedAPIs.includes('dbzy')) {
        const doubanCheckbox = document.querySelector('input[id="api_dbzy"]');
        if (doubanCheckbox) {
            doubanCheckbox.checked = true;
            if (typeof updateSelectedAPIs === 'function') updateSelectedAPIs();
            else { selectedAPIs.push('dbzy'); localStorage.setItem('selectedAPIs', JSON.stringify(selectedAPIs));
                   const countEl = document.getElementById('selectedApiCount'); if (countEl) countEl.textContent = selectedAPIs.length; }
            showToast('已自动选择豆瓣资源API', 'info');
        }
    }
    const input = document.getElementById('searchInput');
    if (input) {
        input.value = safeTitle;
        
        if (typeof navigateToTab === 'function') navigateToTab('home');
        if (typeof openHomeSearch === 'function') openHomeSearch();
        
        // These globals will be managed by douban_logic.js
        if (typeof activeDoubanSearchFilterTag !== 'undefined') activeDoubanSearchFilterTag = '';
        if (typeof currentDoubanSearchFilterPageStart !== 'undefined') currentDoubanSearchFilterPageStart = 0;
        if (typeof noMoreDoubanSearchFilterItems !== 'undefined') noMoreDoubanSearchFilterItems = true; 
        if (typeof isLoadingDoubanSearchFilterItems !== 'undefined') isLoadingDoubanSearchFilterItems = false;

        const resultsDiv = document.getElementById('results');
        if (resultsDiv) {
            resultsDiv.className = 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4';
        }

        await search(); 
        
        if (window.innerWidth <= 768) window.scrollTo({ top: 0, behavior: 'smooth' });
    }
}


// Renders the new comprehensive top navigation tag bar on the homepage.
// Accepts a list of tag configurations.
// Accepts forceMainView flag: if true, it ensures the main home page is shown and does not auto-navigate to a category.
// Depends on: doubanCurrentTag (global from douban_logic.js), navigateToCategoryView (global from douban_logic.js)
function renderDoubanTags(tagsToRender = [], forceMainView = false) { 
    const tagContainer = document.getElementById('douban-tags');
    if (!tagContainer) return;
    tagContainer.innerHTML = ''; 
    const fragment = document.createDocumentFragment();

    let currentActiveTagTitle;
    // 当 forceMainView 为 true 时，我们不希望任何特定分类标签被激活。
    // window.doubanCurrentTag 在这种情况下是 '__HOME__'。
    if (forceMainView || window.doubanCurrentTag === '__HOME__') {
        currentActiveTagTitle = '首页';
    } else {
        currentActiveTagTitle = window.doubanCurrentTag || (tagsToRender.length > 0 ? tagsToRender[0].title : '');
        // 确保 currentActiveTagTitle 在 tagsToRender 中有效，否则默认为第一个
        if (!tagsToRender.some(t => t.title === currentActiveTagTitle) && tagsToRender.length > 0) {
            currentActiveTagTitle = tagsToRender[0].title;
        }
    }
    
    tagsToRender.forEach(tagConfig => {
        const btn = document.createElement('button');
        btn.className = tagConfig.title === currentActiveTagTitle ? 'home-category-tab home-category-tab-active' : 'home-category-tab';
        btn.textContent = tagConfig.title;
        
        btn.onclick = function() {
            const pageHome = document.getElementById('page-home');
            const categoryViewPage = document.getElementById('page-category-view');

            if (tagConfig.home) {
                if (pageHome) pageHome.classList.remove('hidden');
                if (categoryViewPage) categoryViewPage.classList.add('hidden');
                document.querySelectorAll('#bottomNav .nav-item').forEach(item => {
                    item.classList.remove('active');
                    if (item.dataset.page === 'home') item.classList.add('active');
                });
                sessionStorage.setItem('activeTab', 'home');
                if (typeof showHomeMainFeed === 'function') showHomeMainFeed();
                window.doubanCurrentTag = '__HOME__';
                if (typeof initHomePageDoubanContent === 'function') initHomePageDoubanContent();
                window.scrollTo(0, 0);
                renderDoubanTags(tagsToRender, true);
                return;
            }

            window.doubanCurrentTag = tagConfig.title;
            if (typeof openHomeChannel === 'function') {
                openHomeChannel(tagConfig);
            }
            renderDoubanTags(tagsToRender, false);
        };
        fragment.appendChild(btn);
    });
    tagContainer.appendChild(fragment);

    // 自动导航逻辑:
    // 只有当不是 forceMainView (即 doubanCurrentTag 不是 '__HOME__') 
    // 并且 currentActiveTagTitle 是一个有效的分类标签时，才尝试自动导航。
    if (!forceMainView && window.doubanCurrentTag !== '__HOME__' && currentActiveTagTitle && currentActiveTagTitle !== '首页') {
        const homePage = document.getElementById('page-home');
        const channelVisible = typeof isHomeChannelVisible === 'function' && isHomeChannelVisible();
        if (homePage && !homePage.classList.contains('hidden') && !channelVisible) {
            const activeTagConfig = tagsToRender.find(t => t.title === currentActiveTagTitle);
            if (activeTagConfig && typeof openHomeChannel === 'function') {
                openHomeChannel(activeTagConfig);
            }
        }
    }
}

// Depends on: PROXY_URL (global or from config.js), fillAndSearchWithDouban (in this file)
function renderDoubanCardsAsCarousel(data, carouselTrackElement, type, tagForContext) {
    if (!carouselTrackElement) return;
    const fragment = document.createDocumentFragment();
    if (!data || !data.subjects || !Array.isArray(data.subjects) || data.subjects.length === 0) { 
        carouselTrackElement.innerHTML = `<div class="text-gray-400 p-4">暂无内容</div>`;
        return;
    }
    data.subjects.forEach(item => { 
        const card = document.createElement("div");
        card.className = "cinema-poster-card";
        const safeTitle = escapeHtml(item.title || '');
        const safeRate = escapeHtml(item.rate || "暂无");
        const originalCoverUrl = normalizeDoubanCoverUrl(item) || DOUBAN_COVER_PLACEHOLDER;
        card.dataset.action = 'douban-watch';
        card.dataset.title = item.title || '';
        card.innerHTML = `
            <div class="cinema-poster-cover">
                <img src="${DOUBAN_COVER_PLACEHOLDER}" data-cover-url="${escapeHtml(originalCoverUrl)}" alt="${safeTitle}"
                    loading="lazy" referrerpolicy="no-referrer">
                <div class="cinema-poster-overlay">
                    <span>${safeTitle}</span>
                    <span class="cinema-poster-rate">${safeRate === '暂无' ? '' : '★ ' + safeRate}</span>
                </div>
            </div>
            <div class="cinema-poster-title" title="${safeTitle}">${safeTitle}</div>
            <div class="cinema-poster-meta">${safeRate === '暂无' ? '最新上线' : '评分 ' + safeRate}</div>
        `;
        fragment.appendChild(card);
    });
    carouselTrackElement.innerHTML = ""; 
    carouselTrackElement.appendChild(fragment);
    hydrateCoverImages(carouselTrackElement);
}

// Depends on: PROXY_URL (global or from config.js), fillAndSearchWithDouban (in this file)
function renderCategoryGridCards(data, gridContainer) {
    if (!gridContainer) return;
    const fragment = document.createDocumentFragment();
    if (!data || !data.subjects || !Array.isArray(data.subjects) || data.subjects.length === 0) {
        if (gridContainer.innerHTML === '' || gridContainer.innerHTML.includes('正在加载')) { 
            gridContainer.innerHTML = '<p class="col-span-full text-center text-gray-500 py-8">此分类下暂无内容</p>';
        }
        return;
    }
    data.subjects.forEach(item => { 
        const card = document.createElement("div");
        card.className = "cinema-poster-card cinema-grid-card";
        const safeTitle = escapeHtml(item.title || '');
        const safeRate = escapeHtml(item.rate || "暂无");
        const coverImage = normalizeDoubanCoverUrl(item) || DOUBAN_COVER_PLACEHOLDER;
        card.dataset.action = 'douban-watch';
        card.dataset.title = item.title || '';

        card.innerHTML = `
            <div class="cinema-poster-cover">
                <img src="${DOUBAN_COVER_PLACEHOLDER}" data-cover-url="${escapeHtml(coverImage)}" alt="${safeTitle}"
                     loading="lazy" referrerpolicy="no-referrer">
                <div class="cinema-poster-overlay">
                    <span>${safeTitle}</span>
                    <span class="cinema-poster-rate">${safeRate === '暂无' ? '' : '★ ' + safeRate}</span>
                </div>
            </div>
            <div class="cinema-poster-title" title="${safeTitle}">${safeTitle}</div>
            <div class="cinema-poster-meta">${safeRate === '暂无' ? '最新上线' : '评分 ' + safeRate}</div>
        `;
        fragment.appendChild(card);
    });
    gridContainer.appendChild(fragment);
    hydrateCoverImages(gridContainer);
}

// Depends on: PROXY_URL (global or from config.js), watchDoubanTitle (in this file)
function renderDoubanSearchResultsGrid(data, gridContainer) {
    if (!gridContainer) return;
    const fragment = document.createDocumentFragment();

    if (!data || !data.subjects || !Array.isArray(data.subjects) || data.subjects.length === 0) {
        return;
    }

    data.subjects.forEach(item => {
        const card = document.createElement("div");
        card.className = "cinema-poster-card cinema-grid-card";
        const safeTitle = escapeHtml(item.title || '');
        const safeRate = escapeHtml(item.rate || "暂无");
        const coverImage = normalizeDoubanCoverUrl(item) || DOUBAN_COVER_PLACEHOLDER;
        card.dataset.action = 'douban-watch';
        card.dataset.title = item.title || '';

        card.innerHTML = `
            <div class="cinema-poster-cover">
                <img src="${DOUBAN_COVER_PLACEHOLDER}" data-cover-url="${escapeHtml(coverImage)}" alt="${safeTitle}"
                     loading="lazy" referrerpolicy="no-referrer">
                <div class="cinema-poster-overlay">
                    <span>${safeTitle}</span>
                    <span class="cinema-poster-rate">${safeRate === '暂无' ? '' : '★ ' + safeRate}</span>
                </div>
            </div>
            <div class="cinema-poster-title" title="${safeTitle}">${safeTitle}</div>
            <div class="cinema-poster-meta">${safeRate === '暂无' ? '最新上线' : '评分 ' + safeRate}</div>
        `;
        fragment.appendChild(card);
    });
    gridContainer.appendChild(fragment);
    hydrateCoverImages(gridContainer);
}

function normalizeWatchTitle(title) {
    return String(title || '').replace(/\s+/g, '').toLowerCase();
}

function pickBestWatchMatch(results, title) {
    const target = normalizeWatchTitle(title);
    const visible = typeof filterSearchResults === 'function' ? filterSearchResults(results) : results;
    if (!visible.length) return null;
    const exact = visible.find(item => normalizeWatchTitle(item.vod_name) === target);
    if (exact) return exact;
    return visible.find(item => {
        const name = normalizeWatchTitle(item.vod_name);
        return name.includes(target) || target.includes(name);
    }) || null;
}

async function watchDoubanTitle(title) {
    const query = String(title || '').trim().substring(0, (typeof SECURITY_CONFIG !== 'undefined' && SECURITY_CONFIG.maxQueryLength) || 100);
    if (!query) return;

    if (window.isPasswordProtected && window.isPasswordVerified) {
        if (window.isPasswordProtected() && !window.isPasswordVerified()) {
            if (typeof showPasswordModal === 'function') showPasswordModal();
            return;
        }
    }

    if (typeof selectedAPIs === 'undefined' || !selectedAPIs.length) {
        if (typeof showToast === 'function') showToast('请至少选择一个API源', 'warning');
        return;
    }

    if (typeof showLoading === 'function') showLoading('正在准备播放...');

    try {
        const sourceResults = await Promise.all(selectedAPIs.map(async apiId => {
            try {
                return typeof searchSource === 'function' ? await searchSource(apiId, query) : [];
            } catch (error) {
                console.warn('筛选页查找播放源失败:', apiId, error);
                return [];
            }
        }));
        const match = pickBestWatchMatch(sourceResults.flat(), query);
        if (!match || !match.vod_id) {
            if (typeof hideLoading === 'function') hideLoading();
            if (typeof showToast === 'function') showToast('没有找到可播放的资源', 'warning');
            return;
        }

        if (typeof showDetails !== 'function') {
            if (typeof hideLoading === 'function') hideLoading();
            return;
        }

        await showDetails(String(match.vod_id), match.vod_name || query, match.source_code);
        const episodeButtons = document.querySelectorAll('#modal [data-action="play-episode"]');
        if (episodeButtons.length === 1) {
            episodeButtons[0].click();
        }
    } catch (error) {
        console.error('筛选页直接播放失败:', error);
        if (typeof hideLoading === 'function') hideLoading();
        if (typeof showToast === 'function') showToast('打开视频失败，请稍后重试', 'error');
    }
}

// Parts of loadNextBatchOfHomePageTags related to DOM creation will be moved here or called from here.
// For example, a function like:
// function createHomePageTagSectionUI(tagConfig, recommendationsContainer, bottomSpinner) { ... }
// function updateHomePageGridWithResults(gridContainer, data, tagConfig) { ... }
// function updateHomePageBottomSpinner(bottomSpinner, noMoreHomePageTags) { ... }
