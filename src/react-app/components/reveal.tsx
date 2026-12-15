import * as m from "motion/react-m";

/** Khối hiện dần khi cuộn tới (chỉ dùng độ mờ + dịch chuyển để giữ 60fps). */
export function Reveal({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
	return (
		<m.div
			className={className}
			initial={{ opacity: 0, y: 16 }}
			whileInView={{ opacity: 1, y: 0 }}
			viewport={{ once: true, margin: "-40px" }}
			transition={{ duration: 0.35, delay, ease: [0.2, 0, 0, 1] }}
		>
			{children}
		</m.div>
	);
}
