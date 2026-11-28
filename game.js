// --- KONFIGURASI BOARD ---
let board;
const boardWidth = 1100;
const boardHeight = 420;
let context;

// --- STATE GAME, AUTH & HIGH SCORE ---
let gameState = "LOGIN"; // LOGIN, START, PLAYING, PAUSED, GAMEOVER, WIN
let currentPlayer = localStorage.getItem("terminalDashCurrentPlayer") || "";
let leaderboardData = JSON.parse(localStorage.getItem("terminalDashLeaderboard")) || [];

let score = 0;
let highScore = 0;
let elapsedTime = 0;
let lastTimestamp = 0;

// --- PILIHAN GAME MODE (ENDLESS vs WIN MODE) ---
const gameModes = [
    { label: "ENDLESS (∞)", duration: Infinity },
    { label: "SYNC_45s (WIN)", duration: 45 },
    { label: "SYNC_90s (WIN)", duration: 90 }
];
let modeIndex = 0;
let targetWinTime = gameModes[modeIndex].duration;

// --- DAFTAR LAGU (BGM & BPM) ---
const songList = [
    { title: "WILLPOWER", src: "./assets/Willpower.mp3", bpm: 128 },
    { title: "MARBLE_STORM", src: "./assets/MarbleStorm.mp3", bpm: 140 },
    { title: "ELECTROMAN_ADVENTURES", src: "./assets/ElectromanAdventures.mp3", bpm: 170 }
];
let songIndex = 0;
let currentBPM = songList[songIndex].bpm;

// --- NAVIGASI MAIN MENU, PAUSE MENU & END SCREEN ---
let selectedMenuIndex = 0;
let selectedPauseIndex = 0;
let selectedEndIndex = 0;

// --- SEAMLESS BGM & TEMPO ESCALATION ---
let speedMultiplier = 1.0;
let beatTimer = 0;
let beatPulse = 0;
let patternIndex = 0;
let lastAudioTime = 0;

// --- PLAYER (GLOWING TERMINAL CORE "[]") ---
const playerSize = 38;
const borderOffset = 44;
const groundY = boardHeight - borderOffset - playerSize;
const ceilingY = borderOffset;

let player = {
    x: 110,
    y: groundY,
    width: playerSize,
    height: playerSize,
    velocityY: 0,
    gravityDir: 1,
    rotation: 0,
    isGrounded: true,
    trail: []
};

const baseGravity = 0.72;
const jumpForce = 13.5;

// --- OBSTACLES, COINS, LOGS & PARTICLES ---
let obstacles = [];
let coins = [];
let particles = [];
let bgLogs = [];
let baseSpeed = 8.8;
let shakeTimer = 0;

const levelPattern = [
    0, 0, 1, 0, 3, 0, 1, 0,
    2, 0, 3, 0, 2, 0, 1, 4,
    0, 1, 1, 0, 2, 2, 0, 3,
    4, 0, 2, 0, 1, 3, 2, 0
];

let bgm;
let audioCtx;
let touchStartY = 0;

window.onload = function () {
    board = document.getElementById("board");
    board.width = boardWidth;
    board.height = boardHeight;
    context = board.getContext("2d");

    bgm = document.getElementById("bgm");
    if (bgm) {
        bgm.loop = true;
        applySelectedSong();
    }

    const logSamples = ["0x004F", "SYS_OK", "PING_1ms", "MEM_ALLOC", "010110", "ROOT@DASH", "NET_SYNC"];
    for (let i = 0; i < 16; i++) {
        bgLogs.push({
            x: Math.random() * boardWidth,
            y: 75 + Math.random() * (boardHeight - 150),
            text: logSamples[i % logSamples.length],
            speed: 0.7 + Math.random() * 0.9
        });
    }

    setupLoginEvents();
    setupMenuEvents();
    setupMobileControls();
    checkAuthStatus();

    window.addEventListener("keydown", handleInput, true);
    requestAnimationFrame(gameLoop);
};

// --- HELPER CONTAINER PLAYING STATE ---
function setContainerPlaying(isPlaying) {
    const container = document.querySelector(".game-container");
    if (!container) return;
    if (isPlaying) {
        container.classList.add("is-playing");
    } else {
        container.classList.remove("is-playing");
    }
}

// --- AKSI PLAYER (SHARED UNTUK KEYBOARD & TOUCH) ---
function triggerPlayerJump() {
    if (gameState === "PLAYING" && player.isGrounded) {
        player.velocityY = -jumpForce * player.gravityDir;
        player.isGrounded = false;
        playSfx("jump");
    }
}

