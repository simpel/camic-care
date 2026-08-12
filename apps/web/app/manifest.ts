import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/app-name";

export default function manifest(): MetadataRoute.Manifest {
	return {
		name: APP_NAME,
		short_name: APP_NAME,
		description:
			"Evidence-based therapeutic techniques from CBT, ACT, DBT and beyond — with a step-by-step AI chat guide and personalized insights.",
		start_url: "/",
		display: "standalone",
		background_color: "#fdf8ec",
		theme_color: "#fdf8ec",
		icons: [
			{ src: "/icon-192.png", sizes: "192x192", type: "image/png" },
			{ src: "/icon-512.png", sizes: "512x512", type: "image/png" },
		],
	};
}
