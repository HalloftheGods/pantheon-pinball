import { BLOOM_DOWN_FS, BLOOM_UP_FS, FINAL_FS, LIGHT_FS, QUAD_VS, SCENE_FS } from './shaders';
import type { Glow, Surface } from './surface';

export interface Light {
  x: number;
  y: number;
  z: number;
  radius: number;
  color: number;
  power: number;
  shadow: boolean;
}

export interface Camera {
  shakeX: number;
  shakeY: number;
  zoom: number;
  focusX: number;
  focusY: number;
  aberration: number;
  flash: [number, number, number];
}

interface Target {
  texture: WebGLTexture;
  frame: WebGLFramebuffer;
  w: number;
  h: number;
}

const BLOOM_LEVELS = 5;

class Program {
  readonly handle: WebGLProgram;
  private readonly places = new Map<string, WebGLUniformLocation | null>();

  constructor(
    private readonly gl: WebGL2RenderingContext,
    fragment: string,
  ) {
    this.handle = gl.createProgram()!;
    this.attach(gl.VERTEX_SHADER, QUAD_VS);
    this.attach(gl.FRAGMENT_SHADER, fragment);
    gl.linkProgram(this.handle);
    if (!gl.getProgramParameter(this.handle, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.handle) ?? 'link failed');
  }

  private attach(type: number, source: string): void {
    const shader = this.gl.createShader(type)!;
    this.gl.shaderSource(shader, source);
    this.gl.compileShader(shader);
    if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) throw new Error(this.gl.getShaderInfoLog(shader) ?? 'compile failed');
    this.gl.attachShader(this.handle, shader);
  }

  at(name: string): WebGLUniformLocation | null {
    if (!this.places.has(name)) this.places.set(name, this.gl.getUniformLocation(this.handle, name));
    return this.places.get(name)!;
  }
}

/** The GPU side: uploads the software surfaces, lights them, blooms and scales to the screen. */
export class Pipeline {
  private readonly gl: WebGL2RenderingContext;
  private readonly programs: Record<'scene' | 'light' | 'down' | 'up' | 'final', Program>;
  private readonly inputs: Record<'staticColor' | 'staticData' | 'dynColor' | 'dynData' | 'glow', WebGLTexture>;
  private readonly isFloat: boolean;
  private scene: Target | null = null;
  private blooms: Target[] = [];
  private viewW = 0;
  private viewH = 0;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.isFloat = Boolean(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'));
    this.programs = {
      scene: new Program(gl, SCENE_FS),
      light: new Program(gl, LIGHT_FS),
      down: new Program(gl, BLOOM_DOWN_FS),
      up: new Program(gl, BLOOM_UP_FS),
      final: new Program(gl, FINAL_FS),
    };
    const texture = (): WebGLTexture => gl.createTexture()!;
    this.inputs = { staticColor: texture(), staticData: texture(), dynColor: texture(), dynData: texture(), glow: texture() };
    gl.bindVertexArray(gl.createVertexArray());
  }

  resize(viewW: number, viewH: number): void {
    const { gl } = this;
    this.viewW = viewW;
    this.viewH = viewH;
    [this.scene, ...this.blooms].forEach((t) => {
      if (!t) return;
      gl.deleteTexture(t.texture);
      gl.deleteFramebuffer(t.frame);
    });
    this.scene = this.makeTarget(viewW, viewH);
    this.blooms = Array.from({ length: BLOOM_LEVELS }, (_, i) => this.makeTarget(Math.max(1, viewW >> (i + 1)), Math.max(1, viewH >> (i + 1))));
    (['dynColor', 'dynData', 'glow'] as const).forEach((name) => this.upload(this.inputs[name], null));
  }

