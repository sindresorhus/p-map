import {expectTypeOf, expectError} from 'nz';
import pMap, {pMapIterable, pMapSettled, pMapKeyed, pMapSettledKeyed, type Options, type SettledOptions, type IterableOptions, type Mapper, type KeyedMapper, pMapSkip, pMapStop} from './index.js';

const sites = [
	'https://sindresorhus.com',
	'https://avajs.dev',
	'https://github.com',
];

const sitesWithPromises = [
	'https://sindresorhus.com',
	Promise.resolve('https://avajs.dev'),
	Promise.resolve('https://github.com'),
];

const sitesAsyncIterable = {
	async * [Symbol.asyncIterator]() {
		yield 'https://sindresorhus.com';
		yield 'https://avajs.dev';
		yield 'https://github.com';
	},
};

const sitesAsyncIterableWithPromises: AsyncIterable<Promise<string>> = {
	[Symbol.asyncIterator]() {
		return {
			async next() {
				return {
					done: false,
					value: Promise.resolve('https://github.com'),
				};
			},
		};
	},
};

const numbers = [
	0,
	1,
	2,
];

const asyncMapper = async (site: string): Promise<string> => site;
const asyncSyncMapper = async (site: string, index: number): Promise<string> =>
	index > 1 ? site : Promise.resolve(site);
const multiResultTypeMapper = async (site: string, index: number): Promise<string | number> =>
	index > 1 ? site.length : site;

expectTypeOf(asyncMapper).toBeAssignableTo<Mapper>();
expectTypeOf(asyncMapper).toBeAssignableTo<Mapper<string, string>>();
expectTypeOf(asyncSyncMapper).toBeAssignableTo<Mapper>();
expectTypeOf(asyncSyncMapper).toBeAssignableTo<Mapper<string, string | Promise<string>>>();
expectTypeOf(multiResultTypeMapper).toBeAssignableTo<Mapper>();
expectTypeOf(multiResultTypeMapper).toBeAssignableTo<Mapper<string, string | number>>();

({}) satisfies Options;
({concurrency: 0}) satisfies Options;
({stopOnError: false}) satisfies Options;

expectTypeOf(pMap(sites, asyncMapper)).toBe<Promise<string[]>>();
expectTypeOf(pMap(sites, asyncMapper, {concurrency: 2})).toBe<Promise<string[]>>();

expectTypeOf(pMap(sites, asyncSyncMapper)).toBe<Promise<string[]>>();
expectTypeOf(pMap(sites, multiResultTypeMapper)).toBe<Promise<Array<string | number>>>();

expectTypeOf(pMap(sites, (site: string) => site)).toBe<Promise<string[]>>();
expectTypeOf(pMap(sites, (site: string) => site.length)).toBe<Promise<number[]>>();

expectTypeOf(pMap(numbers, (number: number) => number * 2)).toBe<Promise<number[]>>();

expectTypeOf(pMap(numbers, (number: number) => {
	if (number % 2 === 0) {
		return number * 2;
	}

	return pMapSkip;
})).toBe<Promise<number[]>>();

expectTypeOf(pMapIterable(sites, asyncMapper)).toBe<AsyncIterable<string>>();
expectTypeOf(pMapIterable(sitesWithPromises, asyncMapper)).toBe<AsyncIterable<string>>();
expectTypeOf(pMapIterable(sitesAsyncIterable, asyncMapper)).toBe<AsyncIterable<string>>();
expectTypeOf(pMapIterable(sitesAsyncIterableWithPromises, asyncMapper)).toBe<AsyncIterable<string>>();

// A readonly tuple input keeps the literal types.
expectTypeOf(pMap(['a', 'b'] as const, async (site: 'a' | 'b') => site)).toBe<Promise<Array<'a' | 'b'>>>();

// A Set input.
expectTypeOf(pMap(new Set([1, 2]), async (value: number) => value * 2)).toBe<Promise<number[]>>();

// A Map input, destructured in the mapper.
expectTypeOf(pMap(new Map([['a', 1]]), async ([key, value]: [string, number]) => `${key}${value}`)).toBe<Promise<string[]>>();

