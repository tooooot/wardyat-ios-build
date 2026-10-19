/**
 * BooksFeedPage — TikTok-style vertical feed for YouTube Shorts from
 * @bookdose600 (Arabic, default) and @may-alshehri (English).
 *
 * - autoplay=1, mute starts ON only because mobile browsers force it; we try
 *   sound on subsequent videos after the user's first interaction.
 * - Lazy-mount: only the active video + 1 ahead/behind get an iframe; others
 *   show the YouTube thumbnail as poster (instant paint, no black flash).
 * - Loading overlay shown until the YouTube player reports it is ready.
 * - Share uses petro.wardyat.net deep link (?v=ID&lang=ar) so recipients open
 *   the petro app, not YouTube.
 */
import { useState, useEffect, useRef, useMemo } from "react";
import { Volume2, VolumeX, ExternalLink, Heart, Share2, Loader2 } from "lucide-react";
import videosData from "@/data/videos.json";

type Video = {
  id: string;
  title: string;
  published: string;
  thumbnail: string;
  description: string;
};

type Lang = "ar" | "en";

const APP_BASE_URL =
  typeof window !== "undefined" ? `${window.location.protocol}//${window.location.host}` : "";

export const BooksFeedPage = () => {
  // Read deep-link params (?v=ID&lang=ar) so shared links jump to the video.
  const initialParams = useMemo(() => {
    if (typeof window === "undefined") return { lang: "ar" as Lang, vid: "" };
    const u = new URLSearchParams(window.location.search);
    const lang = (u.get("lang") === "en" ? "en" : "ar") as Lang;
    return { lang, vid: u.get("v") || "" };
  }, []);

  const [lang, setLang] = useState<Lang>(initialParams.lang);
  // Mobile browsers refuse autoplay-with-sound until user interaction. We
  // start muted on first load only, then once user taps anywhere we never
  // mute again for the rest of the session.
  const [muted, setMuted] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const containerRef = useRef<HTMLDivElement>(null);

  const data = (videosData as any)[lang];
  const videos: Video[] = data?.videos || [];
  const channelInfo = data?.channel;

  // Track which video is in viewport via IntersectionObserver
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const slides = container.querySelectorAll<HTMLDivElement>("[data-idx]");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting && e.intersectionRatio > 0.6) {
            const idx = Number(e.target.getAttribute("data-idx"));
            setActiveIdx(idx);
          }
        }
      },
      { root: container, threshold: [0, 0.6, 1.0] }
    );
    slides.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [lang, videos.length]);

  // Reset to top when switching tabs
  useEffect(() => {
    containerRef.current?.scrollTo({ top: 0 });
    setActiveIdx(0);
  }, [lang]);

  // Restore liked from localStorage + restore unmute preference
  useEffect(() => {
    try {
      const saved = localStorage.getItem("petro_liked_videos");
      if (saved) setLiked(new Set(JSON.parse(saved)));
      const wasUnmuted = localStorage.getItem("petro_feed_unmuted");
      if (wasUnmuted === "1") setMuted(false);
    } catch {}
  }, []);

  // If deep-linked to a specific video, scroll it into view
  useEffect(() => {
    if (!initialParams.vid || !videos.length || !containerRef.current) return;
    const targetIdx = videos.findIndex((v) => v.id === initialParams.vid);
    if (targetIdx >= 0) {
      const slides = containerRef.current.querySelectorAll<HTMLDivElement>("[data-idx]");
      slides[targetIdx]?.scrollIntoView({ behavior: "auto" });
    }
  }, [initialParams.vid, videos]);

  const toggleLike = (id: string) => {
    setLiked((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      try {
        localStorage.setItem("petro_liked_videos", JSON.stringify([...next]));
      } catch {}
      return next;
    });
  };

  // Single tap anywhere unmutes (and we remember the choice forever)
  const tapToUnmute = () => {
    if (muted) {
      setMuted(false);
      try {
        localStorage.setItem("petro_feed_unmuted", "1");
      } catch {}
    } else {
      setMuted(true);
    }
  };

  if (!videos.length) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[80vh] text-white/60 px-6 text-center bg-black">
        <p>لا توجد فيديوهات حالياً.</p>
        <p className="text-sm mt-2">سيتم تحديث القائمة قريباً.</p>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 bg-black flex flex-col"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0) + 64px)" }}
    >
      {/* Top tabs */}
      <div className="absolute top-0 inset-x-0 z-30 flex justify-center pt-3 pointer-events-none">
        <div className="bg-black/40 backdrop-blur-md rounded-full p-1 flex gap-1 pointer-events-auto border border-white/10">
          <button
            onClick={() => setLang("ar")}
            className={`px-5 py-1.5 rounded-full text-sm font-bold transition-all ${
              lang === "ar" ? "bg-white text-black" : "text-white/70"
            }`}
          >
            🇸🇦 عربي
          </button>
          <button
            onClick={() => setLang("en")}
            className={`px-5 py-1.5 rounded-full text-sm font-bold transition-all ${
              lang === "en" ? "bg-white text-black" : "text-white/70"
            }`}
          >
            🇬🇧 English
          </button>
        </div>
      </div>

      {/* Vertical scroll-snap feed */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto snap-y snap-mandatory hide-scrollbar"
        style={{ scrollBehavior: "smooth" }}
      >
        {videos.map((v, idx) => (
          <VideoSlide
            key={`${lang}-${v.id}`}
            video={v}
            idx={idx}
            active={idx === activeIdx}
            shouldMount={Math.abs(idx - activeIdx) <= 1}
            muted={muted}
            onTap={tapToUnmute}
            liked={liked.has(v.id)}
            onLike={() => toggleLike(v.id)}
            channelHandle={channelInfo?.handle}
            lang={lang}
          />
        ))}
      </div>

      {/* Channel chip (top-right) */}
      <div className="absolute top-3 right-3 z-30 bg-black/40 backdrop-blur-md rounded-full px-3 py-1 text-xs text-white/80 border border-white/10">
        {channelInfo?.name}
      </div>
    </div>
  );
};

