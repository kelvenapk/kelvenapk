import { calculateDpr, calculatePointBudget, mix, smooth } from './ambient-math';

type Point = readonly [number, number];
type UniformName = 'size' | 'pointer' | 't' | 'seed' | 'mode' | 'next' | 'blend' | 'dpr' | 'color';

interface GpuRenderer {
  gl: WebGLRenderingContext;
  uniforms: Record<UniformName, WebGLUniformLocation | null>;
  buffer: WebGLBuffer;
  count: number;
}

const TAU = Math.PI * 2;
const PALETTE = [
  [83, 171, 240],
  [177, 119, 246],
  [237, 91, 111],
  [72, 199, 205],
  [111, 137, 247],
  [220, 109, 184],
] as const;
const SCENE_DURATION_SECONDS = 21;
const COLOR_PERIOD_SECONDS = 9;

export class AmbientEngine {
  private canvas: HTMLCanvasElement;
  private readonly signature: SVGElement;
  private readonly signaturePaths: SVGPathElement[];
  private gpu: GpuRenderer | null = null;
  private context: CanvasRenderingContext2D | null = null;
  private readonly groups: Point[][] = Array.from({ length: 24 }, () => []);
  private points: Point[] = [];
  private width = 1;
  private height = 1;
  private dpr = 1;
  private geometryKey = '';
  private elapsed = 0;
  private previous = 0;
  private frameId = 0;
  private lastDraw = 0;
  private quality = 1;
  private slowFrames = 0;
  private fastFrames = 0;
  private lastAdaptation = 0;
  private lastColorUpdate = -1;
  private lastSignatureOpacity = '';
  private enabled = true;
  private visible = true;
  private readonly seed = Math.random() * TAU;
  private readonly scenes: readonly number[];
  private readonly pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(canvas: HTMLCanvasElement, signature: SVGElement) {
    this.canvas = canvas;
    this.signature = signature;
    this.signaturePaths = Array.from(signature.querySelectorAll<SVGPathElement>('path'));
    const variants = Math.random() < 0.5 ? ([1, 3] as const) : ([3, 1] as const);
    this.scenes = [0, 2, variants[0], 0, 4, variants[1], 5];
    try {
      this.gpu = this.createGpuRenderer();
    } catch {
      this.gpu = null;
    }
    if (!this.gpu) this.useCanvasFallback();
  }

