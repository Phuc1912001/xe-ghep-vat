import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/utils";

/** Số nhảy mượt khi giá trị đổi (tổng tiền, bộ đếm điểm danh). */
export function useTicker(value: number, duration = 400) {
	const [shown, setShown] = useState(value);
	const from = useRef(value);
	useEffect(() => {
		const start = performance.now();
		const instant = prefersReducedMotion();
		const a = from.current;
		let raf = 0;
		const step = (t: number) => {
			const p = instant ? 1 : Math.min(1, (t - start) / duration);
			const eased = 1 - Math.pow(1 - p, 3);
			setShown(Math.round(a + (value - a) * eased));
			if (p < 1) raf = requestAnimationFrame(step);
			else from.current = value;
		};
		raf = requestAnimationFrame(step);
		return () => {
			cancelAnimationFrame(raf);
			from.current = value;
		};
	}, [value, duration]);
	return shown;
}

export function NumberTicker({ value, format = String }: { value: number; format?: (n: number) => string }) {
	const n = useTicker(value);
	return <span className="tabular-nums">{format(n)}</span>;
}
