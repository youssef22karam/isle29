					( inSwampBank && micro > 0.72 ? 0.045 : 0 )
				) * qDensity;

				// Mossy fallen logs in swamps, creeks & dense jungle floor
				const pLog = (
					( inSwampBank && patch > 0.60 ? 0.052 : 0 ) +
					( inCreekBank && patch > 0.64 ? 0.028 : 0 ) +
					( inBeachJungle && s.h < 4.5 && patch > 0.70 ? 0.020 : 0 )
				) * qDensity;

				const pCoconut = s.seaDist < 160 && s.h > 1.35 && s.h < 18 && s.slope < 0.28 && s.swamp < 0.1 && patch > 0.54
					? 0.042 * qDensity
					: 0;

				const roll = rand();
				let acc = 0;

				if ( roll < ( acc += pReed ) ) {

					const v = rand() < 0.5 ? 0 : 1;
					const sc = 0.78 + rand() * 0.58;
					this._euler.set( ( rand() - 0.5 ) * 0.06, rand() * TAU, ( rand() - 0.5 ) * 0.06 );
					this._quat.setFromEuler( this._euler );
					const tc = this._tint( 0.22 + rand() * 0.04, 0.14, 0.90 + rand() * 0.14 );
					this._pushRec( out[ 'reed' + v ], rx, s.h - 0.04, rz, sc * ( 0.88 + rand() * 0.24 ), sc, this._quat, tc.r, tc.g, tc.b );
					any = true;

				} else if ( roll < ( acc += pKnees ) ) {

					const v = rand() < 0.5 ? 0 : 1;
					const sc = 0.70 + rand() * 0.55;
					this._euler.set( ( rand() - 0.5 ) * 0.08, rand() * TAU, ( rand() - 0.5 ) * 0.08 );
					this._quat.setFromEuler( this._euler );
					const tc = this._tint( 0.10, 0.08, 0.92 );
					this._pushRec( out[ 'knees' + v ], rx, s.h - 0.05, rz, sc, sc, this._quat, tc.r, tc.g, tc.b );
					any = true;

				} else if ( roll < ( acc += pCalamites ) ) {

					const v = rand() < 0.5 ? 0 : 1;
					const sc = 0.78 + rand() * 0.55;
					this._euler.set( ( rand() - 0.5 ) * 0.06, rand() * TAU, ( rand() - 0.5 ) * 0.06 );
					this._quat.setFromEuler( this._euler );
					const tc = this._tint( 0.24 + rand() * 0.04, 0.14, 0.90 + rand() * 0.14 );
					this._pushRec( out[ 'calamites' + v ], rx, s.h - 0.06, rz, sc * ( 0.88 + rand() * 0.25 ), sc, this._quat, tc.r, tc.g, tc.b );
					any = true;

				} else if ( roll < ( acc += pShrub ) ) {

					const v = ( rand() * 3 ) | 0;
					const sc = 0.62 + rand() * 0.82;
					this._euler.set( ( rand() - 0.5 ) * 0.1, rand() * TAU, ( rand() - 0.5 ) * 0.1 );
					this._quat.setFromEuler( this._euler );
					const tc = this._tint( 0.24 + rand() * 0.06, 0.14 + rand() * 0.10 + ( inSwampBank ? 0.1 : 0 ), ( 0.84 + rand() * 0.20 ) * ( inSwampBank ? 0.66 : 1 ) );
					this._pushRec( out[ 'shrub' + v ], rx, s.h - 0.10, rz, sc * ( 0.86 + rand() * 0.28 ), sc, this._quat, tc.r, tc.g, tc.b );
					any = true;

				} else if ( roll < ( acc += pFern ) ) {

					const v = ( rand() * 3 ) | 0;
					const sc = 0.66 + rand() * 0.62;
					this._euler.set( ( rand() - 0.5 ) * 0.1, rand() * TAU, ( rand() - 0.5 ) * 0.1 );
					this._quat.setFromEuler( this._euler );
					const tc = this._tint( 0.25 + rand() * 0.04, inSwampBank ? 0.24 : 0.14, ( 0.88 + rand() * 0.18 ) * ( inSwampBank ? 0.66 : 1 ) );
					this._pushRec( out[ 'fern' + v ], rx, s.h - 0.05, rz, sc * ( 0.88 + rand() * 0.24 ), sc, this._quat, tc.r, tc.g, tc.b );
					any = true;

				} else if ( roll < ( acc += pSedge ) ) {

					const v = rand() < 0.5 ? 0 : 1;
					const sc = 0.68 + rand() * 0.56;
					this._euler.set( ( rand() - 0.5 ) * 0.08, rand() * TAU, ( rand() - 0.5 ) * 0.08 );
					this._quat.setFromEuler( this._euler );
					const tc = this._tint( isCoastalBeach ? 0.16 + rand() * 0.05 : 0.23 + rand() * 0.04, 0.14, 0.90 + rand() * 0.14 );
					this._pushRec( out[ 'sedge' + v ], rx, s.h - 0.04, rz, sc * ( 0.85 + rand() * 0.30 ), sc, this._quat, tc.r, tc.g, tc.b );
					any = true;

				} else if ( roll < ( acc += pBoulder ) ) {

					const v = ( rand() * 3 ) | 0;
					const sc = inCreekBank ? 0.42 + rand() * 0.68 : ( rand() < 0.22 ? 1.6 + rand() * 2.0 : 0.6 + rand() * 1.1 ) * ( 1 + sstep( 0.3, 0.8, s.slope ) * 0.5 );
					this._euler.set( ( rand() - 0.5 ) * 0.22, rand() * TAU, ( rand() - 0.5 ) * 0.22 );
					this._quat.setFromEuler( this._euler );
					const tc = rand() < 0.78 ? this._tint( 0.31, 0.28 + rand() * 0.1, 0.8 + rand() * 0.16 ) : this._tint( 0.12, 0.05, 0.86 + rand() * 0.18 );
					this._pushRec( out[ 'boulder' + v ], rx, s.h - 0.12 - s.slope * sc * 0.45, rz, sc * 0.82, sc, this._quat, tc.r, tc.g, tc.b );
					any = true;

				} else if ( roll < ( acc += pLog ) ) {

					const v = rand() < 0.5 ? 0 : 1;
					const sc = 0.72 + rand() * 0.58;
					this._euler.set( ( rand() - 0.5 ) * 0.12, rand() * TAU, ( rand() - 0.5 ) * 0.12 );
					this._quat.setFromEuler( this._euler );
					const tc = this._tint( 0.15, 0.08, 0.88 + rand() * 0.16 );
					this._pushRec( out[ 'log' + v ], rx, s.h - 0.05, rz, sc, sc, this._quat, tc.r, tc.g, tc.b );
					any = true;

				} else if ( roll < ( acc += pCoconut ) ) {

					const sc = 0.85 + rand() * 0.38;
					this._euler.set( ( rand() - 0.5 ) * 0.6, rand() * TAU, ( rand() - 0.5 ) * 0.6 );
					this._quat.setFromEuler( this._euler );
					const greenNut = rand() < 0.32;
					const tc = this._color.setRGB( greenNut ? 0.30 : 0.38, greenNut ? 0.42 : 0.27, greenNut ? 0.14 : 0.15, SRGBColorSpace );
					this._pushRec( out.coconut0, rx, s.h - 0.02, rz, sc, sc, this._quat, tc.r, tc.g, tc.b );
					any = true;

				}

			}

		}

		if ( ! any ) return { empty: true };
		const packed = { empty: false };
		for ( const k in out ) packed[ k ] = out[ k ].length ? new Float32Array( out[ k ] ) : null;
		return packed;

	}

	_put( layer, src, bx, bz ) {

		if ( ! src || ! layer ) return true;
		const count = src.length / FLORA_RECORD;
		if ( layer.n + count > layer.capacity ) return false;
		const dst = layer.data;
		const base = layer.n * FLORA_RECORD;
		dst.set( src, base );
		for ( let i = 0; i < count; i ++ ) {

			dst[ base + i * FLORA_RECORD ] += bx;
			dst[ base + i * FLORA_RECORD + 2 ] += bz;

		}
		layer.n += count;
		return true;

	}

	setHidden( hidden ) {

		const h = !! hidden;
		if ( this._hidden === h ) return;
		this._hidden = h;
		for ( const k in this.layers ) {

			const layer = this.layers[ k ];
			layer.mesh.visible = ! h && layer.n > 0;

		}

	}

	_uploadLayer( layer ) {

		layer.geometry.instanceCount = layer.n;
		layer.mesh.visible = ! this._hidden && layer.n > 0;
		if ( layer.n === 0 ) return;
		if ( Array.isArray( layer.buffer.updateRanges ) ) {

			layer.buffer.updateRanges.length = 0;
			layer.buffer.updateRanges.push( { start: 0, count: layer.n * FLORA_RECORD } );

		}
		layer.buffer.needsUpdate = true;

	}

	_rebuildMacro( vx, vz ) {

		this._macroDirty = false;
		const d = this.data, t = this.tier, L = this.layers;
		const macroKeys = [
			'palmNear0', 'palmNear1', 'palmNear2', 'palmNear3',
			'palmFar0', 'palmFar1', 'palmFar2', 'palmFar3',
			'palmImp0', 'palmImp1', 'palmImp2', 'palmImp3',
			'tfNear0', 'tfNear1', 'tfNear2', 'tfFar0', 'tfFar1', 'tfFar2',
			'tfImp0', 'tfImp1', 'tfImp2',
			'blNear0', 'blNear1', 'blNear2', 'blFar0', 'blFar1', 'blFar2',
			'blImp0', 'blImp1', 'blImp2',
			'banNear0', 'banNear1', 'banNear2', 'banFar0', 'banFar1', 'banFar2',
			'banImp0', 'banImp1', 'banImp2',
			'mgNear0', 'mgNear1', 'mgNear2', 'mgFar0', 'mgFar1', 'mgFar2',
			'mgImp0', 'mgImp1', 'mgImp2',
			'cypNear0', 'cypNear1', 'cypNear2', 'cypFar0', 'cypFar1', 'cypFar2',
			'cypImp0', 'cypImp1', 'cypImp2',
			'mossNear0', 'mossNear1',
			'snagNear0', 'snagNear1', 'snagFar0', 'snagFar1', 'snagImp0', 'snagImp1',
		];
		for ( const k of macroKeys ) L[ k ].n = 0;

		const n = Math.ceil( ( t.macroRadius + MACRO_CELL ) / MACRO_CELL );
		const near = [];
		for ( let dz = - n; dz <= n; dz ++ ) {

			for ( let dx = - n; dx <= n; dx ++ ) {

				const cx = this._macroCX + dx, cz = this._macroCZ + dz;
				const cell = this.macroCells.get( cx + ',' + cz );
				if ( ! cell || cell.empty ) continue;
				const dist = Math.hypot( ( cx + 0.5 ) * MACRO_CELL - vx, ( cz + 0.5 ) * MACRO_CELL - vz );
				if ( dist > t.macroRadius + MACRO_CELL * 0.75 ) continue;
				near.push( { cell, dist, cx, cz, bx: cx * MACRO_CELL - d.offsetX, bz: cz * MACRO_CELL - d.offsetZ } );

			}

		}
		near.sort( ( a, b ) => a.dist - b.dist );

		// isle23 band edges for the mid <-> imposter hand-over: the mid band
		// keeps plants out to outFlat, imposters start at inFlat; between the
		// two a plant sits in BOTH bands and the screen-door cross-fades it.
		const flatW = Math.max( LOD_BAND_MIN, this.flatMacro * LOD_BAND );
		const outFlat = ( this.flatMacro + flatW ) / ( 1 - LOD_JITTER ) + LOD_MARGIN;
		const inFlat = ( this.flatMacro - flatW ) / ( 1 + LOD_JITTER ) - LOD_MARGIN;
		const HALF = MACRO_CELL * 0.7072;

		// band: 0 = near cell, 1 = mid cell, 2 = imposter cell, 3 = straddles
		// the flat threshold (split per plant)
		const putLOD = ( nearKey, farKey, impKey, src, bx, bz, band, cx, cz ) => {

			if ( ! src ) return;
			if ( band === 0 ) {

				if ( this._put( L[ nearKey ], src, bx, bz ) ) return;
				band = 1;

			}
			if ( band === 1 ) {

				if ( this._put( L[ farKey ], src, bx, bz ) ) return;
				band = 2;

			}
			if ( band === 2 ) {

				this._put( L[ impKey ], src, bx, bz );
				return;

			}
			const mid = [], imp = [];
			const count = src.length / FLORA_RECORD;
			for ( let i = 0; i < count; i ++ ) {

				const px = src[ i * FLORA_RECORD ] + cx * MACRO_CELL;
				const pz = src[ i * FLORA_RECORD + 2 ] + cz * MACRO_CELL;
				const dd = Math.hypot( px - vx, pz - vz );
				if ( dd < outFlat ) for ( let j = 0; j < FLORA_RECORD; j ++ ) mid.push( src[ i * FLORA_RECORD + j ] );
				if ( dd > inFlat ) for ( let j = 0; j < FLORA_RECORD; j ++ ) imp.push( src[ i * FLORA_RECORD + j ] );

			}
			if ( mid.length ) {

				const arr = new Float32Array( mid );
				if ( ! this._put( L[ farKey ], arr, bx, bz ) ) this._put( L[ impKey ], arr, bx, bz );

			}
			if ( imp.length ) this._put( L[ impKey ], new Float32Array( imp ), bx, bz );

		};

		for ( const c of near ) {

			const band = c.dist < t.nearTree ? 0 : ( c.dist + HALF <= inFlat ? 1 : ( c.dist - HALF >= outFlat ? 2 : 3 ) );
			for ( let i = 0; i < 4; i ++ ) putLOD( 'palmNear' + i, 'palmFar' + i, 'palmImp' + i, c.cell[ 'palm' + i ], c.bx, c.bz, band, c.cx, c.cz );
			for ( let i = 0; i < 3; i ++ ) {

				putLOD( 'tfNear' + i, 'tfFar' + i, 'tfImp' + i, c.cell[ 'tf' + i ], c.bx, c.bz, band, c.cx, c.cz );
				putLOD( 'blNear' + i, 'blFar' + i, 'blImp' + i, c.cell[ 'bl' + i ], c.bx, c.bz, band, c.cx, c.cz );
				putLOD( 'banNear' + i, 'banFar' + i, 'banImp' + i, c.cell[ 'ban' + i ], c.bx, c.bz, band, c.cx, c.cz );
				putLOD( 'mgNear' + i, 'mgFar' + i, 'mgImp' + i, c.cell[ 'mg' + i ], c.bx, c.bz, band, c.cx, c.cz );
				putLOD( 'cypNear' + i, 'cypFar' + i, 'cypImp' + i, c.cell[ 'cyp' + i ], c.bx, c.bz, band, c.cx, c.cz );

			}
			for ( let i = 0; i < 2; i ++ ) {

				putLOD( 'snagNear' + i, 'snagFar' + i, 'snagImp' + i, c.cell[ 'snag' + i ], c.bx, c.bz, band, c.cx, c.cz );
				if ( band === 0 ) this._put( L[ 'mossNear' + i ], c.cell[ 'moss' + i ], c.bx, c.bz );

			}

		}
		for ( const k of macroKeys ) this._uploadLayer( L[ k ] );

	}

	_rebuildMicro( vx, vz ) {

		this._microDirty = false;
		const d = this.data, t = this.tier, L = this.layers;
		const microKeys = [
			'shrubNear0', 'shrubNear1', 'shrubNear2', 'shrubFar0', 'shrubFar1', 'shrubFar2',
			'fernNear0', 'fernNear1', 'fernNear2', 'fernFar0', 'fernFar1', 'fernFar2',
			'sedgeNear0', 'sedgeNear1', 'sedgeFar0', 'sedgeFar1',
			'reedNear0', 'reedNear1', 'reedFar0', 'reedFar1',
			'lilyNear0', 'lilyNear1', 'lilyFar0', 'lilyFar1',
			'calamites0', 'calamites1', 'knees0', 'knees1',
			'log0', 'log1', 'boulder0', 'boulder1', 'boulder2', 'coconut0',
		];
		for ( const k of microKeys ) L[ k ].n = 0;

		const n = Math.ceil( ( t.microRadius + MICRO_CELL ) / MICRO_CELL );
		const near = [];
		for ( let dz = - n; dz <= n; dz ++ ) {

			for ( let dx = - n; dx <= n; dx ++ ) {

				const cx = this._microCX + dx, cz = this._microCZ + dz;
				const cell = this.microCells.get( cx + ',' + cz );
				if ( ! cell || cell.empty ) continue;
				const dist = Math.hypot( ( cx + 0.5 ) * MICRO_CELL - vx, ( cz + 0.5 ) * MICRO_CELL - vz );
				if ( dist > t.microRadius + MICRO_CELL * 0.75 ) continue;
				near.push( { cell, dist, bx: cx * MICRO_CELL - d.offsetX, bz: cz * MICRO_CELL - d.offsetZ } );

			}

		}
		near.sort( ( a, b ) => a.dist - b.dist );

		const putLOD = ( nearKey, farKey, src, bx, bz, isNear ) => {

			if ( ! src ) return;
			if ( ! ( isNear && this._put( L[ nearKey ], src, bx, bz ) ) ) {

				this._put( L[ farKey ], src, bx, bz );

			}

		};

		for ( const c of near ) {

			const isNear = c.dist < t.nearUnder;
			for ( let i = 0; i < 3; i ++ ) {

				putLOD( 'shrubNear' + i, 'shrubFar' + i, c.cell[ 'shrub' + i ], c.bx, c.bz, isNear );
				putLOD( 'fernNear' + i, 'fernFar' + i, c.cell[ 'fern' + i ], c.bx, c.bz, isNear );
				this._put( L[ 'boulder' + i ], c.cell[ 'boulder' + i ], c.bx, c.bz );

			}
			for ( let i = 0; i < 2; i ++ ) {

				putLOD( 'sedgeNear' + i, 'sedgeFar' + i, c.cell[ 'sedge' + i ], c.bx, c.bz, isNear );
				putLOD( 'reedNear' + i, 'reedFar' + i, c.cell[ 'reed' + i ], c.bx, c.bz, isNear );
				putLOD( 'lilyNear' + i, 'lilyFar' + i, c.cell[ 'lily' + i ], c.bx, c.bz, isNear );
				this._put( L[ 'calamites' + i ], c.cell[ 'calamites' + i ], c.bx, c.bz );
				this._put( L[ 'knees' + i ], c.cell[ 'knees' + i ], c.bx, c.bz );
				this._put( L[ 'log' + i ], c.cell[ 'log' + i ], c.bx, c.bz );

			}
			this._put( L.coconut0, c.cell.coconut0, c.bx, c.bz );

		}
		for ( const k of microKeys ) this._uploadLayer( L[ k ] );

	}

	warm( cameraPos, budgetMs = 130 ) {

		const fakeCam = { position: cameraPos, matrixWorld: { elements: [ 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 ] } };
		this.update( 0, fakeCam, false, budgetMs );

	}

	update( dt, camera, shifting = false, budgetMs = 2.0 ) {

		const U = this.params.fields;
		U.camPos.value.copy( camera.position );
		if ( camera.matrixWorld && camera.matrixWorld.elements ) {

			const m = camera.matrixWorld.elements;
			U.camRight.value.set( m[ 0 ], m[ 1 ], m[ 2 ] ).normalize();
			U.camUp.value.set( m[ 4 ], m[ 5 ], m[ 6 ] ).normalize();

		}
		const wd = G.windDir.value;
		const ws = G.windSpeed.value;
		U.windDir.value.copy( wd );
		U.windAmt.value = Math.min( 1.4, ws / 12 );
		U.time.value = G.time.value;
		const gustSpd = 0.7 * ws + 1.5;
		this._gust.x = ( this._gust.x + wd.x * gustSpd * dt ) % 10000;
		this._gust.y = ( this._gust.y + wd.y * gustSpd * dt ) % 10000;
		U.gustOffset.value.copy( this._gust );
		U.worldOffset.value.set( this.data.offsetX, this.data.offsetZ );

		if ( shifting || this._hidden ) return;

		const d = this.data, t = this.tier;
		const vx = camera.position.x + d.offsetX;
		const vz = camera.position.z + d.offsetZ;
		const offsetMoved = d.offsetX !== this._ox || d.offsetZ !== this._oz;
		if ( offsetMoved ) {

			this._ox = d.offsetX;
			this._oz = d.offsetZ;
			this._macroDirty = true;
			this._microDirty = true;

		}

		// Queue macro cells
		const mcx = Math.floor( vx / MACRO_CELL ), mcz = Math.floor( vz / MACRO_CELL );
		if ( mcx !== this._macroCX || mcz !== this._macroCZ ) {

			this._macroCX = mcx;
			this._macroCZ = mcz;
			this._macroDirty = true;
			const n = Math.ceil( ( t.macroRadius + MACRO_CELL ) / MACRO_CELL );
			this.macroQueue.length = 0;
			for ( let dz = - n; dz <= n; dz ++ ) {

				for ( let dx = - n; dx <= n; dx ++ ) {

					if ( Math.hypot( dx, dz ) * MACRO_CELL > t.macroRadius + MACRO_CELL ) continue;
					const key = ( mcx + dx ) + ',' + ( mcz + dz );
					if ( ! this.macroCells.has( key ) ) this.macroQueue.push( [ mcx + dx, mcz + dz, dx * dx + dz * dz ] );

				}

			}
			this.macroQueue.sort( ( a, b ) => a[ 2 ] - b[ 2 ] );
			if ( this.macroCells.size > 1400 ) {

				for ( const key of this.macroCells.keys() ) {

					const [ x, z ] = key.split( ',' ).map( Number );
					if ( Math.abs( x - mcx ) > n + 6 || Math.abs( z - mcz ) > n + 6 ) this.macroCells.delete( key );

				}

			}

		}

		// Queue micro cells
		const ucx = Math.floor( vx / MICRO_CELL ), ucz = Math.floor( vz / MICRO_CELL );
		if ( ucx !== this._microCX || ucz !== this._microCZ ) {

			this._microCX = ucx;
			this._microCZ = ucz;
			this._microDirty = true;
			const n = Math.ceil( ( t.microRadius + MICRO_CELL ) / MICRO_CELL );
			this.microQueue.length = 0;
			for ( let dz = - n; dz <= n; dz ++ ) {

				for ( let dx = - n; dx <= n; dx ++ ) {

					if ( Math.hypot( dx, dz ) * MICRO_CELL > t.microRadius + MICRO_CELL ) continue;
					const key = ( ucx + dx ) + ',' + ( ucz + dz );
					if ( ! this.microCells.has( key ) ) this.microQueue.push( [ ucx + dx, ucz + dz, dx * dx + dz * dz ] );

				}

			}
			this.microQueue.sort( ( a, b ) => a[ 2 ] - b[ 2 ] );
			if ( this.microCells.size > 900 ) {

				for ( const key of this.microCells.keys() ) {

					const [ x, z ] = key.split( ',' ).map( Number );
					if ( Math.abs( x - ucx ) > n + 6 || Math.abs( z - ucz ) > n + 6 ) this.microCells.delete( key );

				}

			}

		}

		const t0 = performance.now();
		while ( ( this.macroQueue.length || this.microQueue.length ) && performance.now() - t0 < budgetMs ) {

			if ( this.microQueue.length ) {

				const [ cx, cz ] = this.microQueue.shift();
				const cell = this._generateMicroCell( cx, cz );
				this.microCells.set( cx + ',' + cz, cell );
				if ( ! cell.empty ) this._microDirty = true;

			}
			if ( this.macroQueue.length && performance.now() - t0 < budgetMs ) {

				const [ cx, cz ] = this.macroQueue.shift();
				const cell = this._generateMacroCell( cx, cz );
				this.macroCells.set( cx + ',' + cz, cell );
				if ( ! cell.empty ) this._macroDirty = true;

			}

		}

		this._tick = ( this._tick + 1 ) & 3;
		if ( this._macroDirty && ( ! this.macroQueue.length || this._tick === 0 || offsetMoved ) ) this._rebuildMacro( vx, vz );
		if ( this._microDirty && ( ! this.microQueue.length || this._tick === 2 || offsetMoved ) ) this._rebuildMicro( vx, vz );

	}

}
