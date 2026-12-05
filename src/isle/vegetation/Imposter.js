// Imposter.js — bakes each full flora model into a pair of atlases (colour +
// octahedral normal / AO / foliage share) and builds the cheap far geometry
// for it: two vertical crossing planes, plus a horizontal canopy plane for
// crowns (2–6 triangles per plant). Baked once per quality tier at load.
// Ported from isle23's flora/Imposter.js; the rasteriser, packing and
// geometry are unchanged. Wiring adaptations for this tree: each bake entry
// carries its own texture pixels (`entry.atlas` = { px, W } | null) instead
// of one shared leaf atlas; textured vertices are uv.x <= 1.5 (this tree's
// convention — solid geometry sits at uv.x > 1.5); texture rows are sampled
// without the v-flip (this tree's canvas textures run v = 0 at row 0);
// camera-billboard leaf cards (aFlora card corners) are expanded per view
// before rasterising, since this tree's full models contain them; and the
// bake colour calibration is neutral (WOOD/FOL = 1) because this tree's
// flora material applies no wood/foliage albedo split at draw time.

import { Texture } from '../engine/webgpu.js';
import { generateMipmaps } from '../engine/gpu/Mipmaps.js';

const PAD = 3; // texels of empty margin around every tile (dilation reaches into it)
const WOOD = 1.0, FOL = 1.0; // neutral: this tree's baked colour = col * texture tone

function dilate( px, W, H, x0, y0, w, h, passes ) {

	for ( let p = 0; p < passes; p ++ ) {

		const src = px.slice();
		for ( let y = y0; y < y0 + h; y ++ ) for ( let x = x0; x < x0 + w; x ++ ) {

			const i = ( y * W + x ) * 4;
			if ( src[ i + 3 ] > 0.01 ) continue;
			let r = 0, g = 0, b = 0, a = 0, n = 0;
			for ( let dy = - 1; dy <= 1; dy ++ ) for ( let dx = - 1; dx <= 1; dx ++ ) {

				const xx = x + dx, yy = y + dy;
				if ( xx < x0 || yy < y0 || xx >= x0 + w || yy >= y0 + h ) continue;
				const j = ( yy * W + xx ) * 4;
				if ( src[ j + 3 ] > 0.01 ) { r += src[ j ]; g += src[ j + 1 ]; b += src[ j + 2 ]; a += src[ j + 3 ]; n ++; }

			}
			if ( n > 0 ) { px[ i ] = r / n; px[ i + 1 ] = g / n; px[ i + 2 ] = b / n; px[ i + 3 ] = Math.max( 0.02, a / n * 0.6 ); }

		}

	}

}