  bind(): void {
    let resizeTimer = 0;
    window.addEventListener(
      'resize',
      () => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => this.resize(), 100);
      },
      { passive: true },
    );
    window.addEventListener(
      'pointermove',
      (event) => {
        if (!this.enabled || event.pointerType === 'touch') return;
        this.pointer.targetX = event.clientX / this.width - 0.5;
        this.pointer.targetY = event.clientY / this.height - 0.5;
      },
      { passive: true },
    );
    window.addEventListener('pointerleave', () => {
      this.pointer.targetX = 0;
      this.pointer.targetY = 0;
    });
    this.resize();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) this.start();
    else this.stop();
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible) this.start();
    else this.stop();
  }

  start(): void {
    if (this.frameId || !this.enabled || !this.visible || (!this.gpu && !this.context)) return;
    this.previous = 0;
    this.lastDraw = 0;
    this.slowFrames = 0;
    this.fastFrames = 0;
    this.frameId = window.requestAnimationFrame((now) => this.frame(now));
  }

  stop(): void {
    if (this.frameId) window.cancelAnimationFrame(this.frameId);
    this.frameId = 0;
    this.previous = 0;
  }

  resize(): void {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    const gpu = Boolean(this.gpu);
    const dpr = calculateDpr(width, height, window.devicePixelRatio, gpu, this.quality);
    const key = `${width}:${height}:${dpr}:${gpu}:${this.quality}`;
    if (key === this.geometryKey) return;
    this.geometryKey = key;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
    if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
    const budget = calculatePointBudget(width, gpu, this.quality);
    const step = Math.max(width < 600 ? 5.5 : 7, Math.sqrt((width * height) / budget));
    this.points = [];

    if (this.gpu) {
      const { gl, buffer } = this.gpu;
      const columns = Math.max(0, Math.ceil((width - step / 2) / step));
      const rows = Math.max(0, Math.ceil((height - step / 2) / step));
      const vertices = new Float32Array(columns * rows * 2);
      let index = 0;
      for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
          vertices[index++] = step / 2 + column * step;
          vertices[index++] = step / 2 + row * step;
        }
      }
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      this.gpu.count = vertices.length / 2;
    } else {
      for (let y = step / 2; y < height; y += step) {
        for (let x = step / 2; x < width; x += step) this.points.push([x, y]);
      }
      this.context?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    this.paint(this.elapsed);
  }

  private useCanvasFallback(): void {
    this.geometryKey = '';
    const replacement = this.canvas.cloneNode(false) as HTMLCanvasElement;
    this.canvas.replaceWith(replacement);
    this.canvas = replacement;
    this.context = replacement.getContext('2d', { alpha: true });
  }

  private createGpuRenderer(): GpuRenderer | null {
    const gl = this.canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      premultipliedAlpha: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'default',
    });
    if (!gl) return null;

    const vertex = `
      precision highp float;
      attribute vec2 a_point;
      uniform vec2 u_size,u_pointer;
      uniform float u_t,u_seed,u_mode,u_next,u_blend,u_dpr;
      varying float v_power;
      float ridge(float n,float spread){float q=n/spread;return exp(-q*q);}
      float field(float m,vec2 p,float w){
        if(m<.5)return w;
        if(m>1.5&&m<2.5)return w*.38;
        vec2 c=u_size*vec2(.5+.15*sin(u_t*.10+u_seed),.5+.13*cos(u_t*.08));
        vec2 d=p-c;float r=length(d),a=atan(d.y,d.x),n;
        if(m<1.5)n=sin(r*.023-u_t*.55+sin(a*3.0+u_t*.15)*.8);
        else if(m<3.5)n=sin(r*.017+a*4.0-u_t*.48+sin(r*.008));
        else if(m<4.5)n=sin(r*.020+cos(a*5.0+u_t*.18)*2.4-u_t*.42);
        else n=sin(d.x*.012+d.y*.010+u_t*.32)*.8+cos(d.x*.010-d.y*.014-u_t*.28)*.9;
        return ridge(n,.29)*.86+w*.13;
      }
      void main(){
        vec2 p=a_point+u_pointer;float x=p.x,y=p.y;
        float u=x+98.0*sin(y*.008+u_t*.17+u_seed)+46.0*cos((x+y)*.005-u_t*.13);
        float v=y+78.0*cos(x*.007-u_t*.15)+53.0*sin((x-y)*.005+u_t*.14+u_seed);
        float n=sin(u*.0105+v*.0035+u_t*.28)+.66*sin(v*.013-u*.0038-u_t*.23)+.28*cos(u*.019+v*.008+u_t*.12);
        float w=min(1.0,(ridge(n-.10,.27)*.91+ridge(n+.91,.22)*.56)*(.78+.22*cos(x*.003-y*.004+u_t*.20)));
        float current=field(u_mode,p,w);
        float k=clamp(u_blend>0.0?mix(current,field(u_next,p,w),u_blend):current,0.0,1.0);
        v_power=k;
        gl_Position=vec4(a_point.x/u_size.x*2.0-1.0,1.0-a_point.y/u_size.y*2.0,0.0,1.0);
        gl_PointSize=max(2.0,(1.15+3.3*k)*u_dpr);
      }`;
    const fragment =
      'precision mediump float;uniform vec3 u_color;varying float v_power;void main(){float r=length(gl_PointCoord-.5);float edge=1.0-smoothstep(.24,.5,r);gl_FragColor=vec4(u_color,edge*(.055+.67*v_power));}';
    const compile = (type: number, source: string): WebGLShader | null => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };
    const vertexShader = compile(gl.VERTEX_SHADER, vertex);
    const fragmentShader = compile(gl.FRAGMENT_SHADER, fragment);
    if (!vertexShader || !fragmentShader) {
      if (vertexShader) gl.deleteShader(vertexShader);
      if (fragmentShader) gl.deleteShader(fragmentShader);
      return null;
    }
    const program = gl.createProgram();
    // WebGL can return null when allocation fails, despite the DOM type declaration.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (!program) {
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
      return null;
    }
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    // Keep the fallback available when the graphics driver cannot allocate a buffer.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (!buffer) {
      gl.deleteProgram(program);
      return null;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const position = gl.getAttribLocation(program, 'a_point');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const names: readonly UniformName[] = [
      'size',
      'pointer',
      't',
      'seed',
      'mode',
      'next',
      'blend',
      'dpr',
      'color',
    ];
    const uniforms = Object.fromEntries(
      names.map((name) => [name, gl.getUniformLocation(program, `u_${name}`)]),
    ) as Record<UniformName, WebGLUniformLocation | null>;
    gl.clearColor(0, 0, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    this.canvas.addEventListener('webglcontextlost', (event) => this.handleContextLoss(event), {
      once: true,
    });
    return { gl, uniforms, buffer, count: 0 };
  }

  private handleContextLoss(event: Event): void {
    event.preventDefault();
    this.stop();
    this.gpu = null;
    this.useCanvasFallback();
    this.resize();
    this.start();
  }

  private colorAt(time: number): number[] {
    const slot = Math.floor(time / COLOR_PERIOD_SECONDS);
    const blend = smooth((time % COLOR_PERIOD_SECONDS) / COLOR_PERIOD_SECONDS);
    const from = PALETTE[slot % PALETTE.length] ?? PALETTE[0];
    const to = PALETTE[(slot + 1) % PALETTE.length] ?? PALETTE[1];
    const color = from.map((value, index) => mix(value, to[index] ?? value, blend));
    if (time - this.lastColorUpdate > 0.12 || time < this.lastColorUpdate) {
      this.lastColorUpdate = time;
      document.documentElement.style.setProperty('--tone', color.map(Math.round).join(','));
      document.documentElement.style.setProperty(
        '--accent',
        `rgb(${color.map((value) => Math.round(mix(value, 255, 0.36))).join(',')})`,
      );
    }
    return color;
  }

  private contour(x: number, y: number, time: number): number {
    const u =
      x + 98 * Math.sin(y * 0.008 + time * 0.17 + this.seed) + 46 * Math.cos((x + y) * 0.005 - time * 0.13);
    const v =
      y + 78 * Math.cos(x * 0.007 - time * 0.15) + 53 * Math.sin((x - y) * 0.005 + time * 0.14 + this.seed);
    return (
      Math.sin(u * 0.0105 + v * 0.0035 + time * 0.28) +
      0.66 * Math.sin(v * 0.013 - u * 0.0038 - time * 0.23) +
      0.28 * Math.cos(u * 0.019 + v * 0.008 + time * 0.12)
    );
  }

  private intensity(mode: number, x: number, y: number, time: number, wave: number): number {
    if (mode === 0) return wave;
    if (mode === 2) return wave * 0.38;
    const dx = x - this.width * (0.5 + 0.15 * Math.sin(time * 0.1 + this.seed));
    const dy = y - this.height * (0.5 + 0.13 * Math.cos(time * 0.08));
    const radius = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    let noise: number;
    if (mode === 1) noise = Math.sin(radius * 0.023 - time * 0.55 + Math.sin(angle * 3 + time * 0.15) * 0.8);
    else if (mode === 3)
      noise = Math.sin(radius * 0.017 + angle * 4 - time * 0.48 + Math.sin(radius * 0.008));
    else if (mode === 4)
      noise = Math.sin(radius * 0.02 + Math.cos(angle * 5 + time * 0.18) * 2.4 - time * 0.42);
    else
      noise =
        Math.sin(dx * 0.012 + dy * 0.01 + time * 0.32) * 0.8 +
        Math.cos(dx * 0.01 - dy * 0.014 - time * 0.28) * 0.9;
    return Math.exp(-Math.pow(noise / 0.29, 2)) * 0.86 + wave * 0.13;
  }

  private paint(time: number): void {
    if (!this.gpu && !this.context) return;
    const color = this.colorAt(time);
    const slot = Math.floor(time / SCENE_DURATION_SECONDS);
    const mode = this.scenes[slot % this.scenes.length] ?? 0;
    const next = this.scenes[(slot + 1) % this.scenes.length] ?? 0;
    const local = time % SCENE_DURATION_SECONDS;
    const blend = smooth((local - (SCENE_DURATION_SECONDS - 7)) / 7);
    this.paintSignature(mode, local, blend);
    const offsetX = this.pointer.x * 30;
    const offsetY = this.pointer.y * 25;

    if (this.gpu) {
      const { gl, uniforms, count } = this.gpu;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uniforms.size, this.width, this.height);
      gl.uniform2f(uniforms.pointer, offsetX, offsetY);
      gl.uniform1f(uniforms.t, time);
      gl.uniform1f(uniforms.seed, this.seed);
      gl.uniform1f(uniforms.mode, mode);
      gl.uniform1f(uniforms.next, next);
      gl.uniform1f(uniforms.blend, blend);
      gl.uniform1f(uniforms.dpr, this.dpr);
      gl.uniform3f(uniforms.color, (color[0] ?? 0) / 255, (color[1] ?? 0) / 255, (color[2] ?? 0) / 255);
      gl.drawArrays(gl.POINTS, 0, count);
      return;
    }

    const context = this.context;
    if (!context) return;
    context.clearRect(0, 0, this.width, this.height);
    for (const group of this.groups) group.length = 0;
    for (const point of this.points) {
      const x = point[0] + offsetX;
      const y = point[1] + offsetY;
      const contour = this.contour(x, y, time);
      const wave = Math.min(
        1,
        (Math.exp(-Math.pow((contour - 0.1) / 0.27, 2)) * 0.91 +
          Math.exp(-Math.pow((contour + 0.91) / 0.22, 2)) * 0.56) *
          (0.78 + 0.22 * Math.cos(x * 0.003 - y * 0.004 + time * 0.2)),
      );
      const current = this.intensity(mode, x, y, time, wave);
      const future = blend > 0 ? this.intensity(next, x, y, time, wave) : current;
      const group = this.groups[Math.min(23, Math.floor(Math.min(1, mix(current, future, blend)) * 24))];
      group?.push(point);
    }
    const tone = color.map(Math.round).join(',');
    this.groups.forEach((group, index) => {
      if (group.length === 0) return;
      const strength = index / 23;
      const radius = 0.48 + 1.6 * strength;
      context.fillStyle = `rgba(${tone},${0.045 + 0.65 * strength})`;
      context.beginPath();
      for (const [x, y] of group) {
        context.moveTo(x + radius, y);
        context.arc(x, y, radius, 0, TAU);
      }
      context.fill();
    });
  }

  private paintSignature(mode: number, local: number, blend: number): void {
    const opacity = mode === 2 ? smooth(local / 2.8) * (1 - blend) : 0;
    const nextOpacity = String(Math.round(opacity * 460) / 1_000);
    if (nextOpacity !== this.lastSignatureOpacity) {
      this.signature.style.opacity = nextOpacity;
      this.lastSignatureOpacity = nextOpacity;
    }
    const [main, swash, tip] = this.signaturePaths;
    if (!main || !swash || !tip) return;
    if (mode === 2) {
      const offsets = [
        1 - smooth(local / 5.2),
        1 - smooth((local - 4.1) / 1.8),
        1 - smooth((local - 5.3) / 1.1),
      ];
      [main, swash, tip].forEach((path, index) => {
        const offset = String(Math.round((offsets[index] ?? 1) * 1_000) / 1_000);
        if (path.style.strokeDashoffset !== offset) path.style.strokeDashoffset = offset;
      });
    } else if (main.style.strokeDashoffset !== '1') {
      for (const path of this.signaturePaths) path.style.strokeDashoffset = '1';
    }
  }

  private frame(now: number): void {
    this.frameId = 0;
    if (!this.enabled || !this.visible || (!this.gpu && !this.context)) return;
    if (!this.previous) this.previous = now;
    const delta = Math.min((now - this.previous) / 1_000, 0.1);
    this.elapsed += delta;
    this.previous = now;
    this.pointer.x += (this.pointer.targetX - this.pointer.x) * (1 - Math.exp(-delta * 5));
    this.pointer.y += (this.pointer.targetY - this.pointer.y) * (1 - Math.exp(-delta * 5));
    const interval = 1_000 / (this.reducedMotion.matches || (!this.gpu && this.quality < 0.65) ? 30 : 60);
    const sinceDraw = now - this.lastDraw;
    if (!this.lastDraw || sinceDraw >= interval - 0.8) {
      this.lastDraw =
        !this.lastDraw || sinceDraw > interval * 2 ? now : now - Math.max(0, sinceDraw - interval);
      const began = performance.now();
      this.paint(this.elapsed);
      this.adaptQuality(now, delta, performance.now() - began, interval);
    }
    this.frameId = window.requestAnimationFrame((time) => this.frame(time));
  }

  private adaptQuality(now: number, delta: number, cost: number, interval: number): void {
    const slow = cost > Math.min(14, interval * 0.65) || delta > Math.max(0.025, (interval / 1_000) * 1.35);
    this.slowFrames = slow ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 1);
    this.fastFrames =
      !slow && delta > 0 && delta < Math.max(0.02, (interval / 1_000) * 1.15) && cost < 6
        ? this.fastFrames + 1
        : 0;
    let nextQuality = this.quality;
    if (now - this.lastAdaptation > 3_500 && this.slowFrames > 24 && this.quality > 0.46)
      nextQuality = Math.max(0.46, this.quality * 0.8);
    else if (now - this.lastAdaptation > 14_000 && this.fastFrames > 240 && this.quality < 1)
      nextQuality = Math.min(1, this.quality * 1.15);
    if (nextQuality === this.quality) return;
    this.quality = nextQuality;
    this.slowFrames = 0;
    this.fastFrames = 0;
    this.lastAdaptation = now;
    document.body.classList.toggle('motion-lite', this.quality < 0.85);
    this.resize();
  }
}
