// @lat: [[lat.md/unit-models#Unit models#Team paint]]
import * as THREE from 'three';

// The team's paint: how every model on the field gets its side's colour.

// Clone a GLB per unit (SkeletonUtils handles skinned meshes) and recolor its
// materials: each rule lerps matching materials toward a color. `'*'` matches
// every material — which is what the current model pack needs, since all of its
// GLBs ship a single atlas material (`PaletteMaterial001`) rather than the named
// `Swat`/`Main` slots the rules were originally written against. Matching by
// those old names silently tinted nothing, so both sides rendered identical.
// rim: how strongly the outline glows (1 = like every live unit). camo: blotches per model length, 0 = plain
export type TintRule = { materials: string[], color: string, strength: number, rim?: number, camo?: number };

const PAINT_HEAD = `uniform vec3 uTeam;
uniform float uPaint;
uniform float uRim;
uniform float uCamo;
varying vec3 vCoat;
float coatHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float blotch(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(coatHash(i), coatHash(i + vec3(1,0,0)), f.x), mix(coatHash(i + vec3(0,1,0)), coatHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(coatHash(i + vec3(0,0,1)), coatHash(i + vec3(1,0,1)), f.x), mix(coatHash(i + vec3(0,1,1)), coatHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;
// Paint a model in its team's colour and lift it off the ground it stands on.
//
// The pack's GLBs ship metallicFactor 0.4 and the scene has no environment map,
// so 40% of every surface was reflecting pure black; multiplying a tint into
// that left soldiers as dark silhouettes and tanks as grey-green lumps, and the
// ground ring was the only thing telling the sides apart. Now: no metalness, and
// instead of multiplying, the atlas's LUMINANCE is kept as shading and the team
// colour supplies the hue, so panel lines and webbing survive while the hull
// reads blue or red at a glance. The rim term outlines each unit against the
// turf the way a backlight would (a fragment term, no extra light or pass).
//
// Paint is not a filter over the lens, though: one hue over everything made toy
// soldiers of them. The coat goes on in camouflage (three shades of the team's
// colour) and stops where a painter would: rubber, tracks and gun metal stay
// dark, and a tailored soldier says for every vertex what stays his own.
export const withTeamPaint = (mat: THREE.Material, { color, strength, rim: glow = 1, camo = 0 }: TintRule): THREE.Material => {
    const m = mat as THREE.MeshStandardMaterial;
    if (!m.isMeshStandardMaterial) return mat;
    m.metalness = 0;
    m.roughness = Math.max(0.62, m.roughness);
    const uTeam = { value: new THREE.Color(color) };
    const uPaint = { value: strength };
    const uRim = { value: glow };
    const uCamo = { value: camo };
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (shader, renderer) => {
        prev?.call(m, shader, renderer);
        shader.uniforms.uTeam = uTeam;
        shader.uniforms.uPaint = uPaint;
        shader.uniforms.uRim = uRim;
        shader.uniforms.uCamo = uCamo;
        shader.vertexShader = 'varying vec3 vCoat;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCoat = position;');
        shader.fragmentShader = PAINT_HEAD + shader.fragmentShader
            .replace('#include <color_fragment>', `#include <color_fragment>
                vec3 bare = diffuseColor.rgb;
                float paintLum = sqrt(max(0.0, dot(bare, vec3(0.299, 0.587, 0.114))));
                float hi = max(bare.r, max(bare.g, bare.b)), lo = min(bare.r, min(bare.g, bare.b));
                float rubber = (1.0 - smoothstep(0.24, 0.34, paintLum)) * (1.0 - smoothstep(0.3, 0.5, (hi - lo) / max(hi, 0.001)));
                vec3 coat = uTeam * (0.32 + 1.15 * paintLum);
                if (uCamo > 0.0) {
                    float a = blotch(vCoat * uCamo), b = blotch(vCoat * uCamo * 1.3 + 7.3);
                    coat *= mix(1.0, 0.56, smoothstep(0.5, 0.54, a));
                    coat = mix(coat, mix(coat, vec3(dot(coat, vec3(0.34))), 0.45) * 1.35, smoothstep(0.56, 0.6, b) * (1.0 - smoothstep(0.5, 0.54, a)));
                }
                #ifdef USE_COLOR_ALPHA
                    // Tailored (soldier.ts): every vertex says how much
                    // of the coat it takes. Above 1.5 it is a lamp and takes none (machines.ts)
                    float lamp = step(1.5, vColor.a);
                    diffuseColor.rgb = mix(bare, coat, uPaint * vColor.a * (1.0 - lamp));
                #else
                    diffuseColor.rgb = mix(bare * 1.5, coat, uPaint * (1.0 - 0.8 * rubber));
                #endif`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6);
                #ifdef USE_COLOR_ALPHA
                    totalEmissiveRadiance += bare * lamp * 1.8;
                    rim *= (0.3 + 0.7 * vColor.a) * (1.0 - lamp); // the glow belongs to the coat, not to webbing and rags
                #endif
                totalEmissiveRadiance += mix(uTeam, vec3(1.0), 0.35) * rim * 0.55 * uRim;`);
    };
    m.customProgramCacheKey = () => 'teampaint';
    m.userData.paint = uPaint;
    m.userData.rim = uRim;
    return m;
};

// Tinted materials are shared across every unit that wants the same look —
// a battle of 80 units used to allocate ~4 cloned materials each.
export const coatKey = (r: TintRule) => [r.color, r.strength, r.rim, r.camo].join();
const TINT_CACHE = new Map<string, THREE.Material>();
// A tank's hull is skinned and its gun is not: one material for both would look
// its program up again on every step from one to the other.
export const tintedMaterial = (base: THREE.Material, rule: TintRule, skinned: boolean): THREE.Material => {
    const key = `${base.uuid}|${coatKey(rule)}|${skinned}`;
    let m = TINT_CACHE.get(key);
    if (!m) {
        m = withTeamPaint(base.clone(), rule);
        TINT_CACHE.set(key, m);
    }
    return m;
};
