/**
 * Băm mật khẩu và PIN bằng PBKDF2-SHA256 (Web Crypto, chạy được cả Workers lẫn Node).
 * Định dạng lưu: pbkdf2$<số vòng>$<salt base64>$<hash base64>
 * File này không import gì khác để script seed chạy trực tiếp bằng Node.
 */
const ITERATIONS = 100_000; // mức tối đa Workers cho phép

function toB64(buf: ArrayBuffer | Uint8Array): string {
	const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
	let s = "";
	for (const b of bytes) s += String.fromCharCode(b);
	return btoa(s);
}

function fromB64(s: string): Uint8Array<ArrayBuffer> {
	const bin = atob(s);
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
	return out;
}

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<ArrayBuffer> {
	const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
	return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
}

export async function hashPassword(password: string): Promise<string> {
	const salt = crypto.getRandomValues(new Uint8Array(16));
	const hash = await derive(password, salt, ITERATIONS);
	return `pbkdf2$${ITERATIONS}$${toB64(salt)}$${toB64(hash)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
	const [scheme, iter, saltB64, hashB64] = stored.split("$");
	if (scheme !== "pbkdf2" || !iter || !saltB64 || !hashB64) return false;
	const actual = new Uint8Array(await derive(password, fromB64(saltB64), Number(iter)));
	const expected = fromB64(hashB64);
	if (actual.length !== expected.length) return false;
	let diff = 0;
	for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
	return diff === 0;
}