function triggerPlayerFlip() {
    if (gameState === "PLAYING" && player.isGrounded) {
        player.gravityDir *= -1;
        player.isGrounded = false;
        player.velocityY = 2.5 * player.gravityDir;
        playSfx("flip");
    }
}

// --- SETUP KONTROL SENTUH MOBILE ---
function setupMobileControls() {
    const btnJump = document.getElementById("btnJump");
    const btnFlip = document.getElementById("btnFlip");
    const btnPause = document.getElementById("btnPause");
    const btnFullscreen = document.getElementById("btnFullscreen");

    if (btnFullscreen) {
        btnFullscreen.addEventListener("click", toggleFullscreen);
        document.addEventListener("fullscreenchange", updateFullscreenButton);
        updateFullscreenButton();
    }

    if (btnJump) {
        btnJump.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            triggerPlayerJump();
        });
    }

    if (btnFlip) {
        btnFlip.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            triggerPlayerFlip();
        });
    }

    if (btnPause) {
        btnPause.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            if (gameState === "PLAYING") {
                pauseGame();
            } else if (gameState === "PAUSED") {
                resumeGame();
            }
        });
    }

    if (board) {
        board.addEventListener("touchstart", (e) => {
            if (gameState !== "PLAYING") return;
            e.preventDefault();
            touchStartY = e.touches[0].clientY;
            triggerPlayerJump();
        }, { passive: false });

        board.addEventListener("touchmove", (e) => {
            if (gameState !== "PLAYING") return;
            e.preventDefault();
            const currentY = e.touches[0].clientY;
            const diffY = currentY - touchStartY;

            if (Math.abs(diffY) > 35) {
                triggerPlayerFlip();
                touchStartY = currentY;
            }
        }, { passive: false });
    }
}

// --- SISTEM AUTH / LOGIN LOCALSTORAGE ---
function setupLoginEvents() {
    const loginForm = document.getElementById("loginForm");
    const nameInput = document.getElementById("playerNameInput");
    const loginError = document.getElementById("loginError");

    if (loginForm) {
        loginForm.addEventListener("submit", (e) => {
            e.preventDefault();
            const rawName = nameInput.value.trim().toUpperCase();
            if (!rawName) {
                loginError.classList.remove("hidden");
                playSfx("crash");
                return;
            }

            loginError.classList.add("hidden");
            currentPlayer = rawName;
            localStorage.setItem("terminalDashCurrentPlayer", currentPlayer);
            playSfx("levelup");
            checkAuthStatus();
        });
    }
}

function checkAuthStatus() {
    const loginScreen = document.getElementById("loginScreen");
    const startScreen = document.getElementById("startScreen");
    const nameInput = document.getElementById("playerNameInput");

    setContainerPlaying(false);

    if (!currentPlayer) {
        gameState = "LOGIN";
        startScreen.classList.add("hidden");
        loginScreen.classList.remove("hidden");
        if (nameInput) {
            nameInput.value = "";
            setTimeout(() => nameInput.focus(), 50);
        }
    } else {
        gameState = "START";
        selectedMenuIndex = 0;
        updateMenuSelection();
        loginScreen.classList.add("hidden");
        startScreen.classList.remove("hidden");

        document.getElementById("cliUserPrompt").textContent = `${currentPlayer}@TERMINAL-DASH:~$ ./boot.sh`;
        const playerRecord = leaderboardData.find((entry) => entry.name === currentPlayer);
        highScore = playerRecord ? playerRecord.score : 0;
    }
}

function logoutPlayer() {
    currentPlayer = "";
    localStorage.removeItem("terminalDashCurrentPlayer");
    playSfx("flip");
    checkAuthStatus();
}

// --- SISTEM LEADERBOARD LOCALSTORAGE ---
function saveScoreToLeaderboard(playerName, newScore, modeName) {
    if (!playerName || newScore <= 0) return;

    const existingIndex = leaderboardData.findIndex((item) => item.name === playerName);

    if (existingIndex !== -1) {
        if (newScore > leaderboardData[existingIndex].score) {
            leaderboardData[existingIndex].score = newScore;
            leaderboardData[existingIndex].mode = modeName;
        }
    } else {
        leaderboardData.push({
            name: playerName,
            score: newScore,
            mode: modeName
        });
    }

    leaderboardData.sort((a, b) => b.score - a.score);
    leaderboardData = leaderboardData.slice(0, 10);

    localStorage.setItem("terminalDashLeaderboard", JSON.stringify(leaderboardData));
}

