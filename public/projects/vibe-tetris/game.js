/**
 * Vibe Tetris - Pure Game Logic & Renderer
 */

// --- Constants ---
const COLS = 10;
const ROWS = 20;
const BLOCK_SIZE = 30; // Canvas pixels per block

const TETROMINOS = {
    I: {
        shape: [
            [0, 0, 0, 0],
            [1, 1, 1, 1],
            [0, 0, 0, 0],
            [0, 0, 0, 0]
        ],
        color: '#00f0ff',
        glow: 'rgba(0, 240, 255, 0.4)'
    },
    J: {
        shape: [
            [1, 0, 0],
            [1, 1, 1],
            [0, 0, 0]
        ],
        color: '#0051ff',
        glow: 'rgba(0, 81, 255, 0.4)'
    },
    L: {
        shape: [
            [0, 0, 1],
            [1, 1, 1],
            [0, 0, 0]
        ],
        color: '#ff9900',
        glow: 'rgba(255, 153, 0, 0.4)'
    },
    O: {
        shape: [
            [1, 1],
            [1, 1]
        ],
        color: '#ffea00',
        glow: 'rgba(255, 234, 0, 0.4)'
    },
    S: {
        shape: [
            [0, 1, 1],
            [1, 1, 0],
            [0, 0, 0]
        ],
        color: '#00ff66',
        glow: 'rgba(0, 255, 102, 0.4)'
    },
    T: {
        shape: [
            [0, 1, 0],
            [1, 1, 1],
            [0, 0, 0]
        ],
        color: '#b800ff',
        glow: 'rgba(184, 0, 255, 0.4)'
    },
    Z: {
        shape: [
            [1, 1, 0],
            [0, 1, 1],
            [0, 0, 0]
        ],
        color: '#ff0055',
        glow: 'rgba(255, 0, 85, 0.4)'
    }
};

const SHAPES = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

// SRS Wall Kick Data (JLSTZ pieces)
const WALL_KICKS_JLSTZ = {
    '0->1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '1->0': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '1->2': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '2->1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '2->3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '3->2': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '3->0': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '0->3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]]
};

// SRS Wall Kick Data ('I' piece)
const WALL_KICKS_I = {
    '0->1': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    '1->0': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    '1->2': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
    '2->1': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '2->3': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    '3->2': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    '3->0': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '0->3': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]]
};

// Gravity table by level (milliseconds per drop)
function getDropInterval(level) {
    // Standard formula: (0.8-((level-1)*0.007))^(level-1) approximately or simple lookup
    const speeds = [
        1000, 793, 617, 473, 355, 262, 190, 135, 94, 64,
        43, 28, 18, 11, 7, 4, 3, 2, 1, 1
    ];
    return speeds[Math.min(level - 1, speeds.length - 1)] || 1;
}

// --- Game State Class ---
class TetrisGame {
    constructor() {
        this.reset();
    }

    reset() {
        this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
        this.score = 0;
        this.lines = 0;
        this.level = 1;
        this.gameOver = false;
        this.paused = false;

        this.bag = [];
        this.nextQueue = [];
        this.refillBag();
        this.refillBag();

        this.currentPiece = null;
        this.holdPiece = null;
        this.canHold = true;

        this.lockDelay = 500; // ms
        this.lockTimer = 0;
        this.isLocking = false;
        this.lockResets = 0;
        this.maxLockResets = 15;

        this.spawnPiece();
    }

    refillBag() {
        let pool = [...SHAPES];
        // Fisher-Yates shuffle
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        this.bag.push(...pool);
    }

    getNextType() {
        if (this.bag.length < 7) {
            this.refillBag();
        }
        return this.bag.shift();
    }

    spawnPiece() {
        if (this.nextQueue.length < 3) {
            this.nextQueue.push(this.getNextType());
        }
        const type = this.nextQueue.shift();
        this.nextQueue.push(this.getNextType());

        const def = TETROMINOS[type];
        const shape = def.shape.map(row => [...row]);

        this.currentPiece = {
            type,
            shape,
            color: def.color,
            glow: def.glow,
            x: Math.floor(COLS / 2) - Math.ceil(shape[0].length / 2),
            y: 0,
            rotationIndex: 0 // 0: 0, 1: R, 2: 2, 3: L
        };

        this.canHold = true;
        this.lockTimer = 0;
        this.isLocking = false;
        this.lockResets = 0;

        // Check game over on spawn
        if (this.checkCollision(this.currentPiece.x, this.currentPiece.y, this.currentPiece.shape)) {
            this.gameOver = true;
        }
    }

