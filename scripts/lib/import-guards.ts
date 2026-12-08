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
const MIN_SWISS_ROUNDS = 3;

interface CardEntry {
	cardName: string;
	quantity: number;
}

/**
 * Whether the mainboard runs every nonbasic card as a 1-of, or null when it
 * has too few nonbasics to tell (see MIN_NONBASIC_CARDS).
 */
function judgeSingleton(mainboard: CardEntry[]): boolean | null {
	const nonbasics = mainboard.filter((c) => !BASIC_LANDS.has(c.cardName));
	if (nonbasics.length < MIN_NONBASIC_CARDS) return null;
	return nonbasics.every((c) => c.quantity === 1);
}

/** True if the mainboard runs every nonbasic card as a 1-of. */
export function isSingletonDeck(mainboard: CardEntry[]): boolean {
	return judgeSingleton(mainboard) === true;
}

/** Share of judged decklists (see MIN_NONBASIC_CARDS) that are singleton. */
export function singletonShare(tournament: TournamentData): number {
	const verdicts = Object.values(tournament.decklists)
		.map((deck) => judgeSingleton(deck.mainboard))
		.filter((v) => v !== null);
	if (verdicts.length === 0) return 0;
	return verdicts.filter(Boolean).length / verdicts.length;
}

export function isSingletonFormat(format: string): boolean {
	return SINGLETON_FORMATS.has(format.toLowerCase().trim());
}

/**
 * Reasons the tournament should not be imported as `format`; empty if it
 * passes. `format` is the format it will be filed under.
 */
export function importProblems(tournament: TournamentData, format: string): string[] {
	const problems: string[] = [];

	const deckCount = Object.keys(tournament.decklists).length;
	if (deckCount === 0) problems.push("no decklists");

	const swissRounds = Object.values(tournament.rounds).filter(
		(r) => !r.isPlayoff,
	).length;
	if (swissRounds < MIN_SWISS_ROUNDS) {
		problems.push(
			`only ${swissRounds} completed Swiss round(s), need ${MIN_SWISS_ROUNDS}`,
		);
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
