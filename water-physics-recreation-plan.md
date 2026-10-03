# Recreation plan: browser water, buoyancy, boat, and wake

A build plan for an AI coding agent. It rebuilds, from scratch, the water simulation proven in the Water Taxi prototype: Gerstner waves, point-sampled buoyancy, an outboard boat, a Kelvin-style wake that the physics also feels, floating debris, and a mouse orbit chase camera. Every constant below is the tuned value from the working prototype. Change them only in the tuning phase.

Work phase by phase. Do not start a phase until the previous phase's acceptance checks pass.

---

## 0. Ground rules for the agent

1. **Physics is pure code with no renderer imports.** Waves, wake, and rigid bodies live in plain modules that run under a unit-test runner (e.g. `node --test`). The renderer only reads their state.
2. **One source of truth for the water surface.** The same wave parameter list feeds the GPU shader (for drawing) and the CPU function (for buoyancy). If the two diverge, the boat floats on water it is not drawn on. Pass the parameters to the shader as uniforms, or generate the GLSL from them; never hand-copy numbers.
3. **Fixed physics timestep of 1/120 s**, accumulated from real frame time (clamp frame dt to 0.1 s). Render time `uTime` equals simulated time `t`, never wall-clock time.
4. **No physics engine and no ocean library.** Everything below is about 400 lines total. A 3D renderer (three.js or similar) is the only dependency.
5. **SI units throughout:** metres, seconds, kilograms, newtons. Gravity `G = 9.81`, water density `RHO = 1000`.
6. **Every non-trivial piece leaves one small automated test behind** (listed per phase).
7. Keep one short comment next to every deliberate simplification, naming its limit and the upgrade path. The list is in section 12.

---

## 1. Architecture

```mermaid
flowchart LR
  params[WAVES list] --> cpuWaves[gerstner and waterAt on CPU]
  params --> gpuWaves[gerstner in GLSL]
  wakeState[Wake source ring buffer] --> cpuWaves
  wakeState --> gpuWaves
  cpuWaves --> bodies[stepBody buoyancy and drag]
  bodies --> boat[Boat with thrust]
  bodies --> debris[Floating debris]
  boat --> wakeState
  gpuWaves --> waterMesh[Water mesh and shading]
  boat --> camera[Orbit chase camera]
```

Suggested files:

| File | Contents |
|---|---|
| `waves.js` | `G`, `WAVES`, `gerstner()`, `WAKE`, `createWake()`, `emitWake()`, `wakeAt()`, `waterAt()` |
| `boat.js` | vector/quaternion helpers, `BOAT` spec, `floaterSpec()`, `createBody()`, `stepBody()`, `stepBoat()`, `pushAside()` |
| `main.js` | renderer, shaders, sky, meshes, input, camera, main loop |
| `index.html` | canvas, import map for the renderer, one-line control hint |
| `boat.test.js`, `wake.test.js` | tests listed per phase |

Serve as static files (for example `python3 -m http.server`). No bundler is needed.

**Coordinates:** y is up, water rests at y = 0, and the water plane is x/z. In a body's local frame +z is the bow, +x is starboard (right), +y is up, and the origin is the centre of mass. Rotations are unit quaternions `[x, y, z, w]`. Yaw θ about +y maps local (0, 0, 1) to world (sin θ, 0, cos θ).

---

## 2. Phase 1: Gerstner waves (CPU)

### 2.1 Parameters

Each wave is `[dirX, dirZ, steepness Q, wavelength L]`. Normalise the direction at load time.

| Role | dir (x, z) | Q | L (m) |
|---|---|---|---|
| Slow swell | (1.0, 0.25) | 0.07 | 17 |
| Wind wave | (0.7, 0.7) | 0.10 | 5.5 |
| Wind wave | (0.25, 1.0) | 0.09 | 3.6 |
| Cross-chop | (-0.65, 0.75) | 0.07 | 2.3 |

Hard constraint: **the sum of steepness must stay below 1**, or crests fold over into loops (it is 0.33 here). These values give a sheltered river (about 20 cm swell). For open sea, raise the wavelengths and amplitudes but keep ΣQ < 1.

### 2.2 Displacement of a grid point p = (x, z) at time t

For each wave: `k = 2π/L`, `a = Q/k`, phase speed `c = sqrt(G/k)` (deep-water dispersion), `f = k·(d·p − c·t)`.

