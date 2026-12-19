import { useEffect, useRef } from 'react';

// Move a small grid of vertices. Each fragment only samples the orchid once.
function createWave(canvas, image, mobile) {
  const gl = canvas.getContext('webgl', {
    alpha: true, depth: false, antialias: false, powerPreference: 'low-power',
  });
  if (!gl) return;
  const program = gl.createProgram();
  function attach(kind, source) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, `
    attribute vec2 uv;
    varying vec2 tex;
    uniform float t;
    void main() {
      tex = uv;
      vec2 d = uv - vec2(.43, .51);
      float r = length(d);
      float angle = atan(d.y, d.x);
      float phase = t - 5.0*r + .75*sin(3.0*angle);
      float rim = smoothstep(.06, .48, r);
      vec2 flow = d * (.065*sin(phase) + .022*cos(phase*2.0));
      flow += vec2(-d.y,d.x) * .048*sin(phase + angle*2.0);
      vec2 p = uv - .5 + rim*flow;
      p.y += .018*sin(t-1.0);
      gl_Position = vec4(p*vec2(1.79,-1.79),0.,1.);
    }`);
  attach(gl.FRAGMENT_SHADER, `
    precision mediump float;
    uniform sampler2D flower;
    varying vec2 tex;
    void main() { gl_FragColor = texture2D(flower, tex); }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  const grid = [];
  const n = mobile ? 20 : 32;
  for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
    const a=x/n, b=y/n, c=(x+1)/n, d=(y+1)/n;
    grid.push(a,b,c,b,a,d, a,d,c,b,c,d);
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(grid), gl.STATIC_DRAW);
  const uv = gl.getAttribLocation(program, 'uv');
  gl.enableVertexAttribArray(uv);
  gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  const time = gl.getUniformLocation(program, 't');
  return {
    draw(t) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(time, t);
      gl.drawArrays(gl.TRIANGLES, 0, grid.length/2);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteTexture(texture);
      gl.useProgram(null);
      gl.deleteProgram(program);
    },
  };
}

export function LivingOrchid({ className }) {
  const root = useRef(null);
  useEffect(() => {
    if (!window.matchMedia || !window.IntersectionObserver) return;
    const box = root.current;
    const image = box.querySelector('img');
    const canvas = box.querySelector('canvas');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const mobile = matchMedia('(pointer: coarse), (max-width: 800px)').matches;
    let wave, timer, visible = false, lost = false, elapsed = 0, last;
    function tick() {
      const now = performance.now();
      elapsed += Math.min(100, now-last);
      last = now;
      wave.draw(elapsed * .00135);
      timer = setTimeout(tick, mobile ? 50 : 34);
    }
    function sync() {
      clearTimeout(timer);
      if (lost || reduced.matches) {
        box.removeAttribute('data-moving');
        wave?.dispose();
        wave = null;
        return;
      }
      if (!visible || document.hidden || !image.naturalWidth) return;
      if (!wave) {
        canvas.width = canvas.height = mobile ? 512 : 896;
        wave = createWave(canvas, image, mobile);
      }
      if (!wave) return;
      last = performance.now();
      tick();
      box.dataset.moving = 'true';
    }
    function onLost(event) { event.preventDefault(); lost = true; sync(); }
    function onRestore() { lost = false; sync(); }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(box);
    image.addEventListener('load', sync);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestore);
    reduced.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
      wave?.dispose();
      image.removeEventListener('load', sync);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestore);
      reduced.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);
  return <span ref={root} className={className} aria-hidden="true">
    <img src="/orchid.png" alt="" fetchPriority="high" />
    <canvas />
  </span>;
}
