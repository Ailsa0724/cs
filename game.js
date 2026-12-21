(function () {
  const loading = document.getElementById("loading");
  const hud = document.getElementById("hud");
  const startScreen = document.getElementById("start-screen");
  const pauseScreen = document.getElementById("pause-screen");
  const resultScreen = document.getElementById("result-screen");
  const errorScreen = document.getElementById("error-screen");

  window.showLoadError = function (message) {
    loading.hidden = true;
    errorScreen.hidden = false;
    document.getElementById("error-message").textContent = message || "無法連線載入 3D 引擎，請檢查網路連線。";
  };

  if (!window.THREE || !window.THREE.GLTFLoader) {
    window.showLoadError("無法載入 Three.js 或 GLTFLoader，請檢查網路連線後重新整理。");
    return;
  }

  const THREE = window.THREE;
  const game = document.getElementById("game");
  const isTouch = window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
  const mobileControls = document.getElementById("mobile-controls");
  mobileControls.hidden = !isTouch;
  if (isTouch) game.classList.add("touch-enabled");
  const healthValue = document.getElementById("health-value");
  const healthFill = document.getElementById("health-fill");
  const healthCurrent = document.getElementById("health-current");
  const enemyCount = document.getElementById("enemy-count");
  const crosshair = document.getElementById("crosshair");
  const hitMarker = document.getElementById("hit-marker");
  const damageFlash = document.getElementById("damage-flash");
  const toast = document.getElementById("toast");
  const joystickZone = document.getElementById("joystick-zone");
  const joystickBase = document.getElementById("joystick-base");
  const joystickKnob = document.getElementById("joystick-knob");
  const lookZone = document.getElementById("look-zone");
  const fireButton = document.getElementById("fire-button");

  const renderer = new THREE.WebGLRenderer({ antialias: !isTouch, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouch ? 1.35 : 1.7));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.8;
  renderer.shadowMap.enabled = !isTouch;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  game.insertBefore(renderer.domElement, game.firstChild);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x101c27);
  scene.fog = new THREE.Fog(0x101c27, 24, 62);

  const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.rotation.order = "YXZ";
  camera.position.set(0, 1.65, 9.5);
  scene.add(camera);

  const clock = new THREE.Clock();
  const raycaster = new THREE.Raycaster();
  const centerAim = new THREE.Vector2(0, 0);
  const solidMeshes = [];
  const coverAreas = [];
  const bots = [];
  const tracers = [];
  const keys = Object.create(null);
  const movement = new THREE.Vector2();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const shotDirection = new THREE.Vector3();

  let state = "ready";
  let playerHealth = 100;
  let yaw = 0;
  let pitch = 0;
  let nextPlayerShot = 0;
  let joystickPointer = null;
  let lookPointer = null;
  let firePointer = null;
  let previousMouse = null;
  let joystickCenter = { x: 0, y: 0 };
  let joystickInput = { x: 0, y: 0 };
  let previousLook = { x: 0, y: 0 };
  let toastTimer = 0;
  let hitTimer = 0;
  let damageTimer = 0;
  let elapsed = 0;

  function addAsset(assets, name, x, z, rotation = 0, blocksMovement = true, scale = 1.5) {
    const object = name === "character-employee" ? assets[name] : assets[name].clone(true);
    object.position.set(x, 0, z);
    object.rotation.y = rotation;
    object.scale.setScalar(scale);
    scene.add(object);
    object.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = !isTouch;
      child.receiveShadow = true;
      if (blocksMovement) solidMeshes.push(child);
    });
    if (blocksMovement) {
      object.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(object);
      coverAreas.push({
        x: (bounds.min.x + bounds.max.x) / 2,
        z: (bounds.min.z + bounds.max.z) / 2,
        halfWidth: (bounds.max.x - bounds.min.x) / 2,
        halfDepth: (bounds.max.z - bounds.min.z) / 2
      });
    }
    return object;
  }

  function createShop(assets) {
    const floorTile = assets.floor.getObjectByProperty("isMesh", true);
    const floorTiles = new THREE.InstancedMesh(floorTile.geometry, floorTile.material, 24 * 24);
    const tileTransform = new THREE.Object3D();
    let tileIndex = 0;
    for (let x = -11.5; x <= 11.5; x += 1) {
      for (let z = -11.5; z <= 11.5; z += 1) {
        tileTransform.position.set(x, -0.01, z);
        tileTransform.updateMatrix();
        floorTiles.setMatrixAt(tileIndex, tileTransform.matrix);
        tileIndex += 1;
      }
    }
    floorTiles.receiveShadow = true;
    floorTiles.frustumCulled = false;
    floorTiles.instanceMatrix.needsUpdate = true;
    scene.add(floorTiles);

    for (let level = 0; level < 2; level += 1) {
      for (let step = -12; step <= 11; step += 1) {
        const offset = step + 0.5;
        const walls = [
          addAsset(assets, "wall", offset, -11.7, 0, true, 1),
          addAsset(assets, "wall", offset, 11.7, 0, true, 1),
          addAsset(assets, "wall", -11.7, offset, Math.PI / 2, true, 1),
          addAsset(assets, "wall", 11.7, offset, Math.PI / 2, true, 1)
        ];
        walls.forEach((wall) => { wall.position.y = level; });
      }
    }

    addAsset(assets, "freezers-standing", -10.35, -7.5, Math.PI / 2);
    addAsset(assets, "freezers-standing", -10.35, -5.5, Math.PI / 2);
    addAsset(assets, "display-bread", -7, -2);
    addAsset(assets, "display-fruit", -4, -2, Math.PI / 2);
    addAsset(assets, "display-cans", 4, -2);
    addAsset(assets, "display-flowers", 7, -2);
    addAsset(assets, "shelf-boxes", -7, 1.5);
    addAsset(assets, "display-small", -4, 1.5);
    addAsset(assets, "display-cans", 4, 1.5);
    addAsset(assets, "shelf-boxes", 7, 1.5);
    addAsset(assets, "shelf-end", -7, 0, 0, true, 1.7);
    addAsset(assets, "shelf-end", 0, 0, 0, true, 1.7);
    addAsset(assets, "shelf-end", 7, 0, 0, true, 1.7);
    addAsset(assets, "bottle-return", -9, 8);
    addAsset(assets, "cash-register", 8.5, 8);
    addAsset(assets, "character-employee", 9.8, 6.8, Math.PI, true, 0.1875);
    addAsset(assets, "shopping-cart", -6.5, 8, Math.PI / 2);

    const hemi = new THREE.HemisphereLight(0xa6c9d3, 0x24303a, 0.8);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xffe6c6, 1.6);
    keyLight.position.set(-7, 14, 7);
    keyLight.castShadow = !isTouch;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -14;
    keyLight.shadow.camera.right = 14;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -14;
    keyLight.shadow.bias = -0.001;
    scene.add(keyLight);

    const fillLight = new THREE.PointLight(0x5caea8, 0.7, 30);
    fillLight.position.set(0, 6, 0);
    scene.add(fillLight);
  }

  function createPostwarCity(asset) {
    const city = asset;
    city.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(city);
    const scale = 0.008;
    const center = bounds.getCenter(new THREE.Vector3());

    city.scale.setScalar(scale);
    city.position.set(-center.x * scale, -bounds.min.y * scale - 2, -90 - center.z * scale);
    city.updateMatrixWorld(true);
    city.traverse((object) => {
      if (!object.isMesh) return;
      object.castShadow = !isTouch;
      object.receiveShadow = true;
    });
    scene.add(city);
  }

  function makeBot(enemyTemplate, x, z, index) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.userData.botRoot = true;

    const model = enemyTemplate.scene.clone(true);
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const height = Math.max(size.y, 0.01);
    model.scale.setScalar(0.25625 / height);
    model.position.y = -bounds.min.y * (0.25625 / height);
    model.traverse((object) => {
      if (!object.isMesh) return;
      object.castShadow = !isTouch;
      object.receiveShadow = true;
      object.userData.bot = group;
    });
    group.add(model);

    const mixer = new THREE.AnimationMixer(model);
    const walkClip = THREE.AnimationClip.findByName(enemyTemplate.animations, "walk");
    const shootClip = THREE.AnimationClip.findByName(enemyTemplate.animations, "shoot");
    const walkAction = walkClip ? mixer.clipAction(walkClip) : null;
    const shootAction = shootClip ? mixer.clipAction(shootClip) : null;
    if (walkAction) {
      walkAction.setLoop(THREE.LoopRepeat, Infinity);
      walkAction.play();
    }

    const barRoot = new THREE.Group();
    barRoot.position.set(0, 0.29125, 0);
    const barBack = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.08), new THREE.MeshBasicMaterial({ color: 0x1a2328, side: THREE.DoubleSide }));
    const barFill = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.045), new THREE.MeshBasicMaterial({ color: 0xff8063, side: THREE.DoubleSide }));
    barFill.position.z = 0.006;
    barRoot.add(barBack, barFill);
    group.add(barRoot);

    scene.add(group);
    bots.push({
      group,
      mixer,
      walkAction,
      shootAction,
      shootTimer: 0,
      barRoot,
      barFill,
      health: 100,
      alive: true,
      attackCooldown: 0.8 + index * 0.35,
      strafeDirection: index % 2 ? 1 : -1,
      strafeTimer: 1.1 + index * 0.4,
      phase: index * 2.3
    });
  }

  function buildWorld(assets) {
    createShop(assets);
    createPostwarCity(assets.postwarCity);
    makeBot(assets.enemy, -7, -7, 0);
    makeBot(assets.enemy, 0, -8, 1);
    makeBot(assets.enemy, 7, -7, 2);
  }

  function loadAsset(loader, name) {
    const path = "assets/kenney_mini-shop_2.1/Models/GLB%20format/" + name + ".glb";
    return new Promise((resolve, reject) => {
      loader.load(path, (gltf) => resolve(gltf.scene), undefined, reject);
    });
  }

  async function loadShop() {
    const loader = new THREE.GLTFLoader();
    const names = [
      "floor", "wall", "freezers-standing", "display-bread", "display-fruit",
      "display-cans", "display-flowers", "shelf-boxes", "shelf-end", "display-small",
      "bottle-return", "cash-register", "character-employee", "shopping-cart"
    ];
    try {
      const [shopModels, enemyGltf, postwarCity] = await Promise.all([
        Promise.all(names.map((name) => loadAsset(loader, name))),
        new Promise((resolve, reject) => loader.load("assets/enemy.glb", resolve, undefined, reject)),
        new Promise((resolve, reject) => loader.load("assets/postwar_city_-_exterior_scene.glb", resolve, undefined, reject))
      ]);
      const assets = Object.fromEntries(names.map((name, index) => [name, shopModels[index]]));
      assets.enemy = enemyGltf;
      assets.postwarCity = postwarCity.scene;
      buildWorld(assets);
      loading.hidden = true;
      startScreen.hidden = false;
      animate();
    } catch (error) {
      console.error("無法載入 Kenney Mini Shop 模型。", error);
      window.showLoadError("商店模型載入失敗。請透過本機網頁伺服器開啟遊戲，並確認 assets/kenney_mini-shop_2.1 資料夾存在。");
    }
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    toastTimer = 1.4;
  }

  function requestMouseLock() {
    if (!renderer.domElement.requestPointerLock) return;
    const request = renderer.domElement.requestPointerLock();
    if (request && typeof request.catch === "function") {
      request.catch(() => showToast("滑鼠鎖定未啟用，移動滑鼠即可瞄準"));
    }
  }

  function updateHealth() {
    healthValue.textContent = Math.ceil(playerHealth);
    healthCurrent.textContent = Math.ceil(playerHealth) + " / 100";
    healthFill.style.width = playerHealth + "%";
    healthFill.style.background = playerHealth <= 30 ? "#ff655e" : "var(--cyan)";
  }

  function aliveBots() {
    return bots.filter((bot) => bot.alive).length;
  }

  function updateEnemyCount() {
    enemyCount.textContent = String(aliveBots()).padStart(2, "0");
  }

  function startRound() {
    if (state === "playing") return;
    state = "playing";
    startScreen.hidden = true;
    pauseScreen.hidden = true;
    resultScreen.hidden = true;
    hud.hidden = false;
    playerHealth = 100;
    yaw = 0;
    pitch = 0;
    camera.position.set(0, 1.65, 9.5);
    camera.rotation.set(0, 0, 0);
    bots.forEach((bot, index) => {
      bot.health = 100;
      bot.alive = true;
      bot.group.visible = true;
      bot.group.position.set([-7, 0, 7][index], 0, [-7, -8, -7][index]);
      bot.attackCooldown = 0.8 + index * 0.35;
      bot.barFill.scale.x = 1;
      bot.barFill.position.x = 0;
    });
    nextPlayerShot = 0;
    updateHealth();
    updateEnemyCount();
    previousMouse = null;
    if (!isTouch) requestMouseLock();
    renderer.domElement.focus();
  }

  function resumeRound() {
    if (state !== "paused") return;
    state = "playing";
    pauseScreen.hidden = true;
    previousMouse = null;
    if (!isTouch) requestMouseLock();
  }

  function pauseRound() {
    if (state !== "playing") return;
    state = "paused";
    pauseScreen.hidden = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function endRound(won) {
    if (state !== "playing") return;
    state = "result";
    resultScreen.hidden = false;
    document.getElementById("result-eyebrow").textContent = won ? "SIMULATION COMPLETE" : "SIMULATION FAILED";
    document.getElementById("result-title").textContent = won ? "任務完成" : "演練失敗";
    document.getElementById("result-copy").textContent = won
      ? "所有目標已解除。做得好，準備好再挑戰一次。"
      : "你的生命值已歸零。調整位置、利用掩體，再試一次。";
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function damagePlayer(amount) {
    if (state !== "playing") return;
    playerHealth = Math.max(0, playerHealth - amount);
    updateHealth();
    damageFlash.classList.add("show");
    damageTimer = 0.18;
    if (playerHealth <= 0) endRound(false);
  }

  function canSeePlayer(bot, direction, distance) {
    raycaster.set(bot.group.position.clone().add(new THREE.Vector3(0, 1.35, 0)), direction);
    const hits = raycaster.intersectObjects(solidMeshes, false);
    return hits.length === 0 || hits[0].distance > distance - 0.4;
  }

  function moveBot(bot, dx, dz) {
    const pos = bot.group.position;
    const radius = 0.58;
    const tryX = pos.x + dx;
    const tryZ = pos.z + dz;

    function blockedAt(x, z) {
      if (Math.abs(x) > 10.95 || Math.abs(z) > 10.95) return true;
      return coverAreas.some((area) => Math.abs(x - area.x) < area.halfWidth + radius && Math.abs(z - area.z) < area.halfDepth + radius);
    }

    if (!blockedAt(tryX, tryZ)) {
      pos.x = tryX;
      pos.z = tryZ;
    } else {
      if (!blockedAt(tryX, pos.z)) pos.x = tryX;
      if (!blockedAt(pos.x, tryZ)) pos.z = tryZ;
      if (blockedAt(tryX, pos.z) && blockedAt(pos.x, tryZ)) {
        bot.strafeDirection *= -1;
        bot.strafeTimer = 0.8;
      }
    }
  }

  function updateBots(delta) {
    const playerPosition = camera.position.clone();
    for (const bot of bots) {
      if (!bot.alive) continue;
      if (bot.mixer) bot.mixer.update(delta);
      if (bot.shootAction && bot.shootTimer > 0) {
        bot.shootTimer -= delta;
        if (bot.shootTimer <= 0 && bot.walkAction) {
          bot.shootAction.fadeOut(0.2);
          bot.walkAction.reset().fadeIn(0.2).play();
        }
      }
      const botPosition = bot.group.position;
      const dx = playerPosition.x - botPosition.x;
      const dz = playerPosition.z - botPosition.z;
      const distance = Math.sqrt(dx * dx + dz * dz);
      const direction = new THREE.Vector3(dx, 0, dz).normalize();
      bot.group.rotation.y = Math.atan2(direction.x, direction.z);
      bot.barRoot.quaternion.copy(camera.quaternion);
      bot.phase += delta * 4;

      bot.strafeTimer -= delta;
      if (bot.strafeTimer <= 0) {
        bot.strafeDirection *= -1;
        bot.strafeTimer = 1.2 + Math.random() * 1.1;
      }

      if (distance > 6.7) {
        const approach = Math.min(1, (distance - 6.7) / 2);
        const strafe = distance < 11 ? bot.strafeDirection * 0.25 : 0.05;
        const speed = 1.35;
        moveBot(bot, (direction.x * approach + direction.z * strafe) * speed * delta,
          (direction.z * approach - direction.x * strafe) * speed * delta);
      }
      bot.group.position.y = Math.sin(bot.phase) * 0.025;

      bot.attackCooldown -= delta;
      if (distance < 15 && bot.attackCooldown <= 0 && canSeePlayer(bot, direction, distance)) {
        bot.attackCooldown = 1.25 + Math.random() * 0.7;
        if (bot.shootAction && bot.walkAction) {
          bot.walkAction.fadeOut(0.12);
          bot.shootAction.reset().setLoop(THREE.LoopOnce, 1).fadeIn(0.12).play();
          bot.shootAction.clampWhenFinished = true;
          bot.shootTimer = 0.8;
        }
        damagePlayer(8);
        addTracer(botPosition.clone().add(new THREE.Vector3(0, 1.35, 0)), camera.position.clone(), 0xff876a);
      }
    }
  }

  function addTracer(start, end, color) {
    const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
    const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
    const line = new THREE.Line(geometry, material);
    scene.add(line);
    tracers.push({ line, life: 0.12 });
  }

  function updateTracers(delta) {
    for (let i = tracers.length - 1; i >= 0; i -= 1) {
      const tracer = tracers[i];
      tracer.life -= delta;
      tracer.line.material.opacity = Math.max(0, tracer.life / 0.12) * 0.85;
      if (tracer.life <= 0) {
        scene.remove(tracer.line);
        tracer.line.geometry.dispose();
        tracer.line.material.dispose();
        tracers.splice(i, 1);
      }
    }
  }

  function shoot() {
    if (state !== "playing" || elapsed < nextPlayerShot) return;
    nextPlayerShot = elapsed + 0.2;
    crosshair.classList.add("firing");
    window.setTimeout(() => crosshair.classList.remove("firing"), 60);
    camera.getWorldDirection(shotDirection);
    raycaster.set(camera.position, shotDirection);
    raycaster.far = 60;

    const botMeshes = [];
    for (const bot of bots) {
      if (bot.alive) bot.group.traverse((object) => {
        if (object.isMesh && object.userData.bot) botMeshes.push(object);
      });
    }
    const hits = raycaster.intersectObjects(botMeshes, false);
    const coverHits = raycaster.intersectObjects(solidMeshes, false);
    const targetHit = hits.find((hit) => hit.object.userData.bot);
    const coverDistance = coverHits.length ? coverHits[0].distance : Infinity;

    if (targetHit && targetHit.distance < coverDistance) {
      const bot = bots.find((candidate) => candidate.group === targetHit.object.userData.bot);
      if (bot && bot.alive) {
        bot.health = Math.max(0, bot.health - 34);
        bot.barFill.scale.x = bot.health / 100;
        bot.barFill.position.x = -0.38 * (1 - bot.health / 100);
        addTracer(camera.position.clone(), targetHit.point.clone(), 0x7ff5e7);
        hitMarker.classList.add("show");
        hitTimer = 0.12;
        if (bot.health <= 0) {
          bot.alive = false;
          bot.group.visible = false;
          updateEnemyCount();
          showToast("目標已解除");
          if (aliveBots() === 0) endRound(true);
        }
      }
    } else {
      const endPoint = camera.position.clone().add(shotDirection.clone().multiplyScalar(22));
      if (coverHits.length) endPoint.copy(coverHits[0].point);
      addTracer(camera.position.clone(), endPoint, 0x7ff5e7);
    }
  }

  function isBlockedAt(x, z) {
    const radius = 0.36;
    if (Math.abs(x) > 10.95 || Math.abs(z) > 10.95) return true;
    return coverAreas.some((area) => Math.abs(x - area.x) < area.halfWidth + radius && Math.abs(z - area.z) < area.halfDepth + radius);
  }

  function updatePlayer(delta) {
    const inputX = joystickInput.x + (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const inputY = joystickInput.y + (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    movement.set(inputX, inputY);
    if (movement.lengthSq() > 1) movement.normalize();

    const speed = keys.ShiftLeft || keys.ShiftRight ? 7.1 : 4.7;
    forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    const dx = (forward.x * movement.y + right.x * movement.x) * speed * delta;
    const dz = (forward.z * movement.y + right.z * movement.x) * speed * delta;
    const nextX = camera.position.x + dx;
    const nextZ = camera.position.z + dz;
    if (!isBlockedAt(nextX, camera.position.z)) camera.position.x = nextX;
    if (!isBlockedAt(camera.position.x, nextZ)) camera.position.z = nextZ;
    camera.position.y = 1.65 + (movement.lengthSq() > 0.05 ? Math.sin(elapsed * 11) * 0.025 : 0);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
  }

  function update(delta) {
    if (state === "playing") {
      elapsed += delta;
      updatePlayer(delta);
      updateBots(delta);
      if (keys.Mouse0 || firePointer !== null) shoot();
    }
    updateTracers(delta);
    if (toastTimer > 0) {
      toastTimer -= delta;
      if (toastTimer <= 0) toast.classList.remove("show");
    }
    if (hitTimer > 0) {
      hitTimer -= delta;
      if (hitTimer <= 0) hitMarker.classList.remove("show");
    }
    if (damageTimer > 0) {
      damageTimer -= delta;
      if (damageTimer <= 0) damageFlash.classList.remove("show");
    }
  }

  function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.05);
    update(delta);
    renderer.render(scene, camera);
  }

  function updateLook(deltaX, deltaY) {
    yaw -= deltaX * 0.003;
    pitch = THREE.MathUtils.clamp(pitch - deltaY * 0.003, -1.35, 1.35);
  }

  document.getElementById("start-button").addEventListener("click", startRound);
  document.getElementById("resume-button").addEventListener("click", resumeRound);
  document.getElementById("restart-button").addEventListener("click", startRound);
  document.getElementById("play-again-button").addEventListener("click", startRound);

  document.addEventListener("keydown", (event) => {
    keys[event.code] = true;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
    if (event.code === "Escape" && state === "playing") pauseRound();
  });
  document.addEventListener("keyup", (event) => { keys[event.code] = false; });
  window.addEventListener("blur", () => {
    keys.Mouse0 = false;
    if (state === "playing" && !isTouch) pauseRound();
  });

  renderer.domElement.addEventListener("contextmenu", (event) => event.preventDefault());
  renderer.domElement.addEventListener("mousedown", (event) => {
    if (event.button !== 0 || isTouch) return;
    if (state === "playing" && document.pointerLockElement !== renderer.domElement) {
      requestMouseLock();
    }
    keys.Mouse0 = true;
  });
  document.addEventListener("mouseup", (event) => {
    if (event.button === 0) keys.Mouse0 = false;
  });
  document.addEventListener("mousemove", (event) => {
    if (state === "playing" && document.pointerLockElement === renderer.domElement) {
      updateLook(event.movementX, event.movementY);
    } else if (state === "playing" && !isTouch) {
      if (previousMouse) updateLook(event.clientX - previousMouse.x, event.clientY - previousMouse.y);
      previousMouse = { x: event.clientX, y: event.clientY };
    }
  });
  document.addEventListener("pointerlockchange", () => {
    if (!isTouch && state === "playing" && document.pointerLockElement !== renderer.domElement) pauseRound();
  });

  joystickZone.addEventListener("pointerdown", (event) => {
    if (state !== "playing") return;
    joystickPointer = event.pointerId;
    joystickZone.setPointerCapture(event.pointerId);
    const rect = joystickBase.getBoundingClientRect();
    joystickCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoystick(event);
  });
  joystickZone.addEventListener("pointermove", (event) => {
    if (event.pointerId === joystickPointer) updateJoystick(event);
  });
  function updateJoystick(event) {
    const dx = event.clientX - joystickCenter.x;
    const dy = event.clientY - joystickCenter.y;
    const max = 37;
    const length = Math.min(max, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx);
    const knobX = Math.cos(angle) * length;
    const knobY = Math.sin(angle) * length;
    joystickKnob.style.transform = "translate(" + knobX + "px," + knobY + "px)";
    joystickInput.x = knobX / max;
    joystickInput.y = -knobY / max;
  }
  function releaseJoystick(event) {
    if (event.pointerId !== joystickPointer) return;
    joystickPointer = null;
    joystickInput = { x: 0, y: 0 };
    joystickKnob.style.transform = "translate(0,0)";
  }
  joystickZone.addEventListener("pointerup", releaseJoystick);
  joystickZone.addEventListener("pointercancel", releaseJoystick);

  lookZone.addEventListener("pointerdown", (event) => {
    if (state !== "playing") return;
    lookPointer = event.pointerId;
    previousLook = { x: event.clientX, y: event.clientY };
    lookZone.setPointerCapture(event.pointerId);
  });
  lookZone.addEventListener("pointermove", (event) => {
    if (event.pointerId !== lookPointer) return;
    updateLook(event.clientX - previousLook.x, event.clientY - previousLook.y);
    previousLook = { x: event.clientX, y: event.clientY };
  });
  function releaseLook(event) {
    if (event.pointerId === lookPointer) lookPointer = null;
  }
  lookZone.addEventListener("pointerup", releaseLook);
  lookZone.addEventListener("pointercancel", releaseLook);

  fireButton.addEventListener("pointerdown", (event) => {
    if (state !== "playing") return;
    event.preventDefault();
    firePointer = event.pointerId;
    fireButton.setPointerCapture(event.pointerId);
    shoot();
  });
  function releaseFire(event) {
    if (event.pointerId === firePointer) firePointer = null;
  }
  fireButton.addEventListener("pointerup", releaseFire);
  fireButton.addEventListener("pointercancel", releaseFire);

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouch ? 1.35 : 1.7));
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  loadShop();
}());