// An async iterable that yields promises.
expectTypeOf(pMap(sitesAsyncIterableWithPromises, async (site: string) => site.length)).toBe<Promise<number[]>>();

// A mapper that can return pMapStop.
const stopMapper = async (site: string) => (site.length > 20 ? pMapStop : site);
expectTypeOf(stopMapper).toBeAssignableTo<Mapper<string, string>>();
expectTypeOf(pMap(sites, stopMapper)).toBe<Promise<string[]>>();
expectTypeOf(pMapIterable(sites, stopMapper)).toBe<AsyncIterable<string>>();

// A mapper that can return both pMapSkip and pMapStop.
const skipAndStopMapper = async (number: number) => {
	if (number === 0) {
		return pMapSkip;
	}

	return number > 1 ? pMapStop : number;
};

expectTypeOf(pMap(numbers, skipAndStopMapper)).toBe<Promise<number[]>>();
expectTypeOf(pMapIterable(numbers, skipAndStopMapper)).toBe<AsyncIterable<number>>();

// A mapper that always returns pMapSkip.
expectTypeOf(pMap(sites, async site => (site.length > 0 ? pMapSkip : site))).toBe<Promise<string[]>>();

// `backpressure` and `preserveOrder` are pMapIterable only.
expectError(pMap(sites, asyncMapper, {backpressure: 2}));
expectError(pMap(sites, asyncMapper, {preserveOrder: false}));
expectTypeOf(pMapIterable(sites, asyncMapper, {preserveOrder: false})).toBe<AsyncIterable<string>>();
expectError(pMapIterable(sites, asyncMapper, {preserveOrder: 'false'}));

// `stopOnError` and `signal` are pMap only.
expectError(pMapIterable(sites, asyncMapper, {stopOnError: false}));
expectError(pMapIterable(sites, asyncMapper, {signal: new AbortController().signal}));

// A mapper returning nothing.
const voidMapper = async (number: number) => {
	await Promise.resolve();
};

expectTypeOf(pMap(numbers, voidMapper)).toBe<Promise<void[]>>();

// A mapper that returns a promise of a skip.
expectTypeOf(pMap(sites, async site => (site.length > 3 ? pMapSkip : site))).toBe<Promise<string[]>>();

// An input that is already async iterable, not promise yielding.
const asyncNumbers: AsyncIterable<number> = {
	async * [Symbol.asyncIterator]() {
		yield 1;
	},
};
expectTypeOf(pMap(asyncNumbers, async number => `${number}`)).toBe<Promise<string[]>>();

// A readonly array input.
const readonlyNumbers: readonly number[] = [1, 2];
expectTypeOf(pMap(readonlyNumbers, async number => number)).toBe<Promise<number[]>>();

// Options with an unknown key are rejected.
expectError(pMap(sites, asyncMapper, {concurrency: 2, nope: true}));
expectError(pMapIterable(sites, asyncMapper, {backpressure: 2, nope: true}));

// `concurrency` must be a number, not a numeric string.
expectError(pMap(sites, asyncMapper, {concurrency: '2'}));

// A mapper that does not accept the element type.
expectError(pMap(numbers, async (site: string) => site));

// `pMapIterable` infers the same way.
expectTypeOf(pMapIterable(numbers, voidMapper)).toBe<AsyncIterable<void>>();
expectTypeOf(pMapIterable(asyncNumbers, async number => `${number}`)).toBe<AsyncIterable<string>>();

