/**
 * Phaser 3 2D 橫向射擊遊戲
 */

const config = {
    type: Phaser.AUTO,
    width: 800,
    height: 600,
    parent: 'game-container',
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { y: 600 },
            debug: false
        }
    },
    scene: {
        preload: preload,
        create: create,
        update: update
    }
};

const game = new Phaser.Game(config);

let player;
let cursors;
let spaceKey;
let bullets;
let enemies;
let nextFire = 0;
const fireRate = 200; // 毫秒
let score = 0;
let scoreText;
let enemySpeed = -150;
let gameStarted = false;
let startText;
let spawnTimer;
let lives = 3;
let livesText;
let isInvincible = false;
let enemyBullets;

const playerCharacters = {
    'default': {
        texture: 'spaceship1',
        speed: 200,
        hp: 3,
        fireRate: 200, // ms
        tint: 0xFFA500 // Orange
    },
    'speedster': {
        texture: 'spaceship2',
        speed: 300,
        hp: 2,
        fireRate: 100, // faster
        tint: 0xFFFFFF // White
    },
    'tank': {
        texture: 'spaceship3',
        speed: 150,
        hp: 4,
        fireRate: 300, // slower
        tint: 0xADD8E6 // Light Blue
    }
};
let currentPlayerType = 'default'; // Global variable to track current character

function preload() {
    // ... (原本貼圖)
    
    // 玩家：藍色方塊
    this.load.image('spaceship1', 'spaceship1.png');
    this.load.image('spaceship2', 'spaceship2.png');
    this.load.image('spaceship3', 'spaceship3.png');

    // 敵人：紅色方塊
    let eGraphics = this.make.graphics({ x: 0, y: 0, add: false });
    eGraphics.fillStyle(0xe74c3c, 1);
    eGraphics.fillRect(0, 0, 32, 32);
    eGraphics.generateTexture('enemy', 32, 32);

    // 射擊型敵人：紫色方塊
    let sGraphics = this.make.graphics({ x: 0, y: 0, add: false });
    sGraphics.fillStyle(0x9b59b6, 1);
    sGraphics.fillRect(0, 0, 32, 32);
    sGraphics.generateTexture('shooterEnemy', 32, 32);

    // 快速敵人：橘色方塊
    let fGraphics = this.make.graphics({ x: 0, y: 0, add: false });
    fGraphics.fillStyle(0xffa500, 1); // Orange color
    fGraphics.fillRect(0, 0, 28, 28); // Slightly smaller
    fGraphics.generateTexture('fastEnemy', 28, 28);

    // 坦克敵人：深藍色方塊
    let tGraphics = this.make.graphics({ x: 0, y: 0, add: false });
    tGraphics.fillStyle(0x191970, 1); // Dark blue color
    tGraphics.fillRect(0, 0, 40, 40); // Slightly larger
    tGraphics.generateTexture('tankEnemy', 40, 40);

    // 敵人子彈：紅色小點
    let ebGraphics = this.make.graphics({ x: 0, y: 0, add: false });
    ebGraphics.fillStyle(0xff0000, 1);
    ebGraphics.fillRect(0, 0, 10, 10);
    ebGraphics.generateTexture('enemyBullet', 10, 10);

    // 子彈：黃色方塊
    let bGraphics = this.make.graphics({ x: 0, y: 0, add: false });
    bGraphics.fillStyle(0xf1c40f, 1);
    bGraphics.fillRect(0, 0, 8, 8);
    bGraphics.generateTexture('bullet', 8, 8);
}

