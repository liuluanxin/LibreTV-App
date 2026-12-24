// This file will contain functions responsible for rendering UI elements for Douban features.
// Functions to be moved here include:
// - renderDoubanMovieTvSwitch
// - renderDoubanTags
// - renderCategoryGridCards
// - renderDoubanSearchResultsGrid
// - Parts of loadNextBatchOfHomePageTags related to DOM creation
// - UI helpers for the new filter system

console.log('douban_ui.js loaded');

const doubanCoverCache = new Map();
const DOUBAN_COVER_PLACEHOLDER = 'image/nomedia.png';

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

function renderHomeHero(item, sectionTitle) {
    const hero = document.getElementById('home-hero');
    if (!hero || !item) return;
    const safeTitle = escapeHtml(item.title || '今日推荐');
    const safeRate = escapeHtml(item.rate || '');
    const coverImage = normalizeDoubanCoverUrl(item);
    const hasCover = !!coverImage && coverImage !== DOUBAN_COVER_PLACEHOLDER;
    const safeYear = escapeHtml(item.year || '');
    const ratingHtml = safeRate ? `<span class="cinema-hero-rate">★ ${safeRate}</span>` : '';
    const yearHtml = safeYear ? `<span class="cinema-hero-year">${safeYear}</span>` : '';
    hero.innerHTML = `
        <div class="cinema-hero-media ${hasCover ? '' : 'cinema-hero-fallback'}">
            ${hasCover ? `<img src="${DOUBAN_COVER_PLACEHOLDER}" data-cover-url="${escapeHtml(coverImage)}" alt="${safeTitle}" referrerpolicy="no-referrer">` : ''}
        </div>
        <div class="cinema-hero-overlay">
            <div class="cinema-hero-title">${safeTitle}</div>
            <div class="cinema-hero-subtitle">${escapeHtml(sectionTitle || '今日推荐')}</div>
            <div class="cinema-hero-meta">
                <span>${ratingHtml}</span>
                ${yearHtml}
            </div>
        </div>
    `;
    hero.dataset.action = 'douban-search';
    hero.dataset.title = item.title || '';
    hydrateCoverImages(hero);
}

