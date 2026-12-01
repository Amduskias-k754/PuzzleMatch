// ==========================================
// 1. GESTION DE LA PAGE DE CONNEXION (index.html)
// ==========================================
const loginForm = document.getElementById('login-form');
const signupForm = document.getElementById('signup-form');
const footerToSignup = document.getElementById('footer-to-signup');
const footerToLogin = document.getElementById('footer-to-login');
const authTagline = document.getElementById('auth-tagline');
const btnShowSignup = document.getElementById('btn-show-signup');
const btnShowLogin = document.getElementById('btn-show-login');

if (btnShowSignup && btnShowLogin) {
    btnShowSignup.addEventListener('click', (e) => {
        e.preventDefault();
        loginForm.classList.add('hidden');
        footerToSignup.classList.add('hidden');
        signupForm.classList.remove('hidden');
        footerToLogin.classList.remove('hidden');
        authTagline.textContent = "Join your tribe and start tracking your puzzle pieces.";
    });

    btnShowLogin.addEventListener('click', (e) => {
        e.preventDefault();
        signupForm.classList.add('hidden');
        footerToLogin.classList.add('hidden');
        loginForm.classList.remove('hidden');
        footerToSignup.classList.remove('hidden');
        authTagline.textContent = "Manage your collection and find tribe trades.";
    });

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;
        try {
            await Database.signIn(email, password);
            window.location.href = 'dashboard.html';
        } catch (err) {
            alert("Erreur de connexion : " + err.message);
        }
    });

    signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('signup-email').value;
        const password = document.getElementById('signup-password').value;
        const inGameId = document.getElementById('signup-game-id').value;
        const chief = document.getElementById('signup-chief').value;
        const kingdom = document.getElementById('signup-kingdom').value;
        const tribeId = document.getElementById('signup-tribe-select') ? document.getElementById('signup-tribe-select').value : null;

        try {
            await Database.signUp(email, password, inGameId, chief, kingdom, tribeId || null);
            alert(`Bienvenue Chef ${chief} ! Ton compte est créé.`);
            window.location.href = 'dashboard.html';
        } catch (err) {
            alert("Erreur d'inscription : " + err.message);
        }
    });
}

// ==========================================
// 2. OUTILS COMMUNS
// ==========================================
const shareBtn = document.getElementById('share-btn');
if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
        const shareData = {
            title: 'PuzzleMatch for Viking Rise',
            text: 'Check out this awesome tool to track puzzles and organize trades within our tribe!',
            url: window.location.href
        };
        try {
            if (navigator.share) await navigator.share(shareData);
            else {
                await navigator.clipboard.writeText(window.location.href);
                alert('Link copied to clipboard!');
            }
        } catch (err) { console.log('Share canceled', err); }
    });
}

async function fetchLastUpdateYear() {
    const yearSpan = document.getElementById('last-update-year');
    if (!yearSpan) return;
    try {
        const res = await fetch('https://api.github.com/repos/amduskias-k754/PuzzleMatch/commits?per_page=1');
        if (res.ok) {
            const data = await res.json();
            yearSpan.textContent = new Date(data[0].commit.author.date).getFullYear();
        }
    } catch (e) { console.log('Mode local'); }
}
fetchLastUpdateYear();

// ==========================================
// 3. LOGIQUE DU DASHBOARD & MULTI-COMPTES
// ==========================================
let currentUser = null;
let myPlayers = [];
let currentPlayer = null;
let allTribes = [];
let catalog = { colors: [], collection: null, puzzles: [] };
let inventoryMap = {};
let currentSpread = 0;
const ITEMS_PER_SPREAD = 6;

async function switchPlayer(inGameId) {
    const target = myPlayers.find(p => p.in_game_id === inGameId);
    if (!target) return;

    currentPlayer = target;
    localStorage.setItem('active_player_id', inGameId);

    inventoryMap = {};
    const rawInventory = await Database.getPlayerInventory(currentPlayer.in_game_id);
    rawInventory.forEach(item => {
        inventoryMap[`${item.puzzle_id}_${item.part_number}`] = item.quantity;
    });

    renderPlayerSelector();
    renderDashboard();
    if (!document.getElementById('profile-view').classList.contains('hidden')) {
        renderProfileManagement();
    }
}

