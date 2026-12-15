import * as React from "react";
import { cn } from "@/lib/utils";

export const inputClass =
	"h-12 w-full rounded-md border border-border bg-background px-4 text-body-md text-foreground transition-colors duration-150 outline-none placeholder:text-placeholder focus:border-primary focus:ring-4 focus:ring-primary-light disabled:bg-muted aria-invalid:border-primary";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
	return <input className={cn(inputClass, className)} {...props} />;
}

export function Select({ className, ...props }: React.ComponentProps<"select">) {
	return <select className={cn(inputClass, "appearance-none bg-[length:20px] bg-[right_12px_center] bg-no-repeat pr-10 select-chevron", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
	return <textarea className={cn(inputClass, "h-auto min-h-24 py-3", className)} {...props} />;
}

export function Field({
	label,
	hint,
	error,
	required,
	children,
	className,
	action,
}: {
	label: string;
	hint?: string;
	error?: string | null;
	required?: boolean;
	children: React.ReactNode;
	className?: string;
	action?: React.ReactNode;
}) {
	return (
		<label className={cn("flex flex-col gap-1", className)}>
			<span className="flex items-center justify-between text-label-md text-foreground">
				<span>
					{label}
					{required && <span className="text-primary"> *</span>}
				</span>
				{action}
			</span>
			{children}
			{error ? (
				<span className="text-body-sm text-primary" role="alert">
					{error}
				</span>
			) : hint ? (
				<span className="text-body-sm text-muted-foreground">{hint}</span>
			) : null}
		</label>
	);
}
