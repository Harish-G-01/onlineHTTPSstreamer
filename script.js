class IPTVPlayer {
    constructor() {
        this.channels = [];
        this.filteredChannels = [];
        this.currentChannel = null;
        this.hls = null;
        this.favorites = this.loadFavorites();
        this.playlists = this.loadPlaylists();
        this.currentPlaylist = null;
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.setupHLS();
        this.setupVideoControls();
    }

    setupEventListeners() {
        const fileInput = document.getElementById('playlistFile');
        const searchInput = document.getElementById('searchInput');
        const favoriteBtn = document.getElementById('favoriteBtn');
        const video = document.getElementById('videoPlayer');
        const loadUrlBtn = document.getElementById('loadUrlBtn');
        const playlistUrl = document.getElementById('playlistUrl');
        const savePlaylistBtn = document.getElementById('savePlaylistBtn');
        const playlistsMenuBtn = document.getElementById('playlistsMenuBtn');
        const closePlaylistsModal = document.getElementById('closePlaylistsModal');
        const playlistsModal = document.getElementById('playlistsModal');

        fileInput.addEventListener('change', (e) => this.handleFileUpload(e));
        searchInput.addEventListener('input', (e) => this.handleSearch(e.target.value));
        favoriteBtn.addEventListener('click', () => this.toggleFavorite());
        loadUrlBtn.addEventListener('click', () => this.loadPlaylistFromUrl());
        playlistUrl.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.loadPlaylistFromUrl();
        });
        savePlaylistBtn.addEventListener('click', () => this.saveCurrentPlaylist());
        playlistsMenuBtn.addEventListener('click', () => this.showPlaylistsModal());
        closePlaylistsModal.addEventListener('click', () => this.hidePlaylistsModal());
        playlistsModal.addEventListener('click', (e) => {
            if (e.target === playlistsModal) this.hidePlaylistsModal();
        });
        
        video.addEventListener('error', () => this.showPlayerError('Failed to load stream'));
        video.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    setupHLS() {
        const video = document.getElementById('videoPlayer');
        
        if (Hls.isSupported()) {
            this.hls = new Hls({
                debug: false,
                enableWorker: true,
                lowLatencyMode: true,
                fragLoadPolicy: {
                    default: {
                        maxTimeToFirstByteMs: 5000,
                        maxLoadTimeMs: 20000,
                    }
                }
            });
            this.hls.attachMedia(video);
        } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.addEventListener('loadedmetadata', () => {
                video.play();
            });
        }
    }

    setupVideoControls() {
        const video = document.getElementById('videoPlayer');

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.target === video || document.activeElement === video || document.activeElement === document.body) {
                this.handleVideoKeyboard(e, video);
            }
        });

        // Click to play/pause
        video.addEventListener('click', (e) => {
            e.stopPropagation();
            if (video.paused) {
                video.play().catch(err => console.log('Play error:', err));
            } else {
                video.pause();
            }
        });

        // Double click for fullscreen
        video.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            this.toggleFullscreen(video);
        });

        // Show controls on mouse move
        const playerWrapper = video.closest('.player-wrapper');
        if (playerWrapper) {
            let hideControlsTimeout;
            
            playerWrapper.addEventListener('mousemove', () => {
                video.style.cursor = 'default';
                clearTimeout(hideControlsTimeout);
                
                if (!video.paused) {
                    hideControlsTimeout = setTimeout(() => {
                        video.style.cursor = 'none';
                    }, 3000);
                }
            });

            playerWrapper.addEventListener('mouseleave', () => {
                clearTimeout(hideControlsTimeout);
                if (!video.paused) {
                    video.style.cursor = 'none';
                }
            });

            playerWrapper.addEventListener('mouseenter', () => {
                video.style.cursor = 'default';
            });
        }
    }

    handleVideoKeyboard(e, video) {
        switch (e.key.toLowerCase()) {
            case ' ':
                e.preventDefault();
                if (video.paused) {
                    video.play();
                } else {
                    video.pause();
                }
                break;
            case 'f':
                e.preventDefault();
                this.toggleFullscreen(video);
                break;
            case 'arrowforward':
            case 'd':
                e.preventDefault();
                video.currentTime = Math.min(video.duration, video.currentTime + 5);
                break;
            case 'arrowbackward':
            case 'a':
                e.preventDefault();
                video.currentTime = Math.max(0, video.currentTime - 5);
                break;
            case 'arrowup':
                e.preventDefault();
                video.volume = Math.min(1, video.volume + 0.1);
                break;
            case 'arrowdown':
                e.preventDefault();
                video.volume = Math.max(0, video.volume - 0.1);
                break;
            case 'm':
                e.preventDefault();
                video.muted = !video.muted;
                break;
            case '>':
                e.preventDefault();
                video.playbackRate = Math.min(2, video.playbackRate + 0.25);
                break;
            case '<':
                e.preventDefault();
                video.playbackRate = Math.max(0.25, video.playbackRate - 0.25);
                break;
        }
    }

    toggleFullscreen(video) {
        try {
            if (!document.fullscreenElement && !document.webkitFullscreenElement) {
                if (video.requestFullscreen) {
                    video.requestFullscreen().catch(err => console.log('Fullscreen error:', err));
                } else if (video.webkitRequestFullscreen) {
                    video.webkitRequestFullscreen();
                } else if (video.mozRequestFullScreen) {
                    video.mozRequestFullScreen();
                } else if (video.msRequestFullscreen) {
                    video.msRequestFullscreen();
                }
            } else {
                if (document.exitFullscreen) {
                    document.exitFullscreen();
                } else if (document.webkitExitFullscreen) {
                    document.webkitExitFullscreen();
                } else if (document.mozCancelFullScreen) {
                    document.mozCancelFullScreen();
                } else if (document.msExitFullscreen) {
                    document.msExitFullscreen();
                }
            }
        } catch (error) {
            console.error('Fullscreen toggle error:', error);
        }
    }

    handleFileUpload(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const content = e.target.result;
                this.parsePlaylist(content);
                this.renderChannelList();
                this.clearPlayerError();
            } catch (error) {
                this.showPlaylistError('Invalid playlist format. Please upload a valid .m3u or .m3u8 file.');
                console.error('Playlist parsing error:', error);
            }
        };
        reader.readAsText(file);
    }

    isYoutubeUrl(url) {
        return (url.includes('youtube.com') || url.includes('youtu.be'));
    }

    isStreamUrl(url) {
        return url.match(/\.(m3u8|mp4|mkv|ts|flv|mov|avi)$/i);
    }

    getYoutubeId(url) {
        const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
        const match = url.match(regExp);
        return (match && match[2].length === 11) ? match[2] : null;
    }

    createSingleChannelPlaylist(name, url) {
        this.channels = [{
            name: name,
            url: url,
            group: 'Direct',
            logo: null
        }];
        this.filteredChannels = [...this.channels];
        
        this.updateSidebarTitle('Direct Play');
        this.renderChannelList();
        this.clearPlayerError();
        
        const firstChannel = document.querySelector('.channel-item');
        if (firstChannel) {
            this.playChannel(firstChannel);
        }
    }

    async loadPlaylistFromUrl() {
        const urlInput = document.getElementById('playlistUrl');
        const url = urlInput.value.trim();

        if (!url) {
            this.showPlaylistError('Please enter a playlist URL');
            return;
        }

        if (this.isYoutubeUrl(url)) {
            this.createSingleChannelPlaylist('YouTube Video', url);
            return;
        }

        if (this.isStreamUrl(url)) {
            this.createSingleChannelPlaylist('Direct Stream', url);
            return;
        }

        if (!this.isValidUrl(url)) {
            this.showPlaylistError('Invalid URL format');
            return;
        }

        const loadBtn = document.getElementById('loadUrlBtn');
        const originalText = loadBtn.textContent;
        loadBtn.textContent = 'Loading...';
        loadBtn.disabled = true;

        try {
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    'Accept': 'text/plain, application/*'
                }
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const content = await response.text();
            
            if (!content.trim()) {
                throw new Error('Empty response from URL');
            }

            this.parsePlaylist(content);
            
            // Only reset title if this is a direct URL load, not from saved playlist
            if (!this.currentPlaylist) {
                this.updateSidebarTitle('Channels');
            }
            
            this.renderChannelList();
            this.clearPlayerError();
            
            // Stop playing any current stream when loading new playlist
            if (this.hls) {
                this.hls.stopLoad();
            }
            const video = document.getElementById('videoPlayer');
            video.src = '';
            this.currentChannel = null;
            document.getElementById('currentChannelName').textContent = 'No Channel Selected';
            
        } catch (error) {
            console.error('Playlist URL loading error:', error);
            let errorMsg = 'Failed to load playlist from URL';
            
            if (error.message.includes('Failed to fetch')) {
                errorMsg = 'CORS error or network issue. The server may not allow direct requests.';
            } else if (error.message.includes('HTTP')) {
                errorMsg = `Server error: ${error.message}`;
            }
            
            this.showPlaylistError(errorMsg);
        } finally {
            loadBtn.textContent = originalText;
            loadBtn.disabled = false;
        }
    }

    isValidUrl(string) {
        try {
            new URL(string);
            return true;
        } catch (e) {
            return false;
        }
    }

    parsePlaylist(content) {
        const lines = content.split('\n').filter(line => line.trim());
        
        if (!lines[0].includes('EXTM3U')) {
            throw new Error('Invalid M3U file');
        }

        this.channels = [];
        let currentChannel = null;

        for (let i = 1; i < lines.length; i++) {
            const line = lines[i].trim();

            if (line.startsWith('#EXTINF:')) {
                const nameMatch = line.match(/,(.*)$/);
                const name = nameMatch ? nameMatch[1].trim() : 'Unknown Channel';
                
                const logoMatch = line.match(/tvg-logo="([^"]*)"/);
                const logo = logoMatch ? logoMatch[1] : null;
                
                const groupMatch = line.match(/group-title="([^"]*)"/);
                const group = groupMatch ? groupMatch[1] : 'General';

                currentChannel = { name, logo, group };
            } else if (line && !line.startsWith('#') && currentChannel) {
                currentChannel.url = line;
                this.channels.push(currentChannel);
                currentChannel = null;
            }
        }

        this.filteredChannels = [...this.channels];
    }

    renderChannelList() {
        const channelList = document.getElementById('channelList');
        
        if (this.filteredChannels.length === 0) {
            channelList.innerHTML = '<div class="empty-state"><p>No channels found</p></div>';
            return;
        }

        // Update sidebar title if not from saved playlist
        if (!this.currentPlaylist) {
            this.updateSidebarTitle('Channels');
        }

        channelList.innerHTML = this.filteredChannels.map((channel, index) => `
            <div class="channel-item" data-index="${index}" data-url="${channel.url}">
                <div class="channel-item-left">
                    <div class="channel-name">${this.escapeHtml(channel.name)}</div>
                </div>
                <button class="channel-favorite-btn ${this.isFavorite(channel.url) ? 'active' : ''}" 
                    data-url="${channel.url}" 
                    title="Add to favorites">
                    ${this.isFavorite(channel.url) ? '★' : '☆'}
                </button>
            </div>
        `).join('');

        channelList.querySelectorAll('.channel-item').forEach(item => {
            item.addEventListener('click', (e) => {
                if (!e.target.closest('.channel-favorite-btn')) {
                    this.playChannel(item);
                }
            });
            
            item.querySelector('.channel-favorite-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                const btn = e.target.closest('.channel-favorite-btn');
                const url = btn.getAttribute('data-url');
                this.toggleChannelFavorite(url, btn);
            });
        });
    }

    handleSearch(query) {
        const searchTerm = query.toLowerCase().trim();
        
        if (!searchTerm) {
            this.filteredChannels = [...this.channels];
        } else {
            this.filteredChannels = this.channels.filter(channel => 
                channel.name.toLowerCase().includes(searchTerm) ||
                (channel.group && channel.group.toLowerCase().includes(searchTerm))
            );
        }

        this.renderChannelList();
    }

    playChannel(channelElement) {
        document.querySelectorAll('.channel-item').forEach(item => {
            item.classList.remove('active');
        });
        channelElement.classList.add('active');

        const url = channelElement.getAttribute('data-url');
        const channelIndex = parseInt(channelElement.getAttribute('data-index'));
        const channel = this.filteredChannels[channelIndex];

        this.currentChannel = channel;
        this.updatePlayerHeader(channel);
        this.loadStream(url);
        this.clearPlayerError();
    }

    loadStream(url) {
        const video = document.getElementById('videoPlayer');
        const playerWrapper = video.closest('.player-wrapper');

        const existingIframe = document.getElementById('youtubePlayer');
        if (existingIframe) {
            existingIframe.remove();
        }
        video.style.display = 'block';

        if (!url || !url.trim()) {
            this.showPlayerError('Invalid stream URL');
            return;
        }

        const ytId = this.getYoutubeId(url);
        if (ytId) {
            if (this.hls) this.hls.stopLoad();
            video.pause();
            video.style.display = 'none';
            
            const iframe = document.createElement('iframe');
            iframe.id = 'youtubePlayer';
            iframe.src = `https://www.youtube.com/embed/${ytId}?autoplay=1`;
            iframe.style.cssText = 'width: 100%; height: 100%; border: none;';
            iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
            iframe.allowFullscreen = true;
            playerWrapper.appendChild(iframe);
            return;
        }

        try {
            if (Hls.isSupported()) {
                if (this.hls) {
                    this.hls.destroy();
                }
                this.hls = new Hls({
                    debug: false,
                    enableWorker: true,
                    lowLatencyMode: true,
                    fragLoadPolicy: {
                        default: {
                            maxTimeToFirstByteMs: 5000,
                            maxLoadTimeMs: 20000,
                        }
                    }
                });
                
                this.hls.on(Hls.Events.ERROR, (event, data) => {
                    if (data.fatal) {
                        console.error('HLS Error:', data);
                        this.showPlayerError('Failed to load stream. The stream URL may be invalid or offline.');
                    }
                });

                this.hls.loadSource(url);
                this.hls.attachMedia(video);
                this.hls.on(Hls.Events.MANIFEST_PARSED, () => {
                    video.play().catch(e => {
                        console.error('Play error:', e);
                        this.showPlayerError('Failed to start playback');
                    });
                });
            } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
                video.src = url;
                video.play().catch(e => {
                    console.error('Play error:', e);
                    this.showPlayerError('Failed to start playback');
                });
            } else {
                this.showPlayerError('HLS streaming is not supported in your browser');
            }
        } catch (error) {
            console.error('Stream loading error:', error);
            this.showPlayerError('Failed to load stream');
        }
    }

    updatePlayerHeader(channel) {
        const nameElement = document.getElementById('currentChannelName');
        nameElement.textContent = channel.name;
        
        const favoriteBtn = document.getElementById('favoriteBtn');
        if (this.isFavorite(channel.url)) {
            favoriteBtn.classList.add('active');
            favoriteBtn.querySelector('.favorite-icon').textContent = '★';
        } else {
            favoriteBtn.classList.remove('active');
            favoriteBtn.querySelector('.favorite-icon').textContent = '☆';
        }
    }

    toggleFavorite() {
        if (!this.currentChannel) return;
        this.toggleChannelFavorite(this.currentChannel.url);
    }

    toggleChannelFavorite(url, buttonElement = null) {
        if (!url) return;

        if (this.isFavorite(url)) {
            this.favorites = this.favorites.filter(fav => fav !== url);
        } else {
            this.favorites.push(url);
        }

        this.saveFavorites();

        if (buttonElement) {
            buttonElement.classList.toggle('active');
            buttonElement.textContent = this.isFavorite(url) ? '★' : '☆';
        }

        if (this.currentChannel && this.currentChannel.url === url) {
            this.updatePlayerHeader(this.currentChannel);
        }
    }

    isFavorite(url) {
        return this.favorites.includes(url);
    }

    saveFavorites() {
        try {
            localStorage.setItem('iptv_favorites', JSON.stringify(this.favorites));
        } catch (error) {
            console.error('Error saving favorites:', error);
        }
    }

    loadFavorites() {
        try {
            const stored = localStorage.getItem('iptv_favorites');
            return stored ? JSON.parse(stored) : [];
        } catch (error) {
            console.error('Error loading favorites:', error);
            return [];
        }
    }

    showPlayerError(message) {
        const errorElement = document.getElementById('playerError');
        errorElement.textContent = message;
        errorElement.classList.add('show');
    }

    clearPlayerError() {
        const errorElement = document.getElementById('playerError');
        errorElement.classList.remove('show');
        errorElement.textContent = '';
    }

    showPlaylistError(message) {
        const channelList = document.getElementById('channelList');
        channelList.innerHTML = `
            <div class="empty-state">
                <p style="color: #f44336;">${this.escapeHtml(message)}</p>
            </div>
        `;
    }

    escapeHtml(text) {
        const map = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        };
        return text.replace(/[&<>"']/g, m => map[m]);
    }

    saveCurrentPlaylist() {
        const playlistName = document.getElementById('playlistName').value.trim();
        const playlistUrl = document.getElementById('playlistUrl').value.trim();

        if (!playlistName) {
            this.showPlaylistError('Please enter a playlist name');
            return;
        }

        if (!playlistUrl) {
            this.showPlaylistError('Please enter a playlist URL');
            return;
        }

        if (!this.isValidUrl(playlistUrl)) {
            this.showPlaylistError('Invalid URL format');
            return;
        }

        const newPlaylist = {
            id: Date.now(),
            name: playlistName,
            url: playlistUrl,
            createdAt: new Date().toLocaleString()
        };

        this.playlists.push(newPlaylist);
        this.savePlaylists();
        
        document.getElementById('playlistName').value = '';
        document.getElementById('playlistUrl').value = '';

        alert('Playlist saved successfully!');
    }

    showPlaylistsModal() {
        const modal = document.getElementById('playlistsModal');
        const playlistsList = document.getElementById('playlistsList');

        if (this.playlists.length === 0) {
            playlistsList.innerHTML = '<p class="empty-state-modal">No playlists saved. Add one above!</p>';
        } else {
            playlistsList.innerHTML = this.playlists.map(playlist => `
                <div class="playlist-item">
                    <div class="playlist-item-info">
                        <div class="playlist-item-name">${this.escapeHtml(playlist.name)}</div>
                        <div class="playlist-item-url">${this.escapeHtml(playlist.url)}</div>
                    </div>
                    <div class="playlist-item-actions">
                        <button class="playlist-load-btn" data-id="${playlist.id}">Load</button>
                        <button class="playlist-delete-btn" data-id="${playlist.id}">Delete</button>
                    </div>
                </div>
            `).join('');

            playlistsList.querySelectorAll('.playlist-load-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const id = parseInt(btn.getAttribute('data-id'));
                    this.loadPlaylist(id);
                });
            });

            playlistsList.querySelectorAll('.playlist-delete-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const id = parseInt(btn.getAttribute('data-id'));
                    if (confirm('Delete this playlist?')) {
                        this.deletePlaylist(id);
                    }
                });
            });
        }

        modal.classList.add('show');
    }

    hidePlaylistsModal() {
        const modal = document.getElementById('playlistsModal');
        modal.classList.remove('show');
    }

    loadPlaylist(playlistId) {
        const playlist = this.playlists.find(p => p.id === playlistId);
        if (!playlist) return;

        this.currentPlaylist = playlist;
        document.getElementById('playlistUrl').value = playlist.url;
        this.hidePlaylistsModal();
        
        const loadUrlBtn = document.getElementById('loadUrlBtn');
        loadUrlBtn.click();
        
        this.updateSidebarTitle(playlist.name);
    }

    updateSidebarTitle(title) {
        const titleElement = document.getElementById('currentPlaylistTitle');
        titleElement.textContent = title;
    }

    deletePlaylist(playlistId) {
        this.playlists = this.playlists.filter(p => p.id !== playlistId);
        this.savePlaylists();
        this.showPlaylistsModal();
    }

    savePlaylists() {
        try {
            localStorage.setItem('iptv_playlists', JSON.stringify(this.playlists));
        } catch (error) {
            console.error('Error saving playlists:', error);
        }
    }

    loadPlaylists() {
        try {
            const stored = localStorage.getItem('iptv_playlists');
            return stored ? JSON.parse(stored) : [];
        } catch (error) {
            console.error('Error loading playlists:', error);
            return [];
        }
    }
}

// Initialize the player when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new IPTVPlayer();
});
