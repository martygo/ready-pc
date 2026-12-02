// ReadyPC score: compares the PC specs from collect-specs.ps1 with the
// parts of a game's requirements that can be read reliably from text.
// CPUs and graphics cards are compared with rough estimates (cpu.ts, gpu.ts).

import { Cpu, findCpus } from './cpu';
import { findGpus, Gpu } from './gpu';

export interface Specs {
	cpu: { name: string; cores: number; threads: number } | null;
	gpus: { name: string; dedicatedVramMB: number | null; featureLevels: string[] }[];
	ramGB: number | null;
	os: { name: string; build: number; arch: string } | null;
	directX: string | null;
	disks: { drive: string; freeGB: number }[];
	warnings: string[];
}

/** Requirement lines by English label, e.g. { Memory: "8 GB RAM" } */
export type Requirements = Record<string, string>;

export interface Check {
	name: string;
	have: string;
	needs: string; // "8 GB (rec. 16 GB)"
	points: number | null; // 0..1, null = not scored
	notStated?: boolean; // nothing to compare with: shown as passed, but not scored
}

export interface Result {
	score: number | null; // null when nothing could be compared
	checks: Check[];
}

interface Rule<T> {
	name: string;
	find: (reqs: Requirements) => string | undefined;
	parse: (text: string) => T | null;
	have: (specs: Specs) => T | null;
	meets: (have: T, need: T) => boolean;
	show: (value: T) => string;
}

function sizeGB(text: string): number | null {
	const m = text.match(/(\d+(?:[.,]\d+)?)\s*(TB|GB|MB)\b/i);
	if (!m) return null;
	const n = parseFloat(m[1].replace(',', '.'));
	const unit = m[2].toUpperCase();
	return unit === 'TB' ? n * 1024 : unit === 'MB' ? n / 1024 : n;
}

function showGB(gb: number): string {
	return gb < 1 ? `${Math.round(gb * 1024)} MB` : `${Math.round(gb * 10) / 10} GB`;
}

// A size clearly marked as video memory, e.g. "4GB VRAM", "4 GB+ of VRAM" or "VRAM: 4 GB"
function markedVramGB(text: string): number | null {
	const m =
		text.match(
			/(\d+(?:[.,]\d+)?\s*(?:GB|MB))\s*\+?\s*(?:or\s+(?:more|higher)\s+)?(?:of\s+)?(?:VRAM|video[\s-]*(?:memory|ram)|dedicated|GDDR)/i,
		) ?? text.match(/(?:VRAM|video\s*(?:memory|ram))\s*(?::|of)?\s*(\d+(?:[.,]\d+)?\s*(?:GB|MB))/i);
	return m ? sizeGB(m[1]) : null;
}

// A size next to a card model, e.g. "GTX 1060 6GB". Only for the Graphics line.
// With several cards listed, any of them qualifies, so the smallest size counts.
function cardSizeGB(text: string): number | null {
	const matches = text.match(/\d+(?:[.,]\d+)?\s*(?:GB|MB)\b(?!\s*(?:of\s+)?(?:system\s+(?:RAM|memory)|RAM\b))/gi);
	const sizes = (matches ?? []).map((m) => sizeGB(m) as number);
	return sizes.length ? Math.min(...sizes) : null;
}

// Video memory a game asks for, as text such as "6 GB". Clear wording wins over a card's size.
function findVram(reqs: Requirements): string | undefined {
	const own = lineFor(reqs, /^(vram|video memory|video ram|dedicated video (memory|ram))$/i);
	if (own) return own;
	const graphics = lineFor(reqs, /^(graphics|video card|video)$/i) ?? '';
	// Some games mention VRAM on another line, such as "Additional Notes"
	const marked = [graphics, ...Object.values(reqs)].map(markedVramGB).find((gb) => gb !== null);
	const gb = marked ?? cardSizeGB(graphics);
	return gb === null ? undefined : `${gb} GB`;
}

function directXVersion(text: string): number | null {
	const m = text.match(/(?:version|directx|dx)\s*(\d+(?:\.\d+)?)/i);
	return m ? parseFloat(m[1]) : null;
}

// Lowest Windows build that matches the named version
const WINDOWS_BUILDS: [RegExp, number, string][] = [
	[/windows\s*xp/i, 2600, 'Windows XP'],
	[/windows\s*vista/i, 6000, 'Windows Vista'],
	[/windows\s*7/i, 7601, 'Windows 7'],
	[/windows\s*8\.1/i, 9600, 'Windows 8.1'],
	[/windows\s*8(?!\.)/i, 9200, 'Windows 8'],
	[/windows\s*10/i, 10240, 'Windows 10'],
	[/windows\s*11/i, 22000, 'Windows 11'],
];

interface OsNeed {
	build: number | null;
	label: string;
	needs64: boolean;
}

function parseOs(text: string): OsNeed | null {
	// "Windows 10/11" names 10 first, so the oldest listed version wins
	const found = WINDOWS_BUILDS.find(([re]) => re.test(text));
	const needs64 = /64[\s-]?bit|x64/i.test(text);
	if (!found && !needs64) return null;
	return { build: found ? found[1] : null, label: found ? found[2] : 'Windows', needs64 };
}

// With several CPUs listed, any of them qualifies, so the slowest one counts
function slowestCpu(text: string): Cpu | null {
	return findCpus(text).sort((a, b) => a.index - b.index)[0] ?? null;
}

