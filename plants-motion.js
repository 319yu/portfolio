(() => {
  const hero = document.querySelector('.hero');
  const canvas = hero?.querySelector('.hero-motion');
  const toggle = hero?.querySelector('.hero-motion-toggle');
  if (!canvas || !toggle) return;

  const vertexSource = `
    attribute vec3 position;
    attribute vec3 normal;
    attribute vec2 leaf;
    attribute vec3 pivot;
    uniform vec2 sceneSize, sceneCenter;
    uniform mediump vec2 pointer;
    uniform float time;
    varying mediump vec3 surfaceNormal, surfacePosition;
    varying mediump float band;

    mat2 rotation(float angle) {
      float c = cos(angle), s = sin(angle);
      return mat2(c, s, -s, c);
    }

    float forBand(vec3 values) {
      if (leaf.x < .5) return values.x;
      if (leaf.x < 1.5) return values.y;
      return values.z;
    }

    float breathAt(float phase) {
      const float inhale = .38;
      float rise = smoothstep(0., inhale, phase);
      float fall = smoothstep(inhale, 1., phase);
      return rise - fall;
    }

    void main() {
      vec3 p = position;
      vec3 n = normal;
      band = leaf.x;

      // Inner, middle and outer turns each inhale on their own clock.
      float period = forBand(vec3(4.6, 6.4, 8.3));
      float offset = forBand(vec3(.32, .67, .12));
      float ripple = .075 * sin(leaf.y - time * .54 + band * .83);
      float breath = breathAt(fract(time / period + offset + ripple)) - .5;
      vec2 radial = normalize(pivot.xy);

      // The leaf opens from its base, and the whole turn expands with it.
      mat2 hinge = rotation(breath * forBand(vec3(.26, .30, .32)));
      vec3 relative = p - pivot;
      vec2 profile = vec2(dot(relative.xy, radial), relative.z);
      vec2 opened = hinge * profile;
      p = pivot + vec3(relative.xy + radial * (opened.x - profile.x), opened.y);
      p.xy += radial * breath * forBand(vec3(.044, .079, .102));
      p.z += breath * forBand(vec3(.040, .056, .078));
      vec2 normalProfile = vec2(dot(n.xy, radial), n.z);
      vec2 turnedNormal = hinge * normalProfile;
      n = vec3(n.xy + radial * (turnedNormal.x - normalProfile.x), turnedNormal.y);

      float angle = .25 + time * .042;
      float tilt = -.29 + pointer.y * .074;
      float yaw = .18 + pointer.x * .085;
      p.xy = rotation(angle) * p.xy;
      n.xy = rotation(angle) * n.xy;
      p.yz = rotation(tilt) * p.yz;
      n.yz = rotation(tilt) * n.yz;
      p.xz = rotation(yaw) * p.xz;
      n.xz = rotation(yaw) * n.xz;

      surfaceNormal = n;
      surfacePosition = p;
      float w = 1. - p.z / 3.7;
      gl_Position = vec4(p.xy * sceneSize + sceneCenter * w, -.65 * p.z, w);
    }
  `;

  const fragmentSource = `
    precision mediump float;
    varying vec3 surfaceNormal, surfacePosition;
    varying float band;
    uniform vec2 pointer;

    void main() {
      vec3 n = normalize(surfaceNormal);
      vec3 view = normalize(vec3(0., 0., 3.7) - surfacePosition);
      if (dot(n, view) < 0.) n = -n;
      vec3 key = normalize(vec3(-.46 + .15 * pointer.x, .61 + .10 * pointer.y, .64));
      float diffuse = max(dot(n, key), 0.);
      float fill = max(dot(n, vec3(.56, -.63, .54)), 0.);
      float edge = pow(1. - clamp(dot(view, n), 0., 1.), 2.);
      float sheen = pow(max(dot(n, normalize(key + view)), 0.), 14.);
      float depth = clamp(.93 + .23 * surfacePosition.z, .71, 1.15);
      float light = (.33 + .52 * diffuse + .15 * fill + .15 * edge + .10 * sheen)
                    * (.66 + .16 * band) * depth;
      vec3 ivory = vec3(1., .945, .84);
      gl_FragColor = vec4(clamp(ivory * light + vec3(.035, .030, .023), 0., 1.), 1.);
    }
  `;

  function createRenderer() {
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    });
    if (!gl) return null;

    function compile(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const error = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error(error);
      }
      return shader;
    }

    const vertexShader = compile(gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = compile(gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program));
    }
    gl.useProgram(program);

    const points = [];
    const elements = [];
    PLANTS_MOTION_MESH.forEach(({ vertices, normals, triangles, rise }, band) => {
      // Average the innermost vertices of the template to locate the leaf base.
      const template = Array.from({ length: vertices.length / 3 }, (_, index) => {
        const [x, y, z] = vertices.slice(index * 3, index * 3 + 3);
        return { x, y, z, radius: Math.hypot(x, y) };
      });
      const roots = [...template].sort((a, b) => a.radius - b.radius).slice(0, 18);
      const base = roots.reduce((mean, { x, y, z }) => ({
        x: mean.x + x / roots.length,
        y: mean.y + y / roots.length,
        z: mean.z + z / roots.length,
      }), { x: 0, y: 0, z: 0 });
      for (let index = 0; index < 18; index++) {
        const offset = points.length / 11;
        const phase = index * Math.PI / 9;
        const c = Math.cos(phase);
        const s = -Math.sin(phase);
        const rootX = (c * base.x - s * base.y) / 29;
        const rootY = (s * base.x + c * base.y) / 29;
        const rootZ = -(base.z + rise * index + 17) / 29;
        for (let coordinate = 0; coordinate < vertices.length; coordinate += 3) {
          const x = vertices[coordinate];
          const y = vertices[coordinate + 1];
          const z = vertices[coordinate + 2];
          const nx = normals[coordinate];
          const ny = normals[coordinate + 1];
          points.push(
            (c * x - s * y) / 29, (s * x + c * y) / 29,
            -(z + rise * index + 17) / 29,
            c * nx - s * ny, s * nx + c * ny, -normals[coordinate + 2],
            band, phase, rootX, rootY, rootZ,
          );
        }
        triangles.forEach(vertex => elements.push(offset + vertex));
      }
    });

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    [['position', 3, 0], ['normal', 3, 12], ['leaf', 2, 24], ['pivot', 3, 32]].forEach(([name, count, offset]) => {
      const location = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, count, gl.FLOAT, false, 44, offset);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(elements), gl.STATIC_DRAW);

    const uniforms = Object.fromEntries(
      ['sceneSize', 'sceneCenter', 'pointer', 'time'].map(name => [name, gl.getUniformLocation(program, name)]),
    );
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.DEPTH_TEST);

    return (time, pointerX, pointerY) => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.6, 1850 / width);
      const pixelWidth = Math.max(1, Math.round(width * pixelRatio));
      const pixelHeight = Math.max(1, Math.round(height * pixelRatio));
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
        gl.viewport(0, 0, pixelWidth, pixelHeight);
      }
      const compact = width <= 700;
      const radius = Math.min(height * .46, width * (compact ? .63 : .32));
      gl.uniform2f(uniforms.sceneSize, 2 * radius / width, 2 * radius / height);
      gl.uniform2f(uniforms.sceneCenter, compact ? .28 : .41, compact ? .04 : .06);
      gl.uniform2f(uniforms.pointer, pointerX, pointerY);
      gl.uniform1f(uniforms.time, time);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, elements.length, gl.UNSIGNED_SHORT, 0);
    };
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(pointer: fine)');
  let render;
  let frame = 0;
  let lastTime = 0;
  let elapsed = 0;
  let visible = true;
  let paused = false;
  let pointerX = 0;
  let pointerY = 0;
  let targetX = 0;
  let targetY = 0;

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
  }

  function tick(now) {
    if (lastTime) elapsed += Math.min((now - lastTime) / 1000, .05);
    lastTime = now;
    pointerX += (targetX - pointerX) * .045;
    pointerY += (targetY - pointerY) * .045;
    render(elapsed, pointerX, pointerY);
    frame = requestAnimationFrame(tick);
  }

  function update() {
    stop();
    toggle.textContent = paused ? 'Play motion' : 'Pause motion';
    toggle.hidden = !render || reducedMotion.matches;
    hero.classList.toggle('has-motion', Boolean(render) && !reducedMotion.matches);
    if (render && !reducedMotion.matches) {
      render(elapsed, pointerX, pointerY);
      if (visible && !paused && !document.hidden) frame = requestAnimationFrame(tick);
    }
  }

  function initialize() {
    if (!render && !reducedMotion.matches) {
      try {
        render = createRenderer();
      } catch {
        render = null;
      }
    }
    update();
  }

  toggle.addEventListener('click', () => {
    paused = !paused;
    update();
  });
  hero.addEventListener('pointermove', ({ clientX, clientY }) => {
    if (!finePointer.matches) return;
    const bounds = hero.getBoundingClientRect();
    targetX = (2 * (clientX - bounds.left) / bounds.width) - 1;
    targetY = 1 - (2 * (clientY - bounds.top) / bounds.height);
  }, { passive: true });
  hero.addEventListener('pointerleave', () => { targetX = targetY = 0; });
  reducedMotion.addEventListener('change', initialize);
  document.addEventListener('visibilitychange', update);
  window.addEventListener('resize', update);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    render = null;
    update();
  });
  canvas.addEventListener('webglcontextrestored', initialize);

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(hero);
  }
  initialize();
})();
