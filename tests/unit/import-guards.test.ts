import { describe, expect, it } from "vitest";
import { isOnlineEvent } from "../../scripts/lib/assembler";
import {
	importProblems,
	isSingletonDeck,
	singletonShare,
} from "../../scripts/lib/import-guards";
import type { DecklistInfo } from "../../src/lib/types/decklist";
import type { RoundInfo, TournamentData } from "../../src/lib/types/tournament";

function cards(count: number, quantity: number, prefix = "Card") {
	return Array.from({ length: count }, (_, i) => ({
		cardName: `${prefix} ${i}`,
		quantity,
	}));
}

const highlanderDeck = [...cards(40, 1), { cardName: "Island", quantity: 10 }];
const vintageDeck = [
	...cards(20, 1),
	{ cardName: "Force of Will", quantity: 4 },
	{ cardName: "Island", quantity: 3 },
];

function deck(mainboard: DecklistInfo["mainboard"]): DecklistInfo {
	return {
		playerId: "1",
		mainboard,
		sideboard: [],
		commanders: null,
		companion: null,
		reportedArchetype: null,
	};
}

function round(number: number, isPlayoff = false): RoundInfo {
	return { name: `Round ${number}`, number, isPlayoff, matches: [] };
}

function tournament(
	decks: DecklistInfo["mainboard"][],
	rounds: RoundInfo[] = [round(1), round(2), round(3), round(4)],
): TournamentData {
	return {
		meta: {
			id: "melee-1",
			name: "Test",
			date: "2026-12-05",
			formats: ["Vintage"],
			url: "https://melee.gg/Tournament/View/1",
			fetchedAt: "2026-12-07T00:00:00.000Z",
			playerCount: decks.length,
			roundCount: rounds.length,
			source: "melee",
			tabletop: true,
		},
		players: {},
		decklists: Object.fromEntries(decks.map((d, i) => [`d${i}`, deck(d)])),
		rounds: Object.fromEntries(rounds.map((r) => [r.name, r])),
	};
}

describe("isSingletonDeck", () => {
	it("treats all-1-of nonbasics as singleton, ignoring basic land counts", () => {
		expect(isSingletonDeck(highlanderDeck)).toBe(true);
	});

	it("rejects decks with any nonbasic played as more than one copy", () => {
		expect(isSingletonDeck(vintageDeck)).toBe(false);
	});

	it("does not judge decks with too few nonbasics to tell", () => {
		expect(isSingletonDeck(cards(10, 1))).toBe(false);
	});

	it("counts snow basics as basics", () => {
		const deckWithSnow = [
			...cards(25, 1),
			{ cardName: "Snow-Covered Island", quantity: 8 },
		];
		expect(isSingletonDeck(deckWithSnow)).toBe(true);
	});
});

describe("singletonShare", () => {
	it("is the share of judged decks that are singleton", () => {
		const t = tournament([highlanderDeck, highlanderDeck, vintageDeck, cards(5, 1)]);
		expect(singletonShare(t)).toBeCloseTo(2 / 3);
	});

	it("is 0 with no decklists", () => {
		expect(singletonShare(tournament([]))).toBe(0);
	});
});

describe("importProblems", () => {
	it("passes a normal event", () => {
		expect(importProblems(tournament([vintageDeck, vintageDeck]), "Vintage")).toEqual(
			[],
		);
	});

	it("rejects a Highlander event filed as Vintage", () => {
		const problems = importProblems(
			tournament([highlanderDeck, highlanderDeck, vintageDeck]),
			"Vintage",
		);
		expect(problems).toHaveLength(1);
		expect(problems[0]).toMatch(/67% of decks are singleton/);
	});

	it("accepts singleton decks in Duel Commander", () => {
		expect(importProblems(tournament([highlanderDeck]), "Duel Commander")).toEqual([]);
	});

	it("rejects events with no decklists", () => {
		expect(importProblems(tournament([]), "Legacy")).toEqual(["no decklists"]);
	});

	it("rejects events with too few Swiss rounds, not counting playoffs", () => {
		const t = tournament([vintageDeck], [round(1), round(2), round(3, true)]);
		expect(importProblems(t, "Vintage")).toEqual([
			"only 2 completed Swiss round(s), need 3",
		]);
	});
});

describe("isOnlineEvent", () => {
	it("matches the Arena Championship", () => {
		expect(isOnlineEvent("Arena Championship 13")).toBe(true);
	});

	it("does not match paper events that mention online or arena", () => {
		expect(
			isOnlineEvent(
				"LCQ - Standard - SCG CON Baltimore - Friday - 9:30 am (Online Registration Only)",
			),
		).toBe(false);
		expect(isOnlineEvent("第4回 S-Trad ARENA フォーマット：モダン")).toBe(false);
	});
});