// `pMapSettled` resolves with the same results as `Promise.allSettled`.
expectTypeOf(pMapSettled(sites, asyncMapper)).toBe<Promise<Array<PromiseSettledResult<string>>>>();
expectTypeOf(pMapSettled(sitesWithPromises, asyncMapper, {concurrency: 2})).toBe<Promise<Array<PromiseSettledResult<string>>>>();
expectTypeOf(pMapSettled(sitesAsyncIterable, async site => site.length)).toBe<Promise<Array<PromiseSettledResult<number>>>>();
expectTypeOf(pMapSettled(sites, multiResultTypeMapper)).toBe<Promise<Array<PromiseSettledResult<string | number>>>>();
expectTypeOf(pMapSettled(numbers, skipAndStopMapper)).toBe<Promise<Array<PromiseSettledResult<number>>>>();
expectTypeOf(pMapSettled(numbers, async number => number, {signal: new AbortController().signal})).toBe<Promise<Array<PromiseSettledResult<number>>>>();

// The results narrow on `status`.
const settledResults = await pMapSettled(numbers, async number => `${number}`);
for (const result of settledResults) {
	if (result.status === 'fulfilled') {
		expectTypeOf(result.value).toBe<string>();
	} else {
		expectTypeOf(result.reason).toBe<any>();
	}
}

// `pMapSettled` never rejects for a mapper error, so `stopOnError` does not apply, and neither do the `pMapIterable` options.
({concurrency: 2}) satisfies SettledOptions;
expectError(pMapSettled(sites, asyncMapper, {stopOnError: false}));
expectError(pMapSettled(sites, asyncMapper, {backpressure: 2}));
expectError(pMapSettled(sites, asyncMapper, {preserveOrder: false}));
expectError(pMapSettled(numbers, async (site: string) => site));

// `pMapKeyed` keeps the keys, with the mapped values.
const keyedInput = {
	user: Promise.resolve('user'),
	count: 1,
};

expectTypeOf(pMapKeyed(keyedInput, async value => `${value}`.length)).toBe<Promise<{user: number; count: number}>>();
expectTypeOf(pMapKeyed(keyedInput, value => value)).toBe<Promise<{user: string | number; count: string | number}>>();

// The mapper gets the awaited values and the keys, with a number key as a string.
const symbolKey = Symbol('symbolKey');
const mixedKeyInput = {
	name: Promise.resolve('name'),
	1: true, // eslint-disable-line @typescript-eslint/naming-convention
	[symbolKey]: 2,
};

await pMapKeyed(mixedKeyInput, (value, key) => {
	expectTypeOf(value).toBe<string | boolean | number>();
	expectTypeOf(key).toBe<'name' | '1' | typeof symbolKey>();
	return value;
});

expectTypeOf(async (value: string | number, key: 'user' | 'count') => `${key}${value}`).toBeAssignableTo<KeyedMapper<typeof keyedInput, string>>();

// A readonly input gives a mutable result, like `Promise.allKeyed`.
expectTypeOf(pMapKeyed({a: 1} as const, value => value * 2)).toBe<Promise<{a: number}>>();

// An index signature.
const record: Record<string, Promise<number>> = {};
expectTypeOf(pMapKeyed(record, value => `${value}`)).toBe<Promise<Record<string, string>>>();

// A mapper that can return `pMapSkip` or `pMapStop` makes the keys optional.
expectTypeOf(pMapKeyed(keyedInput, async value => (value === 1 ? pMapSkip : value))).toBe<Promise<{user?: string | number; count?: string | number}>>();
expectTypeOf(pMapKeyed(keyedInput, value => (value === 1 ? pMapStop : value))).toBe<Promise<{user?: string | number; count?: string | number}>>();

expectTypeOf(pMapKeyed({user: 1}, value => value, {concurrency: 2, stopOnError: false, signal: new AbortController().signal})).toBe<Promise<{user: number}>>();

// `pMapSettledKeyed` gives the same results as `Promise.allSettledKeyed`.
expectTypeOf(pMapSettledKeyed(keyedInput, async value => `${value}`.length)).toBe<Promise<{user: PromiseSettledResult<number>; count: PromiseSettledResult<number>}>>();
expectTypeOf(pMapSettledKeyed(keyedInput, value => (value === 1 ? pMapSkip : value))).toBe<Promise<{user?: PromiseSettledResult<string | number>; count?: PromiseSettledResult<string | number>}>>();

