import { Vector2, Vector3, Euler, Quaternion, Color, Mesh } from '../engine/index.js';
import { SRGBColorSpace } from '../engine/math/index.js';
import { ShaderModule, UniformBlock, Material, commonModule } from '../engine/webgpu.js';
import { G } from '../core/Globals.js';
import { LAYERS } from '../core/SceneRenderer.js';
import { Noise2D } from '../util/Noise.js';
import { sampleIslandField, sampleIslandCode, seaDistance } from '../islands/IslandGen.js';
import {
	mulberry32, createPalmFrondTexture, createFernFrondTexture, createLeafClusterTexture,
	createCypressFoliageTexture, createBananaLeafTexture, createSpanishMossTexture, leanTree,
} from './FloraTextures.js';
import {
	FLORA_RECORD, createInstancedFlora, palmLeanOf,
	buildPalm, buildTreeFern, buildBroadleaf, buildTropicalBanana,
	buildMangrove, buildBaldCypress, buildSpanishMoss,
	buildShrub, buildFern, buildCalamites, buildSedge,
	buildReedStand, buildLilyPadCluster, buildCypressKnees,
	buildDeadSnag, buildFallenLog, buildBoulder, buildCoconut,
} from './FloraGeometry.js';
import { bakeImposters } from './Imposter.js';

const TAU = Math.PI * 2;
const MACRO_CELL = 64; // m, canopy & landmark trees
const MICRO_CELL = 24; // m, understory, swamp props, lily pads, boulders

// isle23 LOD hand-over constants (its Flora.js): width / jitter of the
// screen-door cross-fade between the simplified band and the imposter band,
// and the routing margin that keeps both bands populated across the fade.
const LOD_BAND = 0.2, LOD_BAND_MIN = 2.5, LOD_JITTER = 0.08, LOD_MARGIN = 4;

const sstep = ( a, b, x ) => {

	const t = Math.min( 1, Math.max( 0, ( x - a ) / ( b - a ) ) );
	return t * t * ( 3 - 2 * t );

};

function hashCell( cx, cz, salt ) {

	let h = ( Math.imul( cx | 0, 73856093 ) ^ Math.imul( cz | 0, 19349663 ) ^ Math.imul( salt | 0, 83492791 ) ) >>> 0;
	h = Math.imul( h ^ ( h >>> 15 ), 2246822507 );
	h = Math.imul( h ^ ( h >>> 13 ), 3266489909 );
	return ( h ^ ( h >>> 16 ) ) >>> 0;

}

const TIERS = {
	high: {
		macroRadius: 880, nearTree: 143, microRadius: 195, nearUnder: 57, density: 1.0,
		impAtlas: 2048, impScale: 1.0,
		cap: {
			palmNear: 1200, palmFar: 4800,
			treefernNear: 840, treefernFar: 3520,
			broadleafNear: 1620, broadleafFar: 7600,
			bananaNear: 950, bananaFar: 3120,
			mangroveNear: 980, mangroveFar: 3640,
			cypressNear: 600, cypressFar: 2400,
			mossNear: 850,
			snagNear: 260, snagFar: 900,
			shrubNear: 3520, shrubFar: 7820,
			fernNear: 3900, fernFar: 7360,
			sedgeNear: 2200, sedgeFar: 5200,
			reedNear: 1800, reedFar: 3400,
			lilyNear: 1400, lilyFar: 2600,
			calamites: 1400, knees: 1400, log: 650, boulder: 2470, coconut: 1000,
		},
	},
	balanced: {
		macroRadius: 760, nearTree: 120, microRadius: 165, nearUnder: 47, density: 0.88,
		impAtlas: 2048, impScale: 0.85,
		cap: {
			palmNear: 950, palmFar: 3600,
			treefernNear: 630, treefernFar: 2720,
			broadleafNear: 1220, broadleafFar: 5800,
			bananaNear: 720, bananaFar: 2340,
			mangroveNear: 750, mangroveFar: 2860,
			cypressNear: 460, cypressFar: 1850,
			mossNear: 640,
			snagNear: 200, snagFar: 700,
			shrubNear: 2640, shrubFar: 5950,
			fernNear: 3000, fernFar: 5600,
			sedgeNear: 1700, sedgeFar: 3900,
			reedNear: 1400, reedFar: 2600,
			lilyNear: 1050, lilyFar: 1950,
			calamites: 1050, knees: 1050, log: 500, boulder: 1870, coconut: 750,
		},
	},
	light: {
		macroRadius: 350, nearTree: 90, microRadius: 122, nearUnder: 35, density: 0.68,
		impAtlas: 1024, impScale: 0.5,
		cap: {
			palmNear: 550, palmFar: 2200,
			treefernNear: 390, treefernFar: 1680,
			broadleafNear: 720, broadleafFar: 3400,
			bananaNear: 420, bananaFar: 1430,
			mangroveNear: 470, mangroveFar: 1760,
			cypressNear: 290, cypressFar: 1150,
			mossNear: 360,
			snagNear: 120, snagFar: 420,
			shrubNear: 1520, shrubFar: 3570,
			fernNear: 1720, fernFar: 3360,
			sedgeNear: 1000, sedgeFar: 2400,
			reedNear: 850, reedFar: 1600,
			lilyNear: 620, lilyFar: 1200,
			calamites: 650, knees: 650, log: 320, boulder: 1170, coconut: 450,
		},
	},
};

