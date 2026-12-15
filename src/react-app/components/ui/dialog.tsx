import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/** Hộp thoại giữa màn hình (máy tính) / sát đáy (điện thoại). */
export function Dialog({
	open,
	onOpenChange,
	title,
	children,
	className,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	children: React.ReactNode;
	className?: string;
}) {
	return (
		<D.Root open={open} onOpenChange={onOpenChange}>
			<D.Portal>
				<D.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
				<D.Content
					className={cn(
						"fixed inset-x-0 bottom-0 z-50 max-h-[90dvh] overflow-y-auto rounded-t-xl bg-background p-6 shadow-card outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-4 md:inset-auto md:top-1/2 md:left-1/2 md:w-full md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-xl",
						className,
					)}
				>
					<div className="mb-4 flex items-center justify-between gap-4">
						<D.Title className="text-headline-md">{title}</D.Title>
						<D.Close className="-mr-2 flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted" aria-label="Đóng">
							<X className="size-5" />
						</D.Close>
					</div>
					<D.Description className="sr-only">{title}</D.Description>
					{children}
				</D.Content>
			</D.Portal>
		</D.Root>
	);
}
