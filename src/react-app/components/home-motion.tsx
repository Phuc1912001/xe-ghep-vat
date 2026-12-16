import { useRef } from "react";
import { useCountUp, useHeadingReveal, useScrollHighlight, useStaggerReveal } from "@/hooks/use-home-animations";
import { cn } from "@/lib/utils";

/** Tiêu đề khu (h2): từng từ trồi lên khi cuộn tới. */
export function RevealHeading({ children, className }: { children: string; className?: string }) {
	const ref = useRef<HTMLHeadingElement>(null);
	useHeadingReveal(ref, children);
	return (
		<h2 ref={ref} className={className}>
			{children}
		</h2>
	);
}

/** Đoạn văn sáng dần theo cuộn. */
export function ScrollHighlight({ children, className }: { children: string; className?: string }) {
	const ref = useRef<HTMLParagraphElement>(null);
	useScrollHighlight(ref, children);
	return (
		<p ref={ref} className={className}>
			{children}
		</p>
	);
}

/** Số đếm từ 0 khi cuộn tới. Máy đọc màn hình chỉ đọc số cuối. */
export function CountUp({ value, format = String, className }: { value: number; format?: (n: number) => string; className?: string }) {
	const ref = useRef<HTMLSpanElement>(null);
	useCountUp(ref, value, format);
	return (
		<span className={cn("tabular-nums", className)}>
			<span ref={ref} aria-hidden />
			<span className="sr-only">{format(value)}</span>
		</span>
	);
}

/** Khối mà các con của nó hiện lần lượt khi cuộn tới. */
export function Stagger({ children, className, count }: { children: React.ReactNode; className?: string; count: number }) {
	const ref = useRef<HTMLDivElement>(null);
	useStaggerReveal(ref, count);
	return (
		<div ref={ref} className={className}>
			{children}
		</div>
	);
}

/**
 * Chữ trong nút CTA: hover thì chữ cuộn lên, bản sao trồi từ dưới (CSS .roll-text trong index.css).
 * Dùng kèm class "cta-motion" trên nút để có phóng nhẹ khi hover và nhún khi bấm.
 */
export function RollText({ children }: { children: string }) {
	return (
		<span className="roll-text">
			<span>{children}</span>
			<span aria-hidden>{children}</span>
		</span>
	);
}
