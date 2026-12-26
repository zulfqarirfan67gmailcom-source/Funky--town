import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  CelestialBody,
  Language,
  PlaceResult,
  PlanetLandmark,
  ViewMode,
} from '../types/map';
import { getPlanetTextures } from '../lib/planetTextures';
import { formatCoordsShort } from '../lib/geocoding';

export interface PlanetViewerHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  resetView: () => void;
  focusLatLng: (lat: number, lng: number) => void;
}

interface PlanetViewerProps {
  body: CelestialBody;
  viewMode: ViewMode;
  lang: Language;
  autoSpin: boolean;
  showLabels: boolean;
  showGrid: boolean;
  selectedPlace: PlaceResult | null;
  onSelectLandmark: (landmark: PlanetLandmark) => void;
  onPickPoint: (lat: number, lng: number) => void;
  onUserInteract: () => void;
  onCursorMove: (coords: { lat: number; lng: number } | null) => void;
}

interface ProjectedLabel {
  id: string;
  name: string;
  x: number;
  y: number;
  visible: boolean;
  isSelected: boolean;
}

const PLANET_RADIUS = 1.65;
const _vWorld = new THREE.Vector3();
const _vNormal = new THREE.Vector3();
const _vToCam = new THREE.Vector3();
const _vProj = new THREE.Vector3();
const _vDesiredCam = new THREE.Vector3();