const settledKeyed = await pMapSettledKeyed({user: 1}, async value => `${value}`);
if (settledKeyed.user.status === 'fulfilled') {
	expectTypeOf(settledKeyed.user.value).toBe<string>();
}

// The input must be an object, and the options are those of `pMap` and `pMapSettled`.
expectError(pMapKeyed('abc', value => value));
expectError(pMapKeyed(1, value => value));
expectError(pMapKeyed(null, value => value));
expectError(pMapKeyed(undefined, value => value));
expectError(pMapSettledKeyed(null, value => value));
expectError(pMapKeyed(keyedInput));
expectError(pMapKeyed(keyedInput, value => value, {backpressure: 2}));
expectError(pMapSettledKeyed(keyedInput, value => value, {stopOnError: false}));
expectError(pMapSettledKeyed(keyedInput, (value: boolean) => value));

// An array, a `Set`, or another iterable that is not a `Map` has no keys that the result could describe.
expectError(pMapKeyed(['a'], value => value));
expectError(pMapKeyed(['a'] as const, value => value));
expectError(pMapKeyed(new Set([1]), value => value));
expectError(pMapKeyed(new Uint8Array(2), value => value));
expectError(pMapSettledKeyed(['a'], value => value));
expectError(pMapSettledKeyed(new Set([1]), value => value));

// A `Map` gives a `Map`, with the keys of any type.
const objectKey = {id: 1};
const keyedMap = new Map<{id: number} | string, Promise<number> | number>([[objectKey, Promise.resolve(1)], ['b', 2]]);

expectTypeOf(pMapKeyed(keyedMap, async value => `${value}`)).toBe<Promise<Map<{id: number} | string, string>>>();
expectTypeOf(pMapKeyed(keyedMap, value => (value > 1 ? pMapSkip : value))).toBe<Promise<Map<{id: number} | string, number>>>();
expectTypeOf(pMapSettledKeyed(keyedMap, async value => `${value}`)).toBe<Promise<Map<{id: number} | string, PromiseSettledResult<string>>>>();
expectTypeOf(pMapKeyed(new Map([['a', 1]]) as ReadonlyMap<string, number>, value => value)).toBe<Promise<Map<string, number>>>();

await pMapKeyed(keyedMap, (value, key) => {
	expectTypeOf(value).toBe<number>();
	expectTypeOf(key).toBe<{id: number} | string>();
	return value;
});

expectTypeOf((value: number, key: {id: number} | string) => `${value}`).toBeAssignableTo<KeyedMapper<typeof keyedMap, string>>();

// A mapper that returns `any`, like `response.json()`, keeps the keys required.
declare function getJson(): Promise<any>;
expectTypeOf(pMapKeyed({user: 'a', posts: 'b'}, async () => getJson())).toBe<Promise<{user: any; posts: any}>>();

// A generic caller can forward its input.
// eslint-disable-next-line @typescript-eslint/ban-types
async function forwardKeyed<Input extends object>(input: Input) {
	return pMapKeyed(input, value => value);
}

expectTypeOf(await forwardKeyed({a: 1})).toBe<{a: number}>();

async function forwardUrls<Urls extends Record<string, string>>(urls: Urls) {
	return pMapSettledKeyed(urls, async url => url.length);
}

expectTypeOf(await forwardUrls({a: 'x'})).toBe<{a: PromiseSettledResult<number>}>();

// A union input maps each member.
declare const unionInput: {a: number} | {b: Promise<string>};
expectTypeOf(pMapKeyed(unionInput, value => typeof value === 'number')).toBe<Promise<{a: boolean} | {b: boolean}>>();
await pMapKeyed(unionInput, (value, key) => {
	expectTypeOf(value).toBe<number | string>();
	expectTypeOf(key).toBe<'a' | 'b'>();
	return value;
});

// A readonly input with a skip gives mutable optional keys.
expectTypeOf(pMapKeyed({a: 1} as const, value => (value > 0 ? pMapSkip : value * 2))).toBe<Promise<{a?: number}>>();

