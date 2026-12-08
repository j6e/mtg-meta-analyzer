/**
 * Sanity checks a fetched melee tournament must pass before it is written
 * to data/. They catch events melee.gg lets organizers mislabel, which
 * would otherwise sit in a format's metagame as permanent Unknowns:
 *
 * - Singleton events. melee.gg has no Highlander format, so 7-Point and
 *   European Highlander events get registered as Vintage or Legacy.
 * - Events with no decklists, or with results for only a round or two.
 */
import type { TournamentData } from "../../src/lib/types/tournament";

/** Formats where every deck is singleton by design. */
const SINGLETON_FORMATS = new Set(["duel commander", "commander"]);

const BASIC_LANDS = new Set(
	["Plains", "Island", "Swamp", "Mountain", "Forest", "Wastes"].flatMap((b) => [
		b,
		`Snow-Covered ${b}`,
	]),
);

/** Decks with fewer distinct nonbasic cards than this are not judged. */
const MIN_NONBASIC_CARDS = 20;

/** Share of decks that must be singleton for the event to count as singleton. */
const SINGLETON_EVENT_SHARE = 0.5;

/** Exit code fetch-tournament.ts uses when importProblems() rejects an event. */
export const SKIPPED_EXIT_CODE = 2;

/** Fewest completed Swiss rounds an event needs to be worth importing. */
export const DEFAULT_MIN_ROUNDS = 3;

interface CardEntry {
	cardName: string;
	quantity: number;
}

/** True if the mainboard runs every nonbasic card as a 1-of. */
export function isSingletonDeck(mainboard: CardEntry[]): boolean {
	const nonbasics = mainboard.filter((c) => !BASIC_LANDS.has(c.cardName));
	if (nonbasics.length < MIN_NONBASIC_CARDS) return false;
	return nonbasics.every((c) => c.quantity === 1);
}

/** Share of judged decklists (see MIN_NONBASIC_CARDS) that are singleton. */
export function singletonShare(tournament: TournamentData): number {
	let judged = 0;
	let singleton = 0;
	for (const deck of Object.values(tournament.decklists)) {
		const nonbasics = deck.mainboard.filter((c) => !BASIC_LANDS.has(c.cardName));
		if (nonbasics.length < MIN_NONBASIC_CARDS) continue;
		judged++;
		if (isSingletonDeck(deck.mainboard)) singleton++;
	}
	return judged === 0 ? 0 : singleton / judged;
}

export function isSingletonFormat(format: string): boolean {
	return SINGLETON_FORMATS.has(format.toLowerCase().trim());
}

/**
 * Reasons the tournament should not be imported as `format`; empty if it
 * passes. `format` is the format it will be filed under.
 */
export function importProblems(
	tournament: TournamentData,
	format: string,
	{ minRounds = DEFAULT_MIN_ROUNDS }: { minRounds?: number } = {},
): string[] {
	const problems: string[] = [];

	const deckCount = Object.keys(tournament.decklists).length;
	if (deckCount === 0) problems.push("no decklists");

	const swissRounds = Object.values(tournament.rounds).filter(
		(r) => !r.isPlayoff,
	).length;
	if (swissRounds < minRounds) {
		problems.push(`only ${swissRounds} completed Swiss round(s), need ${minRounds}`);
	}

	if (!isSingletonFormat(format)) {
		const share = singletonShare(tournament);
		if (share >= SINGLETON_EVENT_SHARE) {
			problems.push(
				`${Math.round(share * 100)}% of decks are singleton, not ${format} (likely Highlander)`,
			);
		}
	}

	return problems;
}