function renderLeaderboard() {
    const tbody = document.getElementById("leaderboardBody");
    const activeTag = document.getElementById("lbCurrentUserTag");
    if (!tbody) return;

    activeTag.textContent = `OP: ${currentPlayer}`;
    tbody.innerHTML = "";

    if (leaderboardData.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; color:#8892B0; padding:16px;">[NO_RECORDS_FOUND // PLAY A RUN TO LOG DATA]</td></tr>`;
        return;
    }

    leaderboardData.forEach((entry, index) => {
        const tr = document.createElement("tr");
        if (index === 0) tr.classList.add("top-rank");
        if (entry.name === currentPlayer) tr.classList.add("current-player-row");

        tr.innerHTML = `
            <td>#${index + 1}</td>
            <td>${entry.name}</td>
            <td>${entry.mode || "ENDLESS"}</td>
            <td>${entry.score}</td>
        `;
        tbody.appendChild(tr);
    });
}

// --- APPLY LAGU TERPILIH KE AUDIO ELEMENT & LABEL MENU ---
function applySelectedSong() {
    const selected = songList[songIndex];
    currentBPM = selected.bpm;

    const songLabel = document.getElementById("songLabel");
    if (songLabel) {
        songLabel.textContent = `${selected.title} (${selected.bpm} BPM)`;
    }

    if (bgm) {
        bgm.src = selected.src;
        bgm.load();
    }
}

// --- SETUP EVENT MOUSE / TAP UNTUK SEMUA MENU ---
function setupMenuEvents() {
    const menuItems = document.querySelectorAll(".menu-item");
    menuItems.forEach((item, index) => {
        item.addEventListener("mouseenter", () => {
            selectedMenuIndex = index;
            updateMenuSelection();
        });
        item.addEventListener("click", () => {
            selectedMenuIndex = index;
            updateMenuSelection();
            executeMenuAction();
        });
    });

    const manualBox = document.getElementById("manualBox");
    if (manualBox) {
        manualBox.addEventListener("click", () => {
            manualBox.classList.add("hidden");
            playSfx("flip");
        });
    }

    const leaderboardBox = document.getElementById("leaderboardBox");
    if (leaderboardBox) {
        leaderboardBox.addEventListener("click", () => {
            leaderboardBox.classList.add("hidden");
            playSfx("flip");
        });
    }

    const pauseItems = document.querySelectorAll(".pause-item");
    pauseItems.forEach((item, index) => {
        item.addEventListener("mouseenter", () => {
            selectedPauseIndex = index;
            updatePauseSelection();
        });
        item.addEventListener("click", () => {
            selectedPauseIndex = index;
            updatePauseSelection();
            executePauseAction();
        });
    });

    const endItems = document.querySelectorAll(".end-item");
    endItems.forEach((item, index) => {
        item.addEventListener("mouseenter", () => {
            selectedEndIndex = index;
            updateEndSelection();
        });
        item.addEventListener("click", () => {
            selectedEndIndex = index;
            updateEndSelection();
            executeEndAction();
        });
    });
}

// --- NAVIGASI MAIN MENU ---
function updateMenuSelection() {
    const menuItems = document.querySelectorAll(".menu-item");
    menuItems.forEach((item, idx) => {
        const cursor = item.querySelector(".cursor");
        if (idx === selectedMenuIndex) {
            item.classList.add("active");
            cursor.textContent = ">";
        } else {
            item.classList.remove("active");
            cursor.innerHTML = "&nbsp;";
        }
    });
}

function executeMenuAction() {
    const menuItems = document.querySelectorAll(".menu-item");
    const action = menuItems[selectedMenuIndex].getAttribute("data-action");
    playSfx("coin");

    if (action === "start") {
        startGame();
    } else if (action === "mode") {
        modeIndex = (modeIndex + 1) % gameModes.length;
        targetWinTime = gameModes[modeIndex].duration;
        document.getElementById("modeLabel").textContent = gameModes[modeIndex].label;
    } else if (action === "song") {
        songIndex = (songIndex + 1) % songList.length;
        applySelectedSong();
    } else if (action === "leaderboard") {
        document.getElementById("manualBox").classList.add("hidden");
        renderLeaderboard();
        document.getElementById("leaderboardBox").classList.toggle("hidden");
    } else if (action === "manual") {
        document.getElementById("leaderboardBox").classList.add("hidden");
        document.getElementById("manualBox").classList.toggle("hidden");
    } else if (action === "switchuser") {
        logoutPlayer();
    }
}

