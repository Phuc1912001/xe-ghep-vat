/**
 * Toàn bộ logic chuyển động GSAP của trang Home.
 *
 * Nguyên tắc chung:
 * - Chỉ animate transform (x/y/yPercent) và opacity (autoAlpha) để giữ 60fps.
 * - Mọi hiệu ứng nằm trong gsap.matchMedia: người dùng bật "giảm chuyển động" thì không điều kiện nào khớp,
 *   nội dung hiện ngay như HTML gốc.
 * - useGSAP chạy trước khi trình duyệt vẽ (layout effect) nên trạng thái ban đầu (ẩn) được đặt trước khung hình
 *   đầu tiên: không bị nháy nội dung (FOUC).
 * - useGSAP tự dọn tween/ScrollTrigger khi component unmount; matchMedia và SplitText được revert trong cleanup.
 * - Chữ tiếng Việt chỉ tách theo từ hoặc theo dòng, không tách theo ký tự để dấu không bị lệch.
 */
import { useRef, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useGSAP } from "@gsap/react";
import { HOME_MOTION as M, MOTION_QUERIES } from "@/lib/home-motion";

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText);

type Ctx = { conditions?: { desktop?: boolean; mobile?: boolean } };

/** Tạo matchMedia cho máy tính / điện thoại, trả về hàm dọn dẹp. */
function withMedia(run: (isMobile: boolean) => void | (() => void)) {
	const mm = gsap.matchMedia();
	mm.add(MOTION_QUERIES, (ctx: Ctx) => run(Boolean(ctx.conditions?.mobile)));
	return () => mm.revert();
}

/**
 * Hero: tiêu đề tách theo từ trồi lên trong mask → mô tả hiện theo dòng (sau 0.3s)
 * → nút và dải tính năng → thẻ đếm ngược. Thẻ đếm ngược có parallax nhẹ trên máy tính.
 */
export function useHeroAnimation(scope: RefObject<HTMLElement | null>) {
	useGSAP(
		() =>
			withMedia((isMobile) => {
				const root = scope.current;
				if (!root) return;
				const title = root.querySelector<HTMLElement>("[data-anim=hero-title]");
				const lead = root.querySelector<HTMLElement>("[data-anim=hero-lead]");
				const extras = root.querySelectorAll<HTMLElement>("[data-anim=hero-extra]");
				const tl = gsap.timeline({ delay: M.heroTitle.delay });

				// 1. Tiêu đề: mỗi từ nằm trong một mask (overflow: clip), trượt từ dưới lên 110%.
				const titleSplit = title && SplitText.create(title, { type: "words", mask: "words", wordsClass: "split-word" });
				if (titleSplit) {
					tl.from(titleSplit.words, {
						yPercent: 110,
						duration: M.heroTitle.duration,
						stagger: M.heroTitle.stagger,
						ease: M.heroTitle.ease,
					});
				}

				// 2. Mô tả: tách theo dòng, bắt đầu sau tiêu đề 0.3s. autoSplit tách lại khi font tải xong
				//    hoặc đổi cỡ màn hình; trả tween về trong onSplit để GSAP giữ đúng tiến độ khi tách lại.
				if (lead) {
					SplitText.create(lead, {
						type: "lines",
						linesClass: "split-line",
						autoSplit: true,
						onSplit: (self) =>
							gsap.from(self.lines, {
								autoAlpha: 0,
								y: isMobile ? M.heroLead.yMobile : M.heroLead.y,
								duration: M.heroLead.duration,
								stagger: M.heroLead.stagger,
								ease: M.heroLead.ease,
								delay: M.heroTitle.delay + M.heroLead.offset,
							}),
					});
				}

				// 3. Nút, dải tính năng, thẻ đếm ngược: hiện lần lượt ngay sau mô tả.
				if (extras.length) {
					tl.from(
						extras,
						{
							autoAlpha: 0,
							y: isMobile ? M.heroExtras.yMobile : M.heroExtras.y,
							duration: M.heroExtras.duration,
							stagger: M.heroExtras.stagger,
							ease: M.heroExtras.ease,
						},
						M.heroLead.offset + 0.25,
					);
				}

			}),
		{ scope },
	);
}

/**
 * Thẻ đếm ngược ở Hero (có sau khi tải xong danh sách concert): hiện mờ dần + trượt lên,
 * và parallax trên máy tính — đi chậm hơn nội dung ~20% khi cuộn qua Hero.
 * Lớp ngoài (`outer`) nhận parallax, lớp trong (`inner`) nhận hiệu ứng xuất hiện, để hai transform không đè nhau.
 */
