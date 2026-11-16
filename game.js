(function () {
  const loading = document.getElementById("loading");
  const hud = document.getElementById("hud");
  const startScreen = document.getElementById("start-screen");
  const pauseScreen = document.getElementById("pause-screen");
  const resultScreen = document.getElementById("result-screen");
  const errorScreen = document.getElementById("error-screen");

  window.showLoadError = function () {
    loading.hidden = true;
    errorScreen.hidden = false;
    document.getElementById("error-message").textContent = "無法連線載入 3D 引擎，請檢查網路連線。";
  };

  if (!window.THREE) {
    window.showLoadError();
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
  camera.position.set(0, 1.65, 15);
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

  const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x26343e, roughness: 0.86 });
  const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x34434c, roughness: 0.8 });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: 0x66cfc7, roughness: 0.55, metalness: 0.35 });
  const darkMaterial = new THREE.MeshStandardMaterial({ color: 0x18242e, roughness: 0.75, metalness: 0.2 });

  function addBox(x, y, z, width, height, depth, material, blocksMovement) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = blocksMovement && !isTouch;
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (blocksMovement) {
      solidMeshes.push(mesh);
      coverAreas.push({ x, z, halfWidth: width / 2, halfDepth: depth / 2 });
    }
    return mesh;
  }

  function createArena() {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.06;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(42, 42, 0x52636c, 0x3a4850);
    grid.position.y = -0.045;
    grid.material.transparent = true;
    grid.material.opacity = 0.28;
    scene.add(grid);

    addBox(0, 2, -21, 44, 4, 1, wallMaterial, true);
    addBox(0, 2, 21, 44, 4, 1, wallMaterial, true);
    addBox(-21, 2, 0, 1, 4, 44, wallMaterial, true);
    addBox(21, 2, 0, 1, 4, 44, wallMaterial, true);

    for (let i = -1; i <= 1; i += 1) {
      addBox(i * 6, 0.08, -20.46, 3.1, 0.16, 0.08, trimMaterial, false);
      addBox(i * 6, 0.08, 20.46, 3.1, 0.16, 0.08, trimMaterial, false);
      addBox(-20.46, 0.08, i * 6, 0.08, 0.16, 3.1, trimMaterial, false);
      addBox(20.46, 0.08, i * 6, 0.08, 0.16, 3.1, trimMaterial, false);
    }

    addBox(-6, 1.1, -3, 3.2, 2.2, 3.2, wallMaterial, true);
    addBox(-6, 2.25, -3, 3.3, 0.12, 3.3, trimMaterial, false);
    addBox(6, 1.1, 3, 3.2, 2.2, 3.2, wallMaterial, true);
    addBox(6, 2.25, 3, 3.3, 0.12, 3.3, trimMaterial, false);

    addBox(0, 0.8, 0, 5.2, 1.6, 1.1, darkMaterial, true);
    addBox(0, 1.63, 0, 5.35, 0.12, 1.25, trimMaterial, false);
    addBox(-12, 0.7, 7, 3.2, 1.4, 1.1, wallMaterial, true);
    addBox(12, 0.7, -7, 3.2, 1.4, 1.1, wallMaterial, true);
    addBox(-13, 0.55, -10, 1.3, 1.1, 1.3, darkMaterial, true);
    addBox(13, 0.55, 10, 1.3, 1.1, 1.3, darkMaterial, true);

    for (let x = -18; x <= 18; x += 6) {
      for (let z = -18; z <= 18; z += 6) {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.025, 0.13), trimMaterial);
        pad.position.set(x, 0.01, z);
        scene.add(pad);
      }
    }

    const hemi = new THREE.HemisphereLight(0xa6c9d3, 0x24303a, 0.8);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xffe6c6, 1.2);
    keyLight.position.set(-7, 17, 7);
    keyLight.castShadow = !isTouch;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -24;
    keyLight.shadow.camera.right = 24;
    keyLight.shadow.camera.top = 24;
    keyLight.shadow.camera.bottom = -24;
    keyLight.shadow.bias = -0.001;
    scene.add(keyLight);

    const fillLight = new THREE.PointLight(0x5caea8, 0.55, 34);
    fillLight.position.set(0, 8, 0);
    scene.add(fillLight);
  }

  function makeBot(x, z, index) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.userData.botRoot = true;

    const armor = new THREE.MeshStandardMaterial({ color: index % 2 ? 0xb65343 : 0xc36a4e, roughness: 0.55, metalness: 0.25 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x202c33, roughness: 0.62, metalness: 0.35 });
    const eye = new THREE.MeshStandardMaterial({ color: 0xffc56c, emissive: 0x703919, emissiveIntensity: 1.5 });

    function part(geometry, material, px, py, pz) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(px, py, pz);
      mesh.castShadow = !isTouch;
      mesh.userData.bot = group;
      group.add(mesh);
      return mesh;
    }

    part(new THREE.CylinderGeometry(0.32, 0.42, 0.92, 8), armor, 0, 1.02, 0);
    part(new THREE.SphereGeometry(0.31, 10, 8), armor, 0, 1.74, 0);
    part(new THREE.BoxGeometry(0.48, 0.16, 0.33), dark, 0, 0.43, 0);
    part(new THREE.BoxGeometry(0.09, 0.095, 0.05), eye, -0.11, 1.76, -0.275);
    part(new THREE.BoxGeometry(0.09, 0.095, 0.05), eye, 0.11, 1.76, -0.275);
    part(new THREE.BoxGeometry(0.12, 0.6, 0.14), dark, -0.48, 1.04, 0);
    part(new THREE.BoxGeometry(0.12, 0.6, 0.14), dark, 0.48, 1.04, 0);

    const barRoot = new THREE.Group();
    barRoot.position.set(0, 2.18, 0);
    const barBack = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.08), new THREE.MeshBasicMaterial({ color: 0x1a2328, side: THREE.DoubleSide }));
    const barFill = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.045), new THREE.MeshBasicMaterial({ color: 0xff8063, side: THREE.DoubleSide }));
    barFill.position.z = 0.006;
    barRoot.add(barBack, barFill);
    group.add(barRoot);

    scene.add(group);
    bots.push({
      group,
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

  function buildWorld() {
    createArena();
    makeBot(-8, -9, 0);
    makeBot(5, -12, 1);
    makeBot(8, -9, 2);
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
    camera.position.set(0, 1.65, 15);
    camera.rotation.set(0, 0, 0);
    bots.forEach((bot, index) => {
      bot.health = 100;
      bot.alive = true;
      bot.group.visible = true;
      bot.group.position.set([-8, 5, 8][index], 0, [-9, -12, -9][index]);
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
      if (Math.abs(x) > 19.1 || Math.abs(z) > 19.1) return true;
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
    if (Math.abs(x) > 19.1 || Math.abs(z) > 19.1) return true;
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

  buildWorld();
  loading.hidden = true;
  startScreen.hidden = false;
  animate();
}());