const RULES: Rule<any>[] = [
	{
		name: 'CPU (estimate)',
		find: (r) => lineFor(r, /^processor$/i),
		parse: slowestCpu,
		have: (s) => (s.cpu ? slowestCpu(s.cpu.name) : null),
		meets: (have: Cpu, need: Cpu) => have.index >= need.index * 0.9, // the estimate is rough
		show: (cpu: Cpu) => cpu.label,
	} as Rule<Cpu>,
	{
		name: 'RAM',
		find: (r) => lineFor(r, /^memory$/i),
		parse: sizeGB,
		have: (s) => s.ramGB,
		meets: (have: number, need: number) => have >= need,
		show: showGB,
	} as Rule<number>,
	{
		name: 'Graphics card (estimate)',
		find: (r) => lineFor(r, /^(graphics|video card|video)$/i),
		// Any listed card qualifies, so the slowest one counts
		parse: (text) => findGpus(text).sort((a, b) => a.index - b.index)[0] ?? null,
		// A PC can have several; the fastest one counts
		have: (s) => s.gpus.flatMap((g) => findGpus(g.name)).sort((a, b) => b.index - a.index)[0] ?? null,
		meets: (have: Gpu, need: Gpu) => have.index >= need.index * 0.9,
		show: (gpu: Gpu) => gpu.label,
	} as Rule<Gpu>,
	{
		name: 'Video memory',
		find: findVram,
		parse: sizeGB,
		have: (s) => {
			const mb = s.gpus.map((g) => g.dedicatedVramMB ?? 0);
			return mb.length && Math.max(...mb) > 0 ? Math.max(...mb) / 1024 : null;
		},
		meets: (have: number, need: number) => have >= need * 0.95, // "4 GB" cards report a bit less
		show: showGB,
	} as Rule<number>,
	{
		name: 'Free disk space',
		find: (r) => lineFor(r, /^(storage|hard drive|hard disk|hard disk space|disk space|hdd)$/i),
		parse: sizeGB,
		have: (s) => (s.disks.length ? Math.max(...s.disks.map((d) => d.freeGB)) : null),
		meets: (have: number, need: number) => have >= need,
		show: showGB,
	} as Rule<number>,
	{
		name: 'DirectX',
		find: (r) => lineFor(r, /^directx$/i),
		parse: directXVersion,
		have: (s) => (s.directX ? directXVersion(s.directX) : null),
		meets: (have: number, need: number) => have >= need,
		show: (v: number) => `DirectX ${v}`,
	} as Rule<number>,
	{
		name: 'Windows',
		find: (r) => lineFor(r, /^(os|operating system)$/i),
		parse: parseOs,
		have: (s): OsNeed | null =>
			s.os ? { build: s.os.build, label: s.os.name.replace(/^Microsoft\s+/i, ''), needs64: /64/.test(s.os.arch) } : null,
		meets: (have: OsNeed, need: OsNeed) =>
			(!need.needs64 || have.needs64) && (need.build === null || (have.build ?? 0) >= need.build),
		show: (v: OsNeed) => (v.needs64 ? `${v.label} 64-bit` : v.label),
	} as Rule<OsNeed>,
];

function lineFor(reqs: Requirements, labels: RegExp): string | undefined {
	const key = Object.keys(reqs).find((k) => labels.test(k.replace(/[*:]/g, '').trim()));
	return key ? reqs[key] : undefined;
}

// True only if every card is recognised as built-in
function onlyBuiltInGraphics(specs: Specs): boolean {
	return specs.gpus.length > 0 && specs.gpus.every((g) => findGpus(g.name).some((found) => found.builtIn));
}

export function computeScore(specs: Specs, minimum: Requirements, recommended: Requirements): Result {
	// No requirements at all means they could not be loaded: don't score that as a pass
	const loaded = Object.keys(minimum).length > 0 || Object.keys(recommended).length > 0;
	const checks: Check[] = RULES.map((rule) => {
		const minLine = rule.find(minimum);
		const recLine = rule.find(recommended);
		const min = minLine ? rule.parse(minLine) : null;
		const rec = recLine ? rule.parse(recLine) : null;
		const have = rule.have(specs);

		const needs = [min !== null ? rule.show(min) : null, rec !== null ? `rec. ${rule.show(rec)}` : null]
			.filter(Boolean)
			.join(', ');
		const check: Check = {
			name: rule.name,
			have: have !== null ? rule.show(have) : 'unknown',
			needs: needs || 'not stated',
			points: null,
		};
		// Nothing stated (or readable): not counted, so it cannot hide a failed check.
		// With no requirements loaded at all, it is not shown as passed either.
		if (min === null && rec === null) return { ...check, notStated: loaded };
		// Built-in graphics share system memory, so there is no video memory to compare
		if (rule.name === 'Video memory' && onlyBuiltInGraphics(specs)) {
			return { ...check, have: 'shared memory (built-in graphics)' };
		}
		// The game asks for it but this PC's value is unknown: no points
		if (have === null) return { ...check, points: 0 };

		// Meeting recommended = full points, minimum only = half.
		// With only a minimum stated, meeting it = full points.
		if (rec !== null && rule.meets(have, rec)) check.points = 1;
		else if (min !== null && rule.meets(have, min)) check.points = rec !== null ? 0.5 : 1;
		else check.points = 0;
		return check;
	});

	const scored = checks.filter((c) => c.points !== null);
	const score = scored.length
		? Math.round((100 * scored.reduce((sum, c) => sum + (c.points as number), 0)) / scored.length)
		: null;
	return { score, checks };
}