  private makeTarget(w: number, h: number): Target {
    const { gl } = this;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    const inner = this.isFloat ? gl.RGBA16F : gl.RGBA8;
    gl.texStorage2D(gl.TEXTURE_2D, 1, inner, w, h);
    this.filter(gl.LINEAR);
    const frame = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, frame, w, h };
  }

  private filter(mode: number): void {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mode);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mode);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private upload(texture: WebGLTexture, pixels: Uint8Array | null): void {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.viewW, this.viewH, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    this.filter(gl.NEAREST);
  }

  private refresh(texture: WebGLTexture, pixels: Uint8Array): void {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.viewW, this.viewH, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  }

  setStatic(surface: Surface): void {
    this.upload(this.inputs.staticColor, surface.color);
    this.upload(this.inputs.staticData, surface.data);
  }

  private bind(program: Program, textures: Record<string, WebGLTexture>): void {
    const { gl } = this;
    gl.useProgram(program.handle);
    Object.entries(textures).forEach(([name, texture], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(program.at(name), unit);
    });
    gl.activeTexture(gl.TEXTURE0);
  }

  private draw(target: Target | null, w: number, h: number): void {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.frame ?? null);
    gl.viewport(0, 0, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  render(dyn: Surface, glow: Glow, lights: Light[], scale: number, camera: Camera, bloomPower: number): void {
    this.gl.activeTexture(this.gl.TEXTURE0);
    this.refresh(this.inputs.dynColor, dyn.color);
    this.refresh(this.inputs.dynData, dyn.data);
    this.refresh(this.inputs.glow, new Uint8Array(glow.rgb.buffer));
    this.lightScene(lights);
    this.bloom();
    this.present(scale, camera, bloomPower);
  }

  /** A base pass, then every lamp in its own clipped square: cost follows lit area, not lamp count. */
  private lightScene(lights: Light[]): void {
    const { gl, inputs } = this;
    const { scene, light } = this.programs;
    const surfaces = { uStaticColor: inputs.staticColor, uStaticData: inputs.staticData, uDynColor: inputs.dynColor, uDynData: inputs.dynData };
    this.bind(scene, { ...surfaces, uGlow: inputs.glow });
    gl.uniform3f(scene.at('uAmbient'), 0.4, 0.38, 0.52);
    this.draw(this.scene, this.viewW, this.viewH);
    this.bind(light, surfaces);
    gl.enable(gl.BLEND);
    gl.enable(gl.SCISSOR_TEST);
    gl.blendFunc(gl.ONE, gl.ONE);
    lights.forEach((l) => {
      const channel = (shift: number): number => (((l.color >> shift) & 255) / 255) ** 2 * l.power;
      const left = Math.max(0, Math.floor(l.x - l.radius));
      const top = Math.max(0, Math.floor(l.y - l.radius));
      const width = Math.min(this.viewW, Math.ceil(l.x + l.radius)) - left;
      const height = Math.min(this.viewH, Math.ceil(l.y + l.radius)) - top;
      if (width <= 0 || height <= 0) return;
      gl.scissor(left, top, width, height);
      gl.uniform4f(light.at('uPos'), l.x, l.y, l.z, l.radius);
      gl.uniform4f(light.at('uTint'), channel(16), channel(8), channel(0), l.shadow ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
  }

  private bloom(): void {
    const { gl, blooms } = this;
    const { down, up } = this.programs;
    let source = this.scene!;
    blooms.forEach((target, i) => {
      this.bind(down, { uSource: source.texture });
      gl.uniform2f(down.at('uTexel'), 1 / source.w, 1 / source.h);
      gl.uniform1f(down.at('uThreshold'), i === 0 ? 0.55 : 0);
      this.draw(target, target.w, target.h);
      source = target;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = blooms.length - 1; i > 0; i--) {
      const from = blooms[i]!;
      const into = blooms[i - 1]!;
      this.bind(up, { uSource: from.texture });
      gl.uniform2f(up.at('uTexel'), 1 / from.w, 1 / from.h);
      this.draw(into, into.w, into.h);
    }
    gl.disable(gl.BLEND);
  }

  private present(scale: number, c: Camera, bloomPower: number): void {
    const { gl } = this;
    const { final } = this.programs;
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    this.bind(final, { uScene: this.scene!.texture, uBloom: this.blooms[0]!.texture });
    gl.uniform2f(final.at('uScreen'), w, h);
    gl.uniform2f(final.at('uView'), this.viewW, this.viewH);
    gl.uniform2f(final.at('uShake'), c.shakeX, c.shakeY);
    gl.uniform2f(final.at('uFocus'), c.focusX, c.focusY);
    gl.uniform1f(final.at('uScale'), scale);
    gl.uniform1f(final.at('uZoom'), c.zoom);
    gl.uniform1f(final.at('uAberration'), c.aberration);
    gl.uniform1f(final.at('uBloomPower'), bloomPower);
    gl.uniform3f(final.at('uFlash'), ...c.flash);
    this.draw(null, w, h);
  }
}