function latLngToSpherePos(latDeg: number, lngDeg: number, radius: number, out: THREE.Vector3): THREE.Vector3 {
  const phi = ((90 - latDeg) * Math.PI) / 180;
  const theta = ((lngDeg + 180) * Math.PI) / 180;
  out.set(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
  return out;
}

function spherePointToLatLng(p: THREE.Vector3): { lat: number; lng: number } {
  const n = p.clone().normalize();
  const lat = 90 - (Math.acos(THREE.MathUtils.clamp(n.y, -1, 1)) * 180) / Math.PI;
  let lng = (Math.atan2(n.z, -n.x) * 180) / Math.PI - 180;
  if (lng < -180) lng += 360;
  if (lng > 180) lng -= 360;
  return { lat, lng };
}

function createPlanetRingGeometry(inner: number, outer: number): THREE.RingGeometry {
  const geo = new THREE.RingGeometry(inner, outer, 128, 1);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const radius = v.length();
    const t = (radius - inner) / (outer - inner);
    uv.setXY(i, t, 0.5);
  }
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const PlanetViewer = forwardRef<PlanetViewerHandle, PlanetViewerProps>(
  function PlanetViewer(
    {
      body,
      viewMode,
      lang,
      autoSpin,
      showLabels,
      showGrid,
      selectedPlace,
      onSelectLandmark,
      onPickPoint,
      onUserInteract,
      onCursorMove,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const canvas2dRef = useRef<HTMLCanvasElement | null>(null);
    const [projectedLabels, setProjectedLabels] = useState<ProjectedLabel[]>([]);

    const sceneApiRef = useRef<{
      camera: THREE.PerspectiveCamera;
      controls: OrbitControls;
      planetGroup: THREE.Group;
      markerMesh: THREE.Mesh;
      focusTarget: THREE.Vector3 | null;
      requestRender: () => void;
    } | null>(null);

    const view2dRef = useRef({ scale: 1, offsetX: 0, offsetY: 0, dragging: false, lastX: 0, lastY: 0, moved: false });
    const draw2dRef = useRef<() => void>(() => {});

    const propsRef = useRef({
      body,
      lang,
      autoSpin,
      showLabels,
      showGrid,
      selectedPlace,
      onPickPoint,
      onUserInteract,
      onCursorMove,
    });

    useEffect(() => {
      propsRef.current = {
        body,
        lang,
        autoSpin,
        showLabels,
        showGrid,
        selectedPlace,
        onPickPoint,
        onUserInteract,
        onCursorMove,
      };
    }, [body, lang, autoSpin, showLabels, showGrid, selectedPlace, onPickPoint, onUserInteract, onCursorMove]);

    // ─── 3D THREE.JS GLOBE ───────────────────────────────────────────
    useEffect(() => {
      if (viewMode !== '3d' || body.id === 'earth') return;
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareGl();
      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;

      const scene = new THREE.Scene();

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      camera.position.set(0, body.hasRings ? 1.85 : 0.45, body.hasRings ? 6.6 : 5.1);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.minDistance = PLANET_RADIUS * 1.38;
      controls.maxDistance = body.hasRings ? 11.5 : 9.0;

      // Balanced space lighting (warm Sun key + cool deep-space fill)
      const sunLight = new THREE.DirectionalLight(0xfff4df, 2.75);
      sunLight.position.set(6, 2.6, 5.5);
      scene.add(sunLight);

      const spaceFill = new THREE.HemisphereLight(0x9bc7ff, 0x162033, 0.55);
      scene.add(spaceFill);

      const rimLight = new THREE.DirectionalLight(0x6da8ff, 0.65);
      rimLight.position.set(-5.5, -1.5, -4.5);
      scene.add(rimLight);

      // Planet hierarchy with realistic axial tilt
      const planetGroup = new THREE.Group();
      planetGroup.rotation.z = THREE.MathUtils.degToRad(body.axialTiltDeg * (body.id === 'uranus' ? 0.85 : 0.55));
      scene.add(planetGroup);

      const textures = getPlanetTextures(body.id);
      const maxAniso = renderer.capabilities.getMaxAnisotropy();

      const albedoTex = new THREE.CanvasTexture(textures.albedoCanvas);
      albedoTex.colorSpace = THREE.SRGBColorSpace;
      albedoTex.anisotropy = maxAniso;

      const bumpTex = new THREE.CanvasTexture(textures.bumpCanvas);
      bumpTex.anisotropy = maxAniso;

      const sphereGeo = new THREE.SphereGeometry(PLANET_RADIUS, 72, 48);
      const sphereMat = new THREE.MeshStandardMaterial({
        map: albedoTex,
        bumpMap: bumpTex,
        bumpScale: body.id === 'moon' || body.id === 'mercury' || body.id === 'mars' ? 0.045 : 0.015,
        roughness: body.id === 'moon' || body.id === 'mercury' ? 0.94 : 0.78,
        metalness: 0.04,
      });
      const planetMesh = new THREE.Mesh(sphereGeo, sphereMat);
      planetGroup.add(planetMesh);

      // Subtle atmospheric Fresnel glow halo
      let atmoMesh: THREE.Mesh | null = null;
      let atmoGeo: THREE.SphereGeometry | null = null;
      let atmoMat: THREE.ShaderMaterial | null = null;
      if (body.atmosphereColor) {
        atmoGeo = new THREE.SphereGeometry(PLANET_RADIUS * 1.075, 48, 32);
        atmoMat = new THREE.ShaderMaterial({
          uniforms: {
            uColor: { value: new THREE.Color(body.atmosphereColor) },
            uStrength: { value: body.atmosphereOpacity ?? 0.25 },
          },
          vertexShader: `
            varying vec3 vNormalW;
            varying vec3 vViewDir;
            void main() {
              vec4 worldPos = modelMatrix * vec4(position, 1.0);
              vNormalW = normalize(mat3(modelMatrix) * normal);
              vViewDir = normalize(cameraPosition - worldPos.xyz);
              gl_Position = projectionMatrix * viewMatrix * worldPos;
            }
          `,
          fragmentShader: `
            uniform vec3 uColor;
            uniform float uStrength;
            varying vec3 vNormalW;
            varying vec3 vViewDir;
            void main() {
              float fresnel = pow(1.0 - max(dot(vNormalW, vViewDir), 0.0), 3.0);
              gl_FragColor = vec4(uColor, fresnel * uStrength);
            }
          `,
          transparent: true,
          blending: THREE.AdditiveBlending,
          side: THREE.BackSide,
          depthWrite: false,
        });
        atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
        planetGroup.add(atmoMesh);
      }

      // Latitude / Longitude graticule grid shell
      const gridLines: THREE.LineSegments[] = [];
      const buildGrid = () => {
        const pts: number[] = [];
        const r = PLANET_RADIUS * 1.006;
        for (let lat = -60; lat <= 60; lat += 30) {
          for (let lng = -180; lng < 180; lng += 6) {
            latLngToSpherePos(lat, lng, r, _vWorld);
            pts.push(_vWorld.x, _vWorld.y, _vWorld.z);
            latLngToSpherePos(lat, lng + 6, r, _vWorld);
            pts.push(_vWorld.x, _vWorld.y, _vWorld.z);
          }
        }
        for (let lng = -180; lng < 180; lng += 30) {
          for (let lat = -84; lat < 84; lat += 6) {
            latLngToSpherePos(lat, lng, r, _vWorld);
            pts.push(_vWorld.x, _vWorld.y, _vWorld.z);
            latLngToSpherePos(lat + 6, lng, r, _vWorld);
            pts.push(_vWorld.x, _vWorld.y, _vWorld.z);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        const mat = new THREE.LineBasicMaterial({
          color: 0x93c5fd,
          transparent: true,
          opacity: 0.22,
        });
        const segs = new THREE.LineSegments(geo, mat);
        segs.visible = propsRef.current.showGrid;
        planetGroup.add(segs);
        gridLines.push(segs);
      };
      buildGrid();

      // Authentic planetary rings (Saturn & Uranus)
      let ringMesh: THREE.Mesh | null = null;
      let ringGeo: THREE.RingGeometry | null = null;
      let ringMat: THREE.MeshStandardMaterial | null = null;
      let ringTex: THREE.CanvasTexture | null = null;
      if (body.hasRings && textures.ringCanvas && body.ringInner && body.ringOuter) {
        ringTex = new THREE.CanvasTexture(textures.ringCanvas);
        ringTex.colorSpace = THREE.SRGBColorSpace;
        ringTex.anisotropy = maxAniso;
        ringGeo = createPlanetRingGeometry(
          PLANET_RADIUS * body.ringInner,
          PLANET_RADIUS * body.ringOuter
        );
        ringMat = new THREE.MeshStandardMaterial({
          map: ringTex,
          transparent: true,
          side: THREE.DoubleSide,
          roughness: 0.85,
          metalness: 0.02,
          depthWrite: false,
        });
        ringMesh = new THREE.Mesh(ringGeo, ringMat);
        planetGroup.add(ringMesh);
      }

      // Selected pin indicator on surface
      const markerGeo = new THREE.SphereGeometry(0.048, 16, 16);
      const markerMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const markerMesh = new THREE.Mesh(markerGeo, markerMat);
      markerMesh.visible = false;
      planetGroup.add(markerMesh);

      const updateMarkerFromProps = () => {
        const sp = propsRef.current.selectedPlace;
        if (sp && sp.bodyId === propsRef.current.body.id) {
          latLngToSpherePos(sp.lat, sp.lng, PLANET_RADIUS * 1.015, markerMesh.position);
          markerMesh.visible = true;
        } else {
          markerMesh.visible = false;
        }
      };
      updateMarkerFromProps();

      // Render loop with software-WebGL pacing
      let frameId = 0;
      let disposed = false;
      let lastTime = performance.now();
      let lastLabelSync = 0;
      const focusState: { target: THREE.Vector3 | null } = { target: null };

      const projectLabels = (now: number) => {
        if (now - lastLabelSync < 40) return;
        lastLabelSync = now;

        const { body: b, lang: l, showLabels: sl, selectedPlace: sp } = propsRef.current;
        if (!sl || b.landmarks.length === 0) {
          setProjectedLabels((prev) => (prev.length === 0 ? prev : []));
          return;
        }

        const w = renderer.domElement.clientWidth;
        const h = renderer.domElement.clientHeight;
        const next: ProjectedLabel[] = [];

        planetGroup.updateMatrixWorld();

        for (const lm of b.landmarks) {
          latLngToSpherePos(lm.lat, lm.lng, PLANET_RADIUS * 1.02, _vWorld);
          _vWorld.applyMatrix4(planetGroup.matrixWorld);
          _vNormal.copy(_vWorld).normalize();
          _vToCam.copy(camera.position).sub(_vWorld).normalize();
          const facing = _vNormal.dot(_vToCam);
          if (facing > 0.12) {
            _vProj.copy(_vWorld).project(camera);
            const sx = (_vProj.x * 0.5 + 0.5) * w;
            const sy = (-_vProj.y * 0.5 + 0.5) * h;
            next.push({
              id: lm.id,
              name: l === 'ur' ? lm.nameUr : lm.nameEn,
              x: sx,
              y: sy,
              visible: sx > -20 && sx < w + 20 && sy > -20 && sy < h + 20,
              isSelected: sp?.id === lm.id,
            });
          }
        }
        setProjectedLabels(next);
      };

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        gl.flush();
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 6);
      };

      const tick = (now: number) => {
        if (disposed) return;
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        gridLines.forEach((g) => {
          g.visible = propsRef.current.showGrid;
        });
        updateMarkerFromProps();

        if (focusState.target) {
          camera.position.lerp(focusState.target, 1 - Math.exp(-5.2 * dt));
          if (camera.position.distanceTo(focusState.target) < 0.04) {
            focusState.target = null;
          }
        } else if (propsRef.current.autoSpin && !isSoftwareGl) {
          planetGroup.rotation.y += dt * 0.14;
        }

        controls.update();
        renderer.render(scene, camera);
        projectLabels(now);

        if (isSoftwareGl) {
          afterDraw(() => tick(performance.now()));
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      const requestRender = () => {
        lastLabelSync = 0;
        projectLabels(performance.now());
      };

      sceneApiRef.current = {
        camera,
        controls,
        planetGroup,
        markerMesh,
        focusTarget: null,
        requestRender,
      };

      const startHandler = () => {
        focusState.target = null;
        propsRef.current.onUserInteract();
      };
      controls.addEventListener('start', startHandler);

      // Raycasting for clicking anywhere on the planet surface
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downX = 0;
      let downY = 0;

      const onPointerDown = (e: PointerEvent) => {
        downX = e.clientX;
        downY = e.clientY;
      };

      const onPointerUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObject(planetMesh, false);
        if (hits.length > 0) {
          const localPt = planetGroup.worldToLocal(hits[0].point.clone());
          const { lat, lng } = spherePointToLatLng(localPt);
          propsRef.current.onPickPoint(lat, lng);
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObject(planetMesh, false);
        if (hits.length > 0) {
          const localPt = planetGroup.worldToLocal(hits[0].point.clone());
          propsRef.current.onCursorMove(spherePointToLatLng(localPt));
        } else {
          propsRef.current.onCursorMove(null);
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('pointermove', onPointerMove);

      const handleResize = () => {
        if (!container) return;
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      };
      window.addEventListener('resize', handleResize);

      // Expose focus method to imperative handle
      const origFocus = (lat: number, lng: number) => {
        planetGroup.updateMatrixWorld();
        const dist = camera.position.length();
        const targetDist = Math.min(dist, PLANET_RADIUS * 2.55);
        latLngToSpherePos(lat, lng, targetDist, _vDesiredCam);
        _vDesiredCam.applyMatrix4(planetGroup.matrixWorld);
        focusState.target = _vDesiredCam.clone();
      };
      (sceneApiRef.current as any).focusFn = origFocus;

      tick(performance.now());

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        window.removeEventListener('resize', handleResize);
        controls.removeEventListener('start', startHandler);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        controls.dispose();
        sphereGeo.dispose();
        sphereMat.dispose();
        albedoTex.dispose();
        bumpTex.dispose();
        markerGeo.dispose();
        markerMat.dispose();
        atmoGeo?.dispose();
        atmoMat?.dispose();
        if (atmoMesh) planetGroup.remove(atmoMesh);
        ringGeo?.dispose();
        ringMat?.dispose();
        ringTex?.dispose();
        if (ringMesh) planetGroup.remove(ringMesh);
        gridLines.forEach((g) => {
          g.geometry.dispose();
          (g.material as THREE.Material).dispose();
        });
        renderer.dispose();
        sceneApiRef.current = null;
      };
    }, [body.id, viewMode]);

    // ─── 2D FLAT EQUIRECTANGULAR MAP ─────────────────────────────────
    const draw2d = useCallback(() => {
      const canvas = canvas2dRef.current;
      if (!canvas || body.id === 'earth') return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#030712';
      ctx.fillRect(0, 0, cw, ch);

      const textures = getPlanetTextures(body.id);
      const state = view2dRef.current;

      // Fit 2:1 equirectangular map cleanly inside viewport
      const padX = Math.min(60, cw * 0.05);
      const padY = 120;
      const availW = Math.max(200, cw - padX * 2);
      const availH = Math.max(120, ch - padY * 2);
      const baseW = Math.min(availW, availH * 2);
      const baseH = baseW / 2;

      const drawW = baseW * state.scale;
      const drawH = baseH * state.scale;
      const ox = (cw - drawW) / 2 + state.offsetX;
      const oy = (ch - drawH) / 2 + state.offsetY;

      // Soft outer frame
      ctx.save();
      ctx.strokeStyle = 'rgba(148,163,184,0.28)';
      ctx.lineWidth = 1;
      ctx.drawImage(textures.albedoCanvas, ox, oy, drawW, drawH);
      ctx.strokeRect(ox, oy, drawW, drawH);

      // Optional graticule grid
      if (showGrid) {
        ctx.strokeStyle = 'rgba(186,230,253,0.22)';
        ctx.lineWidth = 0.8;
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(186,230,253,0.7)';

        for (let lat = -60; lat <= 60; lat += 30) {
          const py = oy + ((90 - lat) / 180) * drawH;
          ctx.beginPath();
          ctx.moveTo(ox, py);
          ctx.lineTo(ox + drawW, py);
          ctx.stroke();
          ctx.fillText(`${Math.abs(lat)}°${lat >= 0 ? 'N' : 'S'}`, ox + 6, py - 4);
        }
        for (let lng = -150; lng <= 150; lng += 30) {
          const px = ox + ((lng + 180) / 360) * drawW;
          ctx.beginPath();
          ctx.moveTo(px, oy);
          ctx.lineTo(px, oy + drawH);
          ctx.stroke();
          ctx.fillText(`${Math.abs(lng)}°${lng >= 0 ? 'E' : 'W'}`, px + 4, oy + 12);
        }
      }

      // Project landmarks as crisp 2D DOM labels
      const labels: ProjectedLabel[] = [];
      if (showLabels) {
        for (const lm of body.landmarks) {
          const lx = ox + ((lm.lng + 180) / 360) * drawW;
          const ly = oy + ((90 - lm.lat) / 180) * drawH;
          labels.push({
            id: lm.id,
            name: lang === 'ur' ? lm.nameUr : lm.nameEn,
            x: lx,
            y: ly,
            visible: true,
            isSelected: selectedPlace?.id === lm.id,
          });
        }
      }
      setProjectedLabels(labels);

      // Selected marker on 2D map
      if (selectedPlace && selectedPlace.bodyId === body.id) {
        const mx = ox + ((selectedPlace.lng + 180) / 360) * drawW;
        const my = oy + ((90 - selectedPlace.lat) / 180) * drawH;
        ctx.beginPath();
        ctx.arc(mx, my, 10, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(56,189,248,0.85)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
      }
      ctx.restore();
    }, [body, lang, showGrid, showLabels, selectedPlace]);

    useEffect(() => {
      draw2dRef.current = draw2d;
      if (viewMode === '2d' && body.id !== 'earth') {
        draw2d();
      }
    }, [draw2d, viewMode, body.id]);

    useEffect(() => {
      if (viewMode !== '2d') return;
      view2dRef.current = { scale: 1, offsetX: 0, offsetY: 0, dragging: false, lastX: 0, lastY: 0, moved: false };
      const onResize = () => draw2dRef.current();
      window.addEventListener('resize', onResize);
      draw2dRef.current();
      return () => window.removeEventListener('resize', onResize);
    }, [viewMode, body.id]);

    // 2D Pointer helpers
    const clientTo2dLatLng = (clientX: number, clientY: number) => {
      const canvas = canvas2dRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const cw = rect.width;
      const ch = rect.height;
      const state = view2dRef.current;
      const padX = Math.min(60, cw * 0.05);
      const padY = 120;
      const availW = Math.max(200, cw - padX * 2);
      const availH = Math.max(120, ch - padY * 2);
      const baseW = Math.min(availW, availH * 2);
      const baseH = baseW / 2;
      const drawW = baseW * state.scale;
      const drawH = baseH * state.scale;
      const ox = (cw - drawW) / 2 + state.offsetX;
      const oy = (ch - drawH) / 2 + state.offsetY;

      const px = clientX - rect.left;
      const py = clientY - rect.top;
      if (px < ox || px > ox + drawW || py < oy || py > oy + drawH) return null;
      const lng = ((px - ox) / drawW) * 360 - 180;
      const lat = 90 - ((py - oy) / drawH) * 180;
      return { lat, lng };
    };

    useImperativeHandle(ref, () => ({
      zoomIn() {
        if (viewMode === '3d' && sceneApiRef.current) {
          const cam = sceneApiRef.current.camera;
          const nextLen = Math.max(PLANET_RADIUS * 1.4, cam.position.length() * 0.8);
          cam.position.setLength(nextLen);
        } else {
          view2dRef.current.scale = Math.min(5, view2dRef.current.scale * 1.28);
          draw2dRef.current();
        }
      },
      zoomOut() {
        if (viewMode === '3d' && sceneApiRef.current) {
          const cam = sceneApiRef.current.camera;
          const nextLen = Math.min(body.hasRings ? 11.2 : 8.8, cam.position.length() * 1.25);
          cam.position.setLength(nextLen);
        } else {
          view2dRef.current.scale = Math.max(0.75, view2dRef.current.scale * 0.8);
          draw2dRef.current();
        }
      },
      resetView() {
        if (viewMode === '3d' && sceneApiRef.current) {
          sceneApiRef.current.planetGroup.rotation.y = 0;
          sceneApiRef.current.camera.position.set(
            0,
            body.hasRings ? 1.85 : 0.45,
            body.hasRings ? 6.6 : 5.1
          );
          sceneApiRef.current.controls.reset();
        } else {
          view2dRef.current = { scale: 1, offsetX: 0, offsetY: 0, dragging: false, lastX: 0, lastY: 0, moved: false };
          draw2dRef.current();
        }
      },
      focusLatLng(lat: number, lng: number) {
        if (viewMode === '3d' && sceneApiRef.current) {
          const fn = (sceneApiRef.current as any).focusFn;
          if (typeof fn === 'function') fn(lat, lng);
        } else {
          view2dRef.current.scale = Math.max(view2dRef.current.scale, 1.8);
          draw2dRef.current();
        }
      },
    }));

    return (
      <div className="relative h-full w-full overflow-hidden">
        {viewMode === '3d' ? (
          <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
        ) : (
          <canvas
            ref={canvas2dRef}
            className="h-full w-full cursor-grab active:cursor-grabbing"
            onWheel={(e) => {
              const factor = e.deltaY < 0 ? 1.15 : 0.87;
              view2dRef.current.scale = Math.max(0.75, Math.min(5, view2dRef.current.scale * factor));
              draw2dRef.current();
            }}
            onPointerDown={(e) => {
              view2dRef.current.dragging = true;
              view2dRef.current.moved = false;
              view2dRef.current.lastX = e.clientX;
              view2dRef.current.lastY = e.clientY;
            }}
            onPointerMove={(e) => {
              const coords = clientTo2dLatLng(e.clientX, e.clientY);
              onCursorMove(coords);
              if (!view2dRef.current.dragging) return;
              const dx = e.clientX - view2dRef.current.lastX;
              const dy = e.clientY - view2dRef.current.lastY;
              if (Math.hypot(dx, dy) > 3) view2dRef.current.moved = true;
              view2dRef.current.lastX = e.clientX;
              view2dRef.current.lastY = e.clientY;
              view2dRef.current.offsetX += dx;
              view2dRef.current.offsetY += dy;
              draw2dRef.current();
            }}
            onPointerUp={(e) => {
              const wasMoved = view2dRef.current.moved;
              view2dRef.current.dragging = false;
              if (!wasMoved) {
                const coords = clientTo2dLatLng(e.clientX, e.clientY);
                if (coords) onPickPoint(coords.lat, coords.lng);
              }
            }}
            onPointerLeave={() => {
              view2dRef.current.dragging = false;
              onCursorMove(null);
            }}
          />
        )}

        {/* Crisp projected landmark / region names (visible in BOTH 3D & 2D!) */}
        {showLabels && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {projectedLabels.map((lbl) => {
              if (!lbl.visible) return null;
              const lm = body.landmarks.find((x) => x.id === lbl.id);
              if (!lm) return null;
              return (
                <button
                  key={lbl.id}
                  type="button"
                  onClick={() => onSelectLandmark(lm)}
                  style={{
                    transform: `translate(${lbl.x}px, ${lbl.y}px) translate(-50%, -50%)`,
                  }}
                  title={formatCoordsShort(lm.lat, lm.lng)}
                  className={`pointer-events-auto absolute left-0 top-0 flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    lbl.isSelected
                      ? 'bg-sky-500/90 text-white shadow-lg'
                      : 'bg-slate-950/75 text-slate-100 hover:bg-sky-500/70'
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: lbl.isSelected ? '#ffffff' : body.accentColor }}
                    aria-hidden="true"
                  />
                  <span dir={lang === 'ur' ? 'rtl' : 'ltr'}>{lbl.name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }
);
