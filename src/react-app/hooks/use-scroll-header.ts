import { useEffect, useState } from "react";

/**
 * Header thông minh: cuộn xuống thì ẩn, cuộn lên thì hiện lại; rời đầu trang thì báo `scrolled`
 * để đổi nền sang kính mờ. Đọc vị trí cuộn trong requestAnimationFrame, chỉ setState khi trạng thái đổi.
 */
export function useScrollHeader(enabled: boolean, { hideAfter = 120, threshold = 6 } = {}) {
	const [state, setState] = useState({ hidden: false, scrolled: false });

	useEffect(() => {
		if (!enabled) return;
		let last = window.scrollY;
		let frame = 0;
		const update = () => {
			frame = 0;
			const y = Math.max(0, window.scrollY);
			const delta = y - last;
			setState((s) => {
				const scrolled = y > 8;
				let hidden = s.hidden;
				if (y < hideAfter) hidden = false;
				else if (delta > threshold) hidden = true;
				else if (delta < -threshold) hidden = false;
				return hidden === s.hidden && scrolled === s.scrolled ? s : { hidden, scrolled };
			});
			if (Math.abs(delta) > threshold || y < hideAfter) last = y;
		};
		const onScroll = () => {
			if (!frame) frame = requestAnimationFrame(update);
		};
		frame = requestAnimationFrame(update);
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => {
			window.removeEventListener("scroll", onScroll);
			cancelAnimationFrame(frame);
		};
	}, [enabled, hideAfter, threshold]);

	// Tắt (vd. đang mở menu) thì luôn hiện header.
	return enabled ? state : { ...state, hidden: false };
}