const FLORA_WGSL = /* wgsl */`
fn floraQuatRotate( q: vec4f, v: vec3f ) -> vec3f {
	let t = 2.0 * cross( q.xyz, v );
	return v + q.w * t + cross( q.xyz, t );
}

fn floraHash21( p: vec2f ) -> f32 {
	var p3 = fract( vec3f( p.xyx ) * 0.1031 );
	p3 += dot( p3, p3.yzx + 33.33 );
	return fract( ( p3.x + p3.y ) * p3.z );
}

fn floraVnoise( p: vec2f ) -> f32 {
	let i = floor( p );
	let f = fract( p );
	let u = f * f * ( 3.0 - 2.0 * f );
	let a = floraHash21( i );
	let b = floraHash21( i + vec2f( 1.0, 0.0 ) );
	let c = floraHash21( i + vec2f( 0.0, 1.0 ) );
	let d = floraHash21( i + vec2f( 1.0, 1.0 ) );
	return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y );
}

fn floraHash31( p: vec3f ) -> f32 {
	var p3 = fract( p * 0.1031 );
	p3 += dot( p3, p3.zyx + 31.32 );
	return fract( ( p3.x + p3.y ) * p3.z );
}

fn floraNoise3( p: vec3f ) -> f32 {
	let i = floor( p );
	let f = fract( p );
	let u = f * f * ( 3.0 - 2.0 * f );
	let n000 = floraHash31( i );
	let n100 = floraHash31( i + vec3f( 1.0, 0.0, 0.0 ) );
	let n010 = floraHash31( i + vec3f( 0.0, 1.0, 0.0 ) );
	let n110 = floraHash31( i + vec3f( 1.0, 1.0, 0.0 ) );
	let n001 = floraHash31( i + vec3f( 0.0, 0.0, 1.0 ) );
	let n101 = floraHash31( i + vec3f( 1.0, 0.0, 1.0 ) );
	let n011 = floraHash31( i + vec3f( 0.0, 1.0, 1.0 ) );
	let n111 = floraHash31( i + vec3f( 1.0, 1.0, 1.0 ) );
	return mix( mix( mix( n000, n100, u.x ), mix( n010, n110, u.x ), u.y ), mix( mix( n001, n101, u.x ), mix( n011, n111, u.x ), u.y ), u.z );
}

// Static Bayer 4x4 threshold in (0, 1) for clean, non-flickering LOD hand-over (isle23)
fn floraBayer4( pixel: vec2f ) -> f32 {
	let p = vec2u( pixel );
	let x0 = p.x & 1u; let x1 = ( p.x >> 1u ) & 1u;
	let y0 = p.y & 1u; let y1 = ( p.y >> 1u ) & 1u;
	let v = ( ( x0 ^ y0 ) << 3u ) | ( y0 << 2u ) | ( ( x1 ^ y1 ) << 1u ) | y1;
	return ( f32( v ) + 0.5 ) / 16.0;
}

// octahedral normal decoding (Imposter.js' encoder pair, from isle23)
fn floraOct( e: vec2f ) -> vec3f {
	let f = e * 2.0 - 1.0;
	var n = vec3f( f.x, 1.0 - abs( f.x ) - abs( f.y ), f.y );
	let t = max( -n.y, 0.0 );
	n.x += select( t, -t, n.x >= 0.0 );
	n.z += select( t, -t, n.z >= 0.0 );
	return normalize( n );
}
`;

// Convert one of this tree's full FloraBuilder models into the built-model
// shape isle23's imposter baker consumes: per-vertex data = [sway, 0,
// foliage flag, AO]. Foliage = textured surface (uv.x <= 1.5 here) or a
// billboard leaf card; AO is a height ramp (this tree's builders carry no
// per-vertex AO — the baker only needs a plausible vertical gradient).
function adaptBuild( b ) {

	const n = b.n;
	const pos = new Float32Array( b.pos ), uv = new Float32Array( b.uv ), flora = new Float32Array( b.flora );
	let y0 = Infinity, y1 = - Infinity;
	for ( let i = 0; i < n; i ++ ) {

		const y = pos[ i * 3 + 1 ];
		if ( y < y0 ) y0 = y;
		if ( y > y1 ) y1 = y;

	}
	const data = new Float32Array( n * 4 );
	for ( let i = 0; i < n; i ++ ) {

		const hgt = y1 > y0 ? ( pos[ i * 3 + 1 ] - y0 ) / ( y1 - y0 ) : 1;
		data[ i * 4 ] = flora[ i * 4 + 3 ];
		data[ i * 4 + 1 ] = 0;
		data[ i * 4 + 2 ] = ( uv[ i * 2 ] <= 1.5 || flora[ i * 4 + 2 ] > 0 ) ? 1 : 0;
		data[ i * 4 + 3 ] = 0.45 + 0.55 * hgt;

	}
	return { count: n, pos, nor: new Float32Array( b.nor ), uv, col: new Float32Array( b.col ), data, flora, idx: b.idx };

}