/** Rasterise one orthographic view of a built model into a tile of both atlases. */
function rasterTile( built, tw, th, proj, atlas, basis, colPx, norPx, W, ox, oy ) {

	const { pos, nor, uv, col, data, flora, count } = built;
	const idx = built.idx;
	const tris = Math.floor( idx.length / 3 );

	// Expand camera-billboard leaf cards for this view: every card vertex
	// shares the card centre, its corner lives in flora.xy (scaled by
	// flora.z). Without this the cards would rasterise as points.
	let sp = pos;
	if ( flora && basis ) {

		sp = new Float32Array( pos.length );
		for ( let v = 0; v < count; v ++ ) {

			const cs = flora[ v * 4 + 2 ];
			let x = pos[ v * 3 ], y = pos[ v * 3 + 1 ], z = pos[ v * 3 + 2 ];
			if ( cs > 0 ) {

				const fx = flora[ v * 4 ], fy = flora[ v * 4 + 1 ];
				x += ( basis.r[ 0 ] * fx + basis.u[ 0 ] * fy ) * cs;
				y += ( basis.r[ 1 ] * fx + basis.u[ 1 ] * fy ) * cs;
				z += ( basis.r[ 2 ] * fx + basis.u[ 2 ] * fy ) * cs;

			}
			sp[ v * 3 ] = x; sp[ v * 3 + 1 ] = y; sp[ v * 3 + 2 ] = z;

		}

	}

	const P = new Float32Array( count * 2 );
	let mnx = 1e9, mxx = - 1e9, mny = 1e9, mxy = - 1e9;
	for ( let v = 0; v < count; v ++ ) {

		const q = proj( sp[ v * 3 ], sp[ v * 3 + 1 ], sp[ v * 3 + 2 ] );
		P[ v * 2 ] = q[ 0 ]; P[ v * 2 + 1 ] = q[ 1 ];
		if ( q[ 0 ] < mnx ) mnx = q[ 0 ]; if ( q[ 0 ] > mxx ) mxx = q[ 0 ];
		if ( q[ 1 ] < mny ) mny = q[ 1 ]; if ( q[ 1 ] > mxy ) mxy = q[ 1 ];

	}
	const sx = tw / Math.max( 1e-5, mxx - mnx ), sy = th / Math.max( 1e-5, mxy - mny );
	const s = Math.min( sx, sy );
	const cx = ( mnx + mxx ) / 2, cy = ( mny + mxy ) / 2;
	const S = new Float32Array( count * 2 );
	for ( let v = 0; v < count; v ++ ) { S[ v * 2 ] = ( P[ v * 2 ] - cx ) * s + tw / 2; S[ v * 2 + 1 ] = ( P[ v * 2 + 1 ] - cy ) * s + th / 2; }

	const cov = new Float32Array( tw * th ), dep = new Float32Array( tw * th ).fill( - 1e9 );
	const acc = new Float32Array( tw * th * 4 ), nacc = new Float32Array( tw * th * 4 );

	for ( let t = 0; t < tris; t ++ ) {

		const a = idx[ t * 3 ], b = idx[ t * 3 + 1 ], c = idx[ t * 3 + 2 ];
		const ax = S[ a * 2 ], ay = S[ a * 2 + 1 ], bx = S[ b * 2 ], by = S[ b * 2 + 1 ], cxp = S[ c * 2 ], cyp = S[ c * 2 + 1 ];
		const area = ( bx - ax ) * ( cyp - ay ) - ( by - ay ) * ( cxp - ax );
		if ( Math.abs( area ) < 1e-9 ) continue;
		const x0 = Math.max( 0, Math.floor( Math.min( ax, bx, cxp ) ) ), x1 = Math.min( tw - 1, Math.ceil( Math.max( ax, bx, cxp ) ) );
		const y0 = Math.max( 0, Math.floor( Math.min( ay, by, cyp ) ) ), y1 = Math.min( th - 1, Math.ceil( Math.max( ay, by, cyp ) ) );
		for ( let y = y0; y <= y1; y ++ ) for ( let x = x0; x <= x1; x ++ ) {

			const px = x + 0.5, py = y + 0.5;
			const w0 = ( ( bx - px ) * ( cyp - py ) - ( by - py ) * ( cxp - px ) ) / area;
			const w1 = ( ( cxp - px ) * ( ay - py ) - ( cyp - py ) * ( ax - px ) ) / area;
			const w2 = 1 - w0 - w1;
			if ( w0 < - 0.02 || w1 < - 0.02 || w2 < - 0.02 ) continue;
			const cell = y * tw + x;
			cov[ cell ] += Math.min( 1, Math.abs( area ) / Math.max( 1, tw * th ) * 900 ); // soft coverage hint

			// textured foliage: alpha-test against the entry's own texture
			const U = uv[ a * 2 ] * w0 + uv[ b * 2 ] * w1 + uv[ c * 2 ] * w2;
			const V = uv[ a * 2 + 1 ] * w0 + uv[ b * 2 + 1 ] * w1 + uv[ c * 2 + 1 ] * w2;
			const textured = U <= 1.5 && atlas;
			let tone = 1, texA = 1;
			if ( textured ) {

				const tx = Math.min( atlas.W - 1, Math.max( 0, Math.round( U * ( atlas.W - 1 ) ) ) );
				const ty = Math.min( atlas.W - 1, Math.max( 0, Math.round( V * ( atlas.W - 1 ) ) ) );
				const ti = ( ty * atlas.W + tx ) * 4;
				texA = atlas.px[ ti + 3 ] / 255;
				if ( texA < 0.3 ) continue;
				tone = 0.35 + 0.65 * ( atlas.px[ ti ] / 255 );

			}

			let r = col[ a * 3 ] * w0 + col[ b * 3 ] * w1 + col[ c * 3 ] * w2;
			let g = col[ a * 3 + 1 ] * w0 + col[ b * 3 + 1 ] * w1 + col[ c * 3 + 1 ] * w2;
			let bl = col[ a * 3 + 2 ] * w0 + col[ b * 3 + 2 ] * w1 + col[ c * 3 + 2 ] * w2;
			const fol = data[ a * 4 + 2 ] * w0 + data[ b * 4 + 2 ] * w1 + data[ c * 4 + 2 ] * w2;
			const ao = data[ a * 4 + 3 ] * w0 + data[ b * 4 + 3 ] * w1 + data[ c * 4 + 3 ] * w2;
			const f = tone * ( fol > 0.5 ? FOL : WOOD );
			r *= f; g *= f; bl *= f;
			// store sqrt-encoded colour (material squares it back)
			acc[ cell * 4 ] += Math.sqrt( Math.max( 0, r ) ); acc[ cell * 4 + 1 ] += Math.sqrt( Math.max( 0, g ) ); acc[ cell * 4 + 2 ] += Math.sqrt( Math.max( 0, bl ) ); acc[ cell * 4 + 3 ] += 1;

			let nx = nor[ a * 3 ] * w0 + nor[ b * 3 ] * w1 + nor[ c * 3 ] * w2;
			let ny = nor[ a * 3 + 1 ] * w0 + nor[ b * 3 + 1 ] * w1 + nor[ c * 3 + 1 ] * w2;
			let nz = nor[ a * 3 + 2 ] * w0 + nor[ b * 3 + 2 ] * w1 + nor[ c * 3 + 2 ] * w2;
			const nl = Math.hypot( nx, ny, nz ) || 1; nx /= nl; ny /= nl; nz /= nl;
			// octahedral encode
			const inv = 1 / ( Math.abs( nx ) + Math.abs( ny ) + Math.abs( nz ) );
			let ox = nx * inv, oz = nz * inv;
			if ( ny < 0 ) { const t2 = ox; ox = ( 1 - Math.abs( oz ) ) * Math.sign( ox || 1 ); oz = ( 1 - Math.abs( t2 ) ) * Math.sign( oz || 1 ); }
			nacc[ cell * 4 ] += ox * 0.5 + 0.5; nacc[ cell * 4 + 1 ] += oz * 0.5 + 0.5; nacc[ cell * 4 + 2 ] += ao; nacc[ cell * 4 + 3 ] += fol;

		}

	}

	for ( let y = 0; y < th; y ++ ) for ( let x = 0; x < tw; x ++ ) {

		const cell = y * tw + x, n = acc[ cell * 4 + 3 ];
		if ( n <= 0 ) continue;
		const di = ( ( oy + y ) * W + ( ox + x ) ) * 4;
		colPx[ di ] = Math.round( 255 * Math.min( 1, acc[ cell * 4 ] / n ) );
		colPx[ di + 1 ] = Math.round( 255 * Math.min( 1, acc[ cell * 4 + 1 ] / n ) );
		colPx[ di + 2 ] = Math.round( 255 * Math.min( 1, acc[ cell * 4 + 2 ] / n ) );
		colPx[ di + 3 ] = 255;
		norPx[ di ] = Math.round( 255 * ( nacc[ cell * 4 ] / n ) );
		norPx[ di + 1 ] = Math.round( 255 * ( nacc[ cell * 4 + 1 ] / n ) );
		norPx[ di + 2 ] = Math.round( 255 * Math.min( 1, nacc[ cell * 4 + 2 ] / n ) );
		norPx[ di + 3 ] = Math.round( 255 * Math.min( 1, nacc[ cell * 4 + 3 ] / n ) );

	}
	return { mnx, mxx, mny, mxy };

}

