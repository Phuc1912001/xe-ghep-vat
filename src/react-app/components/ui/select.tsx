import * as React from "react";
import { Popover as P } from "radix-ui";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { inputClass } from "./input";

export type SelectOption = {
	value: string;
	label: string;
	/** Nhóm (vd. quận) — các lựa chọn cùng nhóm đứng liền nhau, có tiêu đề. */
	group?: string;
	/** Dòng phụ nhỏ dưới nhãn. */
	hint?: string;
	disabled?: boolean;
};

type BaseProps = {
	options: SelectOption[];
	placeholder?: string;
	disabled?: boolean;
	invalid?: boolean;
	className?: string;
	"aria-label"?: string;
	/** Hiện ô tìm khi danh sách dài hơn số này. */
	searchAfter?: number;
};

/** Chọn một: mỗi dòng có nút tròn (radio). */
export function Select({
	value,
	onValueChange,
	...rest
}: BaseProps & { value: string | number | null | undefined; onValueChange: (value: string) => void }) {
	const current = value == null ? "" : String(value);
	const selected = rest.options.find((o) => o.value === current);
	return (
		<Picker
			{...rest}
			multiple={false}
			isSelected={(v) => v === current}
			onPick={(v, close) => {
				if (v !== current) onValueChange(v);
				close();
			}}
			display={selected?.label}
		/>
	);
}

/** Chọn nhiều: mỗi dòng có ô tick (checkbox). Không chọn gì = tất cả. */
export function MultiSelect({
	values,
	onValuesChange,
	allLabel = "Tất cả",
	...rest
}: BaseProps & { values: string[]; onValuesChange: (values: string[]) => void; allLabel?: string; placeholder: string }) {
	const set = new Set(values);
	const picked = rest.options.filter((o) => set.has(o.value));
	const display = `${rest.placeholder}: ${picked.length ? picked.map((o) => o.label).join(", ") : allLabel}`;
	return (
		<Picker
			{...rest}
			multiple
			isSelected={(v) => set.has(v)}
			onPick={(v) => onValuesChange(set.has(v) ? values.filter((x) => x !== v) : rest.options.filter((o) => o.value === v || set.has(o.value)).map((o) => o.value))}
			display={display}
			count={picked.length}
			footer={
				<div className="flex items-center justify-between gap-2 border-t border-border p-2">
					<button
						type="button"
						disabled={!picked.length}
						onClick={() => onValuesChange([])}
						className="rounded-sm px-3 py-1.5 text-label-md text-muted-foreground hover:bg-muted disabled:opacity-40"
					>
						Bỏ chọn
					</button>
					<P.Close className="rounded-sm bg-primary px-4 py-1.5 text-label-md text-primary-foreground hover:bg-primary-dark">Xong</P.Close>
				</div>
			}
		/>
	);
}