```
dx += d.x · a · cos f
dy +=       a · sin f
dz += d.z · a · cos f
```

Analytic normal. Start from `T = (1, 0, 0)` and `B = (0, 0, 1)`, then for each wave:

```
T += (−d.x·d.x·Q·sin f,  d.x·Q·cos f,  −d.x·d.z·Q·sin f)
B += (−d.x·d.z·Q·sin f,  d.z·Q·cos f,  −d.z·d.z·Q·sin f)
normal = normalize(cross(B, T))        // flat water gives (0, 1, 0)
jacobian = T.x·B.z − T.z·B.x           // < 1 where crests compress; used for foam
```

### 2.3 Height at a world position (the inversion step)

Gerstner waves move points sideways, so the surface above world (x, z) did not start at (x, z). Solve by fixed-point iteration:

```
p = (x, z)
repeat 4 times: w = gerstner(p); p = (x − w.dx, z − w.dz)
w = gerstner(p)  →  height = w.dy, normal = w.normal
```

This converges because ΣQ < 1. Skipping it makes the boat bob out of phase with the drawn water.

### 2.4 Acceptance tests

- For a known (x, z, t), `gerstner().dy` equals a hand-written Σ a·sin f to within 1e-12, and is finite.
- Inversion round-trip: take a grid point, displace it, and `waterAt(displaced.x, displaced.z).height` matches `dy` to within 1e-3.

---

## 3. Phase 2: Water rendering

### 3.1 Mesh

- A 240 m × 240 m plane with 400 × 400 segments (0.6 m spacing), laid in x/z.
- Each frame, snap the mesh position under the boat **to whole grid cells**: `round(boat.x / cell) · cell`. The shader works in world coordinates, so the waves stay fixed in the world, and snapping stops the vertices swimming.
- Vertex shader: compute `world = modelMatrix · position`, and store the grid coordinate `vGrid = world.xz`. Then add the Gerstner displacement plus the wake height (phase 5), and write `vWorld`.

### 3.2 Fragment shading (linear colour, with ACES tone mapping and sRGB output applied at the end)

1. Recompute the Gerstner normal and jacobian **per pixel** from `vGrid`; only 4 waves, so it is cheap. Combine with the wake slope: `n = normalize(n.x/n.y − wakeGx, 1, n.z/n.y − wakeGz)`.
2. Schlick fresnel with F0 = 0.02: `F = 0.02 + 0.98·(1 − max(n·v, 0))^5`.
3. Reflection `r = reflect(−v, n)`, with `r.y = abs(r.y)` so a ray never samples below the horizon. Colour it with `sky(r)`.
4. Water body colour (murky river): mix deep `(0.018, 0.035, 0.022)` into crest `(0.08, 0.10, 0.045)` by `clamp(height/0.5 + 0.5, 0, 1)`, then multiply by `0.5 + 0.5·max(n·sun, 0)`.
5. `col = mix(body, sky(r), F)`.
6. Crest whitening: `col += (0.3, 0.3, 0.27) · smoothstep(0.74, 0.62, jacobian)`.
7. Wake foam (phase 5).
8. Distance fog towards the horizon sky colour: `fog = 1 − exp(−(dist·0.009)^2)`, blending to `sky(normalize(−toCam.x, 0, −toCam.z))`, which hides the mesh edge.

### 3.3 Sky

A sky function shared by the water reflection and a large back-faced sky dome (radius 500, depth write off, following the camera):

```
col = mix(horizon (0.62, 0.66, 0.66), zenith (0.14, 0.32, 0.66), max(d.y, 0)^0.45)
s = max(d·sun, 0)
col += (1.0, 0.9, 0.75) · (s^900 · 30 + s^12 · 0.3)     // sun disc plus glow
```

Sun direction: normalize(0.45, 0.55, 0.7). Also add a directional light along that direction (intensity 2.5) and a hemisphere light (1.2) for the regular lit meshes.

### 3.4 Acceptance

The surface moves smoothly with no visible grid swimming, no mesh edge at the horizon, bright fresnel at grazing angles, and dark water looking down.

---

## 4. Phase 3: Rigid body with point buoyancy

### 4.1 State

`{ pos[3], vel[3], q[4], omega[3] }`, with omega as angular velocity in world space. `createBody(pos, yaw)` sets `q = [0, sin(yaw/2), 0, cos(yaw/2)]`.

### 4.2 Spec (data only, shared by the boat and debris)

