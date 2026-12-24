const SEARCH_BANNED_TYPES = ['伦理片','福利','里番动漫','门事件','萝莉少女','制服诱惑','国产传媒','cosplay','黑丝诱惑','无码','日本无码','有码','日本有码','SWAG','网红主播', '色情片','同性片','福利视频','福利片'];
let currentSearchRequestId = 0;

function filterSearchResults(results) {
    const yellowFilterEnabled = localStorage.getItem('yellowFilterEnabled') === 'true';
    if (!yellowFilterEnabled) return results;
    return results.filter(item => {
        const typeName = item.type_name || '';
        return !SEARCH_BANNED_TYPES.some(keyword => typeName.includes(keyword));
    });
}

async function fetchSearchJson(apiUrl) {
    const timeoutSecs = Math.floor((AGGREGATED_SEARCH_CONFIG && AGGREGATED_SEARCH_CONFIG.timeout) / 1000) || 8;
    if (typeof executeApiRequest === 'function') {
        try {
            return await executeApiRequest(apiUrl, {
                headers: API_CONFIG.search.headers,
                timeoutSecs: timeoutSecs
            });
        } catch (error) {
            console.warn('executeApiRequest 搜索失败，尝试备用请求:', error);
        }
    }

    if (tauriConstants && tauriConstants.invoke) {
        const rustResponse = await tauriConstants.invoke('make_http_request', {
            options: {
                url: apiUrl,
                method: 'GET',
                headers: API_CONFIG.search.headers,
                timeout_secs: timeoutSecs
            }
        });
        if (!(rustResponse.status >= 200 && rustResponse.status < 300)) {
            throw new Error('搜索请求失败: ' + rustResponse.status);
        }
        return JSON.parse(rustResponse.body);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutSecs * 1000);
    try {
        const response = await fetch(apiUrl, {
            method: 'GET',
            headers: API_CONFIG.search.headers,
            signal: controller.signal
        });
        if (!response.ok) throw new Error('搜索请求失败: ' + response.status);
        return await response.json();
    } finally {
        clearTimeout(timeoutId);
    }
}