function Picker({
	options,
	placeholder = "Chọn…",
	disabled,
	invalid,
	className,
	searchAfter = 8,
	multiple,
	isSelected,
	onPick,
	display,
	count = 0,
	footer,
	...aria
}: BaseProps & {
	multiple: boolean;
	isSelected: (v: string) => boolean;
	onPick: (v: string, close: () => void) => void;
	display?: string;
	count?: number;
	footer?: React.ReactNode;
}) {
	const [open, setOpen] = React.useState(false);
	const [term, setTerm] = React.useState("");
	const [active, setActive] = React.useState(-1);
	const listRef = React.useRef<HTMLDivElement>(null);
	const id = React.useId();
	const searchable = options.length > searchAfter;

	const shown = React.useMemo(() => {
		const t = fold(term.trim());
		return t ? options.filter((o) => fold(`${o.group ?? ""} ${o.label} ${o.hint ?? ""}`).includes(t)) : options;
	}, [options, term]);

	React.useEffect(() => {
		if (!open) return;
		setTerm("");
		const i = options.findIndex((o) => isSelected(o.value));
		setActive(i);
		// Cuộn tới dòng đang chọn khi mở.
		requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-index="${i}"]`)?.scrollIntoView({ block: "nearest" }));
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open]);

	const move = (dir: 1 | -1 | "start" | "end") => {
		const enabled = shown.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
		if (!enabled.length) return;
		let next: number;
		if (dir === "start") next = enabled[0];
		else if (dir === "end") next = enabled[enabled.length - 1];
		else {
			const pos = enabled.indexOf(active);
			next = pos < 0 ? enabled[dir === 1 ? 0 : enabled.length - 1] : enabled[Math.min(enabled.length - 1, Math.max(0, pos + dir))];
		}
		setActive(next);
		listRef.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.scrollIntoView({ block: "nearest" });
	};

	const onKeyDown = (e: React.KeyboardEvent) => {
		if (e.key === "ArrowDown") move(1);
		else if (e.key === "ArrowUp") move(-1);
		else if (e.key === "Home" && !searchable) move("start");
		else if (e.key === "End" && !searchable) move("end");
		else if (e.key === "Enter" || (e.key === " " && !searchable)) {
			const o = shown[active];
			if (o && !o.disabled) onPick(o.value, () => setOpen(false));
		} else return;
		e.preventDefault();
	};

	let lastGroup: string | undefined;
	return (
		<P.Root open={open} onOpenChange={setOpen}>
			<P.Trigger
				type="button"
				disabled={disabled}
				aria-invalid={invalid || undefined}
				aria-haspopup="listbox"
				aria-label={aria["aria-label"]}
				className={cn(
					inputClass,
					"flex items-center gap-2 text-left data-[state=open]:border-primary data-[state=open]:ring-4 data-[state=open]:ring-primary-light disabled:cursor-not-allowed disabled:opacity-60",
					className,
				)}
			>
				<span className={cn("min-w-0 flex-1 truncate", !display && "text-placeholder")}>{display ?? placeholder}</span>
				{count > 1 && <span className="rounded-full bg-primary px-1.5 text-label-md leading-5 text-primary-foreground">{count}</span>}
				<ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-150", open && "rotate-180")} />
			</P.Trigger>
			<P.Portal>
				<P.Content
					align="start"
					sideOffset={6}
					collisionPadding={12}
					onKeyDown={onKeyDown}
					onOpenAutoFocus={(e) => {
						if (!searchable) {
							e.preventDefault();
							listRef.current?.focus();
						}
					}}
					className="z-50 flex max-h-[min(420px,var(--radix-popover-content-available-height))] w-(--radix-popover-trigger-width) min-w-56 flex-col overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-card data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
				>
					{searchable && (
						<div className="relative border-b border-border p-2">
							<Search className="pointer-events-none absolute top-1/2 left-5 size-4 -translate-y-1/2 text-muted-foreground" />
							<input
								autoFocus
								value={term}
								onChange={(e) => {
									setTerm(e.target.value);
									setActive(0);
								}}
								placeholder="Tìm…"
								aria-controls={id}
								aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
								className="h-10 w-full rounded-sm bg-muted pr-3 pl-9 text-body-md outline-none placeholder:text-placeholder focus:ring-2 focus:ring-primary-light"
							/>
						</div>
					)}
					<div
						ref={listRef}
						id={id}
						role="listbox"
						tabIndex={-1}
						aria-multiselectable={multiple || undefined}
						aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
						className="flex-1 overflow-y-auto overscroll-contain p-1 outline-none"
					>
						{!shown.length && <p className="px-3 py-6 text-center text-body-sm text-muted-foreground">Không có lựa chọn phù hợp</p>}
						{shown.map((o, i) => {
							const header = o.group && o.group !== lastGroup ? o.group : null;
							lastGroup = o.group;
							const on = isSelected(o.value);
							return (
								<React.Fragment key={o.value}>
									{header && <div className="px-3 pt-3 pb-1 text-label-md tracking-wide text-muted-foreground uppercase">{header}</div>}
									<div
										id={`${id}-${i}`}
										data-index={i}
										role="option"
										aria-selected={on}
										aria-disabled={o.disabled || undefined}
										onMouseMove={() => !o.disabled && active !== i && setActive(i)}
										onClick={() => !o.disabled && onPick(o.value, () => setOpen(false))}
										className={cn(
											"flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-3 py-2 select-none",
											i === active && "bg-muted",
											on && "text-primary-dark",
											o.disabled && "cursor-not-allowed opacity-40",
										)}
									>
										{multiple ? <CheckboxMark on={on} /> : <RadioMark on={on} />}
										<span className="min-w-0 flex-1">
											<span className={cn("block text-body-md", on && "font-semibold")}>{o.label}</span>
											{o.hint && <span className="block text-body-sm text-muted-foreground">{o.hint}</span>}
										</span>
									</div>
								</React.Fragment>
							);
						})}
					</div>
					{footer}
				</P.Content>
			</P.Portal>
		</P.Root>
	);
}

function RadioMark({ on }: { on: boolean }) {
	return (
		<span
			aria-hidden
			className={cn(
				"flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-150",
				on ? "border-primary" : "border-border bg-background",
			)}
		>
			<span className={cn("size-2.5 rounded-full bg-primary transition-transform duration-150", on ? "scale-100" : "scale-0")} />
		</span>
	);
}

function CheckboxMark({ on }: { on: boolean }) {
	return (
		<span
			aria-hidden
			className={cn(
				"flex size-5 shrink-0 items-center justify-center rounded-[6px] border-2 transition-colors duration-150",
				on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background",
			)}
		>
			<Check className={cn("size-3.5 stroke-3 transition-transform duration-150", on ? "scale-100" : "scale-0")} />
		</span>
	);
}

/** Bỏ dấu để tìm "cau giay" ra "Cầu Giấy". */
function fold(s: string) {
	return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}