// --- NAVIGASI PAUSE MENU ---
function pauseGame() {
    if (gameState !== "PLAYING") return;
    gameState = "PAUSED";
    setContainerPlaying(false);
    selectedPauseIndex = 0;
    updatePauseSelection();

    if (bgm && !bgm.paused) {
        bgm.pause();
    }
    playSfx("flip");
    document.getElementById("pauseScreen").classList.remove("hidden");
}

function resumeGame() {
    if (gameState !== "PAUSED") return;
    gameState = "PLAYING";
    setContainerPlaying(true);
    document.getElementById("pauseScreen").classList.add("hidden");

    if (bgm) {
        bgm.play().catch(() => {});
    }
    playSfx("coin");
    lastTimestamp = performance.now();
}

function updatePauseSelection() {
    const pauseItems = document.querySelectorAll(".pause-item");
    pauseItems.forEach((item, idx) => {
        const cursor = item.querySelector(".cursor");
        if (idx === selectedPauseIndex) {
            item.classList.add("active");
            cursor.textContent = ">";
        } else {
            item.classList.remove("active");
            cursor.innerHTML = "&nbsp;";
        }
    });
}

function executePauseAction() {
    const pauseItems = document.querySelectorAll(".pause-item");
    const action = pauseItems[selectedPauseIndex].getAttribute("data-action");

    if (action === "continue") {
        resumeGame();
    } else if (action === "restart") {
        startGame();
    } else if (action === "mainmenu") {
        returnToMainMenu();
    }
}

// --- NAVIGASI END SCREEN (WIN / GAME OVER) ---
function updateEndSelection() {
    const endItems = document.querySelectorAll(".end-item");
    endItems.forEach((item, idx) => {
        const cursor = item.querySelector(".cursor");
        if (idx === selectedEndIndex) {
            item.classList.add("active");
            cursor.textContent = ">";
        } else {
            item.classList.remove("active");
            cursor.innerHTML = "&nbsp;";
        }
    });
}

function executeEndAction() {
    const endItems = document.querySelectorAll(".end-item");
    const action = endItems[selectedEndIndex].getAttribute("data-action");

    if (action === "restart") {
        startGame();
    } else if (action === "mainmenu") {
        returnToMainMenu();
    }
}

function returnToMainMenu() {
    gameState = "START";
    setContainerPlaying(false);
    selectedMenuIndex = 0;
    updateMenuSelection();

    if (bgm) {
        bgm.pause();
        bgm.currentTime = 0;
    }
    document.getElementById("manualBox").classList.add("hidden");
    document.getElementById("leaderboardBox").classList.add("hidden");
    document.getElementById("pauseScreen").classList.add("hidden");
    document.getElementById("endScreen").classList.add("hidden");
    document.getElementById("startScreen").classList.remove("hidden");
    playSfx("flip");
}

// --- SFX RETRO (WEB AUDIO API) ---
function playSfx(type) {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") {
        audioCtx.resume();
    }

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    const now = audioCtx.currentTime;

    if (type === "jump") {
        osc.type = "square";
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(540, now + 0.09);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.09);
    } else if (type === "flip") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(500, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.11);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.start(now);
        osc.stop(now + 0.11);
    } else if (type === "coin") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(780, now);
        osc.frequency.setValueAtTime(1080, now + 0.05);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.start(now);
        osc.stop(now + 0.14);
    } else if (type === "levelup") {
        osc.type = "square";
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(660, now + 0.08);
        osc.frequency.setValueAtTime(880, now + 0.16);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.start(now);
        osc.stop(now + 0.25);
    } else if (type === "crash") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(30, now + 0.3);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
    }
}

// --- RESET & MULAI GAME ---
function startGame() {
    gameState = "PLAYING";
    setContainerPlaying(true);
    score = 0;
    elapsedTime = 0;
    speedMultiplier = 1.0;
    beatTimer = 0;
    patternIndex = 0;
    lastAudioTime = 0;

    player.y = groundY;
    player.velocityY = 0;
    player.gravityDir = 1;
    player.rotation = 0;
    player.isGrounded = true;
    player.trail = [];

    obstacles = [];
    coins = [];
    particles = [];

    document.getElementById("manualBox").classList.add("hidden");
    document.getElementById("leaderboardBox").classList.add("hidden");
    document.getElementById("startScreen").classList.add("hidden");
    document.getElementById("pauseScreen").classList.add("hidden");
    document.getElementById("endScreen").classList.add("hidden");

    if (bgm) {
        const expectedPath = songList[songIndex].src.replace("./", "");
        if (!bgm.src.endsWith(expectedPath)) {
            applySelectedSong();
        }
        bgm.currentTime = 0;
        bgm.playbackRate = 1.0;
        bgm.play().catch(() => {});
    }

    lastTimestamp = performance.now();
}

