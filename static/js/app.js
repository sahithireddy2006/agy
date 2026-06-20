// App State
let allNotes = []; // Flattened list of notes with IDs
let selectedNoteIds = new Set();
let currentFilter = 'all';
let searchQuery = '';
let sortBy = 'newest';

// Elements
const btnRefresh = document.getElementById('btn-refresh');
const btnRetry = document.getElementById('btn-retry');
const btnResetFilters = document.getElementById('btn-reset-filters');
const btnClearSearch = document.getElementById('btn-clear-search');
const searchInput = document.getElementById('search-input');
const filterPillsContainer = document.getElementById('filter-pills');
const sortSelect = document.getElementById('sort-select');

// States Layout
const feedLoading = document.getElementById('feed-loading');
const feedError = document.getElementById('feed-error');
const feedEmpty = document.getElementById('feed-empty');
const releaseFeed = document.getElementById('release-feed');
const errorMessage = document.getElementById('error-message');

// Stats Elements
const statTotal = document.getElementById('stat-total');
const statLatest = document.getElementById('stat-latest');
const statSelected = document.getElementById('stat-selected');

// Drawer Elements
const actionDrawer = document.getElementById('action-drawer');
const drawerCount = document.getElementById('drawer-count');
const btnClearSelection = document.getElementById('btn-clear-selection');
const btnComposeTweet = document.getElementById('btn-compose-tweet');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCounter = document.getElementById('char-counter');
const progressCircle = document.getElementById('progress-circle');
const btnShorten = document.getElementById('btn-shorten');
const tweetSourcePreview = document.getElementById('tweet-source-preview');
const btnCloseModal = document.getElementById('btn-close-modal');
const btnCancelTweet = document.getElementById('btn-cancel-tweet');
const btnSendTweet = document.getElementById('btn-send-tweet');

// Consts
const MAX_TWEET_CHARS = 280;
const CIRCUMFERENCE = 2 * Math.PI * 14; // r=14 -> ~87.96

// Initialize Circular Progress Bar
progressCircle.style.strokeDasharray = `${CIRCUMFERENCE} ${CIRCUMFERENCE}`;
progressCircle.style.strokeDashoffset = CIRCUMFERENCE;

// Load Data
async function loadReleaseNotes(isRefresh = false) {
    showLoading();
    if (isRefresh) {
        btnRefresh.classList.add('loading');
        btnRefresh.disabled = true;
    }
    
    try {
        const response = await fetch('/api/release-notes');
        const result = await response.json();
        
        if (result.success && result.data) {
            processNotesData(result.data);
            renderFeed();
            showFeed();
        } else {
            showError(result.error || 'Server returned an error');
        }
    } catch (err) {
        showError(err.message || 'Network error occurred');
    } finally {
        if (isRefresh) {
            btnRefresh.classList.remove('loading');
            btnRefresh.disabled = false;
        }
    }
}

// Process XML JSON nodes into individual items
function processNotesData(rawData) {
    allNotes = [];
    selectedNoteIds.clear();
    updateSelectionUI();
    
    let noteIndex = 0;
    rawData.forEach(entry => {
        entry.items.forEach((item, itemIdx) => {
            allNotes.push({
                id: `note-${noteIndex++}`,
                date: entry.date,
                updated: entry.updated,
                link: entry.link,
                type: item.type,
                description: item.description,
                cleanedText: stripHtmlTags(item.description)
            });
        });
    });
}

// Strip HTML tags for plain text (Tweet drafting)
function stripHtmlTags(html) {
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = html;
    
    // Convert <a> tags to just text
    tempDiv.querySelectorAll('a').forEach(a => {
        const text = a.textContent || '';
        a.parentNode.replaceChild(document.createTextNode(text), a);
    });
    
    // Format <code> block with backticks
    tempDiv.querySelectorAll('code').forEach(code => {
        const text = code.textContent || '';
        code.parentNode.replaceChild(document.createTextNode(`\`${text}\``), code);
    });
    
    // Replace list items with bullet points
    tempDiv.querySelectorAll('li').forEach(li => {
        const text = li.textContent || '';
        li.parentNode.replaceChild(document.createTextNode(`• ${text}\n`), li);
    });

    let textContent = tempDiv.textContent || tempDiv.innerText || '';
    
    // Clean up excessive whitespace
    textContent = textContent.replace(/\n\s*\n/g, '\n\n').trim();
    return textContent;
}

// UI State Switchers
function showLoading() {
    feedLoading.style.display = 'flex';
    feedError.style.display = 'none';
    feedEmpty.style.display = 'none';
    releaseFeed.style.display = 'none';
}