    holdCurrentPiece() {
        if (!this.canHold || this.gameOver || this.paused) return;

        const currentType = this.currentPiece.type;
        if (this.holdPiece === null) {
            this.holdPiece = currentType;
            this.spawnPiece();
        } else {
            const temp = this.holdPiece;
            this.holdPiece = currentType;
            const def = TETROMINOS[temp];
            const shape = def.shape.map(row => [...row]);
            this.currentPiece = {
                type: temp,
                shape,
                color: def.color,
                glow: def.glow,
                x: Math.floor(COLS / 2) - Math.ceil(shape[0].length / 2),
                y: 0,
                rotationIndex: 0
            };
            this.lockTimer = 0;
            this.isLocking = false;
            this.lockResets = 0;

            if (this.checkCollision(this.currentPiece.x, this.currentPiece.y, this.currentPiece.shape)) {
                this.gameOver = true;
            }
        }
        this.canHold = false;
    }

    checkCollision(offsetX, offsetY, shape) {
        for (let r = 0; r < shape.length; r++) {
            for (let c = 0; c < shape[r].length; c++) {
                if (shape[r][c]) {
                    let boardX = offsetX + c;
                    let boardY = offsetY + r;

                    if (boardX < 0 || boardX >= COLS || boardY >= ROWS) {
                        return true;
                    }
                    if (boardY >= 0 && this.board[boardY][boardX] !== null) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    move(dx, dy) {
        if (this.gameOver || this.paused) return false;

        if (!this.checkCollision(this.currentPiece.x + dx, this.currentPiece.y + dy, this.currentPiece.shape)) {
            this.currentPiece.x += dx;
            this.currentPiece.y += dy;

            if (dy > 0) {
                // Reset lock timer on successful downward move if locking
                if (this.isLocking && this.lockResets < this.maxLockResets) {
                    this.lockTimer = 0;
                    this.lockResets++;
                }
            }
            return true;
        }
        return false;
    }

    rotate(direction) {
        if (this.gameOver || this.paused) return false;

        const p = this.currentPiece;
        const oldRotation = p.rotationIndex;
        const newRotation = (oldRotation + (direction === 'CW' ? 1 : 3)) % 4;

        // Rotate shape matrix
        const N = p.shape.length;
        const rotated = Array.from({ length: N }, () => Array(N).fill(0));
        for (let r = 0; r < N; r++) {
            for (let c = 0; c < N; c++) {
                if (direction === 'CW') {
                    rotated[c][N - 1 - r] = p.shape[r][c];
                } else {
                    rotated[N - 1 - c][r] = p.shape[r][c];
                }
            }
        }

        // Test Wall Kicks
        const key = `${oldRotation}->${newRotation}`;
        const kickData = p.type === 'I' ? WALL_KICKS_I[key] : (p.type === 'O' ? [[0,0]] : WALL_KICKS_JLSTZ[key]);

        if (!kickData) return false;

        for (let [kx, ky] of kickData) {
            // Note: In SRS, y offset is inverted because board Y grows downwards
            const testX = p.x + kx;
            const testY = p.y - ky;

            if (!this.checkCollision(testX, testY, rotated)) {
                p.x = testX;
                p.y = testY;
                p.shape = rotated;
                p.rotationIndex = newRotation;

                if (this.isLocking && this.lockResets < this.maxLockResets) {
                    this.lockTimer = 0;
                    this.lockResets++;
                }
                return true;
            }
        }

        return false;
    }

    softDrop() {
        if (this.move(0, 1)) {
            this.score += 1;
            return true;
        }
        return false;
    }

    hardDrop() {
        if (this.gameOver || this.paused) return false;
        let dropDistance = 0;
        while (!this.checkCollision(this.currentPiece.x, this.currentPiece.y + 1, this.currentPiece.shape)) {
            this.currentPiece.y++;
            dropDistance++;
        }
        this.score += dropDistance * 2;
        this.lockPiece();
        return dropDistance;
    }

    getGhostY() {
        let gy = this.currentPiece.y;
        while (!this.checkCollision(this.currentPiece.x, gy + 1, this.currentPiece.shape)) {
            gy++;
        }
        return gy;
    }

    update(dt) {
        if (this.gameOver || this.paused) return;

        // Gravity check
        const dropInterval = getDropInterval(this.level);
        
        // Check if grounded
        const grounded = this.checkCollision(this.currentPiece.x, this.currentPiece.y + 1, this.currentPiece.shape);

        if (grounded) {
            this.isLocking = true;
            this.lockTimer += dt;
            if (this.lockTimer >= this.lockDelay) {
                this.lockPiece();
            }
        } else {
            this.isLocking = false;
            this.lockTimer = 0;
            
            // Apply regular gravity accumulation
            // For simplicity, we can let the game loop handle timed gravity ticks or delta accumulation
            this.gravityAccumulator = (this.gravityAccumulator || 0) + dt;
            if (this.gravityAccumulator >= dropInterval) {
                this.gravityAccumulator -= dropInterval;
                this.move(0, 1);
            }
        }
    }

    lockPiece() {
        const p = this.currentPiece;
        for (let r = 0; r < p.shape.length; r++) {
            for (let c = 0; c < p.shape[r].length; c++) {
                if (p.shape[r][c]) {
                    let bx = p.x + c;
                    let by = p.y + r;
                    if (by >= 0 && by < ROWS && bx >= 0 && bx < COLS) {
                        this.board[by][bx] = { color: p.color, glow: p.glow };
                    }
                }
            }
        }

        this.clearLines();
        this.spawnPiece();
    }

    clearLines() {
        let linesCleared = 0;
        let newBoard = [];

        for (let r = 0; r < ROWS; r++) {
            if (this.board[r].every(cell => cell !== null)) {
                linesCleared++;
            } else {
                newBoard.push(this.board[r]);
            }
        }

        while (newBoard.length < ROWS) {
            newBoard.unshift(Array(COLS).fill(null));
        }

        this.board = newBoard;

        if (linesCleared > 0) {
            this.lines += linesCleared;
            // Scoring (Standard Guideline base scores * level)
            const baseScores = [0, 100, 300, 500, 800];
            this.score += (baseScores[linesCleared] || 800) * this.level;

            // Level progression (every 10 lines)
            this.level = Math.floor(this.lines / 10) + 1;
        }
    }
}

// --- Renderer & UI Controller ---
class TetrisUI {
    constructor() {
        this.game = new TetrisGame();

        this.boardCanvas = document.getElementById('board-canvas');
        this.boardCtx = this.boardCanvas.getContext('2d');

        this.holdCanvas = document.getElementById('hold-canvas');
        this.holdCtx = this.holdCanvas.getContext('2d');

        this.nextCanvas = document.getElementById('next-canvas');
        this.nextCtx = this.nextCanvas.getContext('2d');

        this.scoreValEl = document.getElementById('score-val');
        this.linesValEl = document.getElementById('lines-val');
        this.levelValEl = document.getElementById('level-val');

        this.overlayEl = document.getElementById('game-overlay');
        this.overlayTitleEl = document.getElementById('overlay-title');
        this.overlaySubtitleEl = document.getElementById('overlay-subtitle');
        this.overlayBtnEl = document.getElementById('overlay-btn');

        this.lastTime = 0;
        this.setupListeners();
        this.updateUI();

        // Start loop
        requestAnimationFrame(this.loop.bind(this));
    }

    setupListeners() {
        window.addEventListener('keydown', (e) => {
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Space'].includes(e.key)) {
                e.preventDefault(); // Prevent page scrolling
            }

            if (this.game.gameOver) {
                if (e.key === 'r' || e.key === 'R' || e.key === 'Enter') {
                    this.game.reset();
                    this.hideOverlay();
                }
                return;
            }

            if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
                this.togglePause();
                return;
            }

            if (this.game.paused) return;

            switch (e.key) {
                case 'ArrowLeft':
                    this.game.move(-1, 0);
                    break;
                case 'ArrowRight':
                    this.game.move(1, 0);
                    break;
                case 'ArrowDown':
                    this.game.softDrop();
                    break;
                case ' ':
                    this.game.hardDrop();
                    break;
                case 'ArrowUp':
                case 'x':
                case 'X':
                    this.game.rotate('CW');
                    break;
                case 'z':
                case 'Z':
                case 'Control':
                    this.game.rotate('CCW');
                    break;
                case 'c':
                case 'C':
                case 'Shift':
                    this.game.holdCurrentPiece();
                    break;
            }
        });

        this.overlayBtnEl.addEventListener('click', () => {
            if (this.game.gameOver) {
                this.game.reset();
                this.hideOverlay();
            } else if (this.game.paused) {
                this.togglePause();
            }
        });
    }

    togglePause() {
        if (this.game.gameOver) return;
        this.game.paused = !this.game.paused;
        if (this.game.paused) {
            this.showOverlay('PAUSED', 'Press P to Resume', 'RESUME');
        } else {
            this.hideOverlay();
        }
    }

    showOverlay(title, subtitle, btnText) {
        this.overlayTitleEl.textContent = title;
        this.overlaySubtitleEl.textContent = subtitle;
        this.overlayBtnEl.textContent = btnText;
        this.overlayEl.classList.remove('hidden');
    }

    hideOverlay() {
        this.overlayEl.classList.add('hidden');
    }

    updateUI() {
        this.scoreValEl.textContent = this.game.score;
        this.linesValEl.textContent = this.game.lines;
        this.levelValEl.textContent = this.game.level;

        if (this.game.gameOver) {
            this.showOverlay('GAME OVER', `Final Score: ${this.game.score}`, 'PLAY AGAIN');
        }
    }

    loop(time) {
        const dt = time - this.lastTime;
        this.lastTime = time;

        if (!this.game.paused && !this.game.gameOver) {
            this.game.update(dt);
        }

        this.render();
        this.updateUI();

        requestAnimationFrame(this.loop.bind(this));
    }

    render() {
        this.renderBoard();
        this.renderHold();
        this.renderNext();
    }

    drawBlock(ctx, x, y, color, glow, size = BLOCK_SIZE) {
        ctx.fillStyle = color;
        ctx.shadowColor = glow || color;
        ctx.shadowBlur = 6;
        ctx.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);

        // Inner highlight for glossy vibe
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.fillRect(x * size + 3, y * size + 3, size - 6, 4);
    }

    renderBoard() {
        const ctx = this.boardCtx;
        ctx.clearRect(0, 0, this.boardCanvas.width, this.boardCanvas.height);

        // Draw grid lines (subtle)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
        ctx.lineWidth = 1;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                ctx.strokeRect(c * BLOCK_SIZE, r * BLOCK_SIZE, BLOCK_SIZE, BLOCK_SIZE);
            }
        }

