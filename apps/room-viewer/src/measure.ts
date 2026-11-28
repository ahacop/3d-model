import * as THREE from 'three';

/**
 * Click-two-points tape measure for the dollhouse view.
 * Picks on whatever is visible (rebuilt model, scan, overlay; cutaway walls are skipped),
 * draws the segment, and reports the straight distance, its horizontal and vertical parts,
 * and each point's height above the floor (room y = 0). A click is a press and release
 * without dragging, so orbiting keeps working while the tool is on.
 */
export interface MeasureOptions {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  host: HTMLElement;
  readout: HTMLElement;
  /** Visible roots to pick against */
  roots: () => (THREE.Object3D | undefined)[];
  /** Whether picking is allowed right now (e.g. only in the dollhouse view) */
  allowed: () => boolean;
  invalidate: () => void;
}

const cm = (m: number) => `${(m * 100).toFixed(1)} cm`;

export function createMeasureTool(o: MeasureOptions) {
  let active = false;
  const points: THREE.Vector3[] = [];
  const group = new THREE.Group();
  group.name = 'measure-overlay';
  group.renderOrder = 1000;
  o.scene.add(group);

  const overlay = (m: THREE.Material) => Object.assign(m, { depthTest: false, depthWrite: false, transparent: true, toneMapped: false });
  const markerMat = overlay(new THREE.MeshBasicMaterial({ color: '#ffd166' }));
  const guideMat = overlay(new THREE.LineDashedMaterial({ color: '#ffffff', dashSize: 0.03, gapSize: 0.02, opacity: 0.7 }));
  const markerGeo = new THREE.SphereGeometry(1, 16, 12);
  // unit bar along +y from 0 to 1; scaled to the segment, width kept constant on screen in update()
  const barGeo = new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0);
  let bar: THREE.Mesh | undefined;

  const label = document.createElement('div');
  label.className = 'measure-label';
  label.hidden = true;
  o.host.appendChild(label);

  const raycaster = new THREE.Raycaster();
  function pick(clientX: number, clientY: number) {
    const rect = o.canvas.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, -(clientY - rect.top) / rect.height * 2 + 1), o.camera);
    const meshes: THREE.Object3D[] = [];
    for (const root of o.roots()) root?.traverseVisible(obj => { if ((obj as THREE.Mesh).isMesh && obj !== group) meshes.push(obj); });
    return raycaster.intersectObjects(meshes, false)[0]?.point;
  }

  function rebuild() {
    for (const child of [...group.children]) {
      group.remove(child);
      if (child instanceof THREE.Line) child.geometry.dispose();
    }
    bar = undefined;
    // markers keep a constant on-screen size: scale by distance in update()
    for (const p of points) {
      const s = new THREE.Mesh(markerGeo, markerMat);
      s.position.copy(p);
      s.renderOrder = 1001;
      group.add(s);
    }
    if (points.length === 2) {
      const [a, b] = points;
      bar = new THREE.Mesh(barGeo, markerMat);
      bar.position.copy(a);
      bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      bar.userData.length = a.distanceTo(b);
      bar.renderOrder = 1000;
      group.add(bar);
      // right-angle guide: horizontal run at the lower point's height, then straight up
      const low = a.y <= b.y ? a : b, high = low === a ? b : a;
      const corner = new THREE.Vector3(high.x, low.y, high.z);
      if (Math.abs(high.y - low.y) > 0.005 && corner.distanceTo(low) > 0.005) {
        const guide = new THREE.Line(new THREE.BufferGeometry().setFromPoints([low, corner, high]), guideMat);
        guide.computeLineDistances();
        guide.renderOrder = 999;
        group.add(guide);
      }
    }
    report();
    o.invalidate();
  }

  function report() {
    if (!active) { o.readout.textContent = ''; return; }
    if (points.length === 0) { o.readout.textContent = 'Click a point on any surface.'; return; }
    const [a, b] = points;
    if (!b) { o.readout.textContent = `Point A height ${cm(a.y)}\nClick a second point.`; return; }
    const d = a.distanceTo(b), h = Math.hypot(b.x - a.x, b.z - a.z), v = Math.abs(b.y - a.y);
    o.readout.textContent = `Distance ${cm(d)}\nHorizontal ${cm(h)} · Vertical ${cm(v)}\nHeights: A ${cm(a.y)} · B ${cm(b.y)}`;
  }

  // Click = press and release within a few pixels, so dragging still orbits.
  let down: { x: number; y: number; t: number } | undefined;
  o.canvas.addEventListener('pointerdown', e => { if (e.button === 0) down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  o.canvas.addEventListener('pointerup', e => {
    const start = down;
    down = undefined;
    if (!active || !start || e.button !== 0 || !o.allowed()) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5 || performance.now() - start.t > 600) return;
    const p = pick(e.clientX, e.clientY);
    if (!p) return;
    if (points.length === 2) points.length = 0;
    points.push(p.clone());
    rebuild();
  });

  const tmp = new THREE.Vector3();
  /** Call after each rendered frame: keeps markers a constant size and places the label. */
  function update() {
    const visible = active && o.allowed();
    group.visible = visible;
    for (const child of group.children) {
      if (child instanceof THREE.Mesh && child !== bar) child.scale.setScalar(Math.max(0.003, child.position.distanceTo(o.camera.position) * 0.007));
    }
    if (bar && points.length === 2) {
      const mid = tmp.copy(points[0]).add(points[1]).multiplyScalar(0.5);
      const r = Math.max(0.001, mid.distanceTo(o.camera.position) * 0.0018);
      bar.scale.set(r, bar.userData.length, r);
    }
    if (!visible || points.length < 2) { label.hidden = true; return; }
    tmp.copy(points[0]).add(points[1]).multiplyScalar(0.5).project(o.camera);
    if (tmp.z > 1) { label.hidden = true; return; }
    label.hidden = false;
    label.textContent = cm(points[0].distanceTo(points[1]));
    label.style.left = `${(tmp.x * 0.5 + 0.5) * o.canvas.clientWidth}px`;
    label.style.top = `${(-tmp.y * 0.5 + 0.5) * o.canvas.clientHeight}px`;
  }

  function clear() {
    points.length = 0;
    rebuild();
  }

  function setActive(on: boolean) {
    active = on;
    o.canvas.classList.toggle('measuring', on);
    if (!on) points.length = 0;
    rebuild();
  }

  return { setActive, clear, update, get active() { return active; } };
}