`{ mass, inertia[3] (body-axis diagonal), points[][3] (body frame), area, maxDepth, offset, drag[3] (side, vertical, forward per point), angularDamping }`

Box inertia for w × h × l: `[m/12·(h²+l²), m/12·(w²+l²), m/12·(w²+h²)]`.

### 4.3 `stepBody(spec, body, dt, t, water, extra = [])`

```
force = (0, −mass·G, 0); torque = 0
for each sample point p:
  r = rotate(q, p); wp = pos + r
  s = water(wp.x, wp.z, t)                         // { height, normal }
  depth = s.height − wp.y + spec.offset
  if depth ≤ 0: skip
  buoyancy = s.normal · RHO·G·area·min(depth, maxDepth)
  vLocal = rotate(conj(q), vel + cross(omega, r))
  wet = min(depth / 0.2, 1)
  drag = rotate(q, −drag ⊙ vLocal · wet)           // per-axis linear drag in the body frame
  force += buoyancy + drag; torque += cross(r, buoyancy + drag)
for each [r, f] in extra: force += f; torque += cross(r, f)

vel += force/mass · dt;  pos += vel · dt           // semi-implicit Euler: velocity first
tauBody = rotate(conj(q), torque)
omega += rotate(q, tauBody ⊘ inertia) · dt
omega *= exp(−angularDamping · dt)
q += 0.5 · dt · quat(omega, 0) ⊗ q;  normalize(q)
```

Push buoyancy **along the water normal**, not straight up. That is what makes bodies drift down wave slopes and get shoved by wake crests.

Quaternion helpers: `rotate(q, v) = v + 2w·(q×v) + q×(2·(q×v))` (with q.xyz as the vector part), and `conj(q) = [−x, −y, −z, w]`.

### 4.4 Tuning maths (use this to pick constants for a new hull)

- Point stiffness `k = RHO·G·area`. Rest draft of the sample points: `mass / (RHO · area · pointCount)`.
- Heave frequency `ω = sqrt(pointCount·k / mass)`. Aim for about 1 to 1.5 Hz for a small boat.
- Critical damping `2·sqrt(pointCount·k·mass)`. Choose vertical drag for a damping ratio of about 0.3.
- At 1/120 s a stiffness with ω·dt < 0.2 is stable.

### 4.5 Acceptance tests (flat water: height 0, normal up)

- A body placed at y = −2 gains upward velocity after one step; a body at y = 5 gains downward velocity.
- Starting at y = 0.5 and run for 15 s, the boat ends with |vel.y| < 0.01 and stays upright (q.w > 0.999).

---

## 5. Phase 4: Boat

### 5.1 Spec (an 8 m water taxi)

| Field | Value |
|---|---|
| mass | 900 kg (hull, outboard, passengers) |
| inertia | box 1.6 × 1.2 × 8 m (raised to account for the canopy and passengers) |
| points | z ∈ {−3.2, −1.1, 1.1, 3.0}; x = ±0.5 (±0.35 at the bow station); y = −0.25 → 8 points |
| area | 0.95 m² per point |
| maxDepth | 0.6 m |
| offset | 0 |
| drag | side 600, vertical 700, forward 80 (N·s/m per point) |
| angularDamping | 0.5 |

Forward drag is far lower than side drag. That acts as the keel: the boat carves turns and heels into them instead of sliding sideways.

### 5.2 Thrust (outboard)

- Propeller at body (0, −0.45, −4.1). Thrust 4500 N at full throttle; reverse is −0.5 throttle. Maximum steer 0.5 rad.
- Apply thrust **only if the propeller is under water** (`water(prop).height > prop.y`).
- Direction in the body frame: `(sin(steer·0.5), 0, cos(steer·0.5)) · THRUST · throttle`, applied at the propeller point through `extra`. Being low and at the stern, it gives realistic bow-up squat and turning.
- **Sign check:** with the camera behind the boat looking along +z, screen-right is −x. The "right" key must give steer = +1, which pushes the stern towards +x so the bow swings towards −x. Verify on screen.
- Result: about 12.4 m/s (24 knots) top speed, and turning is possible from a standstill.

### 5.3 Controls

W/Up = throttle 1, S/Down = −0.5, A/Left and D/Right = steer −1/+1. Track held keys with a `Set` of `KeyboardEvent.code`.

### 5.4 Acceptance test