function create() {
    // 重置遊戲狀態
    score = 0;
    enemySpeed = -150;
    gameStarted = false;
    lives = playerCharacters[currentPlayerType].hp; // Initialize lives based on selected character HP
    isInvincible = false;

    // 1. 建立玩家
    player = this.physics.add.sprite(100, 450, playerCharacters[currentPlayerType].texture);
    player.setCollideWorldBounds(true);
    this.physics.pause(); 

    // 2. 建立群組
    bullets = this.physics.add.group({ defaultKey: 'bullet', maxSize: 20 });
    enemies = this.physics.add.group();
    enemyBullets = this.physics.add.group();
    obstacles = this.physics.add.staticGroup(); // Create static group for obstacles

    // 3. 設定輸入
    cursors = this.input.keyboard.createCursorKeys();
    spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);

    // 4. 設定碰撞
    this.physics.add.overlap(bullets, enemies, hitEnemy, null, this);
    this.physics.add.overlap(player, enemies, (p, e) => hitPlayer.call(this, p, e), null, this);
    this.physics.add.overlap(player, enemyBullets, (p, b) => hitPlayer.call(this, p, b), null, this);

    // Obstacle collisions
    this.physics.add.collider(player, obstacles); // Player now collides with moving obstacles
    this.physics.add.collider(enemies, obstacles);
    this.physics.add.collider(bullets, obstacles, (bullet, obstacle) => {
        bullet.destroy();
    });
    this.physics.add.collider(enemyBullets, obstacles, (enemyBullet, obstacle) => {
        enemyBullet.destroy();
    });

    // 5. UI 顯示
    scoreText = this.add.text(16, 16, '分數: 0', { fontSize: '24px', fill: '#ffffff', fontStyle: 'bold' });
    livesText = this.add.text(620, 16, '生命: ❤️❤️❤️', { fontSize: '24px', fill: '#ff4d4d', fontStyle: 'bold' });
    this.add.text(16, 45, '控制：方向鍵移動與跳躍，空白鍵射擊', { fontSize: '16px', fill: '#cccccc' });

    // Character selection UI
    const characterOptions = [];
    let selectedCharacterText;

    const createCharacterOption = (x, y, type, displayName) => {
        const text = this.add.text(x, y, displayName, {
            fontSize: '32px',
            fill: '#ffffff',
            backgroundColor: '#000000aa',
            padding: { x: 15, y: 8 }
        }).setOrigin(0.5).setInteractive();

        text.on('pointerdown', () => {
            switchCharacter(type);
            updateCharacterSelectionUI();
        });
        characterOptions.push({ type, text });
        return text;
    };

    const defaultCharText = createCharacterOption(200, 300, 'default', '1. 預設');
    const speedsterCharText = createCharacterOption(400, 300, 'speedster', '2. 速度型');
    const tankCharText = createCharacterOption(600, 300, 'tank', '3. 坦克型');

    const updateCharacterSelectionUI = () => {
        characterOptions.forEach(option => {
            if (option.type === currentPlayerType) {
                option.text.setStyle({ fill: '#f1c40f', backgroundColor: '#333333aa' }); // Highlight selected
            } else {
                option.text.setStyle({ fill: '#ffffff', backgroundColor: '#000000aa' }); // Unhighlight others
            }
        });
        player.setTexture(playerCharacters[currentPlayerType].texture); // Update player texture immediately
        player.setTint(playerCharacters[currentPlayerType].tint); // Apply tint
        lives = playerCharacters[currentPlayerType].hp; // Update lives
        updateLivesUI(); // Update lives UI
    };

    // Initial selection
    switchCharacter('default');
    updateCharacterSelectionUI();

    // Start Game Button
    const startGameButton = this.add.text(400, 450, '開始遊戲', {
        fontSize: '48px',
        fill: '#00ff00',
        backgroundColor: '#000000aa',
        padding: { x: 20, y: 10 }
    }).setOrigin(0.5).setInteractive();

    startGameButton.on('pointerdown', () => {
        gameStarted = true;
        // Destroy character selection UI
        characterOptions.forEach(option => option.text.destroy());
        startGameButton.destroy();
        this.physics.resume();
        
        spawnTimer = this.time.addEvent({
            delay: 1500,
            callback: spawnEnemy,
            callbackScope: this,
            loop: true
        });
    });

    // Global switchCharacter function (moved here for clarity)
    function switchCharacter(characterType) {
        if (currentPlayerType === characterType) return; // No change needed
        currentPlayerType = characterType;
        player.setTint(playerCharacters[characterType].tint); // Apply tint
    }
}

function update(time, delta) {
    if (!gameStarted) return;

    enemySpeed -= 0.05;

    if (cursors.left.isDown) player.setVelocityX(-playerCharacters[currentPlayerType].speed);
    else if (cursors.right.isDown) player.setVelocityX(playerCharacters[currentPlayerType].speed);
    else player.setVelocityX(0);

    if (Phaser.Input.Keyboard.JustDown(cursors.up)) player.setVelocityY(-350);

    if (spaceKey.isDown && time > nextFire) {
        shootBullet.call(this);
        nextFire = time + playerCharacters[currentPlayerType].fireRate;
    }

    // 射擊敵人攻擊邏輯
    enemies.getChildren().forEach(enemy => {
        if (enemy.type === 'shooter' && time > (enemy.nextFire || 0)) {
            enemyShoot.call(this, enemy);
            enemy.nextFire = time + 2000; // 每 2 秒射擊一次
        }
    });

    // 清理物件
    bullets.getChildren().forEach(bullet => {
        if (bullet.x > 800 || bullet.y < 0) bullet.destroy();
    });

    enemyBullets.getChildren().forEach(bullet => {
        if (bullet.x < -20) bullet.destroy();
    });

    enemies.getChildren().forEach(enemy => {
        if (enemy.x < -48) enemy.destroy();
    });
}

