function isAppElementVisible(element) {
    if (!element) return false;
    const style = window.getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden';
}

function closeCustomTagModalIfOpen() {
    const customTagModal = document.getElementById('customTagModal');
    if (!isAppElementVisible(customTagModal)) return false;
    customTagModal.style.display = 'none';
    customTagModal.classList.add('hidden');
    return true;
}

function closeMessageBoxIfOpen() {
    const messageBoxModal = document.getElementById('messageBoxModal');
    if (!messageBoxModal) return false;
    messageBoxModal.remove();
    return true;
}

function closeDetailModalIfOpen() {
    const modal = document.getElementById('modal');
    if (!isAppElementVisible(modal)) return false;
    if (typeof closeModal === 'function') {
        closeModal();
    } else {
        modal.classList.add('hidden');
    }
    return true;
}

function closeAddCustomApiFormIfOpen() {
    const form = document.getElementById('addCustomApiForm');
    if (!form || form.classList.contains('hidden')) return false;
    form.classList.add('hidden');
    return true;
}

function hideSearchResultsIfOpen() {
    const resultsArea = document.getElementById('resultsArea');
    const searchOpen = typeof isHomeSearchOpen === 'function' && isHomeSearchOpen();
    if (!searchOpen || !resultsArea || resultsArea.classList.contains('hidden')) {
        return false;
    }
    resultsArea.classList.add('hidden');
    const results = document.getElementById('results');
    if (results) results.innerHTML = '';
    const count = document.getElementById('searchResultsCount');
    if (count) count.textContent = '0';
    if (typeof setHomeSearchSuggestionsVisible === 'function') setHomeSearchSuggestionsVisible(true);
    sessionStorage.setItem('lastPageView', 'homeSearch');
    window.scrollTo(0, 0);
    return true;
}

function closeHomeSearchIfOpen() {
    if (typeof isHomeSearchOpen !== 'function' || !isHomeSearchOpen()) return false;
    if (typeof closeHomeSearch === 'function') closeHomeSearch();
    return true;
}

function closeCategoryViewIfOpen() {
    const categoryViewPage = document.getElementById('page-category-view');
    const homeChannelOpen = typeof isHomeChannelVisible === 'function' && isHomeChannelVisible();
    if (!homeChannelOpen && !isAppElementVisible(categoryViewPage)) return false;

    const pageHome = document.getElementById('page-home');
    if (pageHome) pageHome.classList.remove('hidden');
    if (categoryViewPage) categoryViewPage.classList.add('hidden');

    document.querySelectorAll('#bottomNav .nav-item').forEach(item => {
        item.classList.remove('active');
        if (item.dataset.page === 'home') item.classList.add('active');
    });

    sessionStorage.setItem('activeTab', 'home');
    sessionStorage.removeItem('homePageState');
    window.doubanCurrentTag = '__HOME__';
    window.currentCategoryViewTag = '';
    window.currentCategoryViewType = '';
    window.currentCategorySourceConfig = null;
    window.homeChannelOpen = false;

    if (typeof showHomeMainFeed === 'function') showHomeMainFeed();
    if (typeof initHomePageDoubanContent === 'function') {
        initHomePageDoubanContent();
    }
    if (typeof renderDoubanTags === 'function' && window.homepageTopNavTags) {
        renderDoubanTags(window.homepageTopNavTags, true);
    }
    window.scrollTo(0, 0);
    return true;
}

function getVisibleTabId() {
    const visiblePage = Array.from(document.querySelectorAll('.page-content')).find(page => isAppElementVisible(page));
    if (!visiblePage || !visiblePage.id) return sessionStorage.getItem('activeTab') || 'home';
    if (visiblePage.id === 'page-category-view') return 'home';
    return visiblePage.id.replace(/^page-/, '');
}

window.handleAppBack = function handleAppBack() {
    if (isAppElementVisible(document.getElementById('passwordModal'))) {
        return true;
    }
    if (isAppElementVisible(document.getElementById('disclaimerModal'))) {
        return true;
    }
    if (closeCustomTagModalIfOpen()) return true;
    if (closeMessageBoxIfOpen()) return true;
    if (closeDetailModalIfOpen()) return true;
    if (closeAddCustomApiFormIfOpen()) return true;

    const loading = document.getElementById('loading');
    if (isAppElementVisible(loading)) {
        if (typeof hideLoading === 'function') hideLoading();
        else loading.style.display = 'none';
        return true;
    }

    if (hideSearchResultsIfOpen()) return true;
    if (closeHomeSearchIfOpen()) return true;
    if (closeCategoryViewIfOpen()) return true;
    if (typeof closeMineSection === 'function' && closeMineSection()) return true;

    const currentTab = getVisibleTabId();
    if (currentTab === 'history' || currentTab === 'favorites' || currentTab === 'subscribe') {
        if (typeof returnFromMineList === 'function') returnFromMineList();
        else if (typeof navigateToTab === 'function') navigateToTab('settings');
        return true;
    }
    if (currentTab && currentTab !== 'home') {
        if (typeof navigateToTab === 'function') {
            navigateToTab('home');
        }
        return true;
    }

    return false;
};