20 s at full throttle with steer 0.3 on the real waves: the boat stays at −0.8 < y < 0.8 and reaches a horizontal speed above 4 m/s.

---

## 6. Phase 5: Wake (felt by the physics, drawn by the GPU)

### 6.1 Source ring buffer

`WAKE = { count: 64, interval: 0.1 s, wavelength: 2.2 m, width: 0.9 m, decay: 2.5 s, amplitude: 0.12 m, fullSpeed: 8 m/s }`

Each source is `[x, z, emitTime, speed]`, and speed 0 means an empty slot. On every physics step, call `emitWake(wake, boat.x, boat.z, horizontalSpeed, t)`. It emits only if speed ≥ 0.3 and `t − lastEmit ≥ interval − 1e-9`. That epsilon matters: without it, floating-point sums of 1/120 sometimes skip an emission.

### 6.2 Ring packet from one source (age τ = t − emitTime)

```
R = 0.7 + (speed/3)·τ                    // ring front radius; 0.7 = half the beam
u = (r − R)/width;  skip if |u| > 3
A = amplitude · min(speed/fullSpeed, 1.2) · exp(−τ/decay) / sqrt(1 + R)
h += A · exp(−u²) · sin(K·(r − R))       // K = 2π/wavelength
dh/dr = A·exp(−u²)·(K·cos(K(r−R)) − (2u/width)·sin(K(r−R)))
grad += dh/dr · (p − source)/r
```

**Why speed/3:** a moving source of expanding rings forms a V with half-angle asin(ringSpeed/boatSpeed). Real deep-water wakes hold 19.47° (the Kelvin angle) at every speed, and asin(1/3) = 19.47°. So the correct angle comes without a dispersive solver.

### 6.3 Combining with the waves

`waterAt(x, z, t, wake, minAge = 0)`: after the Gerstner inversion gives grid point p, add `wakeAt(p).h` to the height, and fold the gradient into the normal as `normalize(n.x/n.y − gx, 1, n.z/n.y − gz)`.

- **The boat samples with minAge = 1 s**, so it is not lifted by the ring it is making right now (that would be a feedback loop). Debris samples with minAge = 0, so it feels the bow wave.

### 6.4 GPU side

- Upload the 64 sources as a `vec4` uniform array each frame. Write a GLSL `wake(p)` returning `(h, dh/dx, dh/dz, foam)` that mirrors the CPU maths, with constants injected from `WAKE`.
- **Evaluate `wake()` in the vertex shader** and pass it to the fragment shader as a varying. Evaluating 64 sources per pixel is far more work than per vertex, for nearly the same look.
- Foam trail (GPU only): per source, `foam += power · exp(−τ/1.8) · exp(−r²/(0.5 + 0.35τ)²) · step(0.25, τ)`. Add crest foam `0.45 · smoothstep(0.05, 0.12, h)`, then break it up with two octaves of value noise (scales 2.3 and 7.1, drifting with time). Final: `mix(col, (0.7, 0.72, 0.66), 0.85 · smoothstep(1 − foam, 1.2 − foam, grain))`.

### 6.5 Keep water out of the boat interior

The water is one continuous plane, so it passes straight through any boat whose inside is modelled: an open hull, a cockpit, a cabin, or a deck below the waterline. The water's shape is also what the physics uses, so fix this **only in rendering**; never move or cut the water surface itself. Buoyancy is unaffected either way.

Pick the method by where the camera can be:

| Method | Works when | Fails when |
|---|---|---|
| A. Depth-only lid (default) | The camera stays outside the hull opening (third-person chase or orbit) | The camera goes below the lid, inside the boat (first-person, seated passenger, cabin view) |
| B. Interior clip volume in the water shader | Any camera position, including inside the cabin | Only as accurate as the interior shape you describe |

Use A for a third-person game, and add B as soon as any camera can enter the boat. Both can run together.

#### A. Depth-only lid (what the prototype uses)