function renderSearchResults(results) {
    const resultsDiv = document.getElementById('results');
    const searchResultsCount = document.getElementById('searchResultsCount');
    if (searchResultsCount) searchResultsCount.textContent = String(results.length);
    if (!resultsDiv) return;

    if (!results.length) {
        resultsDiv.innerHTML = `
            <div class="col-span-full text-center py-16">
                <svg class="mx-auto h-12 w-12 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                          d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <h3 class="mt-2 text-lg font-medium text-gray-400">没有找到匹配的结果</h3>
                <p class="mt-1 text-sm text-gray-500">请尝试其他关键词或更换数据源</p>
            </div>
        `;
        return;
    }

    resultsDiv.innerHTML = results.map(item => {
        const safeId = item.vod_id ? String(item.vod_id).replace(/[^\w-]/g, '') : '';
        const safeName = escapeHtml(item.vod_name || '');
        const sourceCode = escapeHtml(item.source_code || '');
        const sourceInfo = item.source_name
            ? `<span class="bg-[#222] text-xs px-1.5 py-0.5 rounded-full">${escapeHtml(item.source_name)}</span>`
            : '';
        const coverUrl = isSafeHttpUrl(item.vod_pic) ? item.vod_pic : '';
        const hasCover = !!coverUrl;
        return `
            <div class="card-hover bg-[#111] rounded-lg overflow-hidden cursor-pointer transition-all hover:scale-[1.02] h-full shadow-sm hover:shadow-md"
                 data-action="show-details"
                 data-vod-id="${escapeHtml(safeId)}"
                 data-vod-name="${safeName}"
                 data-source-code="${sourceCode}">
                <div class="flex h-full">
                    ${hasCover ? `
                    <div class="relative flex-shrink-0 search-card-img-container">
                        <img src="image/nomedia.png" data-cover-url="${escapeHtml(coverUrl)}" alt="${safeName}"
                             class="h-full w-full object-cover transition-transform hover:scale-110"
                             loading="lazy" referrerpolicy="no-referrer">
                        <div class="absolute inset-0 bg-gradient-to-r from-black/30 to-transparent"></div>
                    </div>` : ''}
                    <div class="p-2 flex flex-col flex-grow">
                        <div class="flex-grow">
                            <h3 class="font-semibold mb-2 break-words line-clamp-2 ${hasCover ? '' : 'text-center'}" title="${safeName}">${safeName}</h3>
                            <div class="flex flex-wrap ${hasCover ? '' : 'justify-center'} gap-1 mb-2">
                                ${item.type_name ? `<span class="text-xs py-0.5 px-1.5 rounded bg-opacity-20 bg-blue-500 text-blue-300">${escapeHtml(item.type_name)}</span>` : ''}
                                ${item.vod_year ? `<span class="text-xs py-0.5 px-1.5 rounded bg-opacity-20 bg-purple-500 text-purple-300">${escapeHtml(item.vod_year)}</span>` : ''}
                            </div>
                            <p class="text-gray-400 line-clamp-2 overflow-hidden ${hasCover ? '' : 'text-center'} mb-2">
                                ${escapeHtml(item.vod_remarks || '暂无介绍')}
                            </p>
                        </div>
                        <div class="flex justify-between items-center mt-1 pt-1 border-t border-gray-800">
                            ${sourceInfo ? `<div>${sourceInfo}</div>` : '<div></div>'}
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    if (typeof hydrateCoverImages === 'function') {
        hydrateCoverImages(resultsDiv);
    } else {
        resultsDiv.querySelectorAll('img[data-cover-url]').forEach(img => {
            img.src = img.getAttribute('data-cover-url');
        });
    }
}

async function searchSource(apiId, query) {
    let apiName;
    let apiBaseUrl;

    if (apiId.startsWith('custom_')) {
        const customIndex = apiId.replace('custom_', '');
        const customApi = (typeof getCustomApiInfo === 'function') ? getCustomApiInfo(customIndex) : null;
        if (!customApi) return [];
        apiBaseUrl = customApi.url;
        apiName = customApi.name;
    } else {
        if (!API_SITES[apiId]) return [];
        apiBaseUrl = API_SITES[apiId].api;
        apiName = API_SITES[apiId].name;
    }

    if (!isSafeHttpUrl(apiBaseUrl)) return [];

    const apiUrl = apiBaseUrl + API_CONFIG.search.path + encodeURIComponent(query);
    const data = await fetchSearchJson(apiUrl);
    if (!data || !data.list || !Array.isArray(data.list)) return [];

    const results = data.list.map(item => ({
        ...item,
        source_name: apiName,
        source_code: apiId,
        api_url: apiId.startsWith('custom_') ? apiBaseUrl : undefined
    }));

    const maxPages = Math.min(API_CONFIG.search.maxPages || 2, 2);
    const pageCount = data.pagecount || 1;
    const pagesToFetch = Math.min(pageCount - 1, maxPages - 1);
    if (pagesToFetch > 0) {
        const additionalPages = await Promise.all(
            Array.from({ length: pagesToFetch }, (_, index) => index + 2).map(async page => {
                try {
                    const pageUrl = apiBaseUrl + API_CONFIG.search.pagePath
                        .replace('{query}', encodeURIComponent(query))
                        .replace('{page}', page);
                    const pageData = await fetchSearchJson(pageUrl);
                    if (!pageData || !Array.isArray(pageData.list)) return [];
                    return pageData.list.map(item => ({
                        ...item,
                        source_name: apiName,
                        source_code: apiId
                    }));
                } catch (error) {
                    console.warn(`API ${apiId} 第${page}页搜索失败:`, error);
                    return [];
                }
            })
        );
        additionalPages.forEach(pageResults => results.push(...pageResults));
    }

    return results;
}

async function search() {
    if (window.isPasswordProtected && window.isPasswordVerified) {
        if (window.isPasswordProtected() && !window.isPasswordVerified()) {
            if (typeof showPasswordModal === 'function') showPasswordModal();
            return;
        }
    }

    const query = document.getElementById('searchInput').value.trim().substring(0, (SECURITY_CONFIG && SECURITY_CONFIG.maxQueryLength) || 100);
    if (!query) {
        if (typeof openHomeSearch === 'function') openHomeSearch({ focus: true });
        if (typeof showToast === 'function') showToast('请输入搜索内容', 'info');
        return;
    }
    if (selectedAPIs.length === 0) {
        if (typeof showToast === 'function') showToast('请至少选择一个API源', 'warning');
        return;
    }

    const requestId = ++currentSearchRequestId;
    if (typeof openHomeSearch === 'function') openHomeSearch();
    if (typeof showLoading === 'function') showLoading('正在搜索...');
    if (typeof saveSearchHistory === 'function') saveSearchHistory(query);
    sessionStorage.setItem('lastSearchQuery', query);
    sessionStorage.setItem('lastPageView', 'searchResults');

    const resultsAreaEl = document.getElementById('resultsArea');
    if (resultsAreaEl) resultsAreaEl.classList.remove('hidden');
    if (typeof setHomeSearchSuggestionsVisible === 'function') setHomeSearchSuggestionsVisible(false);

    let allResults = [];
    let finishedCount = 0;
    renderSearchResults([]);

    try {
        await Promise.all(selectedAPIs.map(async apiId => {
            try {
                const sourceResults = await searchSource(apiId, query);
                if (requestId !== currentSearchRequestId) return;
                if (sourceResults.length) {
                    allResults = allResults.concat(sourceResults);
                    const visibleResults = filterSearchResults(allResults);
                    renderSearchResults(visibleResults);
                    sessionStorage.setItem('lastSearchResults', JSON.stringify(visibleResults));
                    if (typeof hideLoading === 'function') hideLoading();
                }
            } catch (error) {
                console.warn(`API ${apiId} 搜索失败:`, error);
            } finally {
                finishedCount += 1;
                if (requestId === currentSearchRequestId && finishedCount === selectedAPIs.length) {
                    const visibleResults = filterSearchResults(allResults);
                    renderSearchResults(visibleResults);
                    sessionStorage.setItem('lastSearchResults', JSON.stringify(visibleResults));
                    if (typeof hideLoading === 'function') hideLoading();
                }
            }
        }));
    } catch (error) {
        if (requestId !== currentSearchRequestId) return;
        console.error('搜索错误:', error);
        if (typeof showToast === 'function') showToast('搜索请求失败，请稍后重试', 'error');
        if (typeof hideLoading === 'function') hideLoading();
    }
}

function restoreSavedSearchResults() {
    const raw = sessionStorage.getItem('lastSearchResults');
    const query = sessionStorage.getItem('lastSearchQuery');
    if (!raw || !query) return false;
    try {
        const results = JSON.parse(raw);
        if (!Array.isArray(results)) return false;
        const input = document.getElementById('searchInput');
        if (input) input.value = query;
        if (typeof openHomeSearch === 'function') openHomeSearch();
        const resultsAreaEl = document.getElementById('resultsArea');
        if (resultsAreaEl) resultsAreaEl.classList.remove('hidden');
        if (typeof setHomeSearchSuggestionsVisible === 'function') setHomeSearchSuggestionsVisible(false);
        renderSearchResults(results);
        return true;
    } catch (error) {
        return false;
    }
}