function resetHomeHero(message) {
    const hero = document.getElementById('home-hero');
    if (!hero) return;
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


// Depends on: doubanMovieTvCurrentSwitch, doubanCurrentTag, renderDoubanTags, initHomePageDoubanContent (from douban_logic.js)
function renderDoubanMovieTvSwitch() {
    const movieToggle = document.getElementById('douban-movie-toggle');
    const tvToggle = document.getElementById('douban-tv-toggle');
    if (!movieToggle || !tvToggle) return;
    const switchType = (newType) => {
        if (doubanMovieTvCurrentSwitch !== newType) {
            doubanMovieTvCurrentSwitch = newType;
            doubanCurrentTag = '热门'; 
            movieToggle.classList.toggle('bg-pink-600', newType === 'movie');
            movieToggle.classList.toggle('text-white', newType === 'movie');
            movieToggle.classList.toggle('text-gray-300', newType !== 'movie');
            tvToggle.classList.toggle('bg-pink-600', newType === 'tv');
            tvToggle.classList.toggle('text-white', newType === 'tv');
            tvToggle.classList.toggle('text-gray-300', newType !== 'tv');
            renderDoubanTags(); // This function itself will be in this file
            if (typeof initHomePageDoubanContent === 'function') initHomePageDoubanContent(); 
        }
    };
    movieToggle.addEventListener('click', () => switchType('movie'));
    tvToggle.addEventListener('click', () => switchType('tv'));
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
        currentActiveTagTitle = '推荐';
    } else {
        currentActiveTagTitle = window.doubanCurrentTag || (tagsToRender.length > 0 ? tagsToRender[0].title : '');
        // 确保 currentActiveTagTitle 在 tagsToRender 中有效，否则默认为第一个
        if (!tagsToRender.some(t => t.title === currentActiveTagTitle) && tagsToRender.length > 0) {
            currentActiveTagTitle = tagsToRender[0].title;
        }
    }
    
    tagsToRender.forEach(tagConfig => {
        const btn = document.createElement('button');
        let btnClass = 'py-1.5 px-3.5 rounded text-sm font-medium transition-all duration-300 border ';
        
        // 如果 currentActiveTagTitle 是特殊值 '__HOME_ACTIVE_TAG__'，则没有标签是活动的。
        // 否则，正常比较 tagConfig.title 和 currentActiveTagTitle。
        btnClass += tagConfig.title === currentActiveTagTitle ? 'cinema-chip cinema-chip-active' : 'cinema-chip';
        btn.className = btnClass;
        btn.textContent = tagConfig.title;
        
        btn.onclick = function() {
            // ... (onclick 逻辑基本保持不变，但需要注意 currentActiveTagTitle 的新含义) ...
            const pageHome = document.getElementById('page-home');
            const categoryViewPage = document.getElementById('page-category-view');
            const isOnCategoryView = categoryViewPage && !categoryViewPage.classList.contains('hidden');

            // 如果点击的是当前已激活的标签 (且不是特殊首页状态)，或者是在首页状态下点击了某个标签
            // 这里的逻辑需要调整以适应 __HOME_ACTIVE_TAG__
            if (tagConfig.home) {
                if (pageHome) pageHome.classList.remove('hidden');
                if (categoryViewPage) categoryViewPage.classList.add('hidden');
                document.querySelectorAll('#bottomNav .nav-item').forEach(item => {
                    item.classList.remove('active');
                    if (item.dataset.page === 'home') item.classList.add('active');
                });
                sessionStorage.setItem('activeTab', 'home');
                window.doubanCurrentTag = '__HOME__';
                if (typeof initHomePageDoubanContent === 'function') initHomePageDoubanContent();
                window.scrollTo(0, 0);
                renderDoubanTags(tagsToRender, true);
                return;
            }

            let isClickingCurrentActive = tagConfig.title === currentActiveTagTitle;

            if (isOnCategoryView && isClickingCurrentActive) {
                // 点击已激活的分类标签 -> 返回主页瀑布流
                if (pageHome) pageHome.classList.remove('hidden');
                if (categoryViewPage) categoryViewPage.classList.add('hidden');
                
                document.querySelectorAll('#bottomNav .nav-item').forEach(item => {
                    item.classList.remove('active');
                    if (item.dataset.page === 'home') item.classList.add('active');
                });
                sessionStorage.setItem('activeTab', 'home');
                window.doubanCurrentTag = '__HOME__'; // 返回主页时，设置特殊标记
                if (typeof initHomePageDoubanContent === 'function') initHomePageDoubanContent();
                window.scrollTo(0,0);
                sessionStorage.removeItem('homePageState');
                if(typeof saveHomePageState === 'function') saveHomePageState(); // 保存新的主页状态
                renderDoubanTags(tagsToRender, true); // 重新渲染标签，并标记为强制主页视图
            } else {
                // 导航到新的分类视图 (或者从主页瀑布流导航到分类视图)
                window.doubanCurrentTag = tagConfig.title; 
                if (typeof navigateToCategoryView === 'function') {
                    navigateToCategoryView(tagConfig.title, tagConfig.typeForCatView, tagConfig);
                }
                renderDoubanTags(tagsToRender, false); // 重新渲染标签，非强制主页视图
            }
        };
        fragment.appendChild(btn);
    });
    tagContainer.appendChild(fragment);

    // 自动导航逻辑:
    // 只有当不是 forceMainView (即 doubanCurrentTag 不是 '__HOME__') 
    // 并且 currentActiveTagTitle 是一个有效的分类标签时，才尝试自动导航。
    if (!forceMainView && window.doubanCurrentTag !== '__HOME__' && currentActiveTagTitle && currentActiveTagTitle !== '推荐') {
        const categoryViewPage = document.getElementById('page-category-view');
        if ((!categoryViewPage || categoryViewPage.classList.contains('hidden'))) {
            const homePage = document.getElementById('page-home');
            if (homePage && !homePage.classList.contains('hidden')) {
                const activeTagConfig = tagsToRender.find(t => t.title === currentActiveTagTitle);
                if (activeTagConfig && typeof navigateToCategoryView === 'function') {
                    navigateToCategoryView(activeTagConfig.title, activeTagConfig.typeForCatView, activeTagConfig);
                }
            }
        }
    }
}