function showFeed() {
    feedLoading.style.display = 'none';
    feedError.style.display = 'none';
    
    if (allNotes.length === 0) {
        feedEmpty.style.display = 'flex';
        releaseFeed.style.display = 'none';
    } else {
        feedEmpty.style.display = 'none';
        releaseFeed.style.display = 'block';
    }
}

function showError(msg) {
    errorMessage.textContent = msg;
    feedLoading.style.display = 'none';
    feedError.style.display = 'flex';
    feedEmpty.style.display = 'none';
    releaseFeed.style.display = 'none';
}

// Filtering and Sorting logic
function getFilteredNotes() {
    return allNotes.filter(note => {
        // Filter by Type Badges
        if (currentFilter !== 'all' && note.type.toLowerCase() !== currentFilter.toLowerCase()) {
            return false;
        }
        
        // Filter by Search Query
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            const textMatch = note.cleanedText.toLowerCase().includes(query);
            const dateMatch = note.date.toLowerCase().includes(query);
            const typeMatch = note.type.toLowerCase().includes(query);
            return textMatch || dateMatch || typeMatch;
        }
        
        return true;
    }).sort((a, b) => {
        // Sort chronologically using date strings
        const dateA = new Date(a.updated);
        const dateB = new Date(b.updated);
        return sortBy === 'newest' ? dateB - dateA : dateA - dateB;
    });
}

// Group notes by Date
function groupNotesByDate(notesList) {
    const groups = {};
    notesList.forEach(note => {
        if (!groups[note.date]) {
            groups[note.date] = [];
        }
        groups[note.date].push(note);
    });
    return groups;
}

// Render dynamic notes feed
function renderFeed() {
    const filtered = getFilteredNotes();
    
    // Update Stats Bar
    statTotal.textContent = filtered.length;
    if (filtered.length > 0) {
        // Find latest date in filtered results
        statLatest.textContent = filtered[0].date;
    } else {
        statLatest.textContent = '-';
    }

    if (filtered.length === 0) {
        feedEmpty.style.display = 'flex';
        releaseFeed.style.display = 'none';
        return;
    }
    
    feedEmpty.style.display = 'none';
    releaseFeed.style.display = 'block';
    releaseFeed.innerHTML = '';

    const grouped = groupNotesByDate(filtered);
    
    // Group dates in the correct order based on sorting
    const sortedDates = Object.keys(grouped).sort((a, b) => {
        // Sample note from each to retrieve date timestamp
        const dateA = new Date(grouped[a][0].updated);
        const dateB = new Date(grouped[b][0].updated);
        return sortBy === 'newest' ? dateB - dateA : dateA - dateB;
    });

    sortedDates.forEach(date => {
        const dateSection = document.createElement('div');
        dateSection.className = 'date-section';
        
        dateSection.innerHTML = `
            <div class="date-header">
                <i class="fa-solid fa-calendar-days"></i>
                <span>${date}</span>
            </div>
            <div class="date-updates-grid"></div>
        `;
        
        const grid = dateSection.querySelector('.date-updates-grid');
        
        grouped[date].forEach(note => {
            const card = document.createElement('div');
            const isSelected = selectedNoteIds.has(note.id);
            card.className = `release-card card ${isSelected ? 'selected' : ''}`;
            card.id = `card-${note.id}`;
            
            // Set custom property for border color based on badge type
            const typeColorVar = `--color-${getTypeClass(note.type)}`;
            card.style.setProperty('--border-color', `var(${typeColorVar})`);

            card.innerHTML = `
                <div class="release-card-checkbox">
                    <div class="custom-cb" data-id="${note.id}">
                        <i class="fa-solid fa-check"></i>
                    </div>
                </div>
                <div class="release-card-main">
                    <div class="release-card-header">
                        <span class="badge badge-${getTypeClass(note.type)}">${note.type}</span>
                        <div class="release-card-meta">
                            <a href="${note.link}" class="meta-link" target="_blank" rel="noopener noreferrer">
                                <i class="fa-solid fa-link"></i> Feed Link
                            </a>
                        </div>
                    </div>
                    <div class="release-card-body">
                        ${note.description}
                    </div>
                    <div class="release-card-actions">
                        <button class="btn-card-tweet" data-id="${note.id}">
                            <i class="fa-brands fa-x-twitter"></i> Tweet This
                        </button>
                    </div>
                </div>
            `;
            
            // Add click action to the selection checkbox
            card.querySelector('.custom-cb').addEventListener('click', (e) => {
                e.stopPropagation();
                toggleNoteSelection(note.id);
            });

            // Card click toggle selection
            card.addEventListener('click', (e) => {
                // If user clicks a link, don't toggle selection
                if (e.target.tagName === 'A' || e.target.closest('a') || e.target.closest('.btn-card-tweet')) {
                    return;
                }
                toggleNoteSelection(note.id);
            });

            // Tweet Single Update Button
            card.querySelector('.btn-card-tweet').addEventListener('click', (e) => {
                e.stopPropagation();
                openTweetComposer([note.id]);
            });

            grid.appendChild(card);
        });
        
        releaseFeed.appendChild(dateSection);
    });
}

