import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.ComponentProps<"div">) {
	return <div className={cn("rounded-lg border border-border bg-card shadow-card", className)} {...props} />;
}

export function Skeleton({ className }: { className?: string }) {
	return <div className={cn("animate-pulse rounded-md bg-muted", className)} />;
}

export function Spinner({ className }: { className?: string }) {
	return (
		<span
			className={cn("inline-block size-5 animate-spin rounded-full border-2 border-current border-r-transparent", className)}
			aria-hidden
		/>
	);
}

export function EmptyState({ icon, title, children }: { icon?: React.ReactNode; title: string; children?: React.ReactNode }) {
	return (
		<div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
			{icon && <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">{icon}</div>}
			<p className="text-headline-sm text-foreground">{title}</p>
			{children && <div className="text-body-md text-muted-foreground">{children}</div>}
		</div>
	);
}
