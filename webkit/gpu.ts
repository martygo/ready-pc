// Rough graphics card speed estimate from the model name.
// The numbers are hand-picked approximations (GTX 1060 6GB = 100), NOT benchmark
// results. Names that are not recognised are left unscored.

export interface Gpu {
	label: string; // e.g. "GTX 970"
	index: number; // bigger is faster
	builtIn?: boolean; // part of the processor, shares system memory
}

// "model:speed" pairs
function table(entries: string): Record<string, number> {
	return Object.fromEntries(entries.split(' ').map((e) => [e.split(':')[0], Number(e.split(':')[1])]));
}

const GEFORCE = table(
	'460:30 480:45 560:35 570:45 580:52 650:28 660:48 670:62 680:68 750:40 760:55 770:68 780:85 ' +
		'950:50 960:60 970:95 980:112 1030:30 1050:55 1060:100 1070:135 1080:165 1650:80 1660:115 ' +
		'2060:160 2070:190 2080:230 3050:140 3060:200 3070:290 3080:380 3090:420 ' +
		'4050:190 4060:230 4070:380 4080:520 4090:680 5050:220 5060:280 5070:440 5080:590 5090:900',
);
const RADEON = table(
	'HD7750:25 HD7770:32 HD7850:50 HD7870:60 HD7950:70 HD7970:80 ' +
		'R7250:22 R7260:35 R7265:45 R7370:55 R9270:55 R9280:65 R9285:70 R9290:90 R9370:55 R9380:70 R9390:100 ' +
		'RX460:40 RX470:85 RX480:95 RX550:30 RX560:45 RX570:90 RX580:100 RX590:108 ' +
		'RX5500:95 RX5600:150 RX5700:180 RX6400:70 RX6500:90 RX6600:175 RX6700:250 RX6800:330 RX6900:380 ' +
		'RX6950:400 RX7600:200 RX7700:300 RX7800:360 RX7900:460 RX9060:300 RX9070:480',
);
const ARC = table('A310:50 A380:70 A580:160 A750:185 A770:200 B570:220 B580:250');

function make(label: string, index: number | undefined): Gpu | null {
	return index === undefined ? null : { label, index };
}

function builtIn(label: string, index: number): Gpu {
	return { label, index, builtIn: true };
}

const PATTERNS: [RegExp, (m: RegExpMatchArray) => Gpu | null][] = [
	[
		/\b(GTX|RTX|GT)[\s-]*(\d{3,4})(M\b)?(?:[\s-]*(Ti)\b)?(?:\s*(SUPER)\b)?(\s+Laptop)?/gi,
		([, family, model, mobile, ti, superCard, laptop]) => {
			const base = GEFORCE[model];
			const factor = (ti ? 1.15 : 1) * (superCard ? 1.12 : 1) * (mobile ? 0.7 : laptop ? 0.8 : 1);
			const label = `${family.toUpperCase()} ${model}${mobile ? 'M' : ''}${ti ? ' Ti' : ''}${superCard ? ' Super' : ''}${laptop ? ' Laptop' : ''}`;
			return make(label, base === undefined ? undefined : base * factor);
		},
	],
	[
		/\b(RX|R7|R9|HD)[\s-]*(\d{3,4})(?:\s*(XTX|XT|X|M)\b)?/gi,
		([, family, model, suffix = '']) => {
			const base = RADEON[`${family.toUpperCase()}${model}`];
			const factors: Record<string, number> = { XTX: 1.25, XT: 1.12, X: 1.08, M: 0.75 };
			const label = `${family.toUpperCase()} ${model}${suffix.length > 1 ? ' ' : ''}${suffix.toUpperCase()}`;
			return make(label, base === undefined ? undefined : base * (factors[suffix.toUpperCase()] ?? 1));
		},
	],
	[/\bRX\s*Vega\s*(56|64)\b/gi, ([, n]) => make(`RX Vega ${n}`, n === '56' ? 135 : 150)],
	[/\bArc\s*([AB]\d{3})(M\b)?/gi, ([, model, m]) => make(`Arc ${model}${m ?? ''}`, ARC[model.toUpperCase()] && ARC[model.toUpperCase()] * (m ? 0.75 : 1))],
	// Graphics built into the processor
	[/\bIris\s*Xe\b/gi, () => builtIn('Intel Iris Xe', 28)],
	[/\bUHD\s+Graphics\b|\bIntel\s+UHD\b/gi, () => builtIn('Intel UHD Graphics', 12)],
	[/(?<!U)\bHD\s+Graphics\b|\bIntel\s+HD\b/gi, () => builtIn('Intel HD Graphics', 8)],
	[/\bRadeon\s+(?:Vega\s*\d+\s+)?Graphics\b/gi, () => builtIn('Radeon integrated graphics', 22)],
];

/** Every recognised graphics card in a text such as "GTX 970 or RX 580" */
export function findGpus(text: string): Gpu[] {
	const clean = text.replace(/\((R|TM)\)|[®™]/gi, '');
	return PATTERNS.flatMap(([pattern, read]) => Array.from(clean.matchAll(pattern), read)).filter(
		(gpu): gpu is Gpu => gpu !== null,
	);
}
