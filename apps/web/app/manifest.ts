import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/app-name";

export default function manifest(): MetadataRoute.Manifest {
	return {
		name: APP_NAME,
		short_name: APP_NAME,
		description:
			"A guide through evidence-based therapeutic techniques from CBT, ACT, DBT and beyond with interactive AI chat and personalized insights.",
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