function renderPlayerSelector() {
    const selector = document.getElementById('player-switcher');
    if (!selector) return;

    selector.innerHTML = myPlayers.map(p => `
        <option value="${p.in_game_id}" ${p.in_game_id === currentPlayer.in_game_id ? 'selected' : ''}>
            ${p.player_nick} (K#${p.kingdom})
        </option>
    `).join('');
}

function getPuzzleTotalPieces(puzzle) {
    return (puzzle.rows && puzzle.columns) ? (puzzle.rows * puzzle.columns) : 28;
}

function getPuzzleStats(puzzle) {
    const totalPieces = getPuzzleTotalPieces(puzzle);
    let owned = 0, duplicates = 0;
    for (let i = 1; i <= totalPieces; i++) {
        const qty = inventoryMap[`${puzzle.id}_${i}`] || 0;
        if (qty >= 1) {
            owned++;
            duplicates += (qty - 1);
        }
    }
    return { owned, duplicates, totalPieces };
}

function renderDashboard() {
    const leftGrid = document.getElementById('left-page-grid');
    const rightGrid = document.getElementById('right-page-grid');
    if (!leftGrid || !rightGrid) return;

    leftGrid.innerHTML = '';
    rightGrid.innerHTML = '';

    const startIndex = currentSpread * ITEMS_PER_SPREAD;
    const pagePuzzles = catalog.puzzles.slice(startIndex, startIndex + ITEMS_PER_SPREAD);

    pagePuzzles.forEach((puzzle, index) => {
        const stats = getPuzzleStats(puzzle);
        const colorObj = catalog.colors.find(c => c.id === puzzle.color_id);
        const rarityClass = colorObj ? colorObj.name.toLowerCase() : 'gold';

        const cardHTML = `
            <div class="puzzle-card ${rarityClass}" onclick="openPuzzleModal(${puzzle.id})" style="background-image: url('${puzzle.image_path}'); background-size: cover; background-position: center;">
                <span class="dup-badge">Available duplicates: ${stats.duplicates}</span>
                <div class="puzzle-art">
                    <span class="piece-count">${stats.owned}/${stats.totalPieces}</span>
                </div>
                <h3>${puzzle.name}</h3>
            </div>
        `;
        if (index < 3) leftGrid.innerHTML += cardHTML;
        else rightGrid.innerHTML += cardHTML;
    });

    let allOwned = 0, allTotal = 0, allDups = 0;
    catalog.puzzles.forEach(p => {
        const s = getPuzzleStats(p);
        allOwned += s.owned;
        allTotal += s.totalPieces;
        allDups += s.duplicates;
    });
    const allPercent = Math.round((allOwned / allTotal) * 100) || 0;
    const totalEl = document.getElementById('total-stats');
    if (totalEl) {
        totalEl.innerHTML = `Progress Total: <strong>${allOwned}/${allTotal} (${allPercent}%)</strong> &bull; Available duplicates: <strong>${allDups}</strong>`;
    }

    const maxSpread = Math.ceil(catalog.puzzles.length / ITEMS_PER_SPREAD) - 1;
    const prevBtn = document.getElementById('btn-prev-page');
    const nextBtn = document.getElementById('btn-next-page');
    if (prevBtn) prevBtn.disabled = (currentSpread === 0);
    if (nextBtn) nextBtn.disabled = (currentSpread >= maxSpread);

    if (currentPlayer) {
        const nameEl = document.getElementById('display-name');
        const idEl = document.getElementById('display-id');
        const tribeEl = document.getElementById('display-tribe');
        const kingdomEl = document.getElementById('display-kingdom');

        if (nameEl) nameEl.textContent = currentPlayer.player_nick;
        if (idEl) idEl.textContent = `ID: ${currentPlayer.in_game_id}`;
        if (kingdomEl) kingdomEl.textContent = `Kingdom #${currentPlayer.kingdom}`;
        if (tribeEl) {
            tribeEl.textContent = currentPlayer.tribes ? `[${currentPlayer.tribes.short_code}] ${currentPlayer.tribes.full_name}` : '[No Tribe]';
        }
    }
}