// Convert baked imposter geometry into a FloraBuilder-shaped object for
// createInstancedFlora: white vertex colour (the instance tint colours it),
// sway carried in aFlora.w exactly like the real models.
function imposterBuilder( g ) {

	const flora = new Float32Array( g.count * 4 );
	for ( let i = 0; i < g.count; i ++ ) flora[ i * 4 + 3 ] = g.data[ i * 4 ];
	const col = new Float32Array( g.count * 3 ).fill( 1 );
	return { pos: g.pos, nor: g.nor, uv: g.uv, col, flora, idx: Array.from( g.idx ), n: g.count };

}

function createFloraMaterial( {
	name, mapTex, sharedModule, terrainGPU, fadeDist,
	alphaTest = 0.36, leafRough = 0.50, transMul = 0.36, glossy = false, isMoss = false, isLily = false,
	impModule = null, isImposter = false,
} ) {

	const hasMap = !! mapTex;
	const bindings = hasMap ? { floraTex: { texture: mapTex } } : {};
	const texModule = hasMap ? new ShaderModule( {
		name: name + 'Tex',
		deps: [ commonModule ],
		bindings,
		code: `fn sampleFloraMap( uv: vec2f, gx: vec2f, gy: vec2f ) -> vec4f { return textureSampleGrad( floraTex, smpLinearClamp, clamp( uv, vec2f( 0.004 ), vec2f( 0.996 ) ), gx, gy ); }`,
	} ) : null;

	const modules = [ sharedModule ];
	if ( texModule ) modules.push( texModule );
	if ( impModule ) modules.push( impModule );
	if ( terrainGPU && terrainGPU.sunModulationModule ) modules.push( terrainGPU.sunModulationModule );

	const mat = new Material( {
		name,
		side: 'double',
		vertexColors: true,
		roughness: 0.72,
		alphaTest: hasMap || isImposter ? alphaTest : 0,
		modules,
		uniforms: {
			fadeDist: [ 'f32', fadeDist ],
		},
		attributes: {
			aFlora: 'vec4f',
			aPosScale: 'vec4f',
			aQuat: 'vec4f',
			aColorScale: 'vec4f',
		},
		varyings: {
			vTint: 'vec3f',
			vLift: 'f32',
			vWorldY: 'f32',
			vIsBark: 'f32',
			vRockP: 'vec3f',
			vRockN: 'vec3f',
			vMossy: 'f32',
			vLod: 'vec2f',
			vDist: 'f32',
			...( isImposter ? { vQuat: 'vec4f' } : {} ),
		},
		vertex: /* wgsl */`
	let root = v.aPosScale.xyz;
	let scaleY = v.aPosScale.w;
	let scaleXZ = v.aColorScale.w;
	let dist = distance( floraParams.camPos, root );
	// isle23 LOD hand-over: draw.params.w / draw.params2.x carry this band's
	// fade-in / fade-out distances, params2.y the band width, params2.z the
	// level. Meshes without drawParams keep lod = (1, 1) — unchanged.
	let distXZ = distance( floraParams.camPos.xz, root.xz );
	let rndL = fract( dot( v.aQuat, vec4f( 17.13, 31.71, 47.37, 61.93 ) ) + v.aColorScale.g * 91.17 );
	let rnd2 = fract( rndL * 7.31 + v.aColorScale.r * 53.9 );
	let jd = distXZ * ( 0.92 + 0.16 * rnd2 );
	let lodIn = draw.params.w;
	let lodOut = draw.params2.x;
	var lod = vec2f( 1.0 );
	if ( lodIn > 0.0 ) {
		let wIn = max( 2.5, lodIn * draw.params2.y );
		lod.x = smoothstep( lodIn - wIn, lodIn + wIn, jd );
	}
	if ( lodOut > 0.0 && lodOut < 90000.0 ) {
		let wOut = max( 2.5, lodOut * draw.params2.y );
		lod.y = 1.0 - smoothstep( lodOut - wOut, lodOut + wOut, jd );
	}
#if PASS_DEPTH
	lod = vec2f( select( step( 0.5, lod.x ), 1.0, draw.params2.z > 1.5 ), step( 0.5, lod.y ) );
#endif
	let fade = 1.0 - smoothstep( mat.fadeDist * 0.78, mat.fadeDist, dist );
	if ( fade <= 0.002 || min( lod.x, lod.y ) <= 0.002 ) {
		v.useWorld = true;
		v.worldPos = vec3f( root.x, -9999.0, root.z );
		v.worldNormal = vec3f( 0.0, 1.0, 0.0 );
		o.vTint = vec3f( 0.0 );
		o.vLift = 0.0;
		o.vWorldY = 0.0;
		o.vIsBark = 1.0;
		o.vRockP = vec3f( 0.0 );
		o.vRockN = vec3f( 0.0, 1.0, 0.0 );
		o.vMossy = 0.0;
		o.vLod = lod;
		o.vDist = distXZ;
		${ isImposter ? 'o.vQuat = vec4f( 0.0, 0.0, 0.0, 1.0 );' : '' }
		return;
	}

	let scale = vec3f( scaleXZ, scaleY, scaleXZ ) * fade;
	var localP = v.position * scale;
	var worldP = root + floraQuatRotate( v.aQuat, localP );
	var worldN = normalize( floraQuatRotate( v.aQuat, v.normal / max( scale, vec3f( 1e-4 ) ) ) );

	// Billboard leaf cards (aFlora.z = cardSize > 0) using uniform camera basis so shadow & main passes match
	let cardSize = v.aFlora.z * scaleXZ * fade;
	if ( cardSize > 0.0005 ) {
		worldP += ( floraParams.camRight * v.aFlora.x + floraParams.camUp * v.aFlora.y ) * cardSize;
	}

	// Travelling trade-wind gust + harmonic sway (or gentle ripple bobbing for floating lily pads)
	let swayWeight = v.aFlora.w;
	if ( swayWeight > 0.0001 ) {
		let worldCoord = root.xz + floraParams.worldOffset;
		${ isLily ? `
		let bob = sin( floraParams.time * 1.45 + dot( worldCoord, vec2f( 0.45, 0.37 ) ) + localP.x * 1.1 ) * 0.014;
		worldP.y += bob;
		worldP.x += cos( floraParams.time * 0.7 + worldCoord.y * 0.3 ) * 0.015;` : `
		let gust = floraVnoise( worldCoord * 0.030 - floraParams.gustOffset * 0.045 );
		let phase = floraParams.time * ( 1.45 + floraParams.windAmt * 0.65 ) + dot( worldCoord, vec2f( 0.18, 0.13 ) ) + localP.x * 0.55;
		let flutter = sin( phase * 2.15 + localP.z * 1.35 ) * 0.24;
		let amp = ( 0.32 + floraParams.windAmt * 1.30 ) * swayWeight * scaleY;
		let wd = floraParams.windDir;
		let perp = vec2f( -wd.y, wd.x );
		let dispXZ = ( wd * ( 0.38 + gust * 1.05 + sin( phase ) * 0.34 ) + perp * ( cos( phase * 0.82 ) * 0.22 + flutter ) ) * amp;
		worldP.x += dispXZ.x;
		worldP.z += dispXZ.y;
		worldP.y -= length( dispXZ ) * 0.20;` }
	}

	let isBark = select( 0.0, 1.0, v.uv.x > 1.5 );
	// Calibrated PBR per-instance modulation (no artificial 2x overbrightening -> deep realistic tropical foliage!)
	let barkVar = mix( vec3f( 0.84, 0.82, 0.78 ), vec3f( 1.14, 1.10, 1.05 ), clamp( dot( v.aColorScale.rgb, vec3f( 0.35, 0.50, 0.15 ) ), 0.0, 1.0 ) );
	let instMul = mix( v.aColorScale.rgb, barkVar, isBark );

	v.useWorld = true;
	v.worldPos = worldP;
	v.worldNormal = worldN;
	o.vTint = v.color.rgb * instMul;
	o.vLift = max( worldP.y - root.y, 0.0 );
	o.vWorldY = worldP.y;
	o.vIsBark = isBark;
	// rock surface inputs: object-space position (stable under the floating origin), world
	// normal, and moss amount carried by the instance tint's green excess
	o.vRockP = v.position * vec3f( scaleXZ, scaleY, scaleXZ ) + vec3f( v.aColorScale.r * 13.7, 0.0, v.aColorScale.b * 7.3 );
	o.vRockN = worldN;
	o.vMossy = smoothstep( 0.015, 0.08, v.aColorScale.g - max( v.aColorScale.r, v.aColorScale.b ) );
	o.vLod = lod;
	o.vDist = distXZ;
	${ isImposter ? 'o.vQuat = v.aQuat;' : '' }
`,
		surface: /* wgsl */`
	var alb = in.vs.vTint;
	var rough = 0.78;
	var trans = vec3f( 0.0 );
	var ao = mix( 0.58, 1.0, smoothstep( 0.0, 1.4, in.vs.vLift ) );
	// isle23 LOD hand-over: this band through its share of the screen-door,
	// the neighbouring band through the rest
	{
		let lod = in.vs.vLod;
		if ( lod.x < 0.999 || lod.y < 0.999 ) {
			let door = floraBayer4( in.pixel );
			if ( ( lod.x < 0.999 && door >= lod.x ) || ( lod.y < 0.999 && door < 1.0 - lod.y ) ) { discard; }
		}
	}
	${ isImposter ? `
	// cross-plane imposter: colour + octahedral normal / AO / foliage share
	// from the baked atlases (uv offset by +2 at bake time)
	let iuv = in.uv - vec2f( 2.0 );
	let iGx = dpdx( iuv );
	let iGy = dpdy( iuv );
	let ic = textureSampleGrad( floraImpColor, smpAnisoClamp, iuv, iGx, iGy );
	let inr = textureSampleGrad( floraImpNormal, smpAnisoClamp, iuv, iGx, iGy );
	s.alpha = ic.a * ( 1.0 + smoothstep( 60.0, 420.0, in.vs.vDist ) * 0.9 );
	alb = ic.rgb * ic.rgb * in.vs.vTint;
	s.normal = normalize( floraQuatRotate( in.vs.vQuat, floraOct( inr.rg ) ) );
	rough = mix( 0.9, 0.6, inr.a );
	trans = alb * vec3f( 0.95, 1.0, 0.55 ) * 0.2 * inr.a;
	ao = inr.b;` : hasMap ? `
	let uvGx = dpdx( in.uv );
	let uvGy = dpdy( in.uv );
	if ( in.vs.vIsBark < 0.5 ) {
		let tex = sampleFloraMap( in.uv, uvGx, uvGy );
		s.alpha = tex.a;
		alb = alb * tex.rgb * ${ isMoss ? '1.12' : '1.08' };
		rough = ${ leafRough.toFixed( 2 ) };
		// Rich backlit chlorophyll translucency (warm golden-emerald sun scatter through leaves & fronds)
		trans = alb * vec3f( ${ isMoss ? '1.10, 1.14, 0.88' : '1.22, 1.26, 0.44' } ) * ${ transMul.toFixed( 2 ) };
		ao = mix( ${ isMoss ? '0.78' : '0.68' }, 1.0, smoothstep( 0.1, 2.4, in.vs.vLift ) );
	} else {
		s.alpha = 1.0;
		// Ringed bark / fibrous grain along stem + damp waterline darkening & subtle mossy sheen on wet roots
		let ring = sin( in.uv.y * 148.0 + sin( in.uv.x * 11.0 ) * 1.4 ) * 0.075 + 0.96;
		let waterWet = 1.0 - smoothstep( -0.05, 0.78, in.vs.vWorldY );
		alb = alb * ring * mix( 1.0, 0.52, waterWet );
		rough = mix( 0.86, 0.34, waterWet );
		ao = mix( 0.54, 1.0, smoothstep( 0.0, 1.6, in.vs.vLift ) );
	}` : isLily ? `
	s.alpha = 1.0;
	// Glossy waxy floating water-lily pads with delicate sunlit translucency
	rough = 0.32;
	trans = alb * vec3f( 1.15, 1.25, 0.50 ) * 0.24;
	ao = 0.95;` : `
	s.alpha = 1.0;
	let waterWet = 1.0 - smoothstep( -0.05, 0.52, in.vs.vWorldY );
	alb *= mix( 1.0, 0.56, waterWet );
	rough = mix( ${ glossy ? '0.46' : '0.68' }, 0.32, waterWet );
	if ( in.uv.y > 0.04 && in.uv.x < 2.15 ) {
		trans = alb * vec3f( 1.16, 1.22, 0.46 ) * ( 0.16 + 0.22 * in.uv.y );
		ao = mix( 0.44, 1.0, smoothstep( 0.0, 0.75, in.uv.y ) );
	}
	if ( in.uv.x > 3.0 ) {
		// ---- procedural fractured rock: grain, strata, cracks, lichen, moss, wet / algae band
		let P = in.vs.vRockP;
		let Nw = normalize( in.vs.vRockN );
		let n1 = floraNoise3( P * 1.6 );
		let n2 = floraNoise3( P * 4.7 + vec3f( 3.1, 1.7, 5.3 ) );
		let n3 = floraNoise3( P * 15.0 + vec3f( 7.7, 2.2, 9.1 ) );
		let n4 = floraNoise3( P * 41.0 );
		let strata = sin( P.y * 8.5 + n1 * 5.5 + P.x * 0.6 ) * 0.5 + 0.5;
		var rc = in.vs.vTint * ( 0.74 + 0.42 * n1 ) * ( 0.88 + 0.24 * n2 ) * ( 0.92 + 0.16 * n3 ) * ( 0.95 + 0.1 * n4 ) * mix( 0.9, 1.07, strata );
		let crack = ( 1.0 - smoothstep( 0.0, 0.035, abs( n2 - 0.5 ) ) ) * smoothstep( 0.3, 0.6, n1 );
		let crackF = 1.0 - smoothstep( 0.0, 0.025, abs( n3 - 0.5 ) );
		rc = rc * ( 1.0 - crack * 0.55 ) * ( 1.0 - crackF * 0.22 );
		// grey-white and ochre lichen rosettes
		let lich = smoothstep( 0.68, 0.78, n3 * 0.55 + n2 * 0.45 );
		rc = mix( rc, mix( vec3f( 0.46, 0.45, 0.40 ), vec3f( 0.42, 0.30, 0.10 ), step( 0.5, n1 ) ), lich * 0.4 );
		// moss / ferny cushions on the up-facing facets and in the cracks (mossy instances)
		let up = Nw.y + ( n1 - 0.5 ) * 0.8 + ( n3 - 0.5 ) * 0.2;
		let mossAmt = clamp( smoothstep( 0.3, 0.72, up ) * in.vs.vMossy + crack * 0.4 * in.vs.vMossy, 0.0, 1.0 ) * smoothstep( 0.2, 0.9, in.vs.vWorldY );
		let mossC = mix( vec3f( 0.03, 0.06, 0.012 ), vec3f( 0.09, 0.14, 0.03 ), n3 ) * ( 0.85 + 0.3 * n4 );
		rc = mix( rc, mossC, mossAmt * 0.9 );
		// darker wet rock + green-brown algae fringe at and below the waterline
		let wetR = 1.0 - smoothstep( -0.1, 0.55, in.vs.vWorldY );
		let algae = wetR * smoothstep( 0.35, 0.65, n2 ) * ( 1.0 - smoothstep( -0.9, -0.2, -in.vs.vWorldY - 0.9 ) );
		rc = mix( rc, rc * vec3f( 0.42, 0.44, 0.38 ), wetR );
		rc = mix( rc, vec3f( 0.035, 0.05, 0.02 ), algae * 0.6 );
		alb = rc;
		rough = mix( mix( 0.8, 0.94, n3 ) - mossAmt * 0.05, 0.28, wetR );
		trans = vec3f( 0.0 );
		ao = mix( 0.5, 1.0, smoothstep( 0.0, 0.8, in.vs.vLift ) ) * ( 1.0 - crack * 0.35 );
	}` }
	s.albedo = alb;
	s.roughness = rough;
	s.translucency = trans;
	s.ao = ao;
`,
	} );
	if ( terrainGPU && terrainGPU.sunModulationModule ) {

		mat.defines.MATERIAL_SUN_MODULATION = 1;

	}
	return mat;

}

