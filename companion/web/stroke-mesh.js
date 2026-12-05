// A swept circular profile with a transported frame. Positions are shared with
// the stroke hull so the outline stays attached to the moving silhouette.
(() => {
  const vec = () => new THREE.Vector3();
  class StrokeMesh {
    constructor(steps, sides, material, layer = 0) {
      this.steps = steps;
      this.sides = sides;
      this.spine = Array.from({length:steps + 1}, vec);
      this.ring = Array.from({length:sides}, (_, i) => {
        const angle = i / sides * Math.PI * 2;
        return [Math.cos(angle), Math.sin(angle)];
      });
      this.axes = Array.from({length:4}, vec);
      const geo = new THREE.BufferGeometry();
      const vertices = this.spine.length * sides;
      for (const name of ['normal', 'position']) {
        geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(THREE.DynamicDrawUsage));
      }
      const line = new Float32Array(vertices);
      const faces = [];
      for (let row = 0; row <= steps; row++) {
        const offset = row * sides;
        line.fill(row / steps, offset, offset + sides);
        if (row === steps) break;
        for (let col = 0; col < sides; col++) {
          const here = offset + col, next = offset + (col + 1) % sides;
          faces.push(here, next, next + sides, here, next + sides, here + sides);
        }
      }
      line.fill(1, steps * sides);
      geo.setAttribute('along', new THREE.BufferAttribute(line, 1));
      geo.setIndex(faces);
      geo.boundingSphere = new THREE.Sphere();
      this.mesh = new THREE.Mesh(geo, material);
      this.mesh.renderOrder = layer;
      this.mesh.frustumCulled = false;
    }
    update(sample, width, extra = 0) {
      const geo = this.mesh.geometry, {position, normal} = geo.attributes;
      const [tangent, axis, bitangent, unit] = this.axes;
      const centers = this.spine;
      for (let i = 0; i < centers.length; i++) sample(i / this.steps, centers[i]);
      const sphere = geo.boundingSphere;
      sphere.center.copy(centers[this.steps >> 1]);
      sphere.radius = 0;
      for (let i = 0; i < centers.length; i++) {
        const fraction = i / this.steps, center = centers[i];
        const size = width(fraction) + (typeof extra === 'function' ? extra(fraction) : extra);
        const a = centers[Math.max(0, i - 1)], b = centers[Math.min(this.steps, i + 1)];
        tangent.subVectors(b, a);
        if (tangent.lengthSq() < 1e-12) tangent.set(0, 0, 1);
        tangent.normalize();
        if (i === 0 || Math.abs(axis.dot(tangent)) > .9999) {
          bitangent.set(0, 1, 0);
          if (Math.abs(tangent.y) > .9) bitangent.set(1, 0, 0);
          axis.crossVectors(tangent, bitangent);
        } else axis.addScaledVector(tangent, -axis.dot(tangent));
        axis.normalize();
        bitangent.crossVectors(tangent, axis);
        sphere.radius = Math.max(sphere.radius, center.distanceTo(sphere.center) + Math.abs(size));
        for (let j = 0; j < this.sides; j++) {
          const [co, si] = this.ring[j], index = i * this.sides + j;
          unit.copy(axis).multiplyScalar(co).addScaledVector(bitangent, si);
          normal.setXYZ(index, unit.x, unit.y, unit.z);
          position.setXYZ(index, center.x + size * unit.x, center.y + size * unit.y, center.z + size * unit.z);
        }
      }
      position.needsUpdate = normal.needsUpdate = true;
    }
    outline(source, edgeWidth) {
      const src = source.mesh.geometry, dst = this.mesh.geometry;
      const p = src.attributes.position.array, n = src.attributes.normal.array;
      const out = dst.attributes.position.array;
      dst.attributes.normal.array.set(n);
      let inflation = 0;
      for (let i = 0; i <= this.steps; i++) {
        const thickness = edgeWidth(i / this.steps);
        inflation = Math.max(inflation, Math.abs(thickness));
        const start = i * this.sides * 3, end = start + this.sides * 3;
        for (let k = start; k < end; k++) out[k] = p[k] + n[k] * thickness;
      }
      dst.boundingSphere.copy(src.boundingSphere);
      dst.boundingSphere.radius += inflation;
      dst.attributes.normal.needsUpdate = dst.attributes.position.needsUpdate = true;
    }
  }
  function limb(parent, options) {
    const {segments = 18, radial = 14, fill, outline, edge = 0, order = 0, capStart = true} = options;
    const thickness = typeof edge === 'function' ? edge : () => edge;
    function ball(t) {
      const geometry = new THREE.SphereGeometry(1, 20, 14);
      const coordinate = new Float32Array(geometry.attributes.position.count).fill(t);
      geometry.setAttribute('along', new THREE.BufferAttribute(coordinate, 1));
      return geometry;
    }
    const ends = [ball(1), ball(0)];
    function layer(material, elevation) {
      const tube = new StrokeMesh(segments, radial, material, elevation);
      const meshes = [tube.mesh, ...ends.map(shape => new THREE.Mesh(shape, material))];
      meshes[2].visible = capStart;
      for (const mesh of meshes) { mesh.renderOrder = elevation; parent.add(mesh); }
      return {tube, meshes};
    }
    const inside = layer(fill, order), border = layer(outline, order - 1);
    return {body:inside.tube.mesh, meshes:inside.meshes, rims:border.meshes, update(sample, radius) {
      inside.tube.update(sample, radius);
      border.tube.outline(inside.tube, thickness);
      for (const t of [0, 1]) {
        const center = inside.tube.spine[t * segments], cap = 2 - t;
        for (const part of [inside, border]) {
          part.meshes[cap].position.copy(center);
          part.meshes[cap].scale.setScalar(Math.max(.001, radius(t) + (part === border ? thickness(t) : 0)));
        }
      }
    }};
  }
  Object.assign(K, {TaperTube:StrokeMesh, limb});
})();