// Pagination
const btnPrev = document.getElementById('btn-prev-page');
const btnNext = document.getElementById('btn-next-page');
if (btnPrev && btnNext) {
    btnPrev.addEventListener('click', () => {
        if (currentSpread > 0) { currentSpread--; renderDashboard(); }
    });
    btnNext.addEventListener('click', () => {
        const maxSpread = Math.ceil(catalog.puzzles.length / ITEMS_PER_SPREAD) - 1;
        if (currentSpread < maxSpread) { currentSpread++; renderDashboard(); }
    });
}

// ==========================================
// 4. MODALE DES PIÈCES
// ==========================================
let activeModalPuzzleId = null;
let tempPuzzlePieces = {};

function openPuzzleModal(puzzleId) {
    const puzzle = catalog.puzzles.find(p => p.id === puzzleId);
    if (!puzzle) return;

    activeModalPuzzleId = puzzleId;
    const totalPieces = getPuzzleTotalPieces(puzzle);
    document.getElementById('modal-puzzle-title').textContent = `${puzzle.name} (${totalPieces} pieces)`;
    
    tempPuzzlePieces = {};
    for (let i = 1; i <= totalPieces; i++) {
        const qty = inventoryMap[`${puzzleId}_${i}`] || 0;
        if (qty > 0) tempPuzzlePieces[i] = qty;
    }

    const piecesGridEl = document.getElementById('pieces-grid');
    piecesGridEl.style.gridTemplateColumns = puzzle.columns ? `repeat(${puzzle.columns}, 1fr)` : "repeat(5, 1fr)";
    renderPiecesGrid(totalPieces);

    const modalEl = document.getElementById('puzzle-modal');
    if (modalEl) {
        modalEl.classList.remove('hidden');
        modalEl.style.display = 'flex';
    }
}

function renderPiecesGrid(totalPieces) {
    const gridEl = document.getElementById('pieces-grid');
    if (!gridEl) return;
    gridEl.innerHTML = '';

    for (let i = 1; i <= totalPieces; i++) {
        const qty = tempPuzzlePieces[i] || 0;
        const pieceDiv = document.createElement('div');
        pieceDiv.className = 'piece-box';
        if (qty === 1) pieceDiv.classList.add('owned');
        if (qty > 1) pieceDiv.classList.add('duplicate');

        pieceDiv.innerHTML = `<div class="piece-num">#${i}</div><div class="piece-qty">${qty > 0 ? 'x' + qty : '—'}</div>`;

        pieceDiv.addEventListener('click', (e) => {
            e.preventDefault();
            tempPuzzlePieces[i] = (tempPuzzlePieces[i] || 0) + 1;
            renderPiecesGrid(totalPieces);
        });

        pieceDiv.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            if (tempPuzzlePieces[i] > 0) {
                tempPuzzlePieces[i]--;
                if (tempPuzzlePieces[i] === 0) delete tempPuzzlePieces[i];
            }
            renderPiecesGrid(totalPieces);
        });

        gridEl.appendChild(pieceDiv);
    }
}

function closeModal() {
    const modalEl = document.getElementById('puzzle-modal');
    if (modalEl) {
        modalEl.classList.add('hidden');
        modalEl.style.display = 'none';
    }
    activeModalPuzzleId = null;
}

