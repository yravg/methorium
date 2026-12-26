import { poses } from "./hinges";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { partsFromCad, readParts, type Part } from "./parts";
import type { Cad } from "./modelDrawing";
import "./buildReview.css";

export function openBuild(cad: Cad | Part[]) {
  const initial = Array.isArray(cad) ? readParts(cad) : partsFromCad(cad);
  if (document.querySelector("#build-review")) return;
  const dialog = document.createElement("dialog");
  dialog.id = "build-review";
  dialog.setAttribute("aria-label", "3D Build");
  dialog.innerHTML = `<header><strong>Methorium　/　3D Build</strong><button data-close>Close</button></header>
    <section><aside>
    <b>01　Reference</b><label>Local image<input type=file accept="image/png,image/jpeg"></label><img alt="Local reference" hidden>
    <b>02　Parts list</b><label>Import parts JSON<input type=file accept=".json"></label>
    <button data-reset>Use current CAD</button>
    <b>03　Assembly</b><select aria-label="Inspect part"></select>
    <button data-list>Save parts JSON</button>
    <b>04　Three.js / Blender</b><button data-export>Export assembled GLB</button>
    <b>05　Scroll review</b>
    <label>Explode<input aria-label="Explode" type=range min=0 max=100 value=0></label>
    <label data-joints hidden>Articulate<input type=range aria-label="Articulate" min=0 max=100 value=0></label>
    <small>Scroll over the model to separate parts. Drag to orbit.</small></aside>
    <article><canvas></canvas><output role=status></output></article></section>`;
  document.body.append(dialog);
  dialog.showModal();
  const get = <E extends HTMLElement = HTMLButtonElement>(q: string) =>
    dialog.querySelector<E>(q)!;
  const scene = new T.Scene(),
    group = new T.Group(),
    camera = new T.PerspectiveCamera(36, 1, 0.01, 1e6);
  const canvas = get<HTMLCanvasElement>("canvas"),
    status = get<HTMLOutputElement>("output");
  const slider = get<HTMLInputElement>("[type=range]"),
    select = get<HTMLSelectElement>("select");
  const joints = get<HTMLInputElement>("[aria-label=Articulate]");
  const image = get<HTMLImageElement>("img");
  get("[data-close]").onclick = () => dialog.close();
  let renderer: T.WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true });
  } catch {
    status.textContent =
      "WebGL unavailable. Close and retry with graphics enabled.";
    dialog.onclose = () => dialog.remove();
    return;
  }
  const orbit = new OrbitControls(camera, canvas);
  orbit.enableZoom = false;
  orbit.enablePan = false;
  scene.background = new T.Color(0xe6eff2);
  scene.add(group, new T.HemisphereLight(0xf7fcff, 0x768899, 2));
  const light = new T.DirectionalLight(0xffffff, 2.5);
  light.position.set(2, 4, 3);
  scene.add(light);
  const draw = () => renderer.render(scene, camera);
  orbit.addEventListener("change", draw);
  let parts: Part[] = [],
    reference = "",
    radius = 1;
  const meshes: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[] = [];
  const bases: T.Vector3[] = [];
  const clear = () => {
    for (const m of meshes) {
      m.geometry.dispose();
      m.material.dispose();
    }
    group.clear();
    meshes.length = bases.length = 0;
  };
  const orientations: T.Quaternion[] = [];
  function update() {
    const frames = poses(parts, Number(joints.value) / 100);
    const focus = select.selectedIndex - 1;
    meshes.forEach((m, i) => {
      const frame = frames[i]!;
      m.quaternion.setFromRotationMatrix(frame).multiply(orientations[i]!);
      const d = bases[i]!.clone().applyMatrix4(frame).sub(orbit.target);
      if (d.lengthSq() < 1e-10) d.set(0, 1, 0);
      m.position
        .copy(bases[i]!)
        .applyMatrix4(frame)
        .addScaledVector(d.normalize(), radius * Number(slider.value) * 0.004);
      m.material.color.set(
        i === focus
          ? 0xed762e
          : parts[i]!.shape === "box"
            ? 0x206f72
            : 0x265577,
      );
      m.material.opacity = focus < 0 || focus === i ? 1 : 0.12;
      m.material.transparent = m.material.opacity < 1;
      m.material.depthWrite = !m.material.transparent;
    });
    status.textContent =
      parts.length +
      " parts　/　" +
      slider.value +
      "% separated　/　" +
      joints.value +
      "% travel　/　Review only";
    draw();
  }
  function load(input: unknown) {
    const valid = readParts(input);
    clear();
    parts = valid;
    orientations.length = 0;
    joints.value = "0";
    get("[data-joints]").hidden = !valid.some((p) => p.hinge);
    slider.value = "0";
    select.replaceChildren(new Option("All parts"));
    for (const p of parts) {
      const a = new T.Vector3(...p.a),
        b = new T.Vector3(...p.b),
        d = b.clone().sub(a);
      const geometry =
        p.shape === "tube"
          ? new T.CylinderGeometry(
              p.diameter! / 2,
              p.diameter! / 2,
              d.length(),
              24,
            )
          : new T.BoxGeometry(Math.abs(d.x), Math.abs(d.y), Math.abs(d.z));
      const mesh = new T.Mesh(
        geometry,
        new T.MeshStandardMaterial({ roughness: 0.55, metalness: 0.18 }),
      );
      if (p.shape === "tube")
        mesh.quaternion.setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          d.normalize(),
        );
      mesh.name = p.id;
      mesh.position.lerpVectors(a, b, 0.5);
      bases.push(mesh.position.clone());
      orientations.push(mesh.quaternion.clone());
      meshes.push(mesh);
      group.add(mesh);
      select.add(new Option(p.id));
    }
    const sphere = new T.Box3()
      .setFromObject(group)
      .getBoundingSphere(new T.Sphere());
    orbit.target.copy(sphere.center);
    radius = sphere.radius;
    fit();
  }
  function fit() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const dist = (radius * 5) / Math.min(1, camera.aspect);
    camera.near = dist / 1000;
    camera.far = dist * 10;
    camera.position.set(1, 0.65, 1.3).setLength(dist).add(orbit.target);
    camera.updateProjectionMatrix();
    orbit.update();
    update();
  }
  const resize = new ResizeObserver(fit);
  resize.observe(canvas);
  joints.oninput = slider.oninput = select.onchange = update;
  canvas.onwheel = (e) => {
    e.preventDefault();
    slider.value = String(+slider.value + Math.sign(e.deltaY) * 5);
    update();
  };
  let revision = 0;
  if (Array.isArray(cad))
    get("[data-reset]").textContent = "Restore original parts";
  get("[data-reset]").onclick = () => {
    revision++;
    load(initial);
  };
  const [ref, json] =
    dialog.querySelectorAll<HTMLInputElement>("input[type=file]");
  ref!.onchange = () => {
    const file = ref!.files?.[0];
    if (!file) return;
    if (
      !["image/png", "image/jpeg"].includes(file.type) ||
      file.size > 16000000
    ) {
      status.textContent = "Choose a PNG or JPEG up to 16 MB";
      return;
    }
    URL.revokeObjectURL(reference);
    reference = URL.createObjectURL(file);
    image.src = reference;
    image.hidden = false;
  };
  json!.onchange = async () => {
    const file = json!.files?.[0];
    if (!file) return;
    const request = ++revision;
    try {
      if (file.size > 2000000) throw Error("Parts file exceeds 2 MB");
      const raw = JSON.parse(await file.text());
      if (request === revision) load(raw);
    } catch (e) {
      if (request === revision) status.textContent = String(e);
    }
  };
  function save(name: string, data: BlobPart) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data]));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  get("[data-list]").onclick = () =>
    save("parts.json", JSON.stringify(parts, null, 2));
  get("[data-export]").onclick = async () => {
    const snapshot = group.clone();
    const frames = poses(parts, Number(joints.value) / 100);
    snapshot.children.forEach((child, i) => {
      child.position.copy(bases[i]!).applyMatrix4(frames[i]!);
      (child as T.Mesh).material = new T.MeshStandardMaterial({
        color: parts[i]!.shape === "box" ? 0x206f72 : 0x265577,
      });
    });
    try {
      const result = await new GLTFExporter().parseAsync(snapshot, {
        binary: true,
      });
      if (result instanceof ArrayBuffer) save("assembly.glb", result);
    } catch (e) {
      status.textContent = String(e);
    } finally {
      snapshot.children.forEach((c) =>
        ((c as T.Mesh).material as T.Material).dispose(),
      );
    }
  };
  dialog.onclose = () => {
    revision++;
    URL.revokeObjectURL(reference);
    resize.disconnect();
    orbit.dispose();
    clear();
    renderer.dispose();
    dialog.remove();
  };
  dialog.onkeydown = (e) => e.stopPropagation();
  load(initial);
}