        // Draw locked board blocks
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const cell = this.game.board[r][c];
                if (cell !== null) {
                    this.drawBlock(ctx, c, r, cell.color, cell.glow);
                }
            }
        }

        if (!this.game.gameOver) {
            // Draw Ghost Piece
            const ghostY = this.game.getGhostY();
            const p = this.game.currentPiece;
            for (let r = 0; r < p.shape.length; r++) {
                for (let c = 0; c < p.shape[r].length; c++) {
                    if (p.shape[r][c]) {
                        let gx = p.x + c;
                        let gy = ghostY + r;
                        if (gy >= 0) {
                            ctx.strokeStyle = p.color;
                            ctx.lineWidth = 2;
                            ctx.shadowColor = p.glow;
                            ctx.shadowBlur = 4;
                            ctx.strokeRect(gx * BLOCK_SIZE + 2, gy * BLOCK_SIZE + 2, BLOCK_SIZE - 4, BLOCK_SIZE - 4);
                            ctx.shadowBlur = 0;
                        }
                    }
                }
            }

            // Draw Current Active Piece
            for (let r = 0; r < p.shape.length; r++) {
                for (let c = 0; c < p.shape[r].length; c++) {
                    if (p.shape[r][c]) {
                        let bx = p.x + c;
                        let by = p.y + r;
                        if (by >= 0) {
                            this.drawBlock(ctx, bx, by, p.color, p.glow);
                        }
                    }
                }
            }
        }
    }

    renderHold() {
        const ctx = this.holdCtx;
        ctx.clearRect(0, 0, this.holdCanvas.width, this.holdCanvas.height);

        if (this.game.holdPiece) {
            const def = TETROMINOS[this.game.holdPiece];
            const shape = def.shape;
            const size = 24; // Smaller block size for preview
            
            // Center calculation
            const rows = shape.length;
            const cols = shape[0].length;
            const offsetX = (this.holdCanvas.width - cols * size) / 2 / size;
            const offsetY = (this.holdCanvas.height - rows * size) / 2 / size;

            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    if (shape[r][c]) {
                        this.drawBlock(ctx, offsetX + c, offsetY + r, def.color, def.glow, size);
                    }
                }
            }
        }
    }

    renderNext() {
        const ctx = this.nextCtx;
        ctx.clearRect(0, 0, this.nextCanvas.width, this.nextCanvas.height);

        const queue = this.game.nextQueue;
        const size = 22;
        const slotHeight = this.nextCanvas.height / 3;

        for (let i = 0; i < 3; i++) {
            if (!queue[i]) continue;
            const def = TETROMINOS[queue[i]];
            const shape = def.shape;
            const rows = shape.length;
            const cols = shape[0].length;

            const slotCenterY = i * slotHeight + slotHeight / 2;
            const offsetX = (this.nextCanvas.width - cols * size) / 2 / size;
            const offsetY = (slotCenterY - (rows * size) / 2) / size;

            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    if (shape[r][c]) {
                        this.drawBlock(ctx, offsetX + c, offsetY + r, def.color, def.glow, size);
                    }
                }
            }
        }
    }
}

// Initialize when DOM is fully loaded
window.addEventListener('DOMContentLoaded', () => {
    window.tetrisUI = new TetrisUI();
});
