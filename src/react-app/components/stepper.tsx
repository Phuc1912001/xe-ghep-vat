import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = ["Chọn chuyến", "Thông tin", "Thanh toán"];

export function Stepper({ current }: { current: 1 | 2 | 3 }) {
	return (
		<nav aria-label="Tiến trình đặt xe" className="flex items-center gap-2">
			{STEPS.map((label, i) => {
				const n = i + 1;
				const done = n < current;
				const active = n === current;
				return (
					<div key={label} className={cn("flex items-center gap-2", active ? "flex-[1_0_auto]" : "min-w-0 flex-1")}>
						<span
							className={cn(
								"flex size-7 shrink-0 items-center justify-center rounded-full text-label-md transition-colors duration-200",
								done && "bg-primary text-primary-foreground",
								active && "bg-primary text-primary-foreground ring-4 ring-primary-light",
								!done && !active && "bg-muted text-muted-foreground",
							)}
						>
							{done ? <Check className="size-4" /> : n}
						</span>
						<span className={cn("truncate text-label-md", active ? "shrink-0 text-foreground" : "hidden text-muted-foreground sm:inline")}>{label}</span>
						{n < STEPS.length && <span className={cn("h-0.5 min-w-3 flex-1 rounded-full", done ? "bg-primary" : "bg-muted")} />}
					</div>
				);
			})}
		</nav>
	);
}