// A function with properties is still an object.
const functionWithProperties = Object.assign(() => 1, {a: 1});
expectTypeOf(pMapKeyed(functionWithProperties, value => value)).toBe<Promise<{a: number}>>();

// Generators and async generators are iterables like any other.
function * numberGenerator(): Generator<number> {
	yield 1;
	yield 2;
}

async function * stringAsyncGenerator() {
	yield 'a';
}

expectTypeOf(pMap(numberGenerator(), number => `${number}`)).toBe<Promise<string[]>>();
expectTypeOf(pMap(stringAsyncGenerator(), string => string.length)).toBe<Promise<number[]>>();
expectTypeOf(pMapIterable(numberGenerator(), number => number * 2)).toBe<AsyncIterable<number>>();
expectTypeOf(pMapIterable(stringAsyncGenerator(), async string => string)).toBe<AsyncIterable<string>>();
expectTypeOf(pMapSettled(numberGenerator(), number => number)).toBe<Promise<Array<PromiseSettledResult<number>>>>();
expectTypeOf(pMapSettled(stringAsyncGenerator(), string => string)).toBe<Promise<Array<PromiseSettledResult<string>>>>();

// A mutable tuple maps over the union of its element types, and the mapper gets the index as a number.
const mixedTuple: [string, number] = ['a', 1];
await pMap(mixedTuple, (element, index) => {
	expectTypeOf(element).toBe<string | number>();
	expectTypeOf(index).toBe<number>();
	return element;
});
expectTypeOf(pMap(mixedTuple, element => element)).toBe<Promise<Array<string | number>>>();
expectTypeOf(pMapIterable(mixedTuple, element => element)).toBe<AsyncIterable<string | number>>();

// `Set`, `Map`, and readonly array inputs for the other functions.
expectTypeOf(pMapIterable(new Set(['a']), value => value.length)).toBe<AsyncIterable<number>>();
expectTypeOf(pMapIterable(new Map([['a', 1]]), ([key, value]) => `${key}${value}`)).toBe<AsyncIterable<string>>();
expectTypeOf(pMapSettled(new Set([1]), value => value > 0)).toBe<Promise<Array<PromiseSettledResult<boolean>>>>();
expectTypeOf(pMapSettled(readonlyNumbers, async number => number)).toBe<Promise<Array<PromiseSettledResult<number>>>>();

// Explicit generic arguments.
expectTypeOf(pMap<number, string>(numbers, number => `${number}`)).toBe<Promise<string[]>>();
expectError(pMap<number, string>(numbers, number => number));
expectTypeOf(pMapIterable<number, string>(numbers, async number => `${number}`)).toBe<AsyncIterable<string>>();
expectTypeOf(pMapSettled<number, string>(numbers, number => `${number}`)).toBe<Promise<Array<PromiseSettledResult<string>>>>();
expectTypeOf(pMapKeyed<{a: number}, string>({a: 1}, value => `${value}`)).toBe<Promise<{a: string}>>();
expectError(pMapKeyed<{a: number}, string>({a: 1}, value => value));
expectTypeOf(pMapSettledKeyed<{a: number}, string>({a: 1}, value => `${value}`)).toBe<Promise<{a: PromiseSettledResult<string>}>>();

// A mapper that returns a promise or a plain value.
// eslint-disable-next-line @typescript-eslint/promise-function-async
expectTypeOf(pMap(numbers, number => (number > 1 ? Promise.resolve(number * 2) : number))).toBe<Promise<number[]>>();
// eslint-disable-next-line @typescript-eslint/promise-function-async
expectTypeOf(pMapKeyed({a: 1}, value => (value > 1 ? Promise.resolve(`${value}`) : `${value}`))).toBe<Promise<{a: string}>>();

// A `pMapSkip` or `pMapStop` from `pMapIterable` and `pMapSettled` is left out of the result type.
expectTypeOf(pMapIterable(numbers, number => (number > 1 ? pMapSkip : number))).toBe<AsyncIterable<number>>();
expectTypeOf(pMapSettled(numbers, async number => (number > 1 ? pMapStop : number))).toBe<Promise<Array<PromiseSettledResult<number>>>>();

