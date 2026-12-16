/**
 * Mọi thông số chuyển động của trang Home gom ở đây để dễ chỉnh.
 * Thời gian tính bằng giây. Ease dùng tên của GSAP.
 */
export const HOME_MOTION = {
	/** Màn hình nhỏ hơn mức này coi là điện thoại: đi quãng ngắn hơn, không parallax, không hover. */
	mobileMaxWidth: 767,

	/** Tiêu đề Hero: từng từ trồi lên trong mask. */
	heroTitle: { duration: 0.9, stagger: 0.05, ease: "power4.out", delay: 0.1 },
	/** Mô tả Hero: từng dòng mờ dần + trượt lên, bắt đầu sau tiêu đề. */
	heroLead: { duration: 0.7, stagger: 0.08, ease: "power3.out", offset: 0.3, y: 18, yMobile: 12 },
	/** Nút, dải tính năng, thẻ đếm ngược ở Hero. */
	heroExtras: { duration: 0.6, stagger: 0.06, ease: "power3.out", y: 16, yMobile: 10 },
	/** Thẻ đếm ngược trôi chậm hơn nội dung (0.2 = chậm hơn 20%). Chỉ trên máy tính. */
	heroParallax: { speed: 0.2 },

	/** Tiêu đề các khu: hiện theo từ khi cuộn tới, chạy 1 lần. */
	sectionTitle: { duration: 0.8, stagger: 0.05, ease: "power4.out", start: "top 80%" },
	/** Đoạn giới thiệu: chữ mờ sáng dần theo cuộn. */
	highlight: { fromOpacity: 0.2, start: "top 80%", end: "bottom 45%", scrub: 0.5 },
	/** Số liệu đếm từ 0. */
	counter: { duration: 1.6, ease: "power2.out", start: "top 85%" },
	/** Thẻ (concert, quận, các bước) hiện lần lượt. */
	cards: { duration: 0.7, stagger: 0.1, ease: "power3.out", y: 40, yMobile: 20, start: "top 85%" },
} as const;

/** Điều kiện cho gsap.matchMedia: người dùng bật giảm chuyển động thì không chạy gì cả. */
export const MOTION_QUERIES = {
	desktop: `(min-width: ${HOME_MOTION.mobileMaxWidth + 1}px) and (prefers-reduced-motion: no-preference)`,
	mobile: `(max-width: ${HOME_MOTION.mobileMaxWidth}px) and (prefers-reduced-motion: no-preference)`,
} as const;
