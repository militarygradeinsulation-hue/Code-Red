import * as React from "react"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import {
  Box,
  ChevronDown,
  ChevronUp,
  Gamepad2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react"
import type { AgentSignal } from "./CodeRedWorkspace"

interface ThreeArenaStudioProps {
  onAgentSignal: (signal: AgentSignal) => void
  onLog: (entry: string) => void
}

type ArenaTab = "scene3d" | "game"
type SceneModelKey = "sentinel" | "citadel" | "interceptor"
type GamePhase = "title" | "playing" | "paused" | "victory" | "gameover"

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension("WEBGL_debug_renderer_info")
    if (!ext) return false
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || "")
    return /swiftshader|llvmpipe|software|mesa/i.test(rendererStr)
  } catch {
    return false
  }
}

function buildCompositeGroup(kind: SceneModelKey, lowDetail: boolean): THREE.Group {
  const seg = lowDetail ? 16 : 32
  const group = new THREE.Group()

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x16161d,
    metalness: 0.72,
    roughness: 0.28,
  })
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x3b3d4a,
    metalness: 0.85,
    roughness: 0.22,
  })
  const crimsonEmissiveMat = new THREE.MeshStandardMaterial({
    color: 0xff1f2d,
    emissive: 0xff1f2d,
    emissiveIntensity: 1.4,
    metalness: 0.3,
    roughness: 0.2,
  })
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x991b22,
    metalness: 0.1,
    roughness: 0.1,
    transmission: 0.45,
    transparent: true,
    opacity: 0.85,
  })

  if (kind === "sentinel") {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.85, 0.35, seg), obsidianMat)
    plinth.position.y = -1.25
    plinth.name = "Telemetry Pedestal"
    group.add(plinth)

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.55, 1.8, seg), titaniumMat)
    spire.position.y = -0.2
    spire.name = "Stabilizer Pylon"
    group.add(spire)

    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.68, 1), crimsonEmissiveMat)
    core.position.y = 0.85
    core.name = "Crimson Quantum Core"
    group.add(core)

    const shell = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), glassMat)
    shell.position.y = 0.85
    shell.name = "Refractive Containment Shell"
    group.add(shell)

    const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.055, 12, seg * 2), titaniumMat)
    ringA.position.y = 0.85
    ringA.rotation.x = Math.PI / 3
    ringA.name = "Primary Gimbal Gyro"
    group.add(ringA)

    const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.04, 12, seg * 2), crimsonEmissiveMat)
    ringB.position.y = 0.85
    ringB.rotation.y = Math.PI / 4
    ringB.name = "Telemetry Orbit Ring"
    group.add(ringB)
  } else if (kind === "citadel") {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 2.6), obsidianMat)
    base.position.y = -1.2
    base.name = "Vault Foundation Slab"
    group.add(base)

    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + Math.PI / 4
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.9, 0.36), titaniumMat)
      pylon.position.set(Math.cos(angle) * 0.95, -0.15, Math.sin(angle) * 0.95)
      pylon.name = `Perimeter Bastion ${i + 1}`
      group.add(pylon)
    }

    const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.5, seg), glassMat)
    chamber.position.y = -0.2
    chamber.name = "Encrypted Vault Cylinder"
    group.add(chamber)

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.34, seg, seg), crimsonEmissiveMat)
    beacon.position.y = 0.82
    beacon.name = "Zero-Trust Sentinel Beacon"
    group.add(beacon)

    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.05, 10, seg * 2), titaniumMat)
    crown.position.y = 0.82
    crown.rotation.x = Math.PI / 2
    crown.name = "Firewall Halo Array"
    group.add(crown)
  } else {
    const fuselage = new THREE.Mesh(new THREE.ConeGeometry(0.48, 2.5, seg), obsidianMat)
    fuselage.rotation.x = Math.PI / 2
    fuselage.name = "Interceptor Nosecone"
    group.add(fuselage)

    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.32, seg, seg), glassMat)
    cockpit.scale.set(0.85, 0.65, 1.5)
    cockpit.position.set(0, 0.24, -0.1)
    cockpit.name = "Armored Canopy"
    group.add(cockpit)

    const wingLeft = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.07, 0.75), titaniumMat)
    wingLeft.position.set(0, 0, 0.28)
    wingLeft.name = "Swept Delta Wing"
    group.add(wingLeft)

    const thrusterL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.6, seg), crimsonEmissiveMat)
    thrusterL.rotation.x = Math.PI / 2
    thrusterL.position.set(-0.52, -0.05, 1.15)
    thrusterL.name = "Port Ion Thruster"
    group.add(thrusterL)

    const thrusterR = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.6, seg), crimsonEmissiveMat)
    thrusterR.rotation.x = Math.PI / 2
    thrusterR.position.set(0.52, -0.05, 1.15)
    thrusterR.name = "Starboard Ion Thruster"
    group.add(thrusterR)
  }

  return group
}

