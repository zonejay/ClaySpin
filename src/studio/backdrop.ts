import {
  AlwaysDepth,
  DepthTexture,
  Light,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  WebGLRenderTarget,
  type Object3D,
  type Camera,
  type Scene,
  type WebGLRenderer,
} from 'three'

const TABLE = 1

/** The worktop and utensils only change with the camera or shelf. Store
 * depth as well as colour so the near lip of the splash pan still hides
 * the wheel, and tall pieces can pass in front of the other objects. */
export class Backdrop {
  private target = new WebGLRenderTarget(1, 1, { depthTexture: new DepthTexture(1, 1) })
  private quad = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      uniforms: { colour: { value: this.target.texture }, depth: { value: this.target.depthTexture } },
      depthFunc: AlwaysDepth,
      vertexShader: `
      varying vec2 st;
      void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }
    `,
      fragmentShader: `
      uniform sampler2D colour, depth;
      varying vec2 st;
      void main(){
        gl_FragColor = texture2D(colour,st);
        gl_FragDepth = texture2D(depth,st).x;
      }
    `,
    }),
  )
  private current = false
  private moving = true

  constructor(
    private scene: Scene,
    parts: Object3D[],
  ) {
    for (const part of parts)
      part.traverse((node) => {
        node.layers.set(TABLE)
        // Custom bench shaders already write display colours. Match them
        // when a standard material renders into the linear offscreen target.
        if (node instanceof Mesh && node.material instanceof MeshStandardMaterial) {
          node.material.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <colorspace_fragment>',
              'gl_FragColor = sRGBTransferOETF(gl_FragColor);',
            )
          }
        }
      })
    for (const node of scene.children) if (node instanceof Light) node.layers.enable(TABLE)
    this.quad.frustumCulled = false
    this.quad.renderOrder = -1000
    scene.add(this.quad)
  }

  invalidate() {
    this.current = false
    this.moving = true
  }

  render(renderer: WebGLRenderer, camera: Camera, cache: boolean) {
    const { width, height } = renderer.domElement
    // Camera drags and auto-framing change the entire image. Avoid an extra
    // pass during motion. Also limit the cache's memory on very large displays.
    if (this.moving || !cache || width * height > 3_200_000) {
      this.moving = false
      this.current = false
      this.quad.visible = false
      camera.layers.enable(TABLE)
      renderer.render(this.scene, camera)
      camera.layers.disable(TABLE)
      return
    }
    if (!this.current || this.target.width < width || this.target.height < height) {
      this.target.setSize(width, height)
      camera.layers.set(TABLE)
      renderer.setRenderTarget(this.target)
      renderer.render(this.scene, camera)
      renderer.setRenderTarget(null)
      camera.layers.set(0)
      this.current = true
    }
    this.quad.visible = true
    renderer.render(this.scene, camera)
  }

  dispose() {
    this.target.dispose()
  }
}
