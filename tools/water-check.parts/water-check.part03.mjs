			`the kelp under the waves (the plants' own shader code, ${ KS.KELP_SEA_K } trains of ${ Sea.SEA_N }): ${ kN } points of plants in 4 .. 48 m of water, clear day to storm x 2.5 — none above the drawn surface (the closest ${ kMin.toFixed( 2 ) } m under it: ${ kWorst }), none under its own bed; by sea state the closest is ${ kBy.join( " / " ) } m; they ride up to ${ kMoved.toFixed( 1 ) } m with the water while the holdfasts stay put (${ ( kRoot * 100 ).toFixed( 1 ) } cm at most). Held under the still water line as before, ${ kOld } of them (${ ( kOld / kN * 100 ).toFixed( 0 ) } %) stood out of the sea` );
	}
} catch ( e ) { failed ++; console.error( 'FAIL frames: ' + ( e.stack || e.message ).split( '\n' ).slice( 0, 5 ).join( ' | ' ) ); }
console.log( failed ? `\n${ failed } FAILED` : '\nall water checks passed' );
process.exit( failed ? 1 : 0 );
