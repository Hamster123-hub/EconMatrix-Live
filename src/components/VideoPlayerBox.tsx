import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Play, RefreshCw, Video, Youtube } from 'lucide-react';
import { buildYouTubeEmbedUrl, parseVideoInput } from '../utils/videoUtils';

interface VideoPlayerBoxProps {
  videoUrl?: string;
  videoEmbedUrl?: string;
  videoSource?: 'youtube' | 'upload' | 'external';
  posterUrl?: string;
  title?: string;
  caption?: string;
  duration?: string;
  compact?: boolean;
  className?: string;
}

export const VideoPlayerBox: React.FC<VideoPlayerBoxProps> = ({
  videoUrl,
  videoEmbedUrl,
  videoSource,
  posterUrl,
  title = 'Econ Matrix Video Dispatch',
  caption,
  duration,
  compact = false,
  className = '',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [useNoCookie, setUseNoCookie] = useState(true);
  const [reloadNonce, setReloadNonce] = useState(0);

  const rawPrimary = (videoUrl || '').trim();
  const rawSecondary = (videoEmbedUrl || '').trim();
  const parsedPrimary = useMemo(() => parseVideoInput(rawPrimary), [rawPrimary]);
  const parsedSecondary = useMemo(() => parseVideoInput(rawSecondary), [rawSecondary]);
  const parsed = parsedPrimary.isValid ? parsedPrimary : parsedSecondary;

  const isUploadedOrDirect =
    videoSource === 'upload' ||
    parsed.source === 'upload' ||
    Boolean(parsed.directUrl);

  const isYouTube =
    !isUploadedOrDirect &&
    (videoSource === 'youtube' || parsed.source === 'youtube' || Boolean(parsed.videoId));

  // Build clean canonical mobile-inline YouTube embed URL (playsinline=1&rel=0&fs=1&controls=1)
  const embedSrc = useMemo(() => {
    if (isYouTube && parsed.videoId) {
      return buildYouTubeEmbedUrl(parsed.videoId, { nocookie: useNoCookie });
    }
    return parsed.embedUrl || rawSecondary || '';
  }, [isYouTube, parsed.videoId, parsed.embedUrl, rawSecondary, useNoCookie]);

  const directSrc = parsed.directUrl || rawPrimary || '';
  const watchHref = parsed.watchUrl || rawPrimary || '';
  const effectivePoster = posterUrl || parsed.thumbnailUrl || undefined;

  // Reset player mode when switching videos (always start on mobile-verified nocookie inline player)
  useEffect(() => {
    setUseNoCookie(true);
    setReloadNonce(0);
  }, [rawPrimary, rawSecondary]);

  // Ensure legacy iOS Safari & mobile in-app WebView inline attributes on <video>
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.setAttribute('playsinline', 'true');
    el.setAttribute('webkit-playsinline', 'true');
    el.setAttribute('x5-playsinline', 'true');
  }, [directSrc]);

  if ((!rawPrimary && !rawSecondary) || (!embedSrc && !directSrc)) {
    return null;
  }

  return (
    <div className={`w-full ${className}`}>
      <div className="bg-[#091527] border border-slate-800 shadow-md overflow-hidden rounded-xs">
        {/* Top Broadcast Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#0B1E36] border-b border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-200">
          <div className="flex items-center gap-2">
            {isYouTube ? (
              <span className="inline-flex items-center gap-1 bg-rose-600 text-white font-black px-2 py-0.5 rounded-xs">
                <Youtube className="w-3 h-3" />
                <span>YOUTUBE BROADCAST</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 bg-[#0284C7] text-white font-black px-2 py-0.5 rounded-xs">
                <Video className="w-3 h-3" />
                <span>ECON MATRIX VIDEO</span>
              </span>
            )}
            {duration && (
              <span className="text-amber-300 font-bold flex items-center gap-1">
                <Play className="w-2.5 h-2.5 fill-current" />
                {duration}
              </span>
            )}
          </div>

          <span className="text-[9.5px] text-slate-400">
            Tap video to play
          </span>
        </div>

        {/* Bulletproof 16:9 Inline Video Frame (pb-[56.25%] h-0 + absolute inset-0 prevents iOS Safari height:0 black-box collapse) */}
        <div className="relative w-full h-0 pb-[56.25%] bg-black overflow-hidden">
          {isUploadedOrDirect && directSrc ? (
            <video
              ref={videoRef}
              key={directSrc}
              src={directSrc}
              poster={effectivePoster}
              controls
              playsInline
              preload="metadata"
              className="absolute inset-0 w-full h-full object-contain bg-black"
            >
              Your browser does not support HTML5 video playback.
            </video>
          ) : (
            <>
              {effectivePoster && (
                <img
                  src={effectivePoster}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 z-0 w-full h-full object-cover opacity-40 pointer-events-none"
                />
              )}
              <iframe
                key={`${embedSrc}-${reloadNonce}`}
                src={embedSrc}
                title={title}
                width="100%"
                height="100%"
                className="absolute inset-0 z-10 w-full h-full border-0 block"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </>
          )}
        </div>

        {/* Bottom Mobile-Friendly Bar: Switch Inline Player + Watch on YouTube */}
        {isYouTube && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#0B1E36] border-t border-slate-800 text-[11px] font-sans">
            <button
              type="button"
              onClick={() => {
                setUseNoCookie((prev) => !prev);
                setReloadNonce((n) => n + 1);
              }}
              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 border border-slate-700 font-semibold px-2.5 py-1 rounded-xs transition cursor-pointer text-[10.5px]"
              title="Switch between standard and privacy-enhanced inline player if video is slow to load"
            >
              <RefreshCw className="w-3 h-3 text-sky-400" />
              <span>{useNoCookie ? 'Alternate Player' : 'Default Player'}</span>
            </button>

            {watchHref && (
              <a
                href={watchHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sky-300 hover:text-white bg-slate-800/90 hover:bg-slate-700 border border-slate-700 font-bold px-2.5 py-1 rounded-xs transition text-[10.5px]"
              >
                <span>Watch on YouTube</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}
      </div>

      {caption && !compact && (
        <p className="text-xs text-slate-600 mt-2 italic font-sans border-l-2 border-[#0284C7] pl-2.5">
          {caption}
        </p>
      )}
    </div>
  );
};
