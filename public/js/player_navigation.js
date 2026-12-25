// 更新播放视频函数，修改为在新标签页中打开播放页面，并保存到历史记录
function playVideo(url, vod_name, sourceCode, episodeIndex = 0) {
    // 密码保护校验
    if (window.isPasswordProtected && window.isPasswordVerified) { // Assuming these are globally available
        if (window.isPasswordProtected() && !window.isPasswordVerified()) {
            if (typeof showPasswordModal === 'function') showPasswordModal(); else console.error("showPasswordModal not defined");
            return;
        }
    }
    if (!url || (typeof isSafeHttpUrl === 'function' && !isSafeHttpUrl(url))) {
        if (typeof showToast === 'function') showToast('无效的视频链接', 'error'); else console.warn('showToast not defined');
        return;
    }
    
    let sourceName = '';
    const modalTitleEl = document.getElementById('modalTitle'); // Corrected from modalTitle
    if (modalTitleEl) {
        const sourceSpan = modalTitleEl.querySelector('span.text-gray-400');
        if (sourceSpan) {
            const sourceText = sourceSpan.textContent;
            const match = sourceText.match(/\(([^)]+)\)/);
            if (match && match[1]) {
                sourceName = match[1].trim();
            }
        }
    }
    
    // currentVideoTitle, currentEpisodeIndex, currentEpisodes, episodesReversed from app_globals.js
    const currentVideoTitleForStorage = vod_name || currentVideoTitle;
    localStorage.setItem('currentVideoTitle', currentVideoTitleForStorage);
    localStorage.setItem('currentEpisodeIndex', episodeIndex);
    localStorage.setItem('currentEpisodes', JSON.stringify(currentEpisodes)); // Store the global currentEpisodes
    localStorage.setItem('episodesReversed', episodesReversed);

    const modal = document.getElementById('modal');
    if (modal) {
        modal.classList.add('hidden'); 
        console.log('[AppPlayVideo] Detail modal hidden.');
    } else {
        console.warn('[AppPlayVideo] Detail modal element not found to hide.');
    }
    
    const videoTitleForHistory = vod_name || currentVideoTitle;
    const vodId = window.currentDetailId || '';
    const videoInfo = {
        title: videoTitleForHistory,
        vodId: vodId,
        url: url,
        episodeIndex: episodeIndex,
        sourceName: sourceName,
        sourceCode: sourceCode,
        timestamp: Date.now(),
        directVideoUrl: url,
        episodes: currentEpisodes && currentEpisodes.length > 0 ? [...currentEpisodes] : [] // Use global currentEpisodes
    };
    
    // addToViewingHistory is assumed to be global or in another module (e.g., history.js)
    if (typeof addToViewingHistory === 'function') {
        addToViewingHistory(videoInfo);
    } else {
        console.warn("addToViewingHistory function not found.");
    }
    
    const playerUrl = `player.html?url=${encodeURIComponent(url)}&title=${encodeURIComponent(videoTitleForHistory)}&index=${episodeIndex}&source=${encodeURIComponent(sourceName)}&source_code=${encodeURIComponent(sourceCode)}&id=${encodeURIComponent(vodId)}`;
    showVideoPlayer(playerUrl);
}

// 弹出播放器页面 (修改为标准页面导航)
function showVideoPlayer(url) {
    console.log('[AppNavigation] Navigating to player URL:', url);
    if (typeof savePageStateBeforePlayer === 'function') savePageStateBeforePlayer();
    window.location.href = url;
}

// 播放上一集
function playPreviousEpisode(sourceCode) {
    // currentEpisodeIndex, currentEpisodes, currentVideoTitle from app_globals.js
    if (currentEpisodeIndex > 0) {
        const prevIndex = currentEpisodeIndex - 1;
        const prevUrl = currentEpisodes[prevIndex];
        playVideo(prevUrl, currentVideoTitle, sourceCode, prevIndex);
    }
}

// 播放下一集
function playNextEpisode(sourceCode) {
    // currentEpisodeIndex, currentEpisodes, currentVideoTitle from app_globals.js
    if (currentEpisodeIndex < currentEpisodes.length - 1) {
        const nextIndex = currentEpisodeIndex + 1;
        const nextUrl = currentEpisodes[nextIndex];
        playVideo(nextUrl, currentVideoTitle, sourceCode, nextIndex);
    }
}
