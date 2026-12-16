/**
 * Khung trang hướng dẫn dùng chung (khách và quản trị): mục lục, các phần, từng bước kèm ảnh chụp màn hình.
 * Ảnh nằm ở public/huong-dan/, kích thước khai báo trong guide-images.ts để trang không bị giật khi ảnh tải.
 */
import { Info, TriangleAlert } from "lucide-react";
import { GUIDE_IMAGES } from "@/lib/guide-images";
import { cn } from "@/lib/utils";

/** Số tròn màu cam, khớp với số đánh dấu trên ảnh. */
export function Mark({ n }: { n: string | number }) {
	return (
		<span className="mx-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-warning align-[-3px] text-[12px] leading-none font-bold text-primary-foreground">
			{n}
		</span>
	);
}

/** Chữ trên nút, ô, menu: in đậm để dễ dò trên màn hình. */
export function Ui({ children }: { children: React.ReactNode }) {
	return <b className="font-semibold text-foreground">“{children}”</b>;
}

export function Tip({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warn" }) {
	const Icon = tone === "warn" ? TriangleAlert : Info;
	return (
		<div
			className={cn(
				"flex gap-3 rounded-md p-3 text-body-sm",
				tone === "warn" ? "bg-warning-soft text-warning-dark" : "bg-primary-soft/70 text-foreground",
			)}
		>
			<Icon className={cn("mt-0.5 size-4 shrink-0", tone === "warn" ? "text-warning-dark" : "text-primary")} />
			<div className="flex flex-col gap-1">{children}</div>
		</div>
	);
}

export function Shot({ src, alt, phone }: { src: string; alt: string; phone?: boolean }) {
	const size = GUIDE_IMAGES[src];
	const url = `/huong-dan/${src}.webp`;
	return (
		<figure className={cn("flex flex-col gap-2", phone ? "mx-auto w-full max-w-[300px]" : "w-full")}>
			<a href={url} target="_blank" rel="noreferrer" title="Bấm để xem ảnh lớn" className="block">
				<img
					src={url}
					alt={alt}
					width={size?.[0]}
					height={size?.[1]}
					loading="lazy"
					decoding="async"
					className={cn("h-auto w-full border border-border bg-muted shadow-card", phone ? "rounded-xl" : "rounded-lg")}
				/>
			</a>
			<figcaption className="text-center text-label-sm text-muted-foreground">{alt}</figcaption>
		</figure>
	);
}

export interface GuideStep {
	title: string;
	body: React.ReactNode;
	/** Tên ảnh trong public/huong-dan (không có .webp) */
	img?: string;
	imgAlt?: string;
	/** Thêm ảnh phụ */
	more?: { img: string; alt: string }[];
	/** Ảnh của bước này là ảnh chụp điện thoại (dù cả phần dùng ảnh máy tính) */
	phone?: boolean;
}

export interface GuideSection {
	id: string;
	title: string;
	/** Ai dùng phần này (trang quản trị) */
	roles?: string;
	intro?: React.ReactNode;
	/** Ảnh của phần này chụp trên điện thoại */
	phone?: boolean;
	steps: GuideStep[];
}

export function GuideToc({ sections }: { sections: GuideSection[] }) {
	return (
		<nav aria-label="Mục lục" className="rounded-lg border border-border bg-background p-4">
			<p className="mb-2 text-label-md text-muted-foreground">Mục lục</p>
			<ol className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
				{sections.map((s, i) => (
					<li key={s.id}>
						<a href={`#${s.id}`} className="flex min-h-10 items-center gap-2 text-label-lg hover:text-primary">
							<span className="w-6 shrink-0 text-muted-foreground tabular-nums">{i + 1}.</span>
							{s.title}
						</a>
					</li>
				))}
			</ol>
		</nav>
	);
}

/** Một phần hướng dẫn. phone: ảnh chụp điện thoại (hẹp, đặt cạnh chữ); không thì ảnh máy tính (rộng, đặt dưới chữ). */
export function GuideSectionView({ section, index, phone: phoneDefault }: { section: GuideSection; index: number; phone?: boolean }) {
	const phone = section.phone ?? phoneDefault;
	return (
		<section id={section.id} className="flex scroll-mt-24 flex-col gap-6">
			<div className="flex flex-col gap-2 border-b border-hairline pb-3">
				<h2 className="text-headline-md">
					<span className="text-primary">{index + 1}.</span> {section.title}
				</h2>
				{section.roles && <p className="text-label-md text-muted-foreground">Dành cho: {section.roles}</p>}
				{section.intro && <div className="text-body-md text-muted-foreground">{section.intro}</div>}
			</div>
			<ol className="flex flex-col gap-10">
				{section.steps.map((st, i) => (
					<li
						key={st.title}
						className={cn("grid gap-4", phone && st.img ? "md:grid-cols-[minmax(0,1fr)_300px] md:items-start md:gap-8" : "")}
					>
						<div className="flex min-w-0 flex-col gap-3">
							<h3 className="flex items-start gap-3 text-headline-sm">
								<span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-label-lg text-primary-foreground">
									{i + 1}
								</span>
								<span className="pt-0.5">{st.title}</span>
							</h3>
							<div className="flex flex-col gap-3 text-body-md [&_li]:ml-5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5">
								{st.body}
							</div>
						</div>
						{st.img && (
							<div
								className={cn(
									phone
										? "flex flex-col gap-4"
										: st.phone
											? "grid grid-cols-2 items-start gap-4 md:max-w-[680px] md:pl-11"
											: "flex flex-col gap-4 md:pl-11",
								)}
							>
								<Shot src={st.img} alt={st.imgAlt ?? st.title} phone={phone || st.phone} />
								{st.more?.map((m) => <Shot key={m.img} src={m.img} alt={m.alt} phone={phone || st.phone} />)}
							</div>
						)}
					</li>
				))}
			</ol>
		</section>
	);
}
