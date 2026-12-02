// Rough CPU speed estimate from the model name.
// The weights below are hand-picked approximations, NOT benchmark results.
// Names that are not recognised are left unscored.

export interface Cpu {
	label: string; // e.g. "i5-4460"
	index: number; // bigger is faster
}

const INTEL_TIER: Record<string, number> = { '3': 1, '5': 1.5, '7': 1.9, '9': 2.3 };
const INTEL_GEN: Record<number, number> = {
	1: 0.85, 2: 1, 3: 1.07, 4: 1.15, 5: 1.18, 6: 1.25, 7: 1.32,
	8: 1.6, 9: 1.7, 10: 1.85, 11: 2.05, 12: 2.6, 13: 2.9, 14: 3,
};
const RYZEN_TIER: Record<string, number> = { '3': 1.1, '5': 1.5, '7': 1.85, '9': 2.3 };
const RYZEN_SERIES: Record<number, number> = { 1: 1.4, 2: 1.55, 3: 2, 4: 1.9, 5: 2.4, 6: 2.5, 7: 2.9, 8: 2.8, 9: 3.2 };
const FX: Record<string, number> = { '4': 0.9, '6': 1.1, '8': 1.3, '9': 1.45 };

// Laptop chips are slower than desktop chips with a similar name
function laptopFactor(suffix: string): number {
	if (/^(U|Y|G\d)/i.test(suffix)) return 0.65;
	if (/^(H|P)/i.test(suffix)) return 0.9;
	return 1;
}

function make(label: string, index: number | undefined): Cpu | null {
	return index === undefined || Number.isNaN(index) ? null : { label, index };
}

const PATTERNS: [RegExp, (m: RegExpMatchArray) => Cpu | null][] = [
	[
		/\bi([3579])[\s-]?(\d{3,5})(G\d|[A-Z]{0,2})/gi,
		([, tier, model, suffix]) => {
			// 750 -> 1st gen, 4460 -> 4th, 1165G7 and 12400 -> first two digits
			const gen = model.length === 3 ? 1 : Number(model.slice(0, model.length === 5 || model[0] === '1' ? 2 : 1));
			return make(`i${tier}-${model}${suffix}`, INTEL_TIER[tier] * INTEL_GEN[gen] * laptopFactor(suffix));
		},
	],
	[
		/\bCore\s+Ultra\s+([579])[\s-]+(\d{3})([A-Z]{0,2})/gi,
		([, tier, model, suffix]) =>
			make(`Core Ultra ${tier} ${model}${suffix}`, INTEL_TIER[tier] * 3.1 * laptopFactor(suffix)),
	],
	[
		/\bRyzen\s+([3579])\s+(?:PRO\s+)?(\d{4})(X3D|[A-Z]{0,2})/gi,
		([, tier, model, suffix]) =>
			make(`Ryzen ${tier} ${model}${suffix}`, RYZEN_TIER[tier] * RYZEN_SERIES[Number(model[0])] * laptopFactor(suffix)),
	],
	[/\bFX[\s-]?([4689])(\d{3})\b/gi, ([, cores, rest]) => make(`FX-${cores}${rest}`, FX[cores])],
	[/\bCore\s*2\s*Duo\b/gi, () => make('Core 2 Duo', 0.45)],
	[/\bCore\s*2\s*Quad\b/gi, () => make('Core 2 Quad', 0.75)],
];

/** Every recognised CPU model in a text such as "i5-4460 or AMD FX-6300" */
export function findCpus(text: string): Cpu[] {
	const clean = text.replace(/\((R|TM)\)|[®™]/gi, '');
	return PATTERNS.flatMap(([pattern, read]) => Array.from(clean.matchAll(pattern), read)).filter(
		(cpu): cpu is Cpu => cpu !== null,
	);
}