/** Build imposter geometry for one baked entry: crossing planes (+ canopy). */
function imposterGeometry( e, views, mode ) {

	const pos = [], nor = [], uv = [], data = [], idx = [];
	let vc = 0;
	const swayOf = ( y ) => {

		const t = Math.min( 1, Math.max( 0, ( y - e.y0 ) / Math.max( 0.01, e.y1 - e.y0 ) ) );
		return t * t;

	};
	const quad = ( corners, u0, v0, u1, v1, n ) => {

		const base = vc;
		for ( let i = 0; i < 4; i ++ ) {

			const p = corners[ i ];
			pos.push( p[ 0 ], p[ 1 ], p[ 2 ] ); nor.push( n[ 0 ], n[ 1 ], n[ 2 ] );
			const uu = i === 1 || i === 2 ? u1 : u0, vv = i >= 2 ? v1 : v0;
			uv.push( uu + 2, vv + 2 ); // +2 marks imposter UVs in the material
			data.push( swayOf( p[ 1 ] ), 0, e.folAvg, 1 );

		}
		idx.push( base, base + 1, base + 2, base, base + 2, base + 3 );
		vc += 4;

	};
	const F = views.front, S = views.side, T = views.top;
	const h = e.y1 - e.y0;
	if ( mode !== 'flat' ) {

		// vertical plane A (faces ±Z): spans front-view width, full height
		const wf = ( F.mxx - F.mnx ) / 2, cf = ( F.mxx + F.mnx ) / 2;
		quad( [ [ cf - wf, e.y0, 0 ], [ cf + wf, e.y0, 0 ], [ cf + wf, e.y1, 0 ], [ cf - wf, e.y1, 0 ] ],
			F.u0, F.v0, F.u1, F.v1, [ 0, 0, 1 ] );
		// vertical plane B (faces ±X): spans side-view width
		const ws = ( S.mxx - S.mnx ) / 2, cs = ( S.mxx + S.mnx ) / 2;
		quad( [ [ 0, e.y0, cs - ws ], [ 0, e.y0, cs + ws ], [ 0, e.y1, cs + ws ], [ 0, e.y1, cs - ws ] ],
			S.u0, S.v0, S.u1, S.v1, [ 1, 0, 0 ] );

	}
	if ( mode === 'cross3' || mode === 'flat' ) {

		// horizontal canopy plane at 62% height
		const wt = ( T.mxx - T.mnx ) / 2, ct = ( T.mxx + T.mnx ) / 2;
		const wd = ( T.mxy - T.mny ) / 2, cd = ( T.mxy + T.mny ) / 2;
		const yT = e.y0 + h * ( mode === 'flat' ? 0.5 : 0.62 );
		quad( [ [ ct - wt, yT, cd - wd ], [ ct + wt, yT, cd - wd ], [ ct + wt, yT, cd + wd ], [ ct - wt, yT, cd + wd ] ],
			T.u0, T.v0, T.u1, T.v1, [ 0, 1, 0 ] );

	}
	return { count: vc, pos: new Float32Array( pos ), nor: new Float32Array( nor ), uv: new Float32Array( uv ), data: new Float32Array( data ), idx: new Uint32Array( idx ) };

}