// Depends on: fetchDoubanData (from douban_api.js), renderDoubanCardsAsCarousel (in this file)
function renderCarouselRow(categoryTitle, tag, type, sort = 'recommend', pageLimit = 10, pageStart = 0) {
    console.warn("renderCarouselRow called, but home page now uses waterfall. Check if this call is still needed.");
    const mainContainer = document.getElementById("douban-recommendations-container"); 
    if (!mainContainer) return;
    const sectionId = `carousel-section-${type}-${categoryTitle.replace(/[^a-zA-Z0-9]/g, '-')}-${tag.replace(/[^a-zA-Z0-9]/g, '-')}`;
    let section = document.getElementById(sectionId);
    if (!section) {
        section = document.createElement('section');
        section.id = sectionId;
        section.className = 'carousel-section space-y-3'; 
        mainContainer.appendChild(section);
    }
    const safeCategoryTitle = categoryTitle.replace(/</g, '<').replace(/>/g, '>');
    section.innerHTML = `
        <div class="flex justify-between items-center px-1">
            <h2 class="text-xl font-semibold text-white">${safeCategoryTitle}</h2>
        </div>
        <div class="carousel-container overflow-x-auto pb-2">
            <div id="carousel-track-${sectionId}" class="carousel-track flex space-x-3">
                <div class="text-gray-400 p-4">加载中...</div>
            </div>
        </div>`;
    const carouselTrack = section.querySelector(`#carousel-track-${sectionId}`);
    const doubanApiBase = 'https://movie.douban.com'; // This might move to douban_api.js as a constant
    const targetUrl = `${doubanApiBase}/j/search_subjects?type=${type}&tag=${encodeURIComponent(tag)}&sort=${sort}&page_limit=${pageLimit}&page_start=${pageStart}`;
    
    if (typeof fetchDoubanData === 'function') {
        fetchDoubanData(targetUrl)
            .then(data => renderDoubanCardsAsCarousel(data, carouselTrack, type, tag)) 
            .catch(error => {
                console.error(`获取豆瓣数据失败 (Category: ${categoryTitle}, Tag: ${tag}, Type: ${type}, URL: ${targetUrl}):`, error);
                if(carouselTrack) carouselTrack.innerHTML = `<div class="text-red-400 p-4">❌ 加载 ${safeCategoryTitle} 失败</div>`;
            });
    } else {
        console.error('fetchDoubanData function not available in douban_ui.js for renderCarouselRow');
        if(carouselTrack) carouselTrack.innerHTML = `<div class="text-red-400 p-4">❌ 加载 ${safeCategoryTitle} 失败 (API Error)</div>`;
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
        card.dataset.action = 'douban-search';
        card.dataset.title = item.title || '';
        card.innerHTML = `
            <div class="cinema-poster-cover">
                <img src="${DOUBAN_COVER_PLACEHOLDER}" data-cover-url="${escapeHtml(originalCoverUrl)}" alt="${safeTitle}"
                    loading="lazy" referrerpolicy="no-referrer">
                <div class="cinema-poster-rate">★ ${safeRate}</div>
            </div>
            <div class="cinema-poster-title" title="${safeTitle}">${safeTitle}</div>
            <div class="cinema-poster-meta">${safeRate === '暂无' ? '暂无评分' : '评分 ' + safeRate}</div>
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
        card.dataset.action = 'douban-search';
        card.dataset.title = item.title || '';

        card.innerHTML = `
            <div class="cinema-poster-cover">
                <img src="${DOUBAN_COVER_PLACEHOLDER}" data-cover-url="${escapeHtml(coverImage)}" alt="${safeTitle}"
                     loading="lazy" referrerpolicy="no-referrer">
                <div class="cinema-poster-rate">★ ${safeRate}</div>
            </div>
            <div class="cinema-poster-title" title="${safeTitle}">${safeTitle}</div>
            <div class="cinema-poster-meta">${safeRate === '暂无' ? '暂无评分' : '评分 ' + safeRate}</div>
        `;
        fragment.appendChild(card);
    });
    gridContainer.appendChild(fragment);
    hydrateCoverImages(gridContainer);
}

// Depends on: PROXY_URL (global or from config.js), fillAndSearchWithDouban (in this file)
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
        card.dataset.action = 'douban-search';
        card.dataset.title = item.title || '';

        card.innerHTML = `
            <div class="cinema-poster-cover">
                <img src="${DOUBAN_COVER_PLACEHOLDER}" data-cover-url="${escapeHtml(coverImage)}" alt="${safeTitle}"
                     loading="lazy" referrerpolicy="no-referrer">
                <div class="cinema-poster-rate">★ ${safeRate}</div>
            </div>
            <div class="cinema-poster-title" title="${safeTitle}">${safeTitle}</div>
            <div class="cinema-poster-meta">${safeRate === '暂无' ? '暂无评分' : '评分 ' + safeRate}</div>
        `;
        fragment.appendChild(card);
    });
    gridContainer.appendChild(fragment);
    hydrateCoverImages(gridContainer);
}

// Parts of loadNextBatchOfHomePageTags related to DOM creation will be moved here or called from here.
// For example, a function like:
// function createHomePageTagSectionUI(tagConfig, recommendationsContainer, bottomSpinner) { ... }
// function updateHomePageGridWithResults(gridContainer, data, tagConfig) { ... }
// function updateHomePageBottomSpinner(bottomSpinner, noMoreHomePageTags) { ... }