// ==========================================
// 5. PROFIL & GESTION DES JOUEURS (CRUD)
// ==========================================
function renderProfileManagement() {
    const listEl = document.getElementById('players-management-list');
    if (!listEl) return;

    listEl.innerHTML = myPlayers.map(p => {
        const tribeLabel = p.tribes ? `[${p.tribes.short_code}] ${p.tribes.full_name}` : 'No Tribe';
        const isCurrent = currentPlayer && p.in_game_id === currentPlayer.in_game_id;
        
        return `
            <div class="modal-card" style="padding: 15px; border: ${isCurrent ? '2px solid #c59b27' : '1px solid #444'}; background: rgba(0,0,0,0.6);">
                <h3 style="margin-bottom: 5px; color: #fff;">${p.player_nick} ${isCurrent ? '⭐' : ''}</h3>
                <p style="font-size: 0.85em; opacity: 0.8; color: #ccc;">ID: ${p.in_game_id}</p>
                <p style="margin: 8px 0; color: #ddd;">Kingdom #${p.kingdom} &bull; ${tribeLabel}</p>
                <div style="display: flex; gap: 8px; margin-top: 12px;">
                    <button class="btn-secondary" onclick="openEditPlayerModal('${p.in_game_id}')">✏️ Edit</button>
                    <button class="btn-secondary" style="background: #7a1c1c; border-color: #7a1c1c;" onclick="handleDeletePlayer('${p.in_game_id}')">🗑️ Delete</button>
                </div>
            </div>
        `;
    }).join('');
}

function openEditPlayerModal(inGameId) {
    const player = myPlayers.find(p => p.in_game_id === inGameId);
    if (!player) return;

    document.getElementById('edit-player-id').value = player.in_game_id;
    document.getElementById('edit-player-id-display').value = player.in_game_id;
    document.getElementById('edit-player-nick').value = player.player_nick;
    document.getElementById('edit-player-kingdom').value = player.kingdom;

    const tribeSelect = document.getElementById('edit-player-tribe');
    tribeSelect.innerHTML = `<option value="">-- No Tribe --</option>` + allTribes.map(t => `
        <option value="${t.id}" ${player.tribe_id === t.id ? 'selected' : ''}>[${t.short_code}] ${t.full_name}</option>
    `).join('');

    const modal = document.getElementById('edit-player-modal');
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
}

async function handleDeletePlayer(inGameId) {
    if (myPlayers.length <= 1) {
        alert("You must keep at least one character on your account.");
        return;
    }
    if (!confirm(`Delete character ${inGameId} and all its puzzle inventory? This cannot be undone.`)) return;

    try {
        await Database.deletePlayer(inGameId);
        myPlayers = myPlayers.filter(p => p.in_game_id !== inGameId);

        if (currentPlayer && currentPlayer.in_game_id === inGameId) {
            await switchPlayer(myPlayers[0].in_game_id);
        } else {
            renderPlayerSelector();
        }
        renderProfileManagement();
    } catch (err) {
        alert("Error deleting player: " + err.message);
    }
}