/**
 * Bake every entry ({ key, built, mode: 'cross'|'cross3'|'flat', big }) into
 * shared atlases. Returns { color: Texture, normal: Texture, geoms: Map }.
 */
export function bakeImposters( entries, { maxSize = 2048, scale = 1 } = {} ) {

	const W = maxSize;
	const colPx = new Uint8Array( W * W * 4 ), norPx = new Uint8Array( W * W * 4 );
	let shelfX = PAD, shelfY = PAD, shelfH = 0;
	const place = ( w, h ) => {

		if ( shelfX + w + PAD > W ) { shelfX = PAD; shelfY += shelfH + PAD * 2; shelfH = 0; }
		const x = shelfX, y = shelfY;
		shelfX += w + PAD * 2; shelfH = Math.max( shelfH, h );
		return { x, y };

	};
	const geoms = new Map();

	for ( const e of entries ) {

		const built = e.built;
		// bounds + average foliage share
		let y0 = 1e9, y1 = - 1e9, folSum = 0;
		for ( let v = 0; v < built.count; v ++ ) { const y = built.pos[ v * 3 + 1 ]; if ( y < y0 ) y0 = y; if ( y > y1 ) y1 = y; folSum += built.data[ v * 4 + 2 ]; }
		e.y0 = y0; e.y1 = y1; e.folAvg = built.count ? folSum / built.count : 0;

		const big = e.big;
		const tw = Math.round( ( big ? 256 : 128 ) * scale ), th = tw;
		const tTop = Math.round( ( big ? 160 : 112 ) * scale );
		const views = {};
		const defs = [
			[ 'front', ( x, y, z ) => [ x, y ], tw, th, { r: [ 1, 0, 0 ], u: [ 0, 1, 0 ] } ],
			[ 'side', ( x, y, z ) => [ - z, y ], tw, th, { r: [ 0, 0, - 1 ], u: [ 0, 1, 0 ] } ],
			[ 'top', ( x, y, z ) => [ x, - z ], tw, tTop, { r: [ 1, 0, 0 ], u: [ 0, 0, - 1 ] } ],
		];
		for ( const [ name, proj, w2, h2, basis ] of defs ) {

			const { x, y } = place( w2, h2 );
			const r = rasterTile( built, w2, h2, proj, e.atlas || null, basis, colPx, norPx, W, x, y );
			// dilation targets this tile in both atlases
			views[ name ] = { ...r, u0: x / W, v0: y / W, u1: ( x + w2 ) / W, v1: ( y + h2 ) / W, _tile: [ x, y, w2, h2 ] };

		}
		e.views = views;
		geoms.set( e.key, imposterGeometry( e, views, e.mode || 'cross' ) );

	}

	// dilate every tile (colour + normal) so mips don't bleed empty texels
	for ( const e of entries ) for ( const name of [ 'front', 'side', 'top' ] ) {

		const [ x, y, w, h ] = e.views[ name ]._tile;
		dilate( colPx, W, W, x, y, w, h, 5 );
		dilate( norPx, W, W, x, y, w, h, 5 );

	}

	const mk = ( px, label ) => {

		const tex = new Texture( { width: W, height: W, format: 'rgba8unorm', mips: true, label } );
		tex.upload( px );
		generateMipmaps( tex );
		return tex;

	};
	return { color: mk( colPx, 'floraImpColor' ), normal: mk( norPx, 'floraImpNormal' ), geoms };

}