// `Mapper` checks the element, the index, and the result.
expectTypeOf((element: number, index: number) => `${element}${index}`).toBeAssignableTo<Mapper<number, string>>();
expectTypeOf(() => pMapSkip).toBeAssignableTo<Mapper<number, string>>();
expectTypeOf(async (element: number) => (element > 1 ? pMapStop : `${element}`)).toBeAssignableTo<Mapper<number, string>>();
expectTypeOf((element: string) => element).not.toBeAssignableTo<Mapper<number, string>>();
expectTypeOf((element: number, index: string) => index).not.toBeAssignableTo<Mapper<number, string>>();
expectTypeOf((element: number) => element).not.toBeAssignableTo<Mapper<number, string>>();

// `KeyedMapper` checks the value and the key.
expectTypeOf((value: number, key: 'a') => `${key}${value}`).toBeAssignableTo<KeyedMapper<{a: Promise<number>}, string>>();
expectTypeOf(async (value: string, key: number) => key).toBeAssignableTo<KeyedMapper<Map<number, string>, number>>();
expectTypeOf((value: number, key: 'b') => `${key}${value}`).not.toBeAssignableTo<KeyedMapper<{a: number}, string>>();
expectTypeOf((value: string) => value).not.toBeAssignableTo<KeyedMapper<{a: number}, string>>();
expectTypeOf((value: number) => value).not.toBeAssignableTo<KeyedMapper<{a: number}, string>>();

// A `KeyedMapper` can return `pMapSkip` and `pMapStop`, like a `Mapper`.
expectTypeOf(() => pMapSkip).toBeAssignableTo<KeyedMapper<{a: number}, string>>();
expectTypeOf(async (value: number) => (value > 1 ? pMapStop : `${value}`)).toBeAssignableTo<KeyedMapper<{a: number}, string>>();

// A mapper typed as a `KeyedMapper` can return `pMapSkip`, so it makes the keys optional.
const keyedSkipMapper: KeyedMapper<{a: number; b: number}, number> = value => (value > 1 ? pMapSkip : value);
expectTypeOf(pMapKeyed({a: 1, b: 2}, keyedSkipMapper)).toBe<Promise<{a?: number; b?: number}>>();
expectTypeOf(pMapSettledKeyed({a: 1, b: 2}, keyedSkipMapper)).toBe<Promise<{a?: PromiseSettledResult<number>; b?: PromiseSettledResult<number>}>>();

// The options of each function.
({concurrency: 2, backpressure: 4, preserveOrder: false}) satisfies IterableOptions;
({concurrency: 2, signal: new AbortController().signal}) satisfies SettledOptions;
expectError(pMapSettled(sites, asyncMapper, {nope: true}));
expectError(pMapKeyed(keyedInput, value => value, {nope: true}));
expectError(pMapKeyed(keyedInput, value => value, {preserveOrder: false}));
expectError(pMapSettledKeyed(keyedInput, value => value, {backpressure: 2}));
expectError(pMapSettledKeyed(keyedInput, value => value, {preserveOrder: false}));

// `concurrency` and `backpressure` must be numbers for every function.
expectError(pMapIterable(sites, asyncMapper, {concurrency: '2'}));
expectError(pMapIterable(sites, asyncMapper, {backpressure: '2'}));
expectError(pMapSettled(sites, asyncMapper, {concurrency: '2'}));
expectError(pMapKeyed(keyedInput, value => value, {concurrency: '2'}));
expectError(pMapSettledKeyed(keyedInput, value => value, {concurrency: '2'}));

// `signal` is an `AbortSignal` or `undefined`.
expectTypeOf(pMap(sites, asyncMapper, {signal: undefined})).toBe<Promise<string[]>>();
expectError(pMap(sites, asyncMapper, {signal: null}));
expectError(pMap(sites, asyncMapper, {signal: true}));
expectError(pMapSettled(sites, asyncMapper, {signal: 'abort'}));
expectTypeOf(pMapSettledKeyed({a: 1}, value => value, {signal: AbortSignal.abort()})).toBe<Promise<{a: PromiseSettledResult<number>}>>();
expectError(pMapKeyed(keyedInput, value => value, {signal: null}));