1. **Mask shape.** A mesh that exactly covers every opening where you could see down into the hull: the gunwale outline of an open boat, a cockpit well, and any hatches. It must sit **on the opening's edge**, not above it. Then every line of sight that crosses it is heading into the interior, where the real hull walls would hide the outside water anyway, so masking is exact. Inset it 1 to 2 cm from the rim so it never shows past the hull edge or flickers against the hull (z-fighting).
2. **Material.** Colour writes off, depth writes and depth test on, double-sided, no lighting. In three.js that is `new MeshBasicMaterial({ colorWrite: false, side: DoubleSide })`.
3. **Draw order: boat → mask → water.** In three.js set `renderOrder` to 0 for the boat meshes, 1 for the mask, and 2 for the water. The boat's interior (floor, seats) draws first and stays visible. The mask then writes a nearer depth over the opening, so water fragments behind it fail the depth test.
4. **Parenting.** Make the mask a child of the boat so it follows every heave, pitch and roll. Exclude it from shadow casting, raycasts or picking, and collision.
5. **Procedurally built hull (like the prototype):** build the mask from the same vertices as the hull, as a strip between the port and starboard gunwale vertices at each station. It then matches the rim exactly.
6. **Imported model (glTF, FBX):** have the artist add a mesh node named `WaterMask` that caps each opening at the rim. At load time, find it by name, swap its material for the depth-only one, and set its render order. If the model has no mask, generate one: take the boat's top outline (from the artist, or by projecting the hull's top edge loop) and triangulate it at gunwale height. Also check the model is in metres, has +z forward, and has its origin where the physics puts the centre of mass (see section 1).
7. **Anything you draw after the water** (particles, transparent glass, spray) is also hidden behind the mask. Draw those before the mask, or keep them out of the opening.

Why depth and not the stencil buffer: a stencil mask hides water by screen position alone. From a low camera, a wave crest *in front of* the boat would then be wrongly cut out. The depth test keeps nearer water, so it gets that case right.

#### B. Interior clip volume in the water shader

1. Describe the interior in the **boat's local frame** as simple solids: an outline that tapers to the bow and runs from keel height to gunwale height, or one to three boxes or capsules for a cabin model. Reuse the hull's half-width function when the hull is procedural. For imported models, have the artist add simple named volume nodes (for example `InteriorVolume_*`) and read their bounds at load time.
2. Every frame, upload the boat's world-to-local matrix (`inverse(boat.matrixWorld)`) as a uniform. For several boats, upload an array of matrices plus a boat count.
3. In the water fragment shader:

```glsl
uniform mat4 uBoatInv;
vec3 lp = (uBoatInv * vec4(vWorld, 1.0)).xyz;
if (lp.z > STERN_Z && lp.z < BOW_Z && lp.y > KEEL_Y && lp.y < GUNWALE_Y
    && abs(lp.x) < halfWidth(lp.z) - 0.02) discard;
```

4. `discard` skips both colour and depth for those fragments, so render order no longer matters for this method.
5. Cost: one matrix multiply and a few comparisons per water pixel per boat. Test it against the frame-time budget in section 10.

#### Acceptance checks (visual)

- Orbit the full circle and full pitch range at rest: no water visible on the floor or seats, and no gap between the hull rim and the outside water.
- Put the camera low beside the boat with a wave crest between camera and hull: the crest in front stays visible (this catches a stencil-style mistake).
- Turn hard at full throttle so the boat heels towards the water and the wake passes: the interior stays dry, and the foam trail does not show inside the hull.
- If the camera can go inside (method B): from a seated eye position, look down at the floor and out over the side. The floor is dry, and the water outside is drawn right up to the hull.

### 6.6 Acceptance tests

- An empty wake returns h = gx = gz = 0.
- The analytic gradient matches central finite differences (e = 1e-5) to within 1e-4, at a point with |h| > 1e-3.
- Emissions are rate-limited, and after `count` emissions the slot index wraps and overwrites the oldest.
- 30 s of full throttle and full steer (tight circles through its own wake) with minAge 1: the boat stays afloat and the quaternion stays finite.

---

## 7. Phase 6: Floating debris

### 7.1 `floaterSpec([w, h, l], density)`

```
mass = w·h·l·density; area = w·l/4
points = 4 corners at the CENTRE height: (±w/2, 0, ±l/2)
maxDepth = h; offset = h/2
drag = 900·area on all three axes; angularDamping = 1
```

Sample points at the centre height with `offset = h/2` give the right buoyancy for an upright box (rest submerged depth = density·h/1000). They also **cannot capsize**. With points at the bottom corners, a square log of density 650 is genuinely unstable and tumbles into chaos under point sampling.

### 7.2 Types (40 in total, cycling through the types)