// Affichage de l'historique des modifications
async function renderHistoryView() {
    const tbody = document.getElementById('history-table-body');
    if (!tbody || !currentUser) return;

    tbody.innerHTML = `<tr><td colspan="5" style="padding: 20px; text-align: center; color: #aaa;">Loading history...</td></tr>`;

    try {
        const historyData = await Database.getInventoryHistory(currentUser.id, 50);
        
        if (!historyData || historyData.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" style="padding: 20px; text-align: center; color: #aaa;">No modification history recorded yet. Go change some puzzle pieces!</td></tr>`;
            return;
        }

        tbody.innerHTML = historyData.map(row => {
            const dateStr = new Date(row.created_at).toLocaleString();
            const puzzleName = row.puzzles ? row.puzzles.name : `Puzzle #${row.puzzle_id}`;
            const diff = row.new_quantity - row.old_quantity;
            const diffBadge = diff > 0 
                ? `<span style="color: #4ade80;">+${diff} (${row.old_quantity} ➔ ${row.new_quantity})</span>` 
                : `<span style="color: #f87171;">${diff} (${row.old_quantity} ➔ ${row.new_quantity})</span>`;

            return `
                <tr style="border-bottom: 1px solid #333;">
                    <td style="padding: 10px 12px; opacity: 0.8; font-size: 0.85em;">${dateStr}</td>
                    <td style="padding: 10px 12px; font-family: monospace;">${row.in_game_id}</td>
                    <td style="padding: 10px 12px; color: #c59b27; font-weight: bold;">${puzzleName}</td>
                    <td style="padding: 10px 12px;">Piece #${row.part_number}</td>
                    <td style="padding: 10px 12px;">${diffBadge}</td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        console.error("Erreur chargement historique :", err);
        tbody.innerHTML = `<tr><td colspan="5" style="padding: 20px; text-align: center; color: #f87171;">Error loading history.</td></tr>`;
    }
}

// ==========================================
// 6. INITIALISATION & ÉCOUTEURS GLOBAUX
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
    const isDashboard = !!document.getElementById('left-page-grid');
    const isLoginPage = !!document.getElementById('login-form');

    currentUser = await Database.getSessionUser();

    if (isLoginPage && currentUser) {
        window.location.href = 'dashboard.html';
        return;
    }

    if (isDashboard && !currentUser) {
        window.location.href = 'index.html';
        return;
    }

    if (isDashboard && currentUser) {
        try {
            const [catalogData, playersData, tribesData] = await Promise.all([
                Database.getActiveCatalog(),
                Database.getMyPlayers(currentUser.id),
                Database.getAllTribes()
            ]);

            catalog = catalogData;
            myPlayers = playersData;
            allTribes = tribesData;

            const addTribeSelect = document.getElementById('new-player-tribe');
            if (addTribeSelect) {
                addTribeSelect.innerHTML = `<option value="">-- No Tribe --</option>` + allTribes.map(t => `
                    <option value="${t.id}">[${t.short_code}] ${t.full_name}</option>
                `).join('');
            }

            if (myPlayers.length > 0) {
                const savedPlayerId = localStorage.getItem('active_player_id');
                const initialPlayer = myPlayers.find(p => p.in_game_id === savedPlayerId) || myPlayers[0];
                await switchPlayer(initialPlayer.in_game_id);
            }

            const switcherEl = document.getElementById('player-switcher');
            if (switcherEl) {
                switcherEl.addEventListener('change', (e) => switchPlayer(e.target.value));
            }

            const logoutBtn = document.getElementById('btn-logout');
            if (logoutBtn) {
                logoutBtn.addEventListener('click', () => Database.signOut());
            }
        } catch (error) {
            console.error("Erreur d'initialisation :", error);
        }
    }

    // Navigation entre les vues du Dashboard (Collection, History, Profile)
    const navCollection = document.getElementById('nav-collection');
    const navHistory = document.getElementById('nav-history');
    const navProfile = document.getElementById('nav-profile');
    
    const grimoireView = document.querySelector('main.grimoire-container:not(#profile-view):not(#history-view)');
    const historyView = document.getElementById('history-view');
    const profileView = document.getElementById('profile-view');

    if (navCollection && navHistory && navProfile) {
        navCollection.addEventListener('click', (e) => {
            e.preventDefault();
            navCollection.classList.add('active');
            navHistory.classList.remove('active');
            navProfile.classList.remove('active');
            grimoireView.classList.remove('hidden');
            historyView.classList.add('hidden');
            profileView.classList.add('hidden');
        });

        navHistory.addEventListener('click', (e) => {
            e.preventDefault();
            navHistory.classList.add('active');
            navCollection.classList.remove('active');
            navProfile.classList.remove('active');
            grimoireView.classList.add('hidden');
            historyView.classList.remove('hidden');
            profileView.classList.add('hidden');
            renderHistoryView();
        });

        navProfile.addEventListener('click', (e) => {
            e.preventDefault();
            navProfile.classList.add('active');
            navCollection.classList.remove('active');
            navHistory.classList.remove('active');
            grimoireView.classList.add('hidden');
            historyView.classList.add('hidden');
            profileView.classList.remove('hidden');
            renderProfileManagement();
        });
    }

    const btnRefreshHistory = document.getElementById('btn-refresh-history');
    if (btnRefreshHistory) {
        btnRefreshHistory.addEventListener('click', renderHistoryView);
    }

    // Gestion des modales d'ajout de personnage
    const addPlayerModal = document.getElementById('add-player-modal');
    const btnOpenAddPlayer = document.getElementById('btn-open-add-player');
    const btnProfileAddPlayer = document.getElementById('btn-profile-add-player');
    const closeAddPlayerModal = document.getElementById('close-add-player-modal');
    const addPlayerForm = document.getElementById('add-player-form');

    const openAddModalFunc = () => {
        if (addPlayerModal) {
            addPlayerModal.classList.remove('hidden');
            addPlayerModal.style.display = 'flex';
        }
    };
    const closeAddModalFunc = () => {
        if (addPlayerModal) {
            addPlayerModal.classList.add('hidden');
            addPlayerModal.style.display = 'none';
        }
    };

    if (btnOpenAddPlayer) btnOpenAddPlayer.addEventListener('click', openAddModalFunc);
    if (btnProfileAddPlayer) btnProfileAddPlayer.addEventListener('click', openAddModalFunc);
    if (closeAddPlayerModal) closeAddPlayerModal.addEventListener('click', closeAddModalFunc);

    if (addPlayerForm) {
        addPlayerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const inGameId = document.getElementById('new-player-id').value.trim();
            const nick = document.getElementById('new-player-nick').value.trim();
            const kingdom = document.getElementById('new-player-kingdom').value.trim();
            const tribeId = document.getElementById('new-player-tribe').value || null;

            try {
                const newPlayer = await Database.createPlayer(currentUser.id, inGameId, nick, kingdom, tribeId);
                myPlayers.push(newPlayer);
                await switchPlayer(newPlayer.in_game_id);

                addPlayerForm.reset();
                closeAddModalFunc();
                if (!profileView.classList.contains('hidden')) {
                    renderProfileManagement();
                }
            } catch (err) {
                alert("Erreur lors de l'ajout du personnage : " + err.message);
            }
        });
    }

    // Gestion de la modale d'édition de personnage
    const editPlayerModal = document.getElementById('edit-player-modal');
    const closeEditPlayerModal = document.getElementById('close-edit-player-modal');
    const editPlayerForm = document.getElementById('edit-player-form');

    if (closeEditPlayerModal) {
        closeEditPlayerModal.addEventListener('click', () => {
            editPlayerModal.classList.add('hidden');
            editPlayerModal.style.display = 'none';
        });
    }

    if (editPlayerForm) {
        editPlayerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const inGameId = document.getElementById('edit-player-id').value;
            const nick = document.getElementById('edit-player-nick').value.trim();
            const kingdom = document.getElementById('edit-player-kingdom').value.trim();
            const tribeId = document.getElementById('edit-player-tribe').value || null;

            try {
                const updated = await Database.updatePlayer(inGameId, {
                    player_nick: nick,
                    kingdom: kingdom,
                    tribe_id: tribeId
                });

                const index = myPlayers.findIndex(p => p.in_game_id === inGameId);
                if (index !== -1) myPlayers[index] = updated;

                if (currentPlayer && currentPlayer.in_game_id === inGameId) {
                    currentPlayer = updated;
                    renderDashboard();
                }
                renderPlayerSelector();
                renderProfileManagement();

                editPlayerModal.classList.add('hidden');
                editPlayerModal.style.display = 'none';
            } catch (err) {
                alert("Erreur lors de la modification : " + err.message);
            }
        });
    }

    // Écouteurs de la modale des pièces
    const modalEl = document.getElementById('puzzle-modal');
    const btnCloseModal = document.getElementById('close-modal');
    const btnSaveModal = document.getElementById('btn-save-puzzle');

    if (btnCloseModal) {
        btnCloseModal.addEventListener('click', () => {
            if (confirm("Are you sure you want to close? Modifications will be discarded")) closeModal();
        });
    }

    if (btnSaveModal) {
        btnSaveModal.addEventListener('click', async () => {
            if (activeModalPuzzleId && currentPlayer) {
                const puzzle = catalog.puzzles.find(p => p.id === activeModalPuzzleId);
                const totalPieces = getPuzzleTotalPieces(puzzle);
                try {
                    for (let i = 1; i <= totalPieces; i++) {
                        const newQty = tempPuzzlePieces[i] || 0;
                        const oldQty = inventoryMap[`${activeModalPuzzleId}_${i}`] || 0;
                        if (newQty !== oldQty) {
                            await Database.updatePieceQuantity(currentPlayer.in_game_id, activeModalPuzzleId, i, newQty);
                            inventoryMap[`${activeModalPuzzleId}_${i}`] = newQty;
                        }
                    }
                    renderDashboard();
                } catch (err) {
                    alert("Erreur lors de la sauvegarde : " + err.message);
                }
            }
            closeModal();
        });
    }

    if (modalEl) {
        modalEl.addEventListener('click', (e) => {
            if (e.target === modalEl && confirm("Are you sure you want to close? Modifications will be discarded")) {
                closeModal();
            }
        });
    }


});
// ==========================================
// 7. MODULE FIND MATCH (ÉCHANGES DE TRIBU)
// ==========================================

async function openFindMatchModal() {
    const modal = document.getElementById('match-modal');
    const container = document.getElementById('match-results-container');
    const instructions = document.getElementById('match-instructions');
    
    if (!modal || !container) return;

    if (!currentPlayer || !currentPlayer.tribe_id) {
        alert("You must be part of a Tribe to use FIND MATCH. Update your profile and join a tribe first!");
        return;
    }

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    container.innerHTML = `<p style="text-align: center; color: #aaa; padding: 20px;">Analyzing tribe inventories by color compatibility...</p>`;
    instructions.textContent = `Tribe: [${currentPlayer.tribes.short_code}] ${currentPlayer.tribes.full_name}`;

    try {
        const tribePlayers = await Database.getTribeInventory(currentPlayer.tribe_id);

        let matchesByPlayer = {};

        tribePlayers.forEach(member => {
            if (member.in_game_id === currentPlayer.in_game_id) return;

            let memberInventory = {};
            if (member.user_inventory) {
                member.user_inventory.forEach(item => {
                    memberInventory[`${item.puzzle_id}_${item.part_number}`] = item.quantity;
                });
            }

            catalog.puzzles.forEach(puzzle => {
                const totalPieces = getPuzzleTotalPieces(puzzle);
                const puzzleColorId = puzzle.color_id;

                for (let i = 1; i <= totalPieces; i++) {
                    const key = `${puzzle.id}_${i}`;
                    const memberQty = memberInventory[key] || 0;
                    const myQty = inventoryMap[key] || 0;

                    if (myQty === 0 && memberQty >= 2) {
                        if (!matchesByPlayer[member.in_game_id]) {
                            matchesByPlayer[member.in_game_id] = { name: member.player_nick, colors: {} };
                        }
                        if (!matchesByPlayer[member.in_game_id].colors[puzzleColorId]) {
                            matchesByPlayer[member.in_game_id].colors[puzzleColorId] = { canGet: [], canGive: [] };
                        }
                        matchesByPlayer[member.in_game_id].colors[puzzleColorId].canGet.push({
                            puzzleName: puzzle.name,
                            partNum: i
                        });
                    }

                    if (myQty > 1 && memberQty === 0) {
                        if (!matchesByPlayer[member.in_game_id]) {
                            matchesByPlayer[member.in_game_id] = { name: member.player_nick, colors: {} };
                        }
                        if (!matchesByPlayer[member.in_game_id].colors[puzzleColorId]) {
                            matchesByPlayer[member.in_game_id].colors[puzzleColorId] = { canGet: [], canGive: [] };
                        }
                        matchesByPlayer[member.in_game_id].colors[puzzleColorId].canGive.push({
                            puzzleName: puzzle.name,
                            partNum: i
                        });
                    }
                }
            });
        });

        const playerIds = Object.keys(matchesByPlayer);
        if (playerIds.length === 0) {
            container.innerHTML = `<p style="text-align: center; color: #aaa; padding: 20px;">No trades found with the same color restrictions within your tribe.</p>`;
            return;
        }

        let html = `<div style="display: flex; flex-direction: column; gap: 15px;">`;

        playerIds.forEach(id => {
            const partner = matchesByPlayer[id];
            
            html += `
                <div style="background: rgba(0,0,0,0.5); border: 1px solid #444; border-radius: 8px; padding: 12px;">
                    <div style="font-size: 1.1em; font-weight: bold; color: #c59b27; margin-bottom: 8px; border-bottom: 1px solid #333; padding-bottom: 4px;">
                        🤝 Partner: <span style="color: #fff;">${partner.name}</span>
                    </div>
            `;

            Object.keys(partner.colors).forEach(colorId => {
                const colorData = partner.colors[colorId];
                const colorObj = catalog.colors.find(c => c.id == colorId);
                const colorName = colorObj ? colorObj.name : `Color #${colorId}`;

                const totalCanGet = colorData.canGet.length;
                const totalCanGive = colorData.canGive.length;

                // Utilisation de <details> pour un affichage repliable par défaut avec résumé et compteurs
                html += `
                    <details style="margin-top: 8px; background: rgba(255,255,255,0.03); border: 1px solid #444; border-radius: 6px; padding: 8px;">
                        <summary style="cursor: pointer; font-weight: bold; color: #e2b742; display: flex; justify-content: space-between; align-items: center; outline: none;">
                            <span>Rarity: ${colorName}</span>
                            <span style="font-size: 0.85em; background: rgba(0,0,0,0.4); padding: 2px 8px; border-radius: 12px; border: 1px solid #555; color: #ccc;">
                                📥 Get: <strong style="color: #4ade80;">${totalCanGet}</strong> &nbsp;|&nbsp; 📤 Give: <strong style="color: #f87171;">${totalCanGive}</strong>
                            </span>
                        </summary>
                        
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; padding-top: 8px; border-top: 1px solid #333;">
                            <div style="background: rgba(74, 222, 128, 0.05); border: 1px solid rgba(74, 222, 128, 0.2); padding: 8px; border-radius: 4px;">
                                <div style="font-weight: bold; color: #4ade80; font-size: 0.85em; margin-bottom: 4px;">📥 You can get (${totalCanGet}):</div>
                                ${totalCanGet === 0 ? '<span style="color: #777; font-size: 0.8em;">None</span>' : 
                                    colorData.canGet.map(item => `<div style="font-size: 0.85em; color: #ddd;">• ${item.puzzleName} (#${item.partNum})</div>`).join('')
                                }
                            </div>
                            <div style="background: rgba(248, 113, 113, 0.05); border: 1px solid rgba(248, 113, 113, 0.2); padding: 8px; border-radius: 4px;">
                                <div style="font-weight: bold; color: #f87171; font-size: 0.85em; margin-bottom: 4px;">📤 You can give (${totalCanGive}):</div>
                                ${totalCanGive === 0 ? '<span style="color: #777; font-size: 0.8em;">None</span>' : 
                                    colorData.canGive.map(item => `<div style="font-size: 0.85em; color: #ddd;">• ${item.puzzleName} (#${item.partNum})</div>`).join('')
                                }
                            </div>
                        </div>
                    </details>
                `;
            });

            html += `</div>`;
        });

        html += `</div>`;
        container.innerHTML = html;

    } catch (err) {
        console.error("Erreur Find Match :", err);
        container.innerHTML = `<p style="text-align: center; color: #f87171; padding: 20px;">Error calculating matches: ${err.message}</p>`;
    }
}

// Branchement des écouteurs pour la modale Find Match dans DOMContentLoaded
document.addEventListener('DOMContentLoaded', () => {
    const btnFindMatch = document.getElementById('btn-find-match');
    const matchModal = document.getElementById('match-modal');
    const closeMatchModal = document.getElementById('close-match-modal');
    const btnCloseMatch = document.getElementById('btn-close-match');

    if (btnFindMatch) {
        btnFindMatch.addEventListener('click', openFindMatchModal);
    }

    const closeMatchFunc = () => {
        if (matchModal) {
            matchModal.classList.add('hidden');
            matchModal.style.display = 'none';
        }
    };

    if (closeMatchModal) closeMatchModal.addEventListener('click', closeMatchFunc);
    if (btnCloseMatch) btnCloseMatch.addEventListener('click', closeMatchFunc);

    if (matchModal) {
        matchModal.addEventListener('click', (e) => {
            if (e.target === matchModal) closeMatchFunc();
        });
    }
});