// An interface input.
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
interface KeyedUser {
	name: string;
	age: Promise<number>;
}

declare const keyedUser: KeyedUser;
expectTypeOf(pMapKeyed(keyedUser, value => `${value}`)).toBe<Promise<{name: string; age: string}>>();
await pMapKeyed(keyedUser, (value, key) => {
	expectTypeOf(value).toBe<string | number>();
	expectTypeOf(key).toBe<'name' | 'age'>();
	return value;
});

// A class instance with fields only.
class KeyedPoint {
	x = 1;
	y = Promise.resolve(2);
}

expectTypeOf(pMapKeyed(new KeyedPoint(), value => `${value}`)).toBe<Promise<{x: string; y: string}>>();
await pMapKeyed(new KeyedPoint(), (value, key) => {
	expectTypeOf(value).toBe<number>();
	expectTypeOf(key).toBe<'x' | 'y'>();
	return value;
});

// A `Record` with symbol, number, and string keys.
declare const symbolRecord: Record<symbol, Promise<number>>;
expectTypeOf(pMapKeyed(symbolRecord, value => `${value}`)).toBe<Promise<Record<symbol, string>>>();
await pMapKeyed(symbolRecord, (value, key) => {
	expectTypeOf(value).toBe<number>();
	expectTypeOf(key).toBe<symbol>();
	return value;
});

declare const numberRecord: Record<number, string>;
expectTypeOf(pMapKeyed(numberRecord, value => value.length)).toBe<Promise<Record<number, number>>>();
await pMapKeyed(numberRecord, (value, key) => {
	expectTypeOf(value).toBe<string>();
	expectTypeOf(key).toBe<`${number}`>();
	return value;
});

await pMapKeyed(record, (value, key) => {
	expectTypeOf(value).toBe<number>();
	expectTypeOf(key).toBe<string>();
	return value;
});

// An optional property stays optional, and the mapper gets `undefined` for it.
declare const optionalInput: {a?: Promise<number>; b: string};
expectTypeOf(pMapKeyed(optionalInput, value => `${value}`)).toBe<Promise<{a?: string; b: string}>>();
await pMapKeyed(optionalInput, value => {
	expectTypeOf(value).toBe<number | string | undefined>();
	return value;
});

// A nested promise is awaited all the way, but a promise inside an object value is not.
declare const nestedPromiseInput: {a: Promise<Promise<number>>; b: {c: Promise<number>}};
await pMapKeyed(nestedPromiseInput, value => {
	expectTypeOf(value).toBe<number | {c: Promise<number>}>();
	return value;
});
expectTypeOf(pMapKeyed({a: Promise.resolve(Promise.resolve(1))}, value => value)).toBe<Promise<{a: number}>>();

// A `Map` with literal keys, and a `Map` subclass, give a `Map`.
declare const literalKeyMap: Map<'a' | 'b', Promise<number>>;
expectTypeOf(pMapKeyed(literalKeyMap, value => `${value}`)).toBe<Promise<Map<'a' | 'b', string>>>();
expectTypeOf(pMapSettledKeyed(literalKeyMap, value => value)).toBe<Promise<Map<'a' | 'b', PromiseSettledResult<number>>>>();

class KeyedCustomMap extends Map<string, number> {}
expectTypeOf(pMapKeyed(new KeyedCustomMap(), value => `${value}`)).toBe<Promise<Map<string, string>>>();

declare const readonlyKeyedMap: ReadonlyMap<symbol, Promise<string>>;
await pMapKeyed(readonlyKeyedMap, (value, key) => {
	expectTypeOf(value).toBe<string>();
	expectTypeOf(key).toBe<symbol>();
	return value;
});
expectTypeOf(pMapSettledKeyed(readonlyKeyedMap, value => value.length)).toBe<Promise<Map<symbol, PromiseSettledResult<number>>>>();

