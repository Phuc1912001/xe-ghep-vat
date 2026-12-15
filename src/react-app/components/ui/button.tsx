import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "@/lib/utils";

/** Nút theo designs/design-system.md: bo 12px, cao tối thiểu 48px trên điện thoại. */
const buttonVariants = cva(
	"inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-label-lg whitespace-nowrap transition-colors duration-150 ease-out outline-none select-none focus-visible:ring-4 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
	{
		variants: {
			variant: {
				default: "bg-primary text-primary-foreground hover:bg-primary-dark active:bg-primary-dark",
				secondary: "bg-primary-soft text-primary-dark hover:bg-primary-light",
				outline: "border border-border bg-background text-foreground hover:border-primary-light hover:bg-primary-soft",
				ghost: "text-foreground hover:bg-muted",
				link: "text-primary underline-offset-4 hover:underline",
			},
			size: {
				default: "h-12 px-6",
				sm: "h-10 px-4 text-label-md",
				lg: "h-14 px-8",
				icon: "size-12",
				"icon-sm": "size-10",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	},
);

function Button({
	className,
	variant,
	size,
	asChild = false,
	...props
}: React.ComponentProps<"button"> &
	VariantProps<typeof buttonVariants> & {
		asChild?: boolean;
	}) {
	const Comp = asChild ? Slot.Root : "button";

	return (
		<Comp
			data-slot="button"
			className={cn(buttonVariants({ variant, size, className }))}
			{...props}
		/>
	);
}

export { Button, buttonVariants };
