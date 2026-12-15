import { cva, type VariantProps } from "class-variance-authority";
import type { OrderStatus } from "@shared/types";
import { ORDER_STATUS_LABEL } from "@shared/types";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded-full px-3 py-1 text-label-sm whitespace-nowrap", {
	variants: {
		tone: {
			primary: "bg-primary-soft text-primary",
			success: "bg-success-soft text-success-dark",
			warning: "bg-warning-soft text-warning-dark",
			muted: "bg-muted text-muted-foreground",
		},
	},
	defaultVariants: { tone: "primary" },
});

export function Badge({
	className,
	tone,
	...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
	return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

const STATUS_TONE: Record<OrderStatus, "success" | "warning" | "muted" | "primary"> = {
	paid: "success",
	pending: "warning",
	expired: "muted",
	cancelled: "muted",
	refunded: "primary",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
	return <Badge tone={STATUS_TONE[status]}>{ORDER_STATUS_LABEL[status]}</Badge>;
}
