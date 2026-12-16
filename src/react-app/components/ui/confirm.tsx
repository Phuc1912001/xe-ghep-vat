import { useEffect, useState } from "react";
import { AlertDialog as A } from "radix-ui";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ConfirmOptions {
	title: string;
	message?: string;
	confirmLabel?: string;
	cancelLabel?: string;
	/** Việc khó hoàn tác (xoá, huỷ, hoàn tiền): hiện biểu tượng cảnh báo. */
	danger?: boolean;
}

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };
let show: ((p: Pending) => void) | null = null;

/** Thay cho window.confirm: `if (!(await askConfirm({ title: "Xoá xe?" }))) return;` */
export function askConfirm(options: ConfirmOptions | string): Promise<boolean> {
	const opts = typeof options === "string" ? { title: options } : options;
	return new Promise((resolve) => {
		if (!show) return resolve(window.confirm(opts.title));
		show({ ...opts, resolve });
	});
}

/** Gắn một lần ở gốc ứng dụng. */
export function ConfirmHost() {
	const [current, setCurrent] = useState<Pending | null>(null);
	const [open, setOpen] = useState(false);

	useEffect(() => {
		show = (p) => {
			setCurrent((prev) => {
				prev?.resolve(false);
				return p;
			});
			setOpen(true);
		};
		return () => {
			show = null;
		};
	}, []);

	const close = (ok: boolean) => {
		current?.resolve(ok);
		setCurrent((c) => (c ? { ...c, resolve: () => undefined } : c));
		setOpen(false);
	};

	return (
		<A.Root open={open} onOpenChange={(o) => !o && close(false)}>
			<A.Portal>
				<A.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
				<A.Content className="fixed inset-x-0 bottom-0 z-50 rounded-t-xl bg-background p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-card outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-4 md:inset-auto md:top-1/2 md:left-1/2 md:w-full md:max-w-md md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-xl md:pb-6 md:data-[state=open]:zoom-in-95 md:data-[state=open]:slide-in-from-bottom-0">
					<div className="flex gap-4">
						{current?.danger && (
							<span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
								<AlertTriangle className="size-5" />
							</span>
						)}
						<div className="flex min-w-0 flex-col gap-1.5">
							<A.Title className="text-headline-sm text-foreground">{current?.title}</A.Title>
							<A.Description className={cn("text-body-md text-muted-foreground", !current?.message && "sr-only")}>
								{current?.message ?? current?.title}
							</A.Description>
						</div>
					</div>
					<div className="mt-6 flex flex-col-reverse gap-2 md:flex-row md:justify-end">
						<A.Cancel asChild>
							<Button variant="outline" className="md:h-10 md:px-4">
								{current?.cancelLabel ?? "Không"}
							</Button>
						</A.Cancel>
						<A.Action asChild>
							<Button className="md:h-10 md:px-4" onClick={() => close(true)}>
								{current?.confirmLabel ?? "Đồng ý"}
							</Button>
						</A.Action>
					</div>
				</A.Content>
			</A.Portal>
		</A.Root>
	);
}