// --- KONTROL PEMAIN & NAVIGASI KEYBOARD ---
function handleInput(e) {
    if (gameState === "LOGIN") return;

    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "Escape"].includes(e.code)) {
        e.preventDefault();
    }

    if (gameState === "START") {
        const manualBox = document.getElementById("manualBox");
        const leaderboardBox = document.getElementById("leaderboardBox");

        if (leaderboardBox && !leaderboardBox.classList.contains("hidden")) {
            if (e.code === "Escape" || e.code === "Enter" || e.code === "Space") {
                leaderboardBox.classList.add("hidden");
                playSfx("flip");
            }
            return;
        }

        if (manualBox && !manualBox.classList.contains("hidden")) {
            if (e.code === "Escape" || e.code === "Enter" || e.code === "Space") {
                manualBox.classList.add("hidden");
                playSfx("flip");
            }
            return;
        }

        const menuItems = document.querySelectorAll(".menu-item");
        const totalItems = menuItems.length;
        const currentAction = menuItems[selectedMenuIndex].getAttribute("data-action");

        if (e.code === "ArrowUp" || e.code === "KeyW") {
            selectedMenuIndex = (selectedMenuIndex - 1 + totalItems) % totalItems;
            updateMenuSelection();
            playSfx("jump");
        } else if (e.code === "ArrowDown" || e.code === "KeyS") {
            selectedMenuIndex = (selectedMenuIndex + 1) % totalItems;
            updateMenuSelection();
            playSfx("jump");
        } else if ((e.code === "ArrowRight" || e.code === "KeyD") && (currentAction === "mode" || currentAction === "song")) {
            executeMenuAction();
        } else if ((e.code === "ArrowLeft" || e.code === "KeyA") && (currentAction === "mode" || currentAction === "song")) {
            playSfx("coin");
            if (currentAction === "mode") {
                modeIndex = (modeIndex - 1 + gameModes.length) % gameModes.length;
                targetWinTime = gameModes[modeIndex].duration;
                document.getElementById("modeLabel").textContent = gameModes[modeIndex].label;
            } else if (currentAction === "song") {
                songIndex = (songIndex - 1 + songList.length) % songList.length;
                applySelectedSong();
            }
        } else if (e.code === "Enter" || e.code === "Space") {
            executeMenuAction();
        }
        return;
    }

    if (gameState === "PAUSED") {
        const totalPauseItems = document.querySelectorAll(".pause-item").length;
        if (e.code === "Escape" || e.code === "KeyP") {
            resumeGame();
        } else if (e.code === "ArrowUp" || e.code === "KeyW") {
            selectedPauseIndex = (selectedPauseIndex - 1 + totalPauseItems) % totalPauseItems;
            updatePauseSelection();
            playSfx("jump");
        } else if (e.code === "ArrowDown" || e.code === "KeyS") {
            selectedPauseIndex = (selectedPauseIndex + 1) % totalPauseItems;
            updatePauseSelection();
            playSfx("jump");
        } else if (e.code === "Enter" || e.code === "Space") {
            executePauseAction();
        }
        return;
    }

    if (gameState === "GAMEOVER" || gameState === "WIN") {
        const totalEndItems = document.querySelectorAll(".end-item").length;
        if (e.code === "ArrowLeft" || e.code === "ArrowUp" || e.code === "KeyA" || e.code === "KeyW") {
            selectedEndIndex = (selectedEndIndex - 1 + totalEndItems) % totalEndItems;
            updateEndSelection();
            playSfx("jump");
        } else if (e.code === "ArrowRight" || e.code === "ArrowDown" || e.code === "KeyD" || e.code === "KeyS") {
            selectedEndIndex = (selectedEndIndex + 1) % totalEndItems;
            updateEndSelection();
            playSfx("jump");
        } else if (e.code === "Enter" || e.code === "Space") {
            executeEndAction();
        } else if (e.code === "Escape") {
            returnToMainMenu();
        }
        return;
    }

    if (e.code === "Escape" || e.code === "KeyP") {
        pauseGame();
        return;
    }

    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
        triggerPlayerJump();
    }

    if (e.code === "ArrowDown" || e.code === "KeyS") {
        triggerPlayerFlip();
    }
}

