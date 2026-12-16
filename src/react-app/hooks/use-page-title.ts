import { useEffect } from "react";
import { TITLES } from "@shared/seo";

/** Đổi tiêu đề tab theo trang (khớp với tiêu đề Worker chèn vào HTML), rời trang thì trả về tiêu đề trang chủ. */
export function usePageTitle(title: string | undefined) {
	useEffect(() => {
		if (!title) return;
		document.title = title;
		return () => {
			document.title = TITLES.home;
		};
	}, [title]);
}
