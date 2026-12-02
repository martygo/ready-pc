// ReadyPC score: compares the PC specs from collect-specs.ps1 with the
// parts of a game's requirements that can be read reliably from text.
// CPU and GPU models are not compared (that needs a benchmark database).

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

// Only sizes clearly marked as video memory, e.g. "4GB VRAM", "4 GB+ of VRAM" or "VRAM: 4 GB"
function vramGB(text: string): number | null {
	const m =
		text.match(
			/(\d+(?:[.,]\d+)?\s*(?:GB|MB))\s*\+?\s*(?:or\s+(?:more|higher)\s+)?(?:of\s+)?(?:VRAM|video[\s-]*(?:memory|ram)|dedicated|GDDR)/i,
		) ?? text.match(/(?:VRAM|video\s*(?:memory|ram))\s*(?::|of)?\s*(\d+(?:[.,]\d+)?\s*(?:GB|MB))/i);
	return m ? sizeGB(m[1]) : null;
}

// Some games put video memory on its own line, or under "Additional Notes"
function vramLine(reqs: Requirements): string | undefined {
	const own = lineFor(reqs, /^(vram|video memory|video ram|dedicated video (memory|ram))$/i);
	if (own) return `${own} VRAM`;
	const graphics = lineFor(reqs, /^(graphics|video card|video)$/i);
	return [graphics, ...Object.values(reqs)].find((line) => line !== undefined && vramGB(line) !== null);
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

const RULES: Rule<any>[] = [
	{
		name: 'RAM',
		find: (r) => lineFor(r, /^memory$/i),
		parse: sizeGB,
		have: (s) => s.ramGB,
		meets: (have: number, need: number) => have >= need,
		show: showGB,
	} as Rule<number>,
	{
		name: 'Video memory',
		find: vramLine,
		parse: vramGB,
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

export function computeScore(specs: Specs, minimum: Requirements, recommended: Requirements): Result {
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
		if (have === null || (min === null && rec === null)) return check;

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