export function ThreeArenaStudio({ onAgentSignal, onLog }: ThreeArenaStudioProps) {
  const [arenaTab, setArenaTab] = React.useState<ArenaTab>("scene3d")
  const [fullscreen, setFullscreen] = React.useState(false)
  const [dockCollapsed, setDockCollapsed] = React.useState(false)

  // Three.js Scene Studio state
  const [modelKey, setModelKey] = React.useState<SceneModelKey>("sentinel")
  const [autoSpin, setAutoSpin] = React.useState(true)
  const [wireframe, setWireframe] = React.useState(false)
  const [selectedPart, setSelectedPart] = React.useState<string>("Click any 3D part to inspect")
  const [webglError, setWebglError] = React.useState<string | null>(null)

  const mountRef = React.useRef<HTMLDivElement | null>(null)
  const autoSpinRef = React.useRef(autoSpin)
  autoSpinRef.current = autoSpin
  const wireframeRef = React.useRef(wireframe)
  wireframeRef.current = wireframe

  // Playable Game state
  const [gamePhase, setGamePhase] = React.useState<GamePhase>("title")
  const [muted, setMuted] = React.useState(false)
  const [hudScore, setHudScore] = React.useState(0)
  const [hudWave, setHudWave] = React.useState(1)
  const [hudHp, setHudHp] = React.useState(100)
  const [hudCombo, setHudCombo] = React.useState(1)
  const [highScore, setHighScore] = React.useState<number>(() => {
    try {
      return Number(localStorage.getItem("codered_arena_highscore") || "0")
    } catch {
      return 0
    }
  })

  const gameCanvasRef = React.useRef<HTMLCanvasElement | null>(null)
  const mutedRef = React.useRef(muted)
  mutedRef.current = muted
  const gamePhaseRef = React.useRef<GamePhase>(gamePhase)
  gamePhaseRef.current = gamePhase
  const audioCtxRef = React.useRef<AudioContext | null>(null)

  const playSfx = React.useCallback((freq: number, duration = 0.08, type: OscillatorType = "triangle") => {
    if (mutedRef.current) return
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContext()
      }
      const ctx = audioCtxRef.current
      if (ctx.state === "suspended") void ctx.resume()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, ctx.currentTime)
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.45), ctx.currentTime + duration)
      gain.gain.setValueAtTime(0.11, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime + duration)
    } catch {
      // Ignore WebAudio autoplay restrictions
    }
  }, [])

  // Three.js WebGL Setup
  React.useEffect(() => {
    if (arenaTab !== "scene3d") return
    const container = mountRef.current
    if (!container) return

    setWebglError(null)
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" })
    } catch {
      setWebglError("WebGL context unavailable in this browser.")
      return
    }

    const gl = renderer.getContext()
    const isSoftwareGl = detectSoftwareGl(gl)
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2))
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 420)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.shadowMap.enabled = !isSoftwareGl

    container.innerHTML = ""
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x050507)
    scene.fog = new THREE.FogExp2(0x050507, 0.085)

    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTex

    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || 640) / (container.clientHeight || 420),
      0.1,
      100,
    )
    camera.position.set(3.8, 2.2, 4.6)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.06
    controls.minDistance = 2.2
    controls.maxDistance = 11

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.6)
    keyLight.position.set(5, 8, 5)
    scene.add(keyLight)

    const crimsonLight = new THREE.PointLight(0xff1f2d, 4.5, 14)
    crimsonLight.position.set(-2.8, 1.8, 2.2)
    scene.add(crimsonLight)

    const grid = new THREE.GridHelper(12, 24, 0xff1f2d, 0x1c1c24)
    grid.position.y = -1.45
    scene.add(grid)

    const modelGroup = buildCompositeGroup(modelKey, isSoftwareGl)
    scene.add(modelGroup)

    const raycaster = new THREE.Raycaster()
    const mouse = new THREE.Vector2()
    let highlighted: THREE.Mesh | null = null
    let prevEmissiveHex = 0

    const onPointerDown = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect()
      mouse.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1
      mouse.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(mouse, camera)
      const hits = raycaster.intersectObjects(modelGroup.children, true)
      if (highlighted) {
        const m = highlighted.material as THREE.MeshStandardMaterial
        if (m.emissive) m.emissive.setHex(prevEmissiveHex)
        highlighted = null
      }
      if (hits.length > 0 && hits[0].object instanceof THREE.Mesh) {
        const mesh = hits[0].object
        const mat = mesh.material as THREE.MeshStandardMaterial
        if (mat.emissive) {
          prevEmissiveHex = mat.emissive.getHex()
          mat.emissive.setHex(0xff5566)
          highlighted = mesh
        }
        setSelectedPart(mesh.name || "Composite Mesh Node")
      }
    }
    renderer.domElement.addEventListener("pointerdown", onPointerDown)

    const onResize = () => {
      if (!container) return
      const w = container.clientWidth || 640
      const h = container.clientHeight || 420
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener("resize", onResize)

    const clock = new THREE.Clock()
    let rafId = 0
    const animate = () => {
      const dt = clock.getDelta()
      if (autoSpinRef.current) {
        modelGroup.rotation.y += dt * 0.45
      }
      modelGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const mat = obj.material as THREE.MeshStandardMaterial
          if ("wireframe" in mat) mat.wireframe = wireframeRef.current
        }
      })
      controls.update()
      renderer.render(scene, camera)
      rafId = requestAnimationFrame(animate)
    }
    rafId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener("resize", onResize)
      renderer.domElement.removeEventListener("pointerdown", onPointerDown)
      controls.dispose()
      envTex.dispose()
      pmrem.dispose()
      renderer.dispose()
    }
  }, [arenaTab, modelKey, fullscreen])

  // Playable 2D/Canvas Defense Arena Game Loop
  React.useEffect(() => {
    if (arenaTab !== "game") return
    const canvas = gameCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    let width = canvas.clientWidth || 840
    let height = canvas.clientHeight || 440
    canvas.width = width
    canvas.height = height

    const player = { x: width / 2, y: height / 2, angle: 0 }
    const keys: Record<string, boolean> = {}
    let aimX = width / 2 + 80
    let aimY = height / 2

    interface Bullet {
      x: number
      y: number
      vx: number
      vy: number
      life: number
    }
    interface Enemy {
      x: number
      y: number
      vx: number
      vy: number
      r: number
      hp: number
      color: string
    }
    interface Particle {
      x: number
      y: number
      vx: number
      vy: number
      life: number
      color: string
    }

    let bullets: Bullet[] = []
    let enemies: Enemy[] = []
    let particles: Particle[] = []
    let score = 0
    let wave = 1
    let hp = 100
    let combo = 1
    let hitstopMs = 0
    let spawnTimer = 0
    let spawnedInWave = 0
    let fireCooldown = 0
    const waveQuota = (w: number) => 8 + w * 5

    const spawnEnemy = () => {
      const side = Math.floor(Math.random() * 4)
      let x = 0
      let y = 0
      if (side === 0) {
        x = Math.random() * width
        y = -20
      } else if (side === 1) {
        x = width + 20
        y = Math.random() * height
      } else if (side === 2) {
        x = Math.random() * width
        y = height + 20
      } else {
        x = -20
        y = Math.random() * height
      }
      const dx = player.x - x
      const dy = player.y - y
      const dist = Math.hypot(dx, dy) || 1
      const speed = 68 + wave * 18 + Math.random() * 28
      const heavy = wave >= 2 && Math.random() < 0.25
      enemies.push({
        x,
        y,
        vx: (dx / dist) * speed,
        vy: (dy / dist) * speed,
        r: heavy ? 17 : 12,
        hp: heavy ? 2 : 1,
        color: heavy ? "#fbbf24" : "#ff1f2d",
      })
    }

    const fireBolt = () => {
      if (gamePhaseRef.current !== "playing" || fireCooldown > 0) return
      const ang = Math.atan2(aimY - player.y, aimX - player.x)
      player.angle = ang
      bullets.push({
        x: player.x + Math.cos(ang) * 20,
        y: player.y + Math.sin(ang) * 20,
        vx: Math.cos(ang) * 520,
        vy: Math.sin(ang) * 520,
        life: 1.4,
      })
      fireCooldown = 0.14
      playSfx(540, 0.07, "triangle")
    }

    const triggerEmp = () => {
      if (gamePhaseRef.current !== "playing") return
      playSfx(210, 0.18, "sawtooth")
      for (const e of enemies) {
        const d = Math.hypot(e.x - player.x, e.y - player.y)
        if (d < 170) {
          e.hp -= 2
        }
      }
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2
        particles.push({
          x: player.x + Math.cos(a) * 40,
          y: player.y + Math.sin(a) * 40,
          vx: Math.cos(a) * 240,
          vy: Math.sin(a) * 240,
          life: 0.45,
          color: "#38bdf8",
        })
      }
    }

    const onKeyDown = (ev: KeyboardEvent) => {
      keys[ev.code] = true
      if (
        gamePhaseRef.current === "playing" &&
        (ev.code === "ArrowUp" || ev.code === "ArrowDown" || ev.code === "ArrowLeft" || ev.code === "ArrowRight")
      ) {
        ev.preventDefault()
      }
      if (ev.code === "Space") {
        ev.preventDefault()
        fireBolt()
      } else if (ev.code === "KeyE") {
        triggerEmp()
      } else if (ev.code === "Escape" || ev.code === "KeyP") {
        if (gamePhaseRef.current === "playing") setGamePhase("paused")
        else if (gamePhaseRef.current === "paused") setGamePhase("playing")
      }
    }
    const onKeyUp = (ev: KeyboardEvent) => {
      keys[ev.code] = false
    }
    const onPointerMove = (ev: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      aimX = ev.clientX - rect.left
      aimY = ev.clientY - rect.top
      player.angle = Math.atan2(aimY - player.y, aimX - player.x)
    }
    const onPointerDown = (ev: PointerEvent) => {
      onPointerMove(ev)
      fireBolt()
    }

    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)
    canvas.addEventListener("pointermove", onPointerMove)
    canvas.addEventListener("pointerdown", onPointerDown)

    const onResize = () => {
      width = canvas.clientWidth || 840
      height = canvas.clientHeight || 440
      canvas.width = width
      canvas.height = height
      player.x = Math.min(width - 30, Math.max(30, player.x))
      player.y = Math.min(height - 30, Math.max(30, player.y))
    }
    window.addEventListener("resize", onResize)

    let last = performance.now()
    let rafId = 0

    const resetMatchState = () => {
      bullets = []
      enemies = []
      particles = []
      score = 0
      wave = 1
      hp = 100
      combo = 1
      spawnTimer = 0
      spawnedInWave = 0
      player.x = width / 2
      player.y = height / 2
      setHudScore(0)
      setHudWave(1)
      setHudHp(100)
      setHudCombo(1)
    }

    const customResetHandler = () => resetMatchState()
    canvas.addEventListener("cr-game-reset", customResetHandler)

    const tick = (now: number) => {
      const rawDt = Math.min(0.05, (now - last) / 1000)
      last = now

      if (gamePhaseRef.current === "playing") {
        if (hitstopMs > 0) {
          hitstopMs -= rawDt * 1000
        } else {
          fireCooldown = Math.max(0, fireCooldown - rawDt)
          const moveSpeed = 230 * rawDt
          if (keys["KeyW"] || keys["ArrowUp"]) player.y -= moveSpeed
          if (keys["KeyS"] || keys["ArrowDown"]) player.y += moveSpeed
          if (keys["KeyA"] || keys["ArrowLeft"]) player.x -= moveSpeed
          if (keys["KeyD"] || keys["ArrowRight"]) player.x += moveSpeed
          player.x = Math.min(width - 28, Math.max(28, player.x))
          player.y = Math.min(height - 28, Math.max(28, player.y))

          spawnTimer -= rawDt
          if (spawnTimer <= 0 && spawnedInWave < waveQuota(wave)) {
            spawnEnemy()
            spawnedInWave++
            spawnTimer = Math.max(0.35, 1.05 - wave * 0.18)
          }

          for (const b of bullets) {
            b.x += b.vx * rawDt
            b.y += b.vy * rawDt
            b.life -= rawDt
          }
          bullets = bullets.filter(
            (b) => b.life > 0 && b.x > -20 && b.x < width + 20 && b.y > -20 && b.y < height + 20,
          )

          for (const e of enemies) {
            const dx = player.x - e.x
            const dy = player.y - e.y
            const d = Math.hypot(dx, dy) || 1
            const spd = Math.hypot(e.vx, e.vy)
            e.vx = (dx / d) * spd
            e.vy = (dy / d) * spd
            e.x += e.vx * rawDt
            e.y += e.vy * rawDt

            if (d < e.r + 16) {
              e.hp = 0
              hp = Math.max(0, hp - 20)
              combo = 1
              setHudHp(hp)
              setHudCombo(1)
              playSfx(140, 0.2, "sawtooth")
              if (hp <= 0) {
                setGamePhase("gameover")
                onLog(`Breach Protocol ended · Final Score: ${score}`)
              }
            }
          }

          for (const b of bullets) {
            for (const e of enemies) {
              if (e.hp > 0 && Math.hypot(b.x - e.x, b.y - e.y) < e.r + 6) {
                b.life = 0
                e.hp -= 1
                if (e.hp <= 0) {
                  score += 100 * combo
                  combo = Math.min(8, combo + 1)
                  hitstopMs = 24
                  setHudScore(score)
                  setHudCombo(combo)
                  playSfx(720, 0.06, "sine")
                  setHighScore((prev) => {
                    const next = Math.max(prev, score)
                    try {
                      localStorage.setItem("codered_arena_highscore", String(next))
                    } catch {
                      // Ignore storage restrictions
                    }
                    return next
                  })
                  for (let i = 0; i < 8; i++) {
                    const a = Math.random() * Math.PI * 2
                    particles.push({
                      x: e.x,
                      y: e.y,
                      vx: Math.cos(a) * (60 + Math.random() * 140),
                      vy: Math.sin(a) * (60 + Math.random() * 140),
                      life: 0.4,
                      color: e.color,
                    })
                  }
                }
              }
            }
          }

          enemies = enemies.filter((e) => e.hp > 0)

          if (spawnedInWave >= waveQuota(wave) && enemies.length === 0) {
            if (wave >= 3) {
              setGamePhase("victory")
              playSfx(880, 0.22, "triangle")
              onLog(`Victory! Cleared all 3 Breach Waves · Score: ${score}`)
            } else {
              wave += 1
              spawnedInWave = 0
              setHudWave(wave)
              playSfx(660, 0.14, "triangle")
            }
          }

          for (const p of particles) {
            p.x += p.vx * rawDt
            p.y += p.vy * rawDt
            p.life -= rawDt
          }
          particles = particles.filter((p) => p.life > 0)
        }
      }

      // Draw frame
      ctx.fillStyle = "#050507"
      ctx.fillRect(0, 0, width, height)

      // Subtle grid
      ctx.strokeStyle = "rgba(255, 31, 45, 0.09)"
      ctx.lineWidth = 1
      for (let gx = 0; gx < width; gx += 48) {
        ctx.beginPath()
        ctx.moveTo(gx, 0)
        ctx.lineTo(gx, height)
        ctx.stroke()
      }
      for (let gy = 0; gy < height; gy += 48) {
        ctx.beginPath()
        ctx.moveTo(0, gy)
        ctx.lineTo(width, gy)
        ctx.stroke()
      }

      // Aim reticle
      ctx.strokeStyle = "rgba(255, 31, 45, 0.45)"
      ctx.beginPath()
      ctx.arc(aimX, aimY, 10, 0, Math.PI * 2)
      ctx.stroke()

      // Player defender turret
      ctx.save()
      ctx.translate(player.x, player.y)
      ctx.rotate(player.angle)
      ctx.fillStyle = "#181820"
      ctx.strokeStyle = "#ff1f2d"
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.arc(0, 0, 16, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = "#f5f3f0"
      ctx.fillRect(10, -3, 14, 6)
      ctx.restore()

      // Bolts
      ctx.fillStyle = "#ff3b4a"
      for (const b of bullets) {
        ctx.beginPath()
        ctx.arc(b.x, b.y, 4, 0, Math.PI * 2)
        ctx.fill()
      }

      // Enemies
      for (const e of enemies) {
        ctx.fillStyle = e.color
        ctx.beginPath()
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = "#050507"
        ctx.lineWidth = 2
        ctx.stroke()
      }

      // Particles
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life * 2.2)
        ctx.fillStyle = p.color
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4)
      }
      ctx.globalAlpha = 1

      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
      window.removeEventListener("resize", onResize)
      canvas.removeEventListener("pointermove", onPointerMove)
      canvas.removeEventListener("pointerdown", onPointerDown)
      canvas.removeEventListener("cr-game-reset", customResetHandler)
    }
  }, [arenaTab, fullscreen, onLog, playSfx])

  const startOrRestartGame = () => {
    gameCanvasRef.current?.dispatchEvent(new Event("cr-game-reset"))
    setGamePhase("playing")
    onLog("Started Breach Protocol Defense Arena")
    onAgentSignal({ state: "streaming", note: "Arena combat active", ripple: true, durationMs: 1800 })
  }

  return (
    <div
      className={
        fullscreen
          ? "fixed inset-0 z-50 flex flex-col bg-[#050507]"
          : "mt-5 space-y-4"
      }
    >
      {/* Top Arena Mode Bar (Hidden when fullscreen playing to keep viewport clean, compact corner controls remain) */}
      {!fullscreen && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-zinc-800 bg-[#070709] p-3">
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <button
              type="button"
              onClick={() => setArenaTab("scene3d")}
              className={`inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 transition-colors ${
                arenaTab === "scene3d"
                  ? "bg-[#ff1f2d] text-[#050507] font-bold"
                  : "border border-zinc-800 bg-[#0d0c10] text-zinc-300 hover:text-white"
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              <span>3D Command Scene</span>
            </button>
            <button
              type="button"
              onClick={() => setArenaTab("game")}
              className={`inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 transition-colors ${
                arenaTab === "game"
                  ? "bg-[#ff1f2d] text-[#050507] font-bold"
                  : "border border-zinc-800 bg-[#0d0c10] text-zinc-300 hover:text-white"
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              <span>Breach Protocol Game</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFullscreen(true)}
            className="inline-flex items-center gap-1.5 rounded-[3px] border border-zinc-700 bg-[#0d0c10] px-3 py-1.5 font-mono text-xs text-zinc-200 hover:border-[#ff1f2d]"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[#ff1f2d]" />
            <span>Fullscreen Stage</span>
          </button>
        </div>
      )}

      {/* 3D Scene Stage */}
      {arenaTab === "scene3d" && (
        <div
          className={`relative overflow-hidden border border-zinc-800 bg-[#050507] ${
            fullscreen ? "flex-1 w-full h-full" : "rounded-[4px] h-[440px]"
          }`}
        >
          {webglError ? (
            <div className="flex h-full items-center justify-center p-6 font-mono text-xs text-[#ff6b75]">
              {webglError}
            </div>
          ) : (
            <div ref={mountRef} className="h-full w-full" />
          )}

          {/* Top-right compact Exit Fullscreen / Selected Part badge (NO backdrop-filter over WebGL) */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none font-mono text-[11px]">
            <div className="pointer-events-auto rounded-[3px] border border-zinc-800 bg-[#070709] px-3 py-1.5 text-zinc-200">
              Inspected Node: <span className="text-[#ff3b4a] font-semibold">{selectedPart}</span>
            </div>
            {fullscreen && (
              <button
                type="button"
                onClick={() => setFullscreen(false)}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-[3px] border border-zinc-700 bg-[#070709] px-3 py-1.5 text-zinc-100 hover:border-[#ff1f2d]"
              >
                <Minimize2 className="h-3.5 w-3.5 text-[#ff1f2d]" />
                <span>Exit</span>
              </button>
            )}
          </div>

          {/* Collapsible Bottom Control Dock (<= 15% height, solid obsidian surface) */}
          <div className="absolute bottom-3 left-3 right-3 flex flex-col items-center pointer-events-none">
            <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-[4px] border border-zinc-800 bg-[#070709] px-3 py-2 font-mono text-xs">
              <button
                type="button"
                onClick={() => setDockCollapsed((v) => !v)}
                className="p-1 text-zinc-400 hover:text-white"
                title={dockCollapsed ? "Expand controls" : "Collapse controls"}
              >
                {dockCollapsed ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {!dockCollapsed && (
                <>
                  {(["sentinel", "citadel", "interceptor"] as SceneModelKey[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setModelKey(k)}
                      className={`rounded-[2px] px-2.5 py-1 capitalize transition-colors ${
                        modelKey === k
                          ? "bg-[#ff1f2d] text-[#050507] font-bold"
                          : "border border-zinc-800 bg-[#0d0c10] text-zinc-300 hover:text-white"
                      }`}
                    >
                      {k}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setAutoSpin((v) => !v)}
                    className={`rounded-[2px] border px-2.5 py-1 ${
                      autoSpin
                        ? "border-[#ff1f2d] text-white"
                        : "border-zinc-800 text-zinc-400"
                    }`}
                  >
                    Spin: {autoSpin ? "ON" : "OFF"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWireframe((v) => !v)}
                    className={`rounded-[2px] border px-2.5 py-1 ${
                      wireframe
                        ? "border-[#ff1f2d] text-white"
                        : "border-zinc-800 text-zinc-400"
                    }`}
                  >
                    Mesh: {wireframe ? "Wire" : "Solid"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Playable Game Stage */}
      {arenaTab === "game" && (
        <div
          className={`relative overflow-hidden border border-zinc-800 bg-[#050507] ${
            fullscreen ? "flex-1 w-full h-full" : "rounded-[4px] h-[460px]"
          }`}
        >
          <canvas ref={gameCanvasRef} className="block h-full w-full cursor-crosshair" />

          {/* Clean Top HUD Strip */}
          <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none font-mono text-xs">
            <div className="pointer-events-auto flex items-center gap-4 rounded-[3px] border border-zinc-800 bg-[#070709] px-3 py-1.5">
              <span>
                SCORE <strong className="text-white tabular-nums">{hudScore}</strong>
              </span>
              <span>
                WAVE <strong className="text-[#ff3b4a] tabular-nums">{hudWave}/3</strong>
              </span>
              <span>
                COMBO <strong className="text-amber-300 tabular-nums">x{hudCombo}</strong>
              </span>
              <span>
                SHIELD <strong className="text-emerald-400 tabular-nums">{hudHp}%</strong>
              </span>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                aria-label={muted ? "Unmute sound" : "Mute sound"}
                onClick={() => setMuted((v) => !v)}
                className="flex h-11 w-11 items-center justify-center rounded-[3px] border border-zinc-700 bg-[#070709] text-zinc-200 hover:border-[#ff1f2d]"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              {gamePhase === "playing" && (
                <button
                  type="button"
                  aria-label="Pause game"
                  onClick={() => setGamePhase("paused")}
                  className="flex h-11 w-11 items-center justify-center rounded-[3px] border border-zinc-700 bg-[#070709] text-zinc-200 hover:border-[#ff1f2d]"
                >
                  <Pause className="h-4 w-4" />
                </button>
              )}
              {fullscreen && (
                <button
                  type="button"
                  onClick={() => setFullscreen(false)}
                  className="flex h-11 items-center gap-1.5 rounded-[3px] border border-zinc-700 bg-[#070709] px-3 text-zinc-200 hover:border-[#ff1f2d]"
                >
                  <Minimize2 className="h-4 w-4 text-[#ff1f2d]" />
                  <span>Exit</span>
                </button>
              )}
            </div>
          </div>

          {/* State Modals: Title -> Playing -> Pause / Victory / Game Over */}
          {gamePhase !== "playing" && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#050507]/85 p-6">
              <div className="w-full max-w-md rounded-[4px] border border-[#ff1f2d] bg-[#070709] p-6 text-center font-mono space-y-4">
                <h3 className="text-2xl font-bold tracking-wider text-white uppercase">
                  {gamePhase === "title"
                    ? "BREACH PROTOCOL"
                    : gamePhase === "paused"
                      ? "SYSTEM PAUSED"
                      : gamePhase === "victory"
                        ? "PERIMETER SECURED"
                        : "NODE BREACHED"}
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  {gamePhase === "title"
                    ? "Move with WASD or Arrow keys. Aim & click (or press Space) to intercept rogue packets across 3 waves. High Score: " +
                      highScore
                    : gamePhase === "paused"
                      ? "Resume combat or restart the defense grid."
                      : `Final Score: ${hudScore} · High Score: ${highScore}`}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  {gamePhase === "paused" ? (
                    <button
                      type="button"
                      onClick={() => setGamePhase("playing")}
                      className="inline-flex h-11 items-center gap-2 rounded-[3px] bg-[#ff1f2d] px-6 text-xs font-bold text-[#050507] hover:bg-[#ff3b4a]"
                    >
                      <Play className="h-4 w-4" />
                      <span>RESUME</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={startOrRestartGame}
                    className="inline-flex h-11 items-center gap-2 rounded-[3px] bg-[#ff1f2d] px-6 text-xs font-bold text-[#050507] hover:bg-[#ff3b4a]"
                  >
                    {gamePhase === "title" ? (
                      <Play className="h-4 w-4" />
                    ) : (
                      <RotateCcw className="h-4 w-4" />
                    )}
                    <span>{gamePhase === "title" ? "LAUNCH ARENA" : "PLAY AGAIN"}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