function getTypeClass(type) {
    const val = type.toLowerCase();
    if (val.includes('feature')) return 'feat';
    if (val.includes('announcement')) return 'ann';
    if (val.includes('breaking')) return 'break';
    if (val.includes('issue')) return 'issue';
    if (val.includes('change')) return 'change';
    return 'gen';
}

// Selection Manager
function toggleNoteSelection(noteId) {
    if (selectedNoteIds.has(noteId)) {
        selectedNoteIds.delete(noteId);
        document.getElementById(`card-${noteId}`)?.classList.remove('selected');
    } else {
        selectedNoteIds.add(noteId);
        document.getElementById(`card-${noteId}`)?.classList.add('selected');
    }
    updateSelectionUI();
}

function updateSelectionUI() {
    const count = selectedNoteIds.size;
    statSelected.textContent = count;
    drawerCount.textContent = count;
    
    if (count > 0) {
        actionDrawer.classList.add('visible');
    } else {
        actionDrawer.classList.remove('visible');
    }
}

function clearAllSelection() {
    selectedNoteIds.forEach(id => {
        document.getElementById(`card-${id}`)?.classList.remove('selected');
    });
    selectedNoteIds.clear();
    updateSelectionUI();
}

// Tweet Composing Dialog Logic
function openTweetComposer(ids) {
    const selectedNotes = allNotes.filter(n => ids.includes(n.id));
    if (selectedNotes.length === 0) return;

    // Create Draft Text
    let draftText = '';
    
    if (selectedNotes.length === 1) {
        const note = selectedNotes[0];
        // Clean description text
        let cleanDesc = note.cleanedText;
        
        // Draft format
        draftText = `📢 BigQuery Release (${note.date}):\n`;
        draftText += `[${note.type}] ${cleanDesc}\n\n`;
        draftText += `Read more details here:\n${note.link}\n\n`;
        draftText += `#BigQuery #GoogleCloud`;
    } else {
        // Multi-select formatting
        draftText = `🚀 BigQuery Updates Summary:\n\n`;
        selectedNotes.forEach(note => {
            let bullet = `• [${note.date}] ${note.type}: ${note.cleanedText}`;
            if (bullet.length > 90) {
                bullet = bullet.substring(0, 87) + '...';
            }
            draftText += `${bullet}\n`;
        });
        
        // Append first link as source
        draftText += `\nDetails: ${selectedNotes[0].link}\n\n`;
        draftText += `#BigQuery #GoogleCloud #Data`;
    }

    tweetTextarea.value = draftText;
    
    // Setup references preview inside Modal
    tweetSourcePreview.innerHTML = selectedNotes.map(note => `
        <div style="margin-bottom: 0.75rem; padding-bottom: 0.75rem; border-bottom: 1px solid rgba(255,255,255,0.05);">
            <strong style="color:var(--accent);">${note.date} - ${note.type}</strong>
            <p style="margin-top: 0.25rem;">${note.cleanedText}</p>
        </div>
    `).join('');

    // Toggle composer modal view
    updateCharCounter();
    tweetModal.classList.add('visible');
}

// Update Character limit and SVG Progress Indicator
function updateCharCounter() {
    const count = tweetTextarea.value.length;
    charCounter.textContent = `${count} / ${MAX_TWEET_CHARS}`;
    
    // Character Progress percentage
    const pct = Math.min(100, (count / MAX_TWEET_CHARS) * 100);
    const offset = CIRCUMFERENCE - (pct / 100) * CIRCUMFERENCE;
    
    progressCircle.style.strokeDashoffset = offset;
    
    // Classes adjustments for Warning state
    charCounter.classList.remove('warning', 'danger');
    if (count >= MAX_TWEET_CHARS) {
        charCounter.classList.add('danger');
        progressCircle.setAttribute('stroke', 'var(--color-break)');
        btnSendTweet.disabled = true;
    } else if (count >= 240) {
        charCounter.classList.add('warning');
        progressCircle.setAttribute('stroke', 'var(--color-issue)');
        btnSendTweet.disabled = false;
    } else {
        progressCircle.setAttribute('stroke', 'var(--twitter-color)');
        btnSendTweet.disabled = count === 0;
    }
}

