import * as THREE from "three";

/**
 * Edits to three.js's own shader chunks, made once when the module loads so
 * every material picks them up, patched or not.
 */
const chunk = THREE.ShaderChunk as Record<string, string>;

function edit(name: string, from: string, to: string) {
  if (!chunk[name].includes(from)) throw new Error(`three.js changed ${name}`);
  chunk[name] = chunk[name].replace(from, to);
}

/**
 * Soft shadows that sharpen where an object touches the ground. First look for
 * what blocks the light, then blur by how far away it is. shadowRadius holds
 * how fast blur grows with that distance, in map widths per unit of depth.
 */
const SOFT_SHADOW = /* glsl */ `
  // How much sun reached this spot, kept for light that shines through things.
  float kbSun = 1.0;
  float kbSoft( sampler2D shadowMap, vec2 size, float spread, vec3 c, vec3 dx, vec3 dy ) {
    #if NUM_DIR_LIGHT_SHADOWS > 1
      const int SEEK = 8;
      const int TAPS = 16;
    #else
      const int SEEK = 5;
      const int TAPS = 9;
    #endif
    // Slope of the lit surface across the map, so wide blurs do not shade it with itself.
    float det = dx.x * dy.y - dx.y * dy.x;
    vec2 tilt = abs( det ) < 1e-14 ? vec2( 0.0 ) : vec2( dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z ) / det;
    tilt = clamp( tilt, vec2( -0.7 ), vec2( 0.7 ) );
    float phi = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853;
    float texel = 1.0 / size.x;
    float reach = max( spread * 0.12, texel * 2.0 );
    float sum = 0.0;
    float hits = 0.0;
    for ( int i = 0; i < SEEK; i ++ ) {
      float a = float( i ) * 2.3999632 + phi;
      vec2 o = vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + 0.5 ) / float( SEEK ) ) * reach;
      float d = textureLod( shadowMap, c.xy + o, 0.0 ).r;
      if ( d < c.z + min( dot( tilt, o ), 0.0 ) ) { sum += d; hits += 1.0; }
    }
    if ( hits < 0.5 ) return 1.0;
    float wide = clamp( ( c.z - sum / hits ) * spread, texel * 1.1, reach );
    float lit = 0.0;
    for ( int i = 0; i < TAPS; i ++ ) {
      float a = float( i ) * 2.3999632 + phi;
      vec2 o = vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + 0.5 ) / float( TAPS ) ) * wide;
      lit += step( c.z + dot( tilt, o ), textureLod( shadowMap, c.xy + o, 0.0 ).r );
    }
    return lit / float( TAPS );
  }

  float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
    vec3 c = shadowCoord.xyz / shadowCoord.w;
    vec3 dx = dFdx( c );
    vec3 dy = dFdy( c );
    c.z += shadowBias;
    vec2 e = abs( c.xy - 0.5 );
    float edge = max( e.x, e.y );
    if ( edge > 0.5 || c.z > 1.0 ) return 1.0;
    float s = kbSoft( shadowMap, shadowMapSize, shadowRadius, c, dx, dy );
    kbSun = mix( 1.0, s, shadowIntensity * smoothstep( 0.5, 0.45, edge ) );
    return kbSun;
  }
`;

/** On High the sun has a sharp map near the car and a wide one behind it. */
const CASCADES = /* glsl */ `
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
    getDirectionalLightInfo( directionalLights[ 0 ], directLight );
    if ( receiveShadow ) {
      vec2 e = abs( vDirectionalShadowCoord[ 0 ].xy - 0.5 );
      float blend = smoothstep( 0.4, 0.46, max( e.x, e.y ) );
      float near = 1.0;
      float far = 1.0;
      directionalLightShadow = directionalLightShadows[ 0 ];
      if ( blend < 1.0 ) near = getShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] );
      directionalLightShadow = directionalLightShadows[ 1 ];
      if ( blend > 0.0 ) far = getShadow( directionalShadowMap[ 1 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 1 ] );
      kbSun = mix( near, far, blend );
      directLight.color *= kbSun;
    }
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  #else
`;

let done = false;
export function installChunks() {
  if (done) return;
  done = true;
  const pars = chunk.shadowmap_pars_fragment;
  // The published build strips comments and blank lines, so match loosely.
  const from = pars.search(/#else[^\n]*\s*float getShadow\(/);
  const to = from + pars.slice(from).search(/#endif\s*#if NUM_POINT_LIGHT_SHADOWS/);
  if (from < 0 || to <= from) throw new Error("three.js changed shadowmap_pars_fragment");
  chunk.shadowmap_pars_fragment = `${pars.slice(0, from)}#else\n${SOFT_SHADOW}\n${pars.slice(to)}`;
  const lights = chunk.lights_fragment_begin;
  const loop = lights.indexOf("#pragma unroll_loop_start", lights.indexOf("DirectionalLightShadow directionalLightShadow;"));
  const end = lights.indexOf("#pragma unroll_loop_end", loop);
  if (loop < 0 || end < 0) throw new Error("three.js changed lights_fragment_begin");
  const after = end + "#pragma unroll_loop_end".length;
  chunk.lights_fragment_begin = `${lights.slice(0, loop)}${CASCADES}${lights.slice(loop, after)}\n#endif${lights.slice(after)}`;
  // Invalid or endless brightness would spread through bloom, so stop it here.
  edit("opaque_fragment", "vec4( outgoingLight,", "vec4( min( max( outgoingLight, vec3( 0.0 ) ), vec3( 60.0 ) ),");
  // Lit surfaces stay under the bloom threshold of 2, so only real light sources glow.
  chunk.opaque_fragment = `#if defined( STANDARD ) || defined( LAMBERT )
    float kbPeak = max( outgoingLight.r, max( outgoingLight.g, outgoingLight.b ) );
    if ( kbPeak > 1.2 ) outgoingLight *= ( 1.2 + 0.7 * ( 1.0 - exp( ( 1.2 - kbPeak ) / 0.7 ) ) ) / kbPeak;
  #endif
  ${chunk.opaque_fragment}`;
}
installChunks();
