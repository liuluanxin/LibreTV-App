(function () {
    function callGlobal(name, args) {
        const fn = window[name];
        if (typeof fn === 'function') {
            return fn.apply(window, args || []);
        }
        return undefined;
    }

    function openDiscoverRank(rank) {
        if (rank === 'hot') {
            callGlobal('openHomeShortcut', ['ranking']);
            return;
        }
        if (rank === 'new') {
            callGlobal('navigateToCategoryView', ['新片榜', 'movie', {
                title: '新片榜',
                typeForCatView: 'movie',
                apiTag: '最新',
                apiSort: 'time',
                useNewApi: true,
                apiParams: { tags: '电影', sort: 'R' }
            }]);
            return;
        }
        if (rank === 'rating') {
            callGlobal('navigateToCategoryView', ['口碑榜', 'movie', {
                title: '口碑榜',
                typeForCatView: 'movie',
                apiTag: '豆瓣高分',
                apiSort: 'rank',
                useNewApi: true,
                apiParams: { tags: '电影', sort: 'S' }
            }]);
        }
    }

    function runAction(actionEl, event) {
        const action = actionEl.getAttribute('data-action');
        if (!action) return false;

        if (action === 'brandHome') {
            event.preventDefault();
            if (typeof closeHomeSearch === 'function') closeHomeSearch();
            callGlobal('navigateToTab', ['home']);
            return true;
        }
        if (action === 'navigateToTab') {
            callGlobal('navigateToTab', [actionEl.getAttribute('data-page') || 'home']);
            return true;
        }
        if (action === 'openMineSection') {
            callGlobal('openMineSection', [
                actionEl.getAttribute('data-section'),
                actionEl.getAttribute('data-title') || '设置'
            ]);
            return true;
        }
        if (action === 'openHomeShortcut') {
            callGlobal('openHomeShortcut', [actionEl.getAttribute('data-shortcut') || '']);
            return true;
        }
        if (action === 'openMineListFromHome') {
            callGlobal('openMineListFromHome', [actionEl.getAttribute('data-list') || 'history']);
            return true;
        }
        if (action === 'openDiscoverRank') {
            openDiscoverRank(actionEl.getAttribute('data-rank') || '');
            return true;
        }
        if (action === 'selectAllAPIs') {
            callGlobal('selectAllAPIs', [
                actionEl.getAttribute('data-checked') === 'true',
                actionEl.getAttribute('data-normal') === 'true'
            ]);
            return true;
        }
        if (action === 'navigatePreviousTab') {
            const previous = typeof getValidTabId === 'function'
                ? getValidTabId(sessionStorage.getItem('previousTab') || 'home')
                : 'home';
            callGlobal('navigateToTab', [previous]);
            return true;
        }
        if (action === 'playEpisode') {
            callGlobal('playEpisode', [Number(actionEl.getAttribute('data-index') || 0)]);
            return true;
        }
        if (action === 'toggleEpisodeOrder') {
            const sourceCode = actionEl.getAttribute('data-source');
            if (sourceCode) callGlobal('toggleEpisodeOrder', [sourceCode]);
            else callGlobal('toggleEpisodeOrder');
            return true;
        }
        if (action === 'editCustomApi' || action === 'removeCustomApi' || action === 'updateCustomApi') {
            callGlobal(action, [Number(actionEl.getAttribute('data-index') || 0)]);
            return true;
        }
        if (action === 'goHomeAndClosePlayer' || action === 'goBack') {
            callGlobal(action, [event]);
            return true;
        }
        if (
            action === 'play-episode' ||
            action === 'show-details' ||
            action === 'douban-watch' ||
            action === 'douban-search' ||
            action === 'play-history' ||
            action === 'delete-history' ||
            action === 'delete-favorite' ||
            action === 'open-favorite' ||
            action === 'open-subscribe' ||
            action === 'delete-subscribe'
        ) {
            return false;
        }

        callGlobal(action);
        return true;
    }

    document.addEventListener('click', function (event) {
        const actionEl = event.target.closest('[data-action]');
        if (!actionEl) return;
        runAction(actionEl, event);
    });

    document.addEventListener('submit', function (event) {
        const form = event.target.closest('form[data-action="passwordSubmit"]');
        if (!form) return;
        event.preventDefault();
        callGlobal('handlePasswordSubmit');
    });
})();