// ─── Single video slide ────────────────────────────────────────────
type SlideProps = {
  video: Video;
  idx: number;
  active: boolean;
  shouldMount: boolean;
  muted: boolean;
  onTap: () => void;
  liked: boolean;
  onLike: () => void;
  channelHandle?: string;
  lang: Lang;
};

const VideoSlide = ({
  video,
  idx,
  active,
  shouldMount,
  muted,
  onTap,
  liked,
  onLike,
  channelHandle,
  lang,
}: SlideProps) => {
  const [iframeReady, setIframeReady] = useState(false);

  // Use high-quality thumbnail as poster behind the iframe so the user sees
  // the video frame instantly, not a black void.
  const posterUrl = `https://i.ytimg.com/vi/${video.id}/maxresdefault.jpg`;
  const fallbackPoster = `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;

  const params = new URLSearchParams({
    autoplay: active ? "1" : "0",
    mute: muted ? "1" : "0",
    controls: "0",
    rel: "0",
    modestbranding: "1",
    playsinline: "1",
    loop: "1",
    playlist: video.id,
    iv_load_policy: "3",
    enablejsapi: "1",
  });
  const src = `https://www.youtube-nocookie.com/embed/${video.id}?${params.toString()}`;

  // Reset iframe-ready state when switching videos
  useEffect(() => {
    if (!shouldMount) setIframeReady(false);
  }, [shouldMount, video.id]);

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    // Build a deep link into the petro app, NOT YouTube — so recipients open
    // our app and land on the same video.
    const shareUrl = `${APP_BASE_URL}/?v=${video.id}&lang=${lang}#books`;
    const shareTitle = `${channelHandle} — ${video.title}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: shareTitle, text: video.title, url: shareUrl });
      } catch {
        /* user cancelled */
      }
    } else {
      try {
        await navigator.clipboard.writeText(shareUrl);
      } catch {}
    }
  };

  return (
    <div
      data-idx={idx}
      className="relative w-full snap-start snap-always overflow-hidden bg-black"
      style={{ height: "100dvh" }}
    >
      {/* Poster (always rendered, hidden once iframe is ready) */}
      <img
        src={posterUrl}
        onError={(e) => {
          const img = e.currentTarget;
          if (img.src !== fallbackPoster) img.src = fallbackPoster;
        }}
        alt={video.title}
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
          iframeReady && shouldMount ? "opacity-0" : "opacity-100"
        }`}
        loading="lazy"
      />

      {/* iframe — only mounted for active±1 */}
      {shouldMount && (
        <iframe
          key={`${video.id}-${active}`}
          src={src}
          title={video.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          onLoad={() => setIframeReady(true)}
          className={`absolute inset-0 w-full h-full transition-opacity duration-500 ${
            iframeReady ? "opacity-100" : "opacity-0"
          }`}
          style={{ border: 0 }}
        />
      )}

      {/* Loading spinner — shown until iframe reports ready */}
      {active && shouldMount && !iframeReady && (
        <div className="absolute inset-0 z-15 flex items-center justify-center pointer-events-none">
          <div className="bg-black/40 rounded-full p-4 backdrop-blur-md">
            <Loader2 className="w-12 h-12 text-white animate-spin" />
          </div>
        </div>
      )}

      {/* Gradient overlays for legibility */}
      <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/60 to-transparent pointer-events-none" />
      <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-black/80 to-transparent pointer-events-none" />

      {/* Tap-anywhere mute toggle (large invisible hit area) */}
      <button
        onClick={onTap}
        className="absolute inset-0 z-10"
        aria-label={muted ? "تفعيل الصوت" : "كتم الصوت"}
        style={{ background: "transparent" }}
      />

      {/* Mute prompt — visible only when muted, gentle pulse */}
      {muted && active && iframeReady && (
        <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
          <div className="bg-black/60 rounded-full p-5 backdrop-blur-md animate-pulse">
            <VolumeX className="w-12 h-12 text-white" />
          </div>
        </div>
      )}

      {/* Side actions (right) */}
      <div className="absolute right-3 bottom-32 z-20 flex flex-col gap-5">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onLike();
          }}
          className="flex flex-col items-center text-white"
          aria-label="إعجاب"
        >
          <Heart
            className={`w-9 h-9 ${liked ? "fill-red-500 text-red-500" : "fill-white/0"}`}
            strokeWidth={2}
          />
          <span className="text-xs mt-1 font-bold">{liked ? "محفوظ" : "حفظ"}</span>
        </button>

        <a
          href={`https://www.youtube.com/watch?v=${video.id}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="flex flex-col items-center text-white"
          aria-label="فتح في يوتيوب"
        >
          <ExternalLink className="w-9 h-9" strokeWidth={2} />
          <span className="text-xs mt-1 font-bold">يوتيوب</span>
        </a>

        <button onClick={handleShare} className="flex flex-col items-center text-white" aria-label="مشاركة">
          <Share2 className="w-9 h-9" strokeWidth={2} />
          <span className="text-xs mt-1 font-bold">مشاركة</span>
        </button>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onTap();
          }}
          className="flex flex-col items-center text-white"
          aria-label={muted ? "تفعيل الصوت" : "كتم الصوت"}
        >
          {muted ? <VolumeX className="w-9 h-9" /> : <Volume2 className="w-9 h-9" />}
        </button>
      </div>

      {/* Bottom info bar */}
      <div className="absolute bottom-0 inset-x-0 z-20 p-4 pr-20 text-white" dir="rtl">
        <div className="text-xs opacity-80 mb-1">{channelHandle}</div>
        <div className="text-base font-bold leading-tight line-clamp-3">{video.title}</div>
      </div>
    </div>
  );
};
