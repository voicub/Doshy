/** The current Overture Maps release and where its buildings archive is (a PMTiles file on one of Overture's hosts). */
export type OvertureRelease = { release: string; url: string };

/** A release as remembered, with when it was looked up (epoch ms). */
export type SavedRelease = { at: number; release: OvertureRelease };