| Type | Dims (m) | Density | Colour | Mesh |
|---|---|---|---|---|
| Driftwood | 0.35 × 0.35 × 3 | 650 | 0x5a3d24 | cylinder along z |
| Crate | 0.6 × 0.45 × 0.8 | 350 | 0x9c7a4c | box |
| Coconut | 0.22 cube | 550 | 0x4f5a26 | sphere |
| Mooring buoy | 0.5 cube | 150 | 0xe8631c | sphere |
| Jerrycan | 0.25 × 0.35 × 0.18 | 200 | 0x2c64c8 | box |

Spawn at x ∈ [−25, 25], z ∈ [6, 76] with a random yaw. Each frame, anything more than 90 m from the boat respawns 40 to 80 m ahead and up to ±30 m to the side.

### 7.3 Boat pushes debris (`pushAside(boat, body, radius)`)

Seen from above, the hull is a capsule from body (0, 0, −4) to (0, 0, 3.6) with radius 0.75, and each floater is a circle of radius max(w, l)/2. If they overlap:
- move the floater out along the separating normal;
- if their relative normal velocity is negative, remove 1.2× of it (a restitution of 0.2).

The push is one-way; the boat is not slowed.

### 7.4 Physics loop per step

Step the boat, emit wake, then for each floater `stepBody(spec, body, STEP, t, debrisWaterSampler)` followed by `pushAside`.

### 7.5 Acceptance tests

- A crate (0.6 × 0.45 × 0.8, density 350) settles at y = h/2 − (density/1000)·h to within 5 mm on flat water.
- `pushAside` moves a floater that sits inside the hull to at least `HULL_RADIUS + radius` from the axis, and returns false on a second call.
- A crate 4 m from a fresh speed-8 source shows a peak |vel.y| over 4 s at least 5× that on calm water.

---

## 8. Phase 7: Orbit chase camera

- State: `orbit = { yaw: 0, pitch: 0.33, distance: 15 }`, plus a smoothed `camHeading`.
- Each frame: `heading = atan2(forward.x, forward.z)`, where forward is the boat's flattened +z axis. Ease towards it along the shortest arc: `camHeading += wrap(heading − camHeading) · (1 − exp(−dt·2.5))`, with `wrap(a) = atan2(sin a, cos a)`.
- Place the camera **from its angles** (never lerp its position, or a large orbit cuts through the hull): `a = camHeading + orbit.yaw`, target = boat + (0, 1, 0), position = target + (−sin a·cos pitch·dist, sin pitch·dist, −cos a·cos pitch·dist). Look at the target, and move the sky dome to the camera.
- Mouse controls:
  - **Drag:** set an explicit `dragging` flag on pointerdown and clear it on pointerup/pointercancel; also call `setPointerCapture`. `yaw −= movementX·0.006`, and `pitch = clamp(pitch + movementY·0.006, 0.05, 1.45)`.
  - **Wheel:** use a non-passive listener with `preventDefault`; `distance = clamp(distance·exp(deltaY·0.001), 5, 80)`.
  - **Double-click** resets to the defaults.
  - Set the canvas to `touch-action: none` so touch drags work.

Do not rely on `hasPointerCapture` as the drag state: synthetic or automated events never get capture, and some browsers drop it.

---

## 9. Main loop order

```
dt = min(realDelta, 0.1); acc += dt
while acc ≥ STEP:
  stepBoat(boat, STEP, t, input, (x, z, t) => waterAt(x, z, t, wake, 1))
  emitWake(wake, boat.x, boat.z, hypot(vel.x, vel.z), t)
  for each debris: stepBody(...); pushAside(...)
  t += STEP; acc −= STEP
uniforms.uTime = t; upload the wake sources
sync mesh transforms; snap the water mesh; recycle far debris
update the camera; sky dome to the camera; render
```

---

## 10. Final verification checklist

1. All unit tests pass (12 in the prototype).
2. Idle: the boat heaves and pitches in step with the drawn waves, with no visible gap or clipping between hull and water, and no water inside the hull from any camera angle (section 6.5 checks).
3. Full throttle: about 12.4 m/s, bow lifts slightly, the V wake opens at about 19.5° behind the boat, and a foam trail follows the propeller.
4. Turning: the boat heels into the turn, and crossing its own wake visibly rocks it.
5. Debris: logs sit low, buoys ride high, everything bobs and tilts as the wake reaches it, and the boat shoves debris aside.
6. The camera orbits, zooms, and resets, and never goes below the water.
7. Frame budget: check **script time per frame** (for example with the Long Animation Frames API), not raw FPS. The prototype used about 5 to 6 ms of script per frame. Embedded or unfocused browser tabs throttle `requestAnimationFrame`, so their FPS numbers are meaningless.

