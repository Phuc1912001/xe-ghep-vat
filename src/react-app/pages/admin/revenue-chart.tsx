/** Biểu đồ đơn/doanh thu theo ngày. Tách file để Recharts chỉ tải ở trang Tổng quan. */
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatVnd } from "@shared/format";

export default function RevenueChart({ data }: { data: { day: string; orders: number; revenue: number }[] }) {
	const rows = data.map((d) => ({ ...d, label: `${d.day.slice(8, 10)}/${d.day.slice(5, 7)}` }));
	return (
		<ResponsiveContainer width="100%" height={240}>
			<AreaChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
				<defs>
					<linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0%" stopColor="var(--color-primary)" stopOpacity={0.25} />
						<stop offset="100%" stopColor="var(--color-primary)" stopOpacity={0} />
					</linearGradient>
				</defs>
				<CartesianGrid vertical={false} stroke="var(--color-hairline)" />
				<XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} stroke="var(--color-muted-foreground)" />
				<YAxis
					tickLine={false}
					axisLine={false}
					fontSize={12}
					width={56}
					stroke="var(--color-muted-foreground)"
					tickFormatter={(v: number) => (v >= 1_000_000 ? `${(v / 1_000_000).toLocaleString("vi-VN")}tr` : `${v / 1000}k`)}
				/>
				<Tooltip
					formatter={(v, name) => (name === "revenue" ? [formatVnd(Number(v)), "Doanh thu"] : [v, "Đơn"])}
					labelFormatter={(l) => `Ngày ${l}`}
					contentStyle={{ borderRadius: 12, border: "1px solid var(--color-border)", fontSize: 13 }}
				/>
				<Area type="monotone" dataKey="revenue" stroke="var(--color-primary)" strokeWidth={2} fill="url(#rev)" animationDuration={700} />
			</AreaChart>
		</ResponsiveContainer>
	);
}
