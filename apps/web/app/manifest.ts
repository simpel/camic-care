import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
	return {
		name: "Atarasia",
		short_name: "Atarasia",
		description:
			"A guide through evidence-based therapeutic techniques from CBT, ACT, DBT and beyond, guided through real conversation with Claude.",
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