---

## 11. Pitfalls already hit (avoid repeating them)

| Symptom | Cause | Fix |
|---|---|---|
| Boat bobs out of sync with the drawn water | Sampled height at (x, z) without undoing the Gerstner sideways shift | Fixed-point inversion (2.3) |
| Wake emission occasionally skipped | Floating-point sums of 1/120 fall just short of 0.1 | `interval − 1e-9` |
| Boat jitters or climbs its own wave | Buoyancy sampled rings emitted this instant under the hull | minAge = 1 s for the boat |
| Water visible inside the boat | Water plane passes through the open hull | Depth-only lid on the hull rim, render order boat → lid → water (6.5 A); clip volume in the water shader if the camera can go inside (6.5 B) |
| Wave crest in front of the boat disappears | Hull masked by screen area (stencil) instead of depth | Depth-only lid, or the shader clip volume |
| Debris flips chaotically | Bottom-corner sample points on a near-neutral box are genuinely unstable | Centre-height points with `offset = h/2` |
| Top speed about 28 knots | Forward drag scales with the wet fraction, and the boat sits high | Forward drag 80, not 50 |
| Browser shows the old behaviour after edits | Static server revalidation serves a cached module | Hard reload, or disable the cache in dev tools |
| `node --test src/` fails on Node 22 | A directory argument is not accepted | `node --test src/*.test.js` |
| Mouse drag works for a user but not in automation | Drag state tied to pointer capture | Explicit `dragging` flag |

---

## 12. Deliberate simplifications (upgrade paths)

| Simplification | Limit | Upgrade when |
|---|---|---|
| 4 Gerstner waves | Pattern repeats and looks mechanical at scale | Use an FFT (Tessendorf) spectrum for open ocean |
| Point-sampled buoyancy | No true submerged volume, so heel and pitch at speed are approximate | Integrate hull slices or triangles against the surface |
| Linear drag relative to still water | Bodies do not ride the waves' orbital currents; no planing lift | Add orbital velocity to the drag, plus quadratic and planing terms |
| Ring-superposition wake | No reflection off jetties or banks, no interference with obstacles | A GPU heightfield wave-equation simulation around the boat |
| Gyroscopic term ignored | Wrong only for fast spinning | Add ω × (Iω) if bodies spin fast |
| Debris cannot capsize | Logs never roll over | Corner sample points, plus smaller timesteps |
| One-way circle-versus-capsule push | Heavy debris does not slow the boat; debris passes through debris | Two-way impulses, then debris-to-debris collision |
| Wake per vertex | Slightly softer wake highlights up close | Per pixel on high-end GPUs, or a finer mesh near the camera |

---

## 13. Porting to another engine

The physics modules are engine-independent. Port them line for line, then:

- **Unity (C#):** run `stepBody` in `FixedUpdate` with `Time.fixedDeltaTime = 1/120`, or call it from your own accumulator. Write the Gerstner and wake maths in HLSL for a custom water shader, and pass the wake sources as a `Vector4[]` through `Material.SetVectorArray`. Unity is left-handed with +z forward: re-check the steering sign and the cross products.
- **Godot 4:** GDScript or C# for the physics; a `ShaderMaterial` spatial shader for the water (`VERTEX` displacement, `NORMAL` from the analytic normal). Pass the wake as a `uniform vec4 wake[64]`.
- **Babylon.js or PlayCanvas:** the three.js code maps almost one-to-one; use `ShaderMaterial` and the same GLSL.
- **Hull mask (6.5) per engine:**
  - *Unity:* the mask shader uses `ColorMask 0` and `ZWrite On`, with the mask material's render queue between the boat and the water (for example boat 2000, mask 2001, water 2002; or leave water in the Transparent queue).
  - *Babylon.js:* `material.disableColorWrite = true`; make the mask draw after the boat and before the water in the same rendering group (separate groups clear depth by default).
  - *Godot 4:* spatial shaders have no simple colour-mask switch, so prefer method B (the clip volume with `discard` in the water shader); it avoids render-order issues entirely.
- Whatever the engine, keep the rule that **one wave parameter list feeds both CPU and GPU**, and the physics timestep stays fixed and independent of frame rate.
