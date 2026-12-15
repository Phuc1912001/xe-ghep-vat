/** Phím tắt trang quản trị (máy tính): g + chữ cái để chuyển trang, / để tìm, ? để xem danh sách. */
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Dialog } from "@/components/ui/dialog";
import type { NavItem } from "./shared";

function isTyping(el: EventTarget | null) {
	if (!(el instanceof HTMLElement)) return false;
	return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

function Kbd({ children }: { children: React.ReactNode }) {
	return (
		<kbd className="inline-flex min-w-7 items-center justify-center rounded-sm border border-border bg-muted px-1.5 py-0.5 font-sans text-label-sm">
			{children}
		</kbd>
	);
}

export default function Shortcuts({ items }: { items: NavItem[] }) {
	const navigate = useNavigate();
	const [help, setHelp] = useState(false);
	const pendingG = useRef<number | null>(null);

	useEffect(() => {
		function onKey(e: KeyboardEvent) {
			if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || isTyping(e.target)) return;
			// Đang mở hộp thoại / panel thì để nó tự xử lý phím
			if (document.querySelector("[role=dialog]") && e.key !== "?") return;
			const key = e.key.toLowerCase();

			if (pendingG.current !== null) {
				window.clearTimeout(pendingG.current);
				pendingG.current = null;
				const item = items.find((n) => n.key === key);
				if (item) {
					e.preventDefault();
					navigate(item.to);
				}
				return;
			}
			if (key === "g") {
				pendingG.current = window.setTimeout(() => (pendingG.current = null), 1200);
			} else if (e.key === "/") {
				const input = document.querySelector<HTMLInputElement>("main input[type=search], input[type=search]");
				if (input) {
					e.preventDefault();
					input.focus();
					input.select();
				}
			} else if (e.key === "?") {
				e.preventDefault();
				setHelp((h) => !h);
			}
		}
		window.addEventListener("keydown", onKey);
		return () => {
			window.removeEventListener("keydown", onKey);
			if (pendingG.current !== null) window.clearTimeout(pendingG.current);
		};
	}, [items, navigate]);

	return (
		<Dialog open={help} onOpenChange={setHelp} title="Phím tắt">
			<div className="grid gap-x-6 gap-y-2 text-body-md sm:grid-cols-2">
				{items.map((n) => (
					<div key={n.to} className="flex items-center justify-between gap-3">
						<span>{n.label}</span>
						<span className="flex gap-1">
							<Kbd>g</Kbd>
							<Kbd>{n.key}</Kbd>
						</span>
					</div>
				))}
				<div className="flex items-center justify-between gap-3">
					<span>Tìm kiếm</span>
					<Kbd>/</Kbd>
				</div>
				<div className="flex items-center justify-between gap-3">
					<span>Đóng panel, hộp thoại</span>
					<Kbd>Esc</Kbd>
				</div>
				<div className="flex items-center justify-between gap-3">
					<span>Mở bảng này</span>
					<Kbd>?</Kbd>
				</div>
			</div>
		</Dialog>
	);
}
