const express = require("express");
const dotenv = require("dotenv");

dotenv.config();

const app = express();
app.use(express.json());

let spotifyToken;
let spotifyTokenExpiresAt = 0;

async function getSpotifyAppToken() {
    if (spotifyToken && Date.now() < spotifyTokenExpiresAt) return spotifyToken;
    const clientId = process.env.SPOTIFY_API_CLIENT_ID;
    const clientSecret = process.env.SPOTIFY_API_CLIENT_SECRET;
    if (!clientId || !clientSecret) throw new Error("Spotify API credentials are not configured");

    const response = await fetch("https://accounts.spotify.com/api/token", {
        method: "POST",
        headers: {
            Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ grant_type: "client_credentials" }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error_description || "Spotify token request failed");
    spotifyToken = data.access_token;
    spotifyTokenExpiresAt = Date.now() + Math.max(0, data.expires_in - 60) * 1000;
    return spotifyToken;
}

app.get("/api/spotify/search", async (req, res) => {
    const query = String(req.query.q || "").trim();
    if (!query) return res.status(400).json({ error: "A search query is required" });
    try {
        const token = await getSpotifyAppToken();
        const response = await fetch(`https://api.spotify.com/v1/search?${new URLSearchParams({ q: query, type: "track", limit: "20" })}`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        if (!response.ok) return res.status(response.status).json({ error: data.error?.message || "Spotify search failed" });
        return res.json({ tracks: (data.tracks?.items || []).map((track) => ({
            id: track.id,
            name: track.name,
            artists: track.artists.map((artist) => artist.name),
            album: track.album.name,
            image: track.album.images[0]?.url || null,
            url: track.external_urls.spotify,
        })) });
    } catch (error) {
        console.error("Spotify search failed:", error);
        return res.status(500).json({ error: "Unable to search Spotify right now" });
    }
});

app.use((req, res, next) => {
    const allowedOrigins = ["http://localhost:5173", "http://127.0.0.1:5173"];
    const origin = req.headers.origin;

    if (origin && allowedOrigins.includes(origin)) {
        res.header("Access-Control-Allow-Origin", origin);
    }
    res.header("Access-Control-Allow-Headers", "Content-Type");
    res.header("Access-Control-Allow-Methods", "GET,OPTIONS");

    if (req.method === "OPTIONS") {
        return res.sendStatus(204);
    }

    next();
});

app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Spotify backend listening on port ${PORT}`);
});