// A union of a `Map` and an object maps each member.
declare const mapOrObject: Map<string, number> | {a: number};
expectTypeOf(pMapKeyed(mapOrObject, value => `${value}`)).toBe<Promise<Map<string, string> | {a: string}>>();

// A `pMapSkip` makes the settled keys optional, and each settled result narrows on `status`.
const optionalSettledKeyed = await pMapSettledKeyed({a: 1, b: 'b'}, value => (value === 1 ? pMapSkip : value));
expectTypeOf(optionalSettledKeyed.a).toBe<PromiseSettledResult<string | number> | undefined>();

const narrowedSettledKeyed = await pMapSettledKeyed({a: 1, b: 'b'}, async value => value);
if (narrowedSettledKeyed.a.status === 'rejected') {
	expectTypeOf(narrowedSettledKeyed.a.reason).toBe<any>();
} else {
	expectTypeOf(narrowedSettledKeyed.a.value).toBe<string | number>();
}

const settledKeyedMap = await pMapSettledKeyed(new Map([['a', 1]]), async value => `${value}`);
const settledKeyedMapEntry = settledKeyedMap.get('a');
if (settledKeyedMapEntry?.status === 'fulfilled') {
	expectTypeOf(settledKeyedMapEntry.value).toBe<string>();
}

// A generic caller can use the values.
async function doubleKeyed<Input extends Record<string, number>>(input: Input) {
	return pMapKeyed(input, value => value * 2);
}

expectTypeOf(await doubleKeyed({a: 1, b: 2})).toBe<{a: number; b: number}>();

async function wrapElements<Element>(elements: readonly Element[]) {
	return pMap(elements, async element => [element]);
}

expectTypeOf(await wrapElements([1, 2])).toBe<number[][]>();

// `pMapSkip` and `pMapStop` are distinct.
expectTypeOf(pMapStop).not.toBeAssignableTo<typeof pMapSkip>();
expectTypeOf(pMapSkip).not.toBeAssignableTo<typeof pMapStop>();

// A mapper that only returns `pMapSkip` or `pMapStop` gives an empty result, so its type has no values. Each result goes through a variable first, as an `expectType` around the call would change what TypeScript infers.
const onlySkipped = pMap(numbers, () => pMapSkip);
expectTypeOf(onlySkipped).toBe<Promise<never[]>>();

const onlySkippedSettled = pMapSettled(numbers, () => pMapSkip);
expectTypeOf(onlySkippedSettled).toBe<Promise<Array<PromiseSettledResult<never>>>>();

const onlySkippedKeyed = pMapKeyed({a: 1, b: 2}, () => pMapSkip);
expectTypeOf(onlySkippedKeyed).toBe<Promise<{a?: never; b?: never}>>();

const onlyStoppedKeyed = pMapKeyed({a: 1}, () => pMapStop);
expectTypeOf(onlyStoppedKeyed).toBe<Promise<{a?: never}>>();

const onlySkippedSettledKeyed = pMapSettledKeyed({a: 1}, () => pMapSkip);
expectTypeOf(onlySkippedSettledKeyed).toBe<Promise<{a?: PromiseSettledResult<never>}>>();

const onlyStoppedSettledKeyed = pMapSettledKeyed({a: 1}, () => pMapStop);
expectTypeOf(onlyStoppedSettledKeyed).toBe<Promise<{a?: PromiseSettledResult<never>}>>();

const onlySkippedMap = pMapKeyed(new Map([['a', 1]]), () => pMapSkip);
expectTypeOf(onlySkippedMap).toBe<Promise<Map<string, never>>>();

// TypeScript widens the symbol to `symbol` when an async mapper only returns `pMapSkip` or `pMapStop`, as it only keeps it when each part of the expected return type is a promise. This pins that limitation, so a TypeScript version that lifts it shows up here.
const onlySkippedAsync = pMap(numbers, async () => pMapSkip);
expectTypeOf(onlySkippedAsync).toBe<Promise<symbol[]>>();