export class IslandFlora {

	constructor( { scene, data, terrainGPU, quality = 'balanced', spawnPos = null } ) {

		this.scene = scene;
		this.data = data;
		this.terrainGPU = terrainGPU;
		this.tier = TIERS[ quality ] || TIERS.balanced;
		this.spawnVirtual = spawnPos ? { x: spawnPos.x + data.offsetX, z: spawnPos.z + data.offsetZ } : null;

		this._noiseA = new Noise2D( ( data.seed ^ 0x1f35a9c1 ) >>> 0 );
		this._noiseB = new Noise2D( ( data.seed ^ 0x7a92c4e3 ) >>> 0 );
		this._noiseC = new Noise2D( ( data.seed ^ 0x4b81d2f7 ) >>> 0 );

		this.params = new UniformBlock( 'FloraParams', {
			camPos: [ 'vec3f', new Vector3() ],
			camRight: [ 'vec3f', new Vector3( 1, 0, 0 ) ],
			camUp: [ 'vec3f', new Vector3( 0, 1, 0 ) ],
			windDir: [ 'vec2f', new Vector2( 1, 0 ) ],
			gustOffset: [ 'vec2f', new Vector2() ],
			worldOffset: [ 'vec2f', new Vector2() ],
			time: [ 'f32', 0 ],
			windAmt: [ 'f32', 0.4 ],
		}, { label: 'flora' } );
		this._gust = new Vector2();

		this.sharedModule = new ShaderModule( {
			name: 'floraShared',
			deps: [ commonModule ],
			uniforms: this.params,
			uniformName: 'floraParams',
			code: FLORA_WGSL,
		} );

		// Build crisp procedural botanical textures
		const frondTex = createPalmFrondTexture();
		const fernTex = createFernFrondTexture();
		const leafTex = createLeafClusterTexture();
		const cypressTex = createCypressFoliageTexture();
		const bananaTex = createBananaLeafTexture();
		const mossTex = createSpanishMossTexture();

		// Species-tuned PBR materials
		const t = this.tier;
		const palmMat = createFloraMaterial( { name: 'FloraPalm', mapTex: frondTex, sharedModule: this.sharedModule, terrainGPU, fadeDist: t.macroRadius, alphaTest: 0.34, leafRough: 0.42, transMul: 0.44 } );
		const treeFernMat = createFloraMaterial( { name: 'FloraTreeFern', mapTex: fernTex, sharedModule: this.sharedModule, terrainGPU, fadeDist: t.macroRadius * 0.9, alphaTest: 0.34, leafRough: 0.52, transMul: 0.42 } );
		const broadleafMat = createFloraMaterial( { name: 'FloraBroadleaf', mapTex: leafTex, sharedModule: this.sharedModule, terrainGPU, fadeDist: t.macroRadius, alphaTest: 0.38, leafRough: 0.52, transMul: 0.32 } );
		const bananaMat = createFloraMaterial( { name: 'FloraBanana', mapTex: bananaTex, sharedModule: this.sharedModule, terrainGPU, fadeDist: t.macroRadius * 0.65, alphaTest: 0.34, leafRough: 0.32, transMul: 0.48 } );
		const mangroveMat = createFloraMaterial( { name: 'FloraMangrove', mapTex: leafTex, sharedModule: this.sharedModule, terrainGPU, fadeDist: t.macroRadius * 0.92, alphaTest: 0.38, leafRough: 0.42, transMul: 0.28 } );
		const cypressMat = createFloraMaterial( { name: 'FloraCypress', mapTex: cypressTex, sharedModule: this.sharedModule, terrainGPU, fadeDist: t.macroRadius, alphaTest: 0.34, leafRough: 0.58, transMul: 0.34 } );
		const mossMat = createFloraMaterial( { name: 'FloraSpanishMoss', mapTex: mossTex, sharedModule: this.sharedModule, terrainGPU, fadeDist: t.nearTree * 0.92, alphaTest: 0.26, leafRough: 0.84, transMul: 0.46, isMoss: true } );
		const shrubMat = createFloraMaterial( { name: 'FloraShrub', mapTex: leafTex, sharedModule: this.sharedModule, terrainGPU, fadeDist: t.microRadius, alphaTest: 0.38, leafRough: 0.48, transMul: 0.34 } );
		const fernMat = createFloraMaterial( { name: 'FloraFern', mapTex: fernTex, sharedModule: this.sharedModule, terrainGPU, fadeDist: t.microRadius * 0.92, alphaTest: 0.34, leafRough: 0.50, transMul: 0.42 } );
		const solidUnderMat = createFloraMaterial( { name: 'FloraSolidUnder', mapTex: null, sharedModule: this.sharedModule, terrainGPU, fadeDist: t.microRadius, glossy: false } );
		const lilyMat = createFloraMaterial( { name: 'FloraLilyPad', mapTex: null, sharedModule: this.sharedModule, terrainGPU, fadeDist: t.microRadius * 0.95, isLily: true } );
		const snagMat = createFloraMaterial( { name: 'FloraSnagWood', mapTex: null, sharedModule: this.sharedModule, terrainGPU, fadeDist: t.macroRadius * 0.85, glossy: false } );

		// ---- isle23 imposter band (trees and palms only): bake every
		// paired macro variant's full model into shared atlases; far trees
		// beyond the flat threshold draw as cross-plane imposters instead
		// of simplified real geometry. Ground plants (shrub, fern, sedge,
		// reed, lily) keep the original two-band LOD — no imposters.
		// Band threshold follows isle23's distanceBands(): the imposter
		// band starts at max(near * 1.6, draw radius * 0.5).
		this.flatMacro = Math.max( t.nearTree * 1.6, t.macroRadius * 0.5 );

		const pxOf = ( tex ) => tex && tex.pixels ? { px: tex.pixels, W: tex.pixelSize } : null;
		const bakeEntries = [];
		const bakeEntry = ( key, builder, mode, big, tex ) => bakeEntries.push( { key, built: adaptBuild( builder ), mode, big, atlas: pxOf( tex ) } );
		[ 211, 264, 317, 358 ].forEach( ( seed, i ) => bakeEntry( 'palmImp' + i, buildPalm( seed, false ), 'cross3', true, frondTex ) );
		[ 1402, 1419, 1438 ].forEach( ( seed, i ) => bakeEntry( 'tfImp' + i, buildTreeFern( seed, false ), 'cross3', true, fernTex ) );
		[ 101, 138, 175 ].forEach( ( seed, i ) => bakeEntry( 'blImp' + i, buildBroadleaf( seed, false ), 'cross3', true, leafTex ) );
		[ 411, 439, 467 ].forEach( ( seed, i ) => bakeEntry( 'banImp' + i, buildTropicalBanana( seed, false ), 'cross3', true, bananaTex ) );
		[ 1201, 1237, 1263 ].forEach( ( seed, i ) => bakeEntry( 'mgImp' + i, buildMangrove( seed, false ), 'cross3', true, leafTex ) );
		[ 1601, 1637, 1679 ].forEach( ( seed, i ) => bakeEntry( 'cypImp' + i, buildBaldCypress( seed, false ), 'cross3', true, cypressTex ) );
		[ 1301, 1318 ].forEach( ( seed, i ) => bakeEntry( 'snagImp' + i, buildDeadSnag( seed, false ), 'cross', true, null ) );
		const baked = bakeImposters( bakeEntries, { maxSize: t.impAtlas, scale: t.impScale } );
		const impModule = new ShaderModule( {
			name: 'floraImposter',
			deps: [ commonModule ],
			bindings: { floraImpColor: { texture: baked.color }, floraImpNormal: { texture: baked.normal } },
			code: '',
		} );
		const impMat = ( name, fadeDist ) => createFloraMaterial( { name, mapTex: null, sharedModule: this.sharedModule, terrainGPU, fadeDist, alphaTest: 0.4, impModule, isImposter: true } );
		const palmImpMat = impMat( 'FloraPalmImp', t.macroRadius );
		const treeFernImpMat = impMat( 'FloraTreeFernImp', t.macroRadius * 0.9 );
		const broadleafImpMat = impMat( 'FloraBroadleafImp', t.macroRadius );
		const bananaImpMat = impMat( 'FloraBananaImp', t.macroRadius * 0.65 );
		const mangroveImpMat = impMat( 'FloraMangroveImp', t.macroRadius * 0.92 );
		const cypressImpMat = impMat( 'FloraCypressImp', t.macroRadius );
		const snagImpMat = impMat( 'FloraSnagImp', t.macroRadius * 0.85 );

		this.layers = {};
		const addLayer = ( key, builder, cap, mat, castShadow ) => {

			const inst = createInstancedFlora( builder, cap );
			const mesh = new Mesh( inst.geometry, mat );
			mesh.name = 'flora ' + key;
			mesh.frustumCulled = false;
			mesh.castShadow = castShadow;
			mesh.receiveShadow = true;
			mesh.staticVelocity = true;
			mesh.visible = false;
			mesh.layers.set( LAYERS.OPAQUE );
			scene.add( mesh );
			this.layers[ key ] = { ...inst, mesh, n: 0 };

		};

		const c = t.cap;

		// ---- MACRO CANOPY SPECIES
		const palmSeeds = [ 211, 264, 317, 358 ];
		this.palmLeans = palmSeeds.map( palmLeanOf );
		palmSeeds.forEach( ( seed, i ) => {

			addLayer( 'palmNear' + i, buildPalm( seed, false ), Math.ceil( c.palmNear / 4 ), palmMat, true );
			addLayer( 'palmFar' + i, buildPalm( seed, true ), Math.ceil( c.palmFar / 4 ), palmMat, false );
			addLayer( 'palmImp' + i, imposterBuilder( baked.geoms.get( 'palmImp' + i ) ), Math.ceil( c.palmFar / 4 ), palmImpMat, false );

		} );

		[ 1402, 1419, 1438 ].forEach( ( seed, i ) => {

			addLayer( 'tfNear' + i, buildTreeFern( seed, false ), Math.ceil( c.treefernNear / 3 ), treeFernMat, true );
			addLayer( 'tfFar' + i, buildTreeFern( seed, true ), Math.ceil( c.treefernFar / 3 ), treeFernMat, false );
			addLayer( 'tfImp' + i, imposterBuilder( baked.geoms.get( 'tfImp' + i ) ), Math.ceil( c.treefernFar / 3 ), treeFernImpMat, false );

		} );

		[ 101, 138, 175 ].forEach( ( seed, i ) => {

			addLayer( 'blNear' + i, buildBroadleaf( seed, false ), Math.ceil( c.broadleafNear / 3 ), broadleafMat, true );
			addLayer( 'blFar' + i, buildBroadleaf( seed, true ), Math.ceil( c.broadleafFar / 3 ), broadleafMat, false );
			addLayer( 'blImp' + i, imposterBuilder( baked.geoms.get( 'blImp' + i ) ), Math.ceil( c.broadleafFar / 3 ), broadleafImpMat, false );

		} );

		[ 411, 439, 467 ].forEach( ( seed, i ) => {

			addLayer( 'banNear' + i, buildTropicalBanana( seed, false ), Math.ceil( c.bananaNear / 3 ), bananaMat, true );
			addLayer( 'banFar' + i, buildTropicalBanana( seed, true ), Math.ceil( c.bananaFar / 3 ), bananaMat, false );
			addLayer( 'banImp' + i, imposterBuilder( baked.geoms.get( 'banImp' + i ) ), Math.ceil( c.bananaFar / 3 ), bananaImpMat, false );

		} );

		[ 1201, 1237, 1263 ].forEach( ( seed, i ) => {

			addLayer( 'mgNear' + i, buildMangrove( seed, false ), Math.ceil( c.mangroveNear / 3 ), mangroveMat, true );
			addLayer( 'mgFar' + i, buildMangrove( seed, true ), Math.ceil( c.mangroveFar / 3 ), mangroveMat, false );
			addLayer( 'mgImp' + i, imposterBuilder( baked.geoms.get( 'mgImp' + i ) ), Math.ceil( c.mangroveFar / 3 ), mangroveImpMat, false );

		} );

		[ 1601, 1637, 1679 ].forEach( ( seed, i ) => {

			addLayer( 'cypNear' + i, buildBaldCypress( seed, false ), Math.ceil( c.cypressNear / 3 ), cypressMat, true );
			addLayer( 'cypFar' + i, buildBaldCypress( seed, true ), Math.ceil( c.cypressFar / 3 ), cypressMat, false );
			addLayer( 'cypImp' + i, imposterBuilder( baked.geoms.get( 'cypImp' + i ) ), Math.ceil( c.cypressFar / 3 ), cypressImpMat, false );

		} );

		[ 1711, 1747 ].forEach( ( seed, i ) => {

			addLayer( 'mossNear' + i, buildSpanishMoss( seed, false ), Math.ceil( c.mossNear / 2 ), mossMat, false );

		} );

		[ 1301, 1318 ].forEach( ( seed, i ) => {

			addLayer( 'snagNear' + i, buildDeadSnag( seed, false ), Math.ceil( c.snagNear / 2 ), snagMat, true );