function shootBullet() {
    const bullet = bullets.get(player.x + 20, player.y);
    if (bullet) {
        bullet.setActive(true).setVisible(true);
        bullet.body.allowGravity = false; 
        if (cursors.up.isDown) bullet.setVelocity(500, -300);
        else bullet.setVelocity(500, 0);
    }
}

function enemyShoot(enemy) {
    const bullet = enemyBullets.get(enemy.x - 20, enemy.y, 'enemyBullet');
    if (bullet) {
        bullet.setActive(true).setVisible(true);
        bullet.body.allowGravity = false;
        bullet.setVelocityX(-300);
    }
}

function spawnEnemy() {
    const y = Phaser.Math.Between(150, 550);
    let enemy;
    
    const random = Math.random();
    const shooterChance = Math.min(score / 1500, 0.3);
    const fastChance = Math.min(score / 1000, 0.2); // Fast enemy appears earlier
    const tankChance = Math.min(score / 2500, 0.25); // Tank enemy appears later

    if (score > 300 && random < shooterChance) {
        enemy = enemies.create(832, y, 'shooterEnemy');
        enemy.hp = 1;
        enemy.points = 30;
        enemy.type = 'shooter';
        enemy.nextFire = this.time.now + 1000;
        enemy.setVelocityX(enemySpeed - 50); // Shooter enemies are a bit faster
    } else if (score > 500 && random < shooterChance + tankChance) {
        enemy = enemies.create(832, y, 'tankEnemy');
        enemy.hp = 4; // More HP
        enemy.points = 70; // More points
        enemy.type = 'tank';
        enemy.setVelocityX(enemySpeed + 100); // Tank enemies are slower
    } else if (score > 200 && random < shooterChance + tankChance + fastChance) {
        enemy = enemies.create(832, y, 'fastEnemy');
        enemy.hp = 1;
        enemy.points = 15;
        enemy.type = 'fast';
        enemy.setVelocityX(enemySpeed - 100); // Fast enemies are faster
    } else {
        enemy = enemies.create(832, y, 'enemy');
        enemy.hp = 1;
        enemy.points = 10;
        enemy.type = 'normal';
        enemy.setVelocityX(enemySpeed);
    }
    
    enemy.body.allowGravity = false; 
    // 根據分數調整敵人速度，分數越高移動越慢
    // The speed adjustment is now handled within each enemy type's creation.
    // const speedAdjustment = enemy.points * 1.5; 
    // enemy.setVelocityX(enemySpeed + speedAdjustment);
}

function hitEnemy(bullet, enemy) {
    bullet.destroy();
    enemy.hp--;
    enemy.setTint(0xffffff);
    this.time.delayedCall(50, () => { if (enemy.active) enemy.clearTint(); });

    if (enemy.hp <= 0) {
        score += enemy.points;
        scoreText.setText('分數: ' + score);
        enemy.destroy();
    }
}

function hitPlayer(player, target) {
    if (isInvincible) return;

    lives--;
    updateLivesUI();
    target.destroy(); 

    if (lives <= 0) {
        gameStarted = false;
        this.physics.pause();
        spawnTimer.remove();

        this.add.text(400, 250, '遊戲結束', { fontSize: '64px', fill: '#e74c3c', fontStyle: 'bold', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5);
        this.add.text(400, 330, '最終分數: ' + score, { fontSize: '32px', fill: '#ffffff' }).setOrigin(0.5);
        this.add.text(400, 400, '點擊畫面重新開始', { fontSize: '24px', fill: '#f1c40f' }).setOrigin(0.5);

        this.input.once('pointerdown', () => { this.scene.restart(); });
    } else {
        isInvincible = true;
        this.tweens.add({
            targets: player,
            alpha: 0.2,
            duration: 100,
            ease: 'Linear',
            yoyo: true,
            repeat: 10,
            onComplete: () => { player.alpha = 1; isInvincible = false; }
        });
    }
}

function spawnObstacle() {
    const x = Phaser.Math.Between(this.game.config.width / 2, this.game.config.width - 64);
    const y = Phaser.Math.Between(100, this.game.config.height - 100);
    const obstacle = obstacles.create(x, y, 'obstacle');
    obstacle.body.allowGravity = false; // Obstacles don't fall
    obstacle.setVelocityX(-50); // Move left at a slow speed

    // Set a timer to destroy the obstacle after 10 seconds
    this.time.delayedCall(10000, () => {
        if (obstacle.active) { // Check if obstacle still exists before destroying
            obstacle.destroy();
        }
    }, [], this);
}

function playerObstacleCollision(player, obstacle) {
    // If player is moving into the obstacle from the left or right, stop horizontal movement
    if (player.body.touching.right || player.body.touching.left) {
        player.setVelocityX(0);
    }
}

function updateLivesUI() {
    let hearts = '';
    for (let i = 0; i < lives; i++) hearts += '❤️';
    livesText.setText('生命: ' + hearts);
}
