// Scene coordinates and motion primitives used by the desktop, preview and capture views.
'use strict';
const K = (() => {
  const query = new URLSearchParams(location.search);
  const deskPreview = parent !== window && query.has('desk-preview');
  const dev = !deskPreview && query.has('dev');
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const {clamp, lerp: mix, degToRad} = THREE.MathUtils;
  const smooth = (from, to, value) => THREE.MathUtils.smoothstep(clamp((value - from) / (to - from), 0, 1), 0, 1);
  const approach = (rate, seconds) => -Math.expm1(-rate * seconds);

  // Propagate displacement and velocity with the closed-form damped oscillator.
  // The same transition matrix advances a scalar pose or three independent axes.
  class Spring {
    constructor(initial = 0, hz = 2, damping = 0.7) {
      this.vector = initial instanceof THREE.Vector3;
      this.x = this.vector ? initial.clone() : initial;
      this.v = this.vector ? V() : 0;
      this.offset = this.vector ? V() : null;
      this.hz = hz;
      this.damping = damping;
    }
    set(value) {
      if (this.vector) {
        this.x.copy(value);
        this.v.setScalar(0);
      } else {
        this.x = value;
        this.v = 0;
      }
    }
    kick(velocity) {
      if (this.vector) this.v.add(velocity);
      else this.v += velocity;
    }
    step(goal, elapsed) {
      if (!(elapsed > 0)) return this.x;
      const omega = this.hz * 2 * Math.PI;
      const friction = this.damping * omega;
      const discriminant = omega ** 2 - friction ** 2;
      const decay = Math.exp(-friction * elapsed);
      let cosine, sine;
      if (Math.abs(discriminant) < 1e-7) {
        cosine = decay;
        sine = elapsed * decay;
      } else if (discriminant > 0) {
        const speed = Math.sqrt(discriminant);
        cosine = decay * Math.cos(speed * elapsed);
        sine = decay * Math.sin(speed * elapsed) / speed;
      } else {
        const speed = Math.sqrt(-discriminant);
        const slow = Math.exp((-friction + speed) * elapsed);
        const fast = Math.exp((-friction - speed) * elapsed);
        cosine = (slow + fast) / 2;
        sine = (slow - fast) / (2 * speed);
      }
      const positionWeight = cosine + friction * sine;
      const velocityWeight = cosine - friction * sine;
      const restoring = -omega * omega * sine;
      if (this.vector) {
        this.offset.subVectors(this.x, goal);
        this.x.copy(goal).addScaledVector(this.offset, positionWeight).addScaledVector(this.v, sine);
        this.v.multiplyScalar(velocityWeight).addScaledVector(this.offset, restoring);
      } else {
        const distance = this.x - goal;
        this.x = goal + positionWeight * distance + sine * this.v;
        this.v = velocityWeight * this.v + restoring * distance;
      }
      return this.x;
    }
  }

  function numbers(name, fallback) {
    const input = query.get(name);
    if (!input) return fallback;
    const list = input.split(',').map(Number);
    return list.length === fallback.length && list.every(Number.isFinite) ? list : fallback;
  }
  const FRAME = {w: 539, h: 458};
  const defaultBounds = query.has('full') ? [0, 0, FRAME.w, FRAME.h] : [95, 34, 360, 368];
  const bounds = numbers('crop', defaultBounds);
  const [x, y, w, h] = bounds[2] > 0 && bounds[3] > 0 ? bounds : defaultBounds;
  const CROP = {x, y, w, h};
  const [lens, angle, distance] = numbers('cam', [16, 28, 15.65]);
  const camera = new THREE.PerspectiveCamera(lens, FRAME.w / FRAME.h, 0.1, 100);
  const keyboard = V(.28, .1, 1);
  camera.position.set(0, Math.sin(degToRad(angle)), Math.cos(degToRad(angle))).multiplyScalar(distance).add(keyboard);
  camera.lookAt(keyboard);
  const renderer = new THREE.WebGLRenderer({alpha: true, antialias: true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  document.body.append(renderer.domElement);
  if (/^[\da-f]{3,8}$/i.test(query.get('bg') || '')) document.body.style.backgroundColor = '#' + query.get('bg');
  function resize() {
    const width = Math.max(innerWidth, 1), height = Math.max(innerHeight, 1);
    const unitsPerPixel = Math.max(CROP.w / width, CROP.h / height);
    const viewW = width * unitsPerPixel, viewH = height * unitsPerPixel;
    const centerX = CROP.x + (FRAME.w + CROP.w) / 2 - 294;
    const centerY = CROP.y + (FRAME.h + CROP.h) / 2 - 355;
    renderer.setSize(width, height, false);
    camera.setViewOffset(FRAME.w, FRAME.h, centerX - viewW / 2, centerY - viewH / 2, viewW, viewH);
  }
  resize();
  window.addEventListener('resize', resize);

  // Shift depth along the view ray to keep sleeves and accessories layered at joints.
  const ARM_ROOT_PUSH = 'mv.xyz += mv.xyz / max(0.01, -mv.z) * (0.13 * (1.0 - smoothstep(0.0, 0.22, along)));';
  function displaced(material, code, attribute = '') {
    material.onBeforeCompile = program => {
      const vertex = THREE.ShaderChunk.project_vertex.replace('gl_Position =', code + '\ngl_Position =');
      program.vertexShader = attribute + program.vertexShader.replace('#include <project_vertex>', vertex);
    };
    material.customProgramCacheKey = () => 'inkpaw-layer:' + code;
    return material;
  }
  return {V, clamp, mix, smooth, approach, Spring, dev, deskPreview, devPointer:dev && !query.has('nopointer'),
    renderer, camera, scene:new THREE.Scene(), FRAME, CROP, resize, ARM_ROOT_PUSH,
    flat:color => new THREE.MeshBasicMaterial({color}),
    back:color => new THREE.MeshBasicMaterial({side:THREE.BackSide, color}),
    withArmRootPush:material => displaced(material, ARM_ROOT_PUSH.replaceAll('mv.', 'mvPosition.'), 'attribute float along;\n'),
    towardEye:(material, amount) => displaced(material, 'mvPosition.xyz -= mvPosition.xyz * (' + Number(amount).toFixed(6) + ' / max(0.01, -mvPosition.z));')
  };
})();