export function useHeroCard(
	hero: RefObject<HTMLElement | null>,
	outer: RefObject<HTMLElement | null>,
	inner: RefObject<HTMLElement | null>,
	ready: boolean,
) {
	useGSAP(
		() =>
			withMedia((isMobile) => {
				const root = hero.current;
				if (!ready || !root || !outer.current || !inner.current) return;
				gsap.from(inner.current, {
					autoAlpha: 0,
					y: isMobile ? M.heroExtras.yMobile : M.heroExtras.y,
					duration: M.heroExtras.duration,
					ease: M.heroExtras.ease,
					// Nếu dữ liệu về sớm thì xuất hiện sau tiêu đề; về muộn thì hiện luôn.
					delay: Math.max(0, M.heroLead.offset + 0.45 - gsap.ticker.time),
				});
				if (!isMobile) {
					gsap.to(outer.current, {
						y: () => root.offsetHeight * M.heroParallax.speed,
						ease: "none",
						scrollTrigger: { trigger: root, start: "top top", end: "bottom top", scrub: true, invalidateOnRefresh: true },
					});
				}
			}),
		{ dependencies: [ready], revertOnUpdate: true },
	);
}

/** Tiêu đề khu: từng từ trồi lên trong mask khi cuộn tới, chỉ chạy 1 lần. */
export function useHeadingReveal(ref: RefObject<HTMLElement | null>, text: string) {
	useGSAP(
		() =>
			withMedia(() => {
				const el = ref.current;
				if (!el) return;
				const split = SplitText.create(el, { type: "words", mask: "words", wordsClass: "split-word" });
				gsap.from(split.words, {
					yPercent: 110,
					duration: M.sectionTitle.duration,
					stagger: M.sectionTitle.stagger,
					ease: M.sectionTitle.ease,
					scrollTrigger: { trigger: el, start: M.sectionTitle.start, once: true },
				});
			}),
		{ dependencies: [text], revertOnUpdate: true },
	);
}

/** Đoạn văn sáng dần theo cuộn: chữ bắt đầu mờ (0.2), cuộn tới đâu sáng tới đó (scrub). */
export function useScrollHighlight(ref: RefObject<HTMLElement | null>, text: string) {
	useGSAP(
		() =>
			withMedia(() => {
				const el = ref.current;
				if (!el) return;
				const split = SplitText.create(el, { type: "words", wordsClass: "split-word" });
				gsap.fromTo(
					split.words,
					{ opacity: M.highlight.fromOpacity },
					{
						opacity: 1,
						ease: "none",
						stagger: 0.1,
						scrollTrigger: { trigger: el, start: M.highlight.start, end: M.highlight.end, scrub: M.highlight.scrub },
					},
				);
			}),
		{ dependencies: [text], revertOnUpdate: true },
	);
}

/**
 * Số đếm từ 0 lên giá trị thật khi cuộn tới. Chữ số được ghi thẳng vào DOM (không qua React state)
 * để không render lại 60 lần/giây. Giảm chuyển động: hiện ngay số cuối.
 */
export function useCountUp(ref: RefObject<HTMLElement | null>, value: number, format: (n: number) => string) {
	const shown = useRef(0);
	useGSAP(
		() => {
			const el = ref.current;
			if (!el) return;
			el.textContent = format(value);
			return withMedia(() => {
				const obj = { n: shown.current };
				el.textContent = format(Math.round(obj.n));
				gsap.to(obj, {
					n: value,
					duration: M.counter.duration,
					ease: M.counter.ease,
					onUpdate: () => {
						shown.current = obj.n;
						el.textContent = format(Math.round(obj.n));
					},
					scrollTrigger: { trigger: el, start: M.counter.start, once: true },
				});
				// Dọn: luôn để lại số cuối cùng.
				return () => {
					el.textContent = format(value);
				};
			});
		},
		{ dependencies: [value], revertOnUpdate: true },
	);
}

/**
 * Các thẻ con của một khối hiện lần lượt khi cuộn tới: trượt lên 40px (điện thoại 20px) + mờ dần,
 * cách nhau 0.1s. Chạy lại khi số thẻ đổi (vd. dữ liệu tải xong).
 */
export function useStaggerReveal(ref: RefObject<HTMLElement | null>, count: number) {
	useGSAP(
		() =>
			withMedia((isMobile) => {
				const el = ref.current;
				if (!el || !el.children.length) return;
				gsap.from(el.children, {
					autoAlpha: 0,
					y: isMobile ? M.cards.yMobile : M.cards.y,
					duration: M.cards.duration,
					stagger: M.cards.stagger,
					ease: M.cards.ease,
					// Xoá style sau khi xong để không đè lên hiệu ứng hover (dùng thuộc tính translate/scale riêng).
					clearProps: "transform,opacity,visibility",
					scrollTrigger: { trigger: el, start: M.cards.start, once: true },
				});
			}),
		{ dependencies: [count], revertOnUpdate: true },
	);
}