// Auto-Shortener Algorithm
function autoShortenTweet() {
    const count = tweetTextarea.value.length;
    if (count <= MAX_TWEET_CHARS) return; // No shortening needed

    const activeIds = getComposerActiveNoteIds();
    const selectedNotes = allNotes.filter(n => activeIds.includes(n.id));
    if (selectedNotes.length === 0) return;

    let draftText = '';

    if (selectedNotes.length === 1) {
        const note = selectedNotes[0];
        // Shorten the description text dynamically to fit character constraints
        // Determine characters left for description:
        const header = `📢 BigQuery Release (${note.date}):\n[${note.type}] `;
        const footer = `\n\nRead more details here:\n${note.link}\n\n#BigQuery #GoogleCloud`;
        
        const charsLeft = MAX_TWEET_CHARS - header.length - footer.length - 5; // buffer safety
        
        if (charsLeft > 10) {
            let truncatedDesc = note.cleanedText.substring(0, charsLeft) + '...';
            draftText = `${header}${truncatedDesc}${footer}`;
        } else {
            // Extreme truncate
            draftText = `📢 BigQuery Release (${note.date}): [${note.type}]\nDetails:\n${note.link}\n\n#BigQuery #GoogleCloud`;
        }
    } else {
        // Multi-select shortening
        draftText = `🚀 BigQuery Updates:\n\n`;
        const headerFooterLen = draftText.length + `\nDetails: ${selectedNotes[0].link}\n\n#BigQuery #GoogleCloud`.length;
        const budget = MAX_TWEET_CHARS - headerFooterLen - 10;
        const charPerNote = Math.floor(budget / selectedNotes.length);

        selectedNotes.forEach(note => {
            let desc = note.cleanedText;
            let noteStr = `• [${note.date}] ${note.type}: `;
            let remainingBudget = charPerNote - noteStr.length;
            
            if (remainingBudget > 6) {
                noteStr += desc.substring(0, remainingBudget - 4) + '...\n';
            } else {
                noteStr += `${desc.substring(0, 10)}...\n`;
            }
            draftText += noteStr;
        });

        draftText += `\nDetails: ${selectedNotes[0].link}\n\n#BigQuery #GoogleCloud`;
    }

    tweetTextarea.value = draftText;
    updateCharCounter();
}

// Retrieve currently Compose note references
function getComposerActiveNoteIds() {
    // Read from preview cards
    const activeCards = tweetSourcePreview.children;
    // We can also fallback to all selection
    return Array.from(selectedNoteIds);
}

// Trigger browser tweet sharing intent
function triggerTweetIntent() {
    const text = tweetTextarea.value;
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'width=550,height=420');
    tweetModal.classList.remove('visible');
    clearAllSelection();
}

// Event Listeners Configuration
btnRefresh.addEventListener('click', () => loadReleaseNotes(true));
btnRetry.addEventListener('click', () => loadReleaseNotes(false));

btnResetFilters.addEventListener('click', () => {
    currentFilter = 'all';
    searchQuery = '';
    searchInput.value = '';
    btnClearSearch.style.display = 'none';
    
    document.querySelectorAll('.filter-pill').forEach(pill => {
        if (pill.dataset.filter === 'all') {
            pill.classList.add('active');
        } else {
            pill.classList.remove('active');
        }
    });
    
    renderFeed();
});

// Search Filtering
searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    if (searchQuery.trim()) {
        btnClearSearch.style.display = 'block';
    } else {
        btnClearSearch.style.display = 'none';
    }
    renderFeed();
});

btnClearSearch.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    btnClearSearch.style.display = 'none';
    renderFeed();
});

// Sort Filtering
sortSelect.addEventListener('change', (e) => {
    sortBy = e.target.value;
    renderFeed();
});

// Category pills filters
filterPillsContainer.addEventListener('click', (e) => {
    const pill = e.target.closest('.filter-pill');
    if (!pill) return;
    
    document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    
    currentFilter = pill.dataset.filter;
    renderFeed();
});

// Selection Drawer Button compose
btnComposeTweet.addEventListener('click', () => {
    openTweetComposer(Array.from(selectedNoteIds));
});

btnClearSelection.addEventListener('click', clearAllSelection);

// Modal Controls
btnCloseModal.addEventListener('click', () => {
    tweetModal.classList.remove('visible');
});

btnCancelTweet.addEventListener('click', () => {
    tweetModal.classList.remove('visible');
});

tweetTextarea.addEventListener('input', updateCharCounter);
btnShorten.addEventListener('click', autoShortenTweet);
btnSendTweet.addEventListener('click', triggerTweetIntent);

// Close modal if clicked outside card
tweetModal.addEventListener('click', (e) => {
    if (e.target === tweetModal) {
        tweetModal.classList.remove('visible');
    }
});

// Start Application on Load
document.addEventListener('DOMContentLoaded', () => {
    loadReleaseNotes();
});