// --- MAIN GAME LOOP ---
function gameLoop(timestamp) {
    requestAnimationFrame(gameLoop);

    const deltaTime = (timestamp - lastTimestamp) / 1000 || 0;
    lastTimestamp = timestamp;

    context.save();

    if (shakeTimer > 0 && gameState !== "PAUSED") {
        shakeTimer -= deltaTime;
        context.translate((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
    }

    drawBackground();

    if (gameState === "PLAYING") {
        updateGame(deltaTime);
    }

    drawEntities();
    drawArenaBorders();
    drawHUD();

    context.restore();
}

function updateGame(dt) {
    elapsedTime += dt;

    if (targetWinTime !== Infinity) {
        const timeLeft = Math.max(0, targetWinTime - elapsedTime);
        if (timeLeft <= 0) {
            triggerEndGame("WIN");
            return;
        }
    }

    if (bgm && !bgm.paused) {
        if (bgm.currentTime < lastAudioTime - 1) {
            increaseTempo();
        }
        lastAudioTime = bgm.currentTime;
    }

    const currentSpeed = baseSpeed * speedMultiplier;
    const currentBeatInterval = 60 / (currentBPM * speedMultiplier);

    beatTimer += dt;
    if (beatPulse > 0) beatPulse = Math.max(0, beatPulse - dt * 3);

    if (beatTimer >= currentBeatInterval) {
        beatTimer -= currentBeatInterval;
        beatPulse = 1;
        spawnFromBeatPattern();
    }

    player.trail.push({ x: player.x, y: player.y, rot: player.rotation });
    if (player.trail.length > 9) player.trail.shift();

    player.velocityY += baseGravity * player.gravityDir;
    player.y += player.velocityY;

    if (player.gravityDir === 1 && player.y >= groundY) {
        player.y = groundY;
        player.velocityY = 0;
        player.isGrounded = true;
        player.rotation = Math.round(player.rotation / (Math.PI / 2)) * (Math.PI / 2);
    } else if (player.gravityDir === -1 && player.y <= ceilingY) {
        player.y = ceilingY;
        player.velocityY = 0;
        player.isGrounded = true;
        player.rotation = Math.round(player.rotation / (Math.PI / 2)) * (Math.PI / 2);
    }

    if (!player.isGrounded) {
        player.rotation += 0.14 * player.gravityDir;
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
        let obs = obstacles[i];
        obs.x -= currentSpeed;

        if (detectCollision(player, obs)) {
            createExplosion(player.x + player.width / 2, player.y + player.height / 2, "#FF003C");
            playSfx("crash");
            shakeTimer = 0.35;
            triggerEndGame("GAMEOVER");
            return;
        }

        if (obs.x + obs.width < 0) {
            obstacles.splice(i, 1);
            score += 10;
            updateHighScore();
        }
    }

    for (let i = coins.length - 1; i >= 0; i--) {
        let coin = coins[i];
        coin.x -= currentSpeed;

        if (detectCollision(player, coin)) {
            score += 50;
            updateHighScore();
            playSfx("coin");
            createExplosion(coin.x + coin.width / 2, coin.y + coin.height / 2, "#00FFFF");
            coins.splice(i, 1);
            continue;
        }

        if (coin.x + coin.width < 0) {
            coins.splice(i, 1);
        }
    }

    updateParticles();
}

function updateHighScore() {
    if (score > highScore) {
        highScore = score;
    }
}

function increaseTempo() {
    speedMultiplier = Math.min(1.8, +(speedMultiplier + 0.15).toFixed(2));
    if (bgm) {
        bgm.playbackRate = speedMultiplier;
    }
    playSfx("levelup");
}

function spawnFromBeatPattern() {
    const code = levelPattern[patternIndex % levelPattern.length];
    patternIndex++;

    const spawnX = boardWidth + 40;
    const obsWidth = 28;
    const obsHeight = 52;

    if (code === 1 || code === 4) {
        obstacles.push({
            x: spawnX,
            y: boardHeight - borderOffset - obsHeight + 2,
            width: obsWidth,
            height: obsHeight
        });
    }
    if (code === 2) {
        obstacles.push({
            x: spawnX,
            y: borderOffset - 2,
            width: obsWidth,
            height: obsHeight
        });
    }
    if (code === 3) {
        coins.push({
            x: spawnX,
            y: boardHeight / 2 - 12,
            width: 24,
            height: 24
        });
    }
    if (code === 4) {
        coins.push({
            x: spawnX + 2,
            y: boardHeight - borderOffset - 125,
            width: 24,
            height: 24
        });
    }
}

// --- RENDER VISUAL ---
function drawBackground() {
    context.fillStyle = "#050505";
    context.fillRect(0, 0, boardWidth, boardHeight);

    context.strokeStyle = "rgba(0, 255, 65, 0.06)";
    context.lineWidth = 1;
    for (let x = 0; x < boardWidth; x += 50) {
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x, boardHeight);
        context.stroke();
    }

    context.font = "12px Courier New";
    context.fillStyle = "rgba(0, 255, 65, 0.13)";
    bgLogs.forEach((log) => {
        if (gameState === "PLAYING") {
            log.x -= log.speed * speedMultiplier;
            if (log.x < -80) log.x = boardWidth + 20;
        }
        context.fillText(log.text, log.x, log.y);
    });
}

function drawArenaBorders() {
    context.save();
    context.fillStyle = "#050505";
    context.fillRect(0, 0, boardWidth, borderOffset - 1);
    context.fillRect(0, boardHeight - borderOffset + 1, boardWidth, borderOffset - 1);

    const lineThickness = 2.5 + beatPulse * 3.5;
    context.strokeStyle = beatPulse > 0.5 ? "#80FF9E" : "#00FF41";
    context.lineWidth = lineThickness;
    context.shadowBlur = beatPulse * 14;
    context.shadowColor = "#00FF41";

    context.beginPath();
    context.moveTo(0, borderOffset);
    context.lineTo(boardWidth, borderOffset);
    context.stroke();

    context.beginPath();
    context.moveTo(0, boardHeight - borderOffset);
    context.lineTo(boardWidth, boardHeight - borderOffset);
    context.stroke();

    context.restore();
}

function drawEntities() {
    obstacles.forEach((obs) => {
        context.save();
        context.shadowBlur = 12;
        context.shadowColor = "#FF003C";

        context.fillStyle = "#2A050D";
        context.fillRect(obs.x, obs.y, obs.width, obs.height);

        context.strokeStyle = "#FF003C";
        context.lineWidth = 2;
        context.strokeRect(obs.x, obs.y, obs.width, obs.height);

        context.beginPath();
        for (let lineY = obs.y + 10; lineY < obs.y + obs.height - 6; lineY += 10) {
            context.moveTo(obs.x + 5, lineY);
            context.lineTo(obs.x + obs.width - 5, lineY);
        }
        context.stroke();
        context.restore();
    });

    coins.forEach((coin) => {
        context.save();
        context.translate(coin.x + coin.width / 2, coin.y + coin.height / 2);
        context.rotate(Math.PI / 4);

        context.shadowBlur = 12;
        context.shadowColor = "#00FFFF";
        context.fillStyle = "#00FFFF";
        context.fillRect(-8, -8, 16, 16);
        context.restore();
    });

    player.trail.forEach((t, idx) => {
        const alpha = (idx / player.trail.length) * 0.35;
        context.save();
        context.translate(t.x + player.width / 2, t.y + player.height / 2);
        context.rotate(t.rot);
        context.fillStyle = `rgba(0, 255, 65, ${alpha})`;
        context.fillRect(-player.width / 2, -player.height / 2, player.width, player.height);
        context.restore();
    });

    if (gameState !== "GAMEOVER") {
        context.save();
        context.translate(player.x + player.width / 2, player.y + player.height / 2);
        context.rotate(player.rotation);

        context.shadowBlur = 14;
        context.shadowColor = "#00FF41";
        context.strokeStyle = "#00FF41";
        context.lineWidth = 2.5;
        context.fillStyle = "#081C0C";

        context.fillRect(-player.width / 2, -player.height / 2, player.width, player.height);
        context.strokeRect(-player.width / 2, -player.height / 2, player.width, player.height);

        context.lineWidth = 2.2;
        const bWidth = 4;
        const bHeight = 8;
        const bOffset = 8;

        context.beginPath();
        context.moveTo(-bOffset + bWidth, -bHeight);
        context.lineTo(-bOffset, -bHeight);
        context.lineTo(-bOffset, bHeight);
        context.lineTo(-bOffset + bWidth, bHeight);

        context.moveTo(bOffset - bWidth, -bHeight);
        context.lineTo(bOffset, -bHeight);
        context.lineTo(bOffset, bHeight);
        context.lineTo(bOffset - bWidth, bHeight);
        context.stroke();

        context.restore();
    }

    particles.forEach((p) => {
        context.fillStyle = p.color;
        context.globalAlpha = p.alpha;
        context.fillRect(p.x, p.y, p.size, p.size);
        context.globalAlpha = 1;
    });
}

function drawHUD() {
    context.fillStyle = "#00FF41";
    context.font = "bold 16px Courier New";

    context.fillText(`SCORE: ${score}`, 18, 26);
    context.fillStyle = "#8892B0";
    context.fillText(`BEST: ${highScore}`, 170, 26);

    context.fillStyle = "#00FF41";
    context.fillText(`CLOCK: ${speedMultiplier.toFixed(2)}x`, 330, 26);

    if (currentPlayer) {
        context.fillStyle = "#00FFFF";
        context.fillText(`OP: ${currentPlayer}`, 510, 26);
    }

    context.fillStyle = "#00FF41";
    if (targetWinTime === Infinity) {
        context.fillText(`SURVIVED: ${elapsedTime.toFixed(1)}s`, boardWidth - 205, 26);
    } else {
        const timeLeft = Math.max(0, targetWinTime - elapsedTime);
        context.fillText(`TIME_LEFT: ${timeLeft.toFixed(1)}s`, boardWidth - 205, 26);
    }
}

// --- COLLISION ---
function detectCollision(a, b) {
    const pad = 4;
    return (
        a.x + pad < b.x + b.width - pad &&
        a.x + a.width - pad > b.x + pad &&
        a.y + pad < b.y + b.height - pad &&
        a.y + a.height - pad > b.y + pad
    );
}

function createExplosion(x, y, color) {
    for (let i = 0; i < 22; i++) {
        particles.push({
            x: x,
            y: y,
            vx: (Math.random() - 0.5) * 10,
            vy: (Math.random() - 0.5) * 10,
            size: Math.random() * 6 + 2,
            alpha: 1,
            color: color
        });
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        let p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= 0.03;
        if (p.alpha <= 0) particles.splice(i, 1);
    }
}

function triggerEndGame(result) {
    const isNewRecord = score > 0 && score >= highScore;
    updateHighScore();
    saveScoreToLeaderboard(currentPlayer, score, gameModes[modeIndex].label);

    gameState = result;
    setContainerPlaying(false);
    selectedEndIndex = 0;
    updateEndSelection();

    if (bgm) bgm.pause();

    const endScreen = document.getElementById("endScreen");
    const endTitle = document.getElementById("endTitle");
    const finalScoreText = document.getElementById("finalScoreText");

    endScreen.classList.remove("hidden");

    if (result === "WIN") {
        endTitle.textContent = "TRANSMISSION_COMPLETE // YOU WIN";
        endTitle.style.color = "#00FF41";
    } else {
        endTitle.textContent = "FATAL_ERROR // SYSTEM_CRASHED";
        endTitle.style.color = "#FF003C";
    }

    const recordBadge = isNewRecord ? " [NEW_RECORD!]" : "";
    finalScoreText.textContent = `OP: ${currentPlayer} | SCORE: ${score}${recordBadge} | BEST: ${highScore}`;
}

// --- FULLSCREEN MANUAL & AUTO-LANDSCAPE (ANDROID CHROME) ---
function updateFullscreenButton() {
    const button = document.getElementById("btnFullscreen");
    if (!button) return;

    const isFullscreen = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    button.innerHTML = isFullscreen ? "[ EXIT FULLSCREEN ]" : "[ FULLSCREEN &#x26F6; ]";
    button.setAttribute("aria-label", isFullscreen ? "Keluar dari fullscreen" : "Aktifkan fullscreen");
}

async function toggleFullscreen() {
    const docEl = document.documentElement;
    const isFullscreen = Boolean(document.fullscreenElement || document.webkitFullscreenElement);

    try {
        if (!isFullscreen) {
            const requestFullscreen = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
            if (!requestFullscreen) {
                alert("Browser ini belum mendukung Fullscreen API. Coba buka game melalui Chrome Android.");
                return;
            }

            await requestFullscreen.call(docEl);

            // Android Chrome dapat mengunci orientasi setelah fullscreen berhasil.
            if (screen.orientation && typeof screen.orientation.lock === "function") {
                try {
                    await screen.orientation.lock("landscape");
                } catch (orientationError) {
                    // Beberapa perangkat/versi Android tidak mengizinkan orientation lock.
                }
            }
            playSfx("coin");
        } else {
            const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
            if (exitFullscreen) await exitFullscreen.call(document);
            if (screen.orientation && typeof screen.orientation.unlock === "function") {
                screen.orientation.unlock();
            }
            playSfx("flip");
        }
    } catch (error) {
        console.warn("Fullscreen tidak dapat diaktifkan:", error);
    } finally {
        updateFullscreenButton();
    }
}